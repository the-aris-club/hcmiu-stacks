import { LEARN_OPERATIONS, type LearnOperation } from './rest-operations';
import { BlackboardApiError, BlackboardError, BlackboardWriteBlockedError } from './errors';
import type {
  Attempt,
  AttemptListQuery,
  Course,
  CourseListQuery,
  CourseMembership,
  CourseUserListQuery,
  CourseV3,
  FetchLike,
  GetQuery,
  Grade,
  GradeColumn,
  GradeColumnListQuery,
  GradeListQuery,
  OAuth2AccessToken,
  PagedResults,
  QueryValue,
  RestException,
  Term,
  TermListQuery,
  User,
  UserListQuery,
} from './types';

/**
 * Blackboard Learn REST client (REST API observed via local swagger: Learn APIs
 * 3900.121.0, 196 paths, global bearer security).
 *
 * Observed live API facts (REA / local captures; never probed live by tests):
 *   - Token: POST /learn/api/public/v1/oauth2/token
 *       Authorization: Basic <client key:secret>
 *       grant_type is a QUERY parameter (?grant_type=client_credentials)
 *       Content-Type: application/x-www-form-urlencoded
 *       Success JSON: { access_token, token_type, expires_in }
 *     Missing Authorization returns HTTP 400:
 *       {"status":400,"message":"Missing request header 'Authorization' for method parameter of type String","extraInfo":"..."}
 *   - Unauthenticated API requests return HTTP 401:
 *       {"status":401,"message":"API request is not authenticated."}
 *   - List endpoints use offset/limit query parameters and return
 *     { results: [...], paging: { nextPage: "..." } }.
 *
 * Inferred / synthetic behavior: token expiry skew handling, single retry on 401
 * after refreshing the token, and typed wrappers for the swagger endpoints.
 */

export const DEFAULT_REST_BASE_URL = 'https://blackboard.hcmiu.edu.vn';
export const DEFAULT_TOKEN_PATH = '/learn/api/public/v1/oauth2/token';
export const DEFAULT_TOKEN_SKEW_SECONDS = 60;
const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_USER_AGENT = '@hocxa/blackboard/0.1 (synthetic tests; no live probing)';

export interface BlackboardRestClientOptions {
  baseUrl?: string;
  /** OAuth2 client key (Basic username). */
  key: string;
  /** OAuth2 client secret (Basic password). */
  secret: string;
  fetch?: FetchLike;
  timeoutMs?: number;
  userAgent?: string;
  /** Refresh the cached token this many seconds before expires_in (default 60). */
  tokenSkewSeconds?: number;
  /** Injectable clock in milliseconds, mainly for deterministic tests. */
  now?: () => number;
  tokenPath?: string;
  /** Permits requests that can change server state. Off by default (ADR 0006). */
  allowWrites?: boolean;
}

export interface CallOptions extends RequestOptions {
  /** Values for the {placeholders} in the operation path. */
  params?: Record<string, string>;
}

function splitOperation(operation: LearnOperation, params: Record<string, string> = {}): [string, string] {
  if (!(operation in LEARN_OPERATIONS)) throw new BlackboardError('Unknown Learn operation: ' + operation);
  const [method, template] = operation.split(' ') as [string, string];
  const path = template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = params[name];
    // "." and ".." would be resolved away by URL parsing and hit another resource.
    if (!value || value === '.' || value === '..') throw new BlackboardError(`Missing or invalid path parameter "${name}" for ${operation}`);
    return encodeURIComponent(value);
  });
  return [method, path];
}

export interface RequestOptions {
  query?: Record<string, QueryValue>;
  /** Objects are JSON-encoded; strings and URLSearchParams are sent as-is. */
  body?: unknown;
  headers?: HeadersInit;
  /** Attach a bearer token (default true). */
  auth?: boolean;
  /** Refresh once and retry once on HTTP 401 (default true). */
  retryOnUnauthorized?: boolean;
  signal?: AbortSignal;
}

interface CachedToken {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  expiresAt: number;
  raw: OAuth2AccessToken;
}

interface ParsedJson {
  parsed: boolean;
  value: unknown;
}

function parseJson(text: string): ParsedJson {
  if (!text || text.trim() === '') return { parsed: false, value: undefined };
  try {
    return { parsed: true, value: JSON.parse(text) as unknown };
  } catch {
    return { parsed: false, value: undefined };
  }
}

/** Parses a RestException-shaped JSON object; returns null when it does not match. */
export function parseRestException(value: unknown): RestException | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.message !== 'string') return null;
  const result: RestException = { message: record.message };
  if (typeof record.status === 'number' || typeof record.status === 'string') result.status = record.status;
  if (typeof record.code === 'string') result.code = record.code;
  if (typeof record.developerMessage === 'string') result.developerMessage = record.developerMessage;
  if (typeof record.extraInfo === 'string') result.extraInfo = record.extraInfo;
  return result;
}

function base64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function encodeSegment(value: string): string {
  return encodeURIComponent(value);
}

function normalizeQueryValue(value: QueryValue): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

/**
 * Follows paging.nextPage from a first paged response until the API stops
 * returning a nextPage link. Guards against loops and missing results arrays.
 */
export async function collectPagedResults<T>(
  first: PagedResults<T>,
  fetchPage: (nextPage: string) => Promise<PagedResults<T>>,
): Promise<T[]> {
  const items: T[] = Array.isArray(first.results) ? [...first.results] : [];
  const seen = new Set<string>();
  let nextPage = first.paging?.nextPage;
  while (typeof nextPage === 'string' && nextPage.length > 0) {
    if (seen.has(nextPage)) break;
    seen.add(nextPage);
    const page = await fetchPage(nextPage);
    if (Array.isArray(page.results)) items.push(...page.results);
    nextPage = page.paging?.nextPage;
  }
  return items;
}

export class BlackboardRestClient {
  readonly baseUrl: string;
  private readonly key: string;
  private readonly secret: string;
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;
  private readonly userAgent: string;
  private readonly tokenSkewSeconds: number;
  private readonly now: () => number;
  private readonly tokenPath: string;

  readonly allowWrites: boolean;
  private cachedToken: CachedToken | null = null;
  private tokenPromise: Promise<CachedToken> | null = null;

  constructor(options: BlackboardRestClientOptions) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_REST_BASE_URL).replace(/\/+$/, '');
    this.key = options.key;
    this.secret = options.secret;
    this.fetchImpl = options.fetch ?? fetch;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
    this.tokenSkewSeconds = Math.max(0, options.tokenSkewSeconds ?? DEFAULT_TOKEN_SKEW_SECONDS);
    this.now = options.now ?? (() => Date.now());
    this.tokenPath = options.tokenPath ?? DEFAULT_TOKEN_PATH;
    this.allowWrites = options.allowWrites === true;
  }

  /**
   * Returns a cached bearer token, requesting a new one if missing, expired, or
   * within the configured expiry skew. option.forceRefresh forces a refresh.
   */
  async getAccessToken(options: { forceRefresh?: boolean } = {}): Promise<string> {
    const forceRefresh = options.forceRefresh === true;
    if (!forceRefresh && this.cachedToken && this.cachedToken.expiresAt > this.now()) {
      return this.cachedToken.accessToken;
    }

    if (!this.tokenPromise) {
      const request = this.requestToken()
        .then((token) => {
          this.cachedToken = token;
          return token;
        })
        .finally(() => {
          this.tokenPromise = null;
        });
      this.tokenPromise = request;
    }

    const token = await this.tokenPromise;
    return token.accessToken;
  }

  /** Forces a token refresh regardless of the cached expiry. */
  async refreshAccessToken(): Promise<string> {
    return this.getAccessToken({ forceRefresh: true });
  }

  /** Drops the cached token (the next request will fetch a new one). */
  invalidateToken(): void {
    this.cachedToken = null;
  }

  /**
   * Issues the Basic-auth OAuth2 token request. grant_type is sent as a query
   * parameter, matching the observed Learn token endpoint behavior.
   */
  private async requestToken(): Promise<CachedToken> {
    const url = this.resolveUrl(this.tokenPath);
    url.searchParams.set('grant_type', 'client_credentials');
    const basic = base64Utf8(this.key + ':' + this.secret);

    const headers = new Headers();
    headers.set('authorization', 'Basic ' + basic);
    headers.set('accept', 'application/json');
    headers.set('content-type', 'application/x-www-form-urlencoded');
    headers.set('user-agent', this.userAgent);

    const init: RequestInit = {
      method: 'POST',
      headers,
      body: '',
      redirect: 'follow',
    };
    if (this.timeoutMs > 0) init.signal = AbortSignal.timeout(this.timeoutMs);

    let response: Response;
    try {
      response = await this.fetchImpl(url.toString(), init);
    } catch (error) {
      throw new BlackboardError(
        'Blackboard token request failed: ' + (error instanceof Error ? error.message : String(error)),
        { cause: error },
      );
    }

    const rawText = await response.text();
    const parsed = parseJson(rawText);

    if (!response.ok) {
      throw new BlackboardApiError({
        status: response.status,
        method: 'POST',
        url: url.toString(),
        body: parsed.parsed ? parsed.value : rawText,
        rawText,
        headers: response.headers,
      });
    }

    if (!parsed.parsed || parsed.value === null || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) {
      throw new BlackboardError('Blackboard token endpoint returned a non-JSON or invalid response');
    }

    const payload = parsed.value as Record<string, unknown>;
    if (typeof payload.access_token !== 'string' || payload.access_token.length === 0) {
      throw new BlackboardError('Blackboard token response did not include access_token');
    }

    let expiresIn = 3600;
    if (typeof payload.expires_in === 'number' && Number.isFinite(payload.expires_in)) {
      expiresIn = payload.expires_in;
    } else if (typeof payload.expires_in === 'string' && Number.isFinite(Number(payload.expires_in))) {
      expiresIn = Number(payload.expires_in);
    }

    const tokenType = typeof payload.token_type === 'string' && payload.token_type.length > 0
      ? payload.token_type
      : 'Bearer';
    const accessToken = payload.access_token;
    const raw: OAuth2AccessToken = {
      ...payload,
      access_token: accessToken,
      token_type: tokenType,
      expires_in: expiresIn,
    };
    const lifetimeSeconds = Math.max(0, expiresIn - this.tokenSkewSeconds);
    const expiresAt = this.now() + lifetimeSeconds * 1000;

    return { accessToken, tokenType, expiresIn, expiresAt, raw };
  }

  /**
   * Performs a REST request and parses JSON. On HTTP 401 with auth enabled and
   * retryOnUnauthorized (default), refreshes the token once and retries once.
   * Non-2xx responses are converted into BlackboardApiError.
   */
  async request<T>(method: string, pathOrUrl: string, options: RequestOptions = {}): Promise<T> {
    const normalizedMethod = method.toUpperCase();
    const url = this.resolveUrl(pathOrUrl, options.query);
    if (!this.allowWrites && normalizedMethod !== 'GET' && normalizedMethod !== 'HEAD') {
      throw new BlackboardWriteBlockedError(normalizedMethod, url.toString());
    }
    const useAuth = options.auth !== false;
    const retryOnUnauthorized = options.retryOnUnauthorized !== false;

    let token: string | null = null;
    if (useAuth) token = await this.getAccessToken();

    const firstResponse = await this.sendApiRequest(normalizedMethod, url, options, token);
    if (firstResponse.status === 401 && useAuth && retryOnUnauthorized) {
      token = await this.getAccessToken({ forceRefresh: true });
      const retryResponse = await this.sendApiRequest(normalizedMethod, url, options, token);
      return this.handleApiResponse<T>(normalizedMethod, url.toString(), retryResponse);
    }

    return this.handleApiResponse<T>(normalizedMethod, url.toString(), firstResponse);
  }

  private async sendApiRequest(
    method: string,
    url: URL,
    options: RequestOptions,
    token: string | null,
  ): Promise<Response> {
    const headers = new Headers();
    headers.set('accept', 'application/json');
    headers.set('user-agent', this.userAgent);

    let body: BodyInit | undefined;
    if (options.body !== undefined && options.body !== null) {
      if (typeof options.body === 'string' || options.body instanceof FormData) {
        body = options.body;
      } else if (options.body instanceof URLSearchParams) {
        body = options.body;
        if (!headers.has('content-type')) headers.set('content-type', 'application/x-www-form-urlencoded');
      } else {
        body = JSON.stringify(options.body);
        headers.set('content-type', 'application/json');
      }
    }

    if (token) headers.set('authorization', 'Bearer ' + token);

    if (options.headers) {
      const overrides = new Headers(options.headers);
      overrides.forEach((value, key) => headers.set(key, value));
    }

    const init: RequestInit = { method, headers, redirect: 'follow' };
    if (body !== undefined) init.body = body;
    const signal = options.signal ?? (this.timeoutMs > 0 ? AbortSignal.timeout(this.timeoutMs) : undefined);
    if (signal) init.signal = signal;

    try {
      return await this.fetchImpl(url.toString(), init);
    } catch (error) {
      throw new BlackboardError(
        'Blackboard API request failed: ' + (error instanceof Error ? error.message : String(error)),
        { cause: error },
      );
    }
  }

  private async handleApiResponse<T>(method: string, url: string, response: Response): Promise<T> {
    const rawText = await response.text();
    const parsed = parseJson(rawText);
    const body = parsed.parsed ? parsed.value : rawText.length > 0 ? rawText : undefined;

    if (!response.ok) {
      throw new BlackboardApiError({
        status: response.status,
        method,
        url,
        body,
        rawText,
        headers: response.headers,
      });
    }

    if (response.status === 204 || rawText.trim() === '') return undefined as unknown as T;
    if (!parsed.parsed) {
      throw new BlackboardError('Blackboard API returned a non-JSON response from ' + method + ' ' + url);
    }
    return parsed.value as T;
  }

  private resolveUrl(pathOrUrl: string, query?: Record<string, QueryValue>): URL {
    let url: URL;
    try {
      url = new URL(pathOrUrl, this.baseUrl + '/');
    } catch {
      throw new BlackboardError('Invalid Blackboard API URL: ' + pathOrUrl);
    }
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        const normalized = normalizeQueryValue(value);
        if (normalized !== null) url.searchParams.set(key, normalized);
      }
    }
    return url;
  }

  /**
   * Calls any operation in the published Learn spec. Path placeholders are
   * filled from options.params. Writes still require allowWrites.
   */
  async call<T = unknown>(operation: LearnOperation, options: CallOptions = {}): Promise<T> {
    const [method, path] = splitOperation(operation, options.params);
    return this.request<T>(method, path, options);
  }

  /** Downloads the bytes of a GET operation such as an attachment download. */
  async download(operation: LearnOperation, options: CallOptions = {}): Promise<Uint8Array> {
    const [method, path] = splitOperation(operation, options.params);
    if (method !== 'GET') throw new BlackboardError('download() only accepts GET operations');
    const url = this.resolveUrl(path, options.query);
    const response = await this.sendApiRequest(method, url, options, await this.getAccessToken());
    if (!response.ok) await this.handleApiResponse(method, url.toString(), response);
    return new Uint8Array(await response.arrayBuffer());
  }

  private collectPages<T>(
    first: PagedResults<T>,
    fetchPage: (nextPage: string) => Promise<PagedResults<T>>,
  ): Promise<T[]> {
    return collectPagedResults(first, fetchPage);
  }

  // --- Courses -----------------------------------------------------------

  async listCourses(query: CourseListQuery = {}): Promise<PagedResults<Course>> {
    return this.request<PagedResults<Course>>('GET', '/learn/api/public/v1/courses', { query });
  }

  async listAllCourses(query: CourseListQuery = {}): Promise<Course[]> {
    return this.collectPages(await this.listCourses(query), (nextPage) =>
      this.request<PagedResults<Course>>('GET', nextPage),
    );
  }

  async getCourse(courseId: string, query: GetQuery = {}): Promise<Course> {
    return this.request<Course>('GET', '/learn/api/public/v1/courses/' + encodeSegment(courseId), { query });
  }

  async listCoursesV3(query: CourseListQuery = {}): Promise<PagedResults<CourseV3>> {
    return this.request<PagedResults<CourseV3>>('GET', '/learn/api/public/v3/courses', { query });
  }

  async listAllCoursesV3(query: CourseListQuery = {}): Promise<CourseV3[]> {
    return this.collectPages(await this.listCoursesV3(query), (nextPage) =>
      this.request<PagedResults<CourseV3>>('GET', nextPage),
    );
  }

  async getCourseV3(courseId: string, query: GetQuery = {}): Promise<CourseV3> {
    return this.request<CourseV3>('GET', '/learn/api/public/v3/courses/' + encodeSegment(courseId), { query });
  }

  // --- Users -------------------------------------------------------------

  async listUsers(query: UserListQuery = {}): Promise<PagedResults<User>> {
    return this.request<PagedResults<User>>('GET', '/learn/api/public/v1/users', { query });
  }

  async listAllUsers(query: UserListQuery = {}): Promise<User[]> {
    return this.collectPages(await this.listUsers(query), (nextPage) =>
      this.request<PagedResults<User>>('GET', nextPage),
    );
  }

  async getUser(userId: string, query: GetQuery = {}): Promise<User> {
    return this.request<User>('GET', '/learn/api/public/v1/users/' + encodeSegment(userId), { query });
  }

  // --- Terms -------------------------------------------------------------

  async listTerms(query: TermListQuery = {}): Promise<PagedResults<Term>> {
    return this.request<PagedResults<Term>>('GET', '/learn/api/public/v1/terms', { query });
  }

  async listAllTerms(query: TermListQuery = {}): Promise<Term[]> {
    return this.collectPages(await this.listTerms(query), (nextPage) =>
      this.request<PagedResults<Term>>('GET', nextPage),
    );
  }

  async getTerm(termId: string, query: GetQuery = {}): Promise<Term> {
    return this.request<Term>('GET', '/learn/api/public/v1/terms/' + encodeSegment(termId), { query });
  }

  // --- Course memberships / users ---------------------------------------

  async listCourseUsers(courseId: string, query: CourseUserListQuery = {}): Promise<PagedResults<CourseMembership>> {
    return this.request<PagedResults<CourseMembership>>(
      'GET',
      '/learn/api/public/v1/courses/' + encodeSegment(courseId) + '/users',
      { query },
    );
  }

  async listAllCourseUsers(courseId: string, query: CourseUserListQuery = {}): Promise<CourseMembership[]> {
    return this.collectPages(await this.listCourseUsers(courseId, query), (nextPage) =>
      this.request<PagedResults<CourseMembership>>('GET', nextPage),
    );
  }

  async getCourseUser(courseId: string, userId: string, query: GetQuery = {}): Promise<CourseMembership> {
    return this.request<CourseMembership>(
      'GET',
      '/learn/api/public/v1/courses/' + encodeSegment(courseId) + '/users/' + encodeSegment(userId),
      { query },
    );
  }

  // --- Gradebook columns ------------------------------------------------

  async listGradebookColumns(
    courseId: string,
    query: GradeColumnListQuery = {},
  ): Promise<PagedResults<GradeColumn>> {
    return this.request<PagedResults<GradeColumn>>(
      'GET',
      '/learn/api/public/v1/courses/' + encodeSegment(courseId) + '/gradebook/columns',
      { query },
    );
  }

  async listAllGradebookColumns(courseId: string, query: GradeColumnListQuery = {}): Promise<GradeColumn[]> {
    return this.collectPages(await this.listGradebookColumns(courseId, query), (nextPage) =>
      this.request<PagedResults<GradeColumn>>('GET', nextPage),
    );
  }

  async getGradebookColumn(
    courseId: string,
    columnId: string,
    query: GetQuery = {},
  ): Promise<GradeColumn> {
    return this.request<GradeColumn>(
      'GET',
      '/learn/api/public/v1/courses/' + encodeSegment(courseId) + '/gradebook/columns/' + encodeSegment(columnId),
      { query },
    );
  }

  // --- Attempts ----------------------------------------------------------

  async listAttempts(
    courseId: string,
    columnId: string,
    query: AttemptListQuery = {},
  ): Promise<PagedResults<Attempt>> {
    return this.request<PagedResults<Attempt>>(
      'GET',
      '/learn/api/public/v1/courses/' +
        encodeSegment(courseId) +
        '/gradebook/columns/' +
        encodeSegment(columnId) +
        '/attempts',
      { query },
    );
  }

  async listAllAttempts(courseId: string, columnId: string, query: AttemptListQuery = {}): Promise<Attempt[]> {
    return this.collectPages(await this.listAttempts(courseId, columnId, query), (nextPage) =>
      this.request<PagedResults<Attempt>>('GET', nextPage),
    );
  }

  async getAttempt(
    courseId: string,
    columnId: string,
    attemptId: string,
    query: GetQuery = {},
  ): Promise<Attempt> {
    return this.request<Attempt>(
      'GET',
      '/learn/api/public/v1/courses/' +
        encodeSegment(courseId) +
        '/gradebook/columns/' +
        encodeSegment(columnId) +
        '/attempts/' +
        encodeSegment(attemptId),
      { query },
    );
  }

  // --- Column grades / gradebook user grades ----------------------------

  /** GET /courses/{courseId}/gradebook/columns/{columnId}/users (deprecated in Learn, v1). */
  async listColumnGrades(
    courseId: string,
    columnId: string,
    query: GradeListQuery = {},
  ): Promise<PagedResults<Grade>> {
    return this.request<PagedResults<Grade>>(
      'GET',
      '/learn/api/public/v1/courses/' +
        encodeSegment(courseId) +
        '/gradebook/columns/' +
        encodeSegment(columnId) +
        '/users',
      { query },
    );
  }

  async listAllColumnGrades(courseId: string, columnId: string, query: GradeListQuery = {}): Promise<Grade[]> {
    return this.collectPages(await this.listColumnGrades(courseId, columnId, query), (nextPage) =>
      this.request<PagedResults<Grade>>('GET', nextPage),
    );
  }

  async getColumnGrade(
    courseId: string,
    columnId: string,
    userId: string,
    query: GetQuery = {},
  ): Promise<Grade> {
    return this.request<Grade>(
      'GET',
      '/learn/api/public/v1/courses/' +
        encodeSegment(courseId) +
        '/gradebook/columns/' +
        encodeSegment(columnId) +
        '/users/' +
        encodeSegment(userId),
      { query },
    );
  }

  /** GET /courses/{courseId}/gradebook/users/{userId} (paged user grades). */
  async listGradebookUserGrades(
    courseId: string,
    userId: string,
    query: GradeListQuery = {},
  ): Promise<PagedResults<Grade>> {
    return this.request<PagedResults<Grade>>(
      'GET',
      '/learn/api/public/v1/courses/' + encodeSegment(courseId) + '/gradebook/users/' + encodeSegment(userId),
      { query },
    );
  }

  async listAllGradebookUserGrades(
    courseId: string,
    userId: string,
    query: GradeListQuery = {},
  ): Promise<Grade[]> {
    return this.collectPages(await this.listGradebookUserGrades(courseId, userId, query), (nextPage) =>
      this.request<PagedResults<Grade>>('GET', nextPage),
    );
  }

  /** Alias for listGradebookUserGrades (GET /gradebook/users/{userId}). */
  async getGradebookUser(
    courseId: string,
    userId: string,
    query: GradeListQuery = {},
  ): Promise<PagedResults<Grade>> {
    return this.listGradebookUserGrades(courseId, userId, query);
  }
}
