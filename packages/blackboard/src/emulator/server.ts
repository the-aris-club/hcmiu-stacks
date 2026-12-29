import { BlackboardError } from '../errors';
import { BLACKBOARD_INVALID_LOGIN_MESSAGE } from '../pages/login';
import type {
  Attempt,
  Course,
  CourseMembership,
  Grade,
  GradeColumn,
  PagedResults,
  Paging,
  RestException,
  Term,
  User,
} from '../types';
import {
  BlackboardEmulatorStore,
  cloneData,
  type BlackboardEmulatorStoreOptions,
  type SyntheticSession,
} from './state';
import { renderCatalogPage, renderCourseRows, renderLoginPage } from './templates';

/**
 * Synthetic HCMIU Blackboard Learn emulator.
 *
 * Reproduces observed behavior without ever touching live HCMIU hosts:
 *   - "/" HCMIU landing page with login form, fresh nonce, s_session_id + JSESSIONID cookies
 *   - GET/POST /webapps/login/: failure -> 200 with #loginErrorMessage + fresh nonce,
 *     success -> 302 to new_loc or /webapps/blackboard/execute/viewCatalog?type=Course
 *   - GET /webapps/login/?action=guest_login: login page with maintenance notice, no guest session
 *   - GET /webapps/blackboard/execute/viewCatalog?type=Course unauthenticated:
 *     302 /webapps/login/?action=guest_login&new_loc=%2Fwebapps%2Fblackboard%2Fexecute%2FviewCatalog%3Ftype%3DCourse
 *   - OAuth2 token endpoint (query grant_type, Basic auth), including observed 400 when Authorization is missing
 *   - Bearer-protected /learn/api/public/v1|v3/* endpoints with observed 401 body,
 *     offset/limit paging and synthetic typed data.
 *
 * Inferred/synthetic pieces (commented where they appear):
 *   - Logout route, session-expired login error text, authenticated catalog markup,
 *     OAuth invalid-credentials / unsupported-grant errors, and REST paging defaults.
 */

export const EMULATOR_SESSION_COOKIE = 's_session_id';
export const EMULATOR_JSESSIONID_COOKIE = 'JSESSIONID';
export const EMULATOR_NONCE_FIELD = 'blackboard.platform.security.NonceUtil.nonce';
export const EMULATOR_CATALOG_PATH = '/webapps/blackboard/execute/viewCatalog';
export const EMULATOR_GUEST_NEW_LOC_DEFAULT = '/webapps/blackboard/execute/viewCatalog?type=Course';

/** Observed live response text (missing Authorization on the token endpoint). */
export const OAUTH_MISSING_AUTHORIZATION_MESSAGE =
  "Missing request header 'Authorization' for method parameter of type String";
/** Observed live response text (missing/invalid bearer token on REST endpoints). */
export const API_UNAUTHENTICATED_MESSAGE = 'API request is not authenticated.';
/** Synthetic emulator-only message for an invalid/missing nonce. */
export const EMULATOR_LOGIN_SESSION_EXPIRED_MESSAGE =
  'Your login session has expired. Please reload the page and try again.';

const HTML_CONTENT_TYPE = 'text/html; charset=utf-8';
const JSON_CONTENT_TYPE = 'application/json;charset=UTF-8';

export interface BlackboardEmulatorOptions extends BlackboardEmulatorStoreOptions {
  store?: BlackboardEmulatorStore;
}

export interface StartBlackboardEmulatorOptions {
  port?: number;
  hostname?: string;
}

export interface RunningBlackboardEmulator {
  url: string;
  port: number;
  hostname: string;
  store: BlackboardEmulatorStore;
  server: ReturnType<typeof Bun.serve>;
  close: () => void;
}

function normalizePath(pathname: string): string {
  if (pathname.length > 1) return pathname.replace(/\/+$/, '');
  return pathname;
}

function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get('cookie');
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const equals = part.indexOf('=');
    if (equals <= 0) continue;
    const name = part.slice(0, equals).trim();
    const raw = part.slice(equals + 1).trim();
    try {
      result[name] = decodeURIComponent(raw);
    } catch {
      result[name] = raw;
    }
  }
  return result;
}

function sessionCookieHeaders(sessionId: string): string[] {
  const value = encodeURIComponent(sessionId);
  return [
    EMULATOR_SESSION_COOKIE + '=' + value + '; Path=/; HttpOnly; SameSite=Lax',
    EMULATOR_JSESSIONID_COOKIE + '=' + value + '; Path=/; HttpOnly; SameSite=Lax',
  ];
}

function clearSessionCookieHeaders(): string[] {
  return [
    EMULATOR_SESSION_COOKIE + '=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax',
    EMULATOR_JSESSIONID_COOKIE + '=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax',
  ];
}

function htmlResponse(html: string, status = 200, cookies: string[] = []): Response {
  const headers = new Headers();
  headers.set('content-type', HTML_CONTENT_TYPE);
  headers.set('cache-control', 'no-store');
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(html, { status, headers });
}

function textResponse(text: string, status: number): Response {
  const headers = new Headers();
  headers.set('content-type', 'text/plain; charset=utf-8');
  return new Response(text, { status, headers });
}

function redirectResponse(location: string, cookies: string[] = []): Response {
  const headers = new Headers();
  headers.set('location', location);
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(null, { status: 302, headers });
}

function jsonResponse(
  body: unknown,
  status = 200,
  cookies: string[] = [],
  extraHeaders: Record<string, string> = {},
): Response {
  const headers = new Headers();
  headers.set('content-type', JSON_CONTENT_TYPE);
  for (const [key, value] of Object.entries(extraHeaders)) headers.set(key, value);
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

function restExceptionBody(
  status: number,
  message: string,
  extras: Partial<RestException> = {},
): RestException {
  return { ...extras, status, message };
}

function restError(status: number, message: string, extras: Partial<RestException> = {}): Response {
  return jsonResponse(restExceptionBody(status, message, extras), status);
}

function notFoundResponse(): Response {
  return restError(404, 'Resource not found.');
}

async function readFormData(request: Request): Promise<Record<string, string>> {
  const contentType = (request.headers.get('content-type') ?? '').toLowerCase();
  const result: Record<string, string> = {};

  if (contentType.includes('application/x-www-form-urlencoded')) {
    const text = await request.text();
    const params = new URLSearchParams(text);
    for (const [key, value] of params.entries()) {
      if (result[key] === undefined) result[key] = value;
    }
    return result;
  }

  if (contentType.includes('multipart/form-data')) {
    const formData = await request.formData();
    for (const [key, value] of formData.entries()) {
      if (typeof value === 'string' && result[key] === undefined) result[key] = value;
    }
    return result;
  }

  const text = await request.text();
  if (text) {
    const params = new URLSearchParams(text);
    for (const [key, value] of params.entries()) {
      if (result[key] === undefined) result[key] = value;
    }
  }
  return result;
}

function safeNewLocation(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '';
  if (trimmed.includes('\r') || trimmed.includes('\n')) return '';
  return trimmed;
}

function decodeBase64Utf8(value: string): string | null {
  try {
    const binary = atob(value);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function parseBasicAuthorization(header: string): { username: string; password: string } | null {
  const match = /^Basic\s+(.+)$/i.exec(header.trim());
  if (!match) return null;
  const encoded = match[1];
  if (!encoded) return null;
  const decoded = decodeBase64Utf8(encoded);
  if (decoded === null) return null;
  const colon = decoded.indexOf(':');
  if (colon < 0) return null;
  return { username: decoded.slice(0, colon), password: decoded.slice(colon + 1) };
}

function extractBearerToken(header: string | null): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) return null;
  const token = match[1]?.trim();
  return token ? token : null;
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function getParam(url: URL, name: string): string | null {
  const value = url.searchParams.get(name);
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function getBooleanParam(url: URL, name: string): boolean | null {
  const value = getParam(url, name);
  if (value === null) return null;
  if (value.toLowerCase() === 'true') return true;
  if (value.toLowerCase() === 'false') return false;
  return null;
}

function containsText(value: string | undefined, needle: string): boolean {
  return (value ?? '').toLowerCase().includes(needle.toLowerCase());
}

function equalsIgnoreCase(value: string | undefined, expected: string): boolean {
  return (value ?? '').toLowerCase() === expected.toLowerCase();
}

function parsePagingParams(url: URL, defaultLimit: number): { offset: number; limit: number } | string {
  const offsetRaw = url.searchParams.get('offset');
  const limitRaw = url.searchParams.get('limit');
  let offset = 0;
  let limit = defaultLimit;

  if (offsetRaw !== null && offsetRaw.trim() !== '') {
    if (!/^\d+$/.test(offsetRaw.trim())) return "Invalid 'offset' parameter.";
    offset = Number.parseInt(offsetRaw.trim(), 10);
    if (!Number.isSafeInteger(offset)) return "Invalid 'offset' parameter.";
  }

  if (limitRaw !== null && limitRaw.trim() !== '') {
    if (!/^\d+$/.test(limitRaw.trim())) return "Invalid 'limit' parameter.";
    limit = Number.parseInt(limitRaw.trim(), 10);
    if (!Number.isSafeInteger(limit) || limit <= 0) return "Invalid 'limit' parameter.";
    if (limit > 1000) limit = 1000;
  }

  return { offset, limit };
}

function paginate<T>(
  url: URL,
  items: T[],
  paging: { offset: number; limit: number },
): PagedResults<T> {
  const start = paging.offset;
  const end = start + paging.limit;
  const results = items.slice(start, end);
  const pagingResult: Paging = {};

  if (end < items.length) {
    const nextParams = new URLSearchParams(url.searchParams);
    nextParams.set('offset', String(end));
    nextParams.set('limit', String(paging.limit));
    pagingResult.nextPage = url.pathname + '?' + nextParams.toString();
  }
  if (start > 0) {
    const previousParams = new URLSearchParams(url.searchParams);
    const previousOffset = Math.max(0, start - paging.limit);
    previousParams.set('offset', String(previousOffset));
    previousParams.set('limit', String(paging.limit));
    pagingResult.previousPage = url.pathname + '?' + previousParams.toString();
  }

  return { results: cloneData(results), paging: pagingResult };
}

export class BlackboardEmulator {
  readonly store: BlackboardEmulatorStore;
  private server: ReturnType<typeof Bun.serve> | null = null;
  private boundUrl: string | null = null;
  private boundPort: number | null = null;

  constructor(options: BlackboardEmulatorOptions = {}) {
    this.store = options.store ?? new BlackboardEmulatorStore(options);
  }

  get url(): string {
    if (!this.boundUrl) {
      throw new BlackboardError('BlackboardEmulator is not running. Call start() first.');
    }
    return this.boundUrl;
  }

  get port(): number {
    if (this.boundPort === null) {
      throw new BlackboardError('BlackboardEmulator is not running. Call start() first.');
    }
    return this.boundPort;
  }

  get running(): boolean {
    return this.server !== null;
  }

  start(options: StartBlackboardEmulatorOptions = {}): RunningBlackboardEmulator {
    if (this.server) {
      throw new BlackboardError('BlackboardEmulator is already running');
    }

    const hostname = options.hostname ?? '127.0.0.1';
    const requestedPort = options.port ?? 0;

    const server = Bun.serve({
      port: requestedPort,
      hostname,
      fetch: async (request) => {
        try {
          return await this.handle(request);
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error);
          return jsonResponse(restExceptionBody(500, 'Emulator internal error: ' + detail), 500);
        }
      },
    });

    const boundPort = server.port ?? requestedPort;
    const displayHost = hostname === '0.0.0.0' || hostname === '::' ? '127.0.0.1' : hostname;
    this.server = server;
    this.boundPort = boundPort;
    this.boundUrl = 'http://' + displayHost + ':' + String(boundPort);

    return {
      url: this.boundUrl,
      port: boundPort,
      hostname,
      store: this.store,
      server,
      close: () => {
        this.close();
      },
    };
  }

  close(): void {
    if (!this.server) return;
    const server = this.server;
    this.server = null;
    this.boundUrl = null;
    this.boundPort = null;
    void server.stop(true);
  }

  /** Request dispatcher; exposed for direct Request/Response testing. */
  async handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = normalizePath(url.pathname);

    if (path.startsWith('/learn/api/public/')) {
      return this.handleRestApi(request, url, path);
    }

    if (path === '/') {
      return this.handleLanding(request);
    }

    if (path === '/webapps/login') {
      return this.handleLoginRoute(request, url);
    }

    if (path === EMULATOR_CATALOG_PATH) {
      return this.handleCatalog(request, url);
    }

    return htmlResponse(
      '<!DOCTYPE html><html><head><title>Not Found</title></head><body><h1>404 Not Found</h1></body></html>',
      404,
    );
  }

  // --- Public-page routes -------------------------------------------------

  private findSessionFromCookies(request: Request): SyntheticSession | undefined {
    const cookies = parseCookies(request);
    const candidates = [cookies[EMULATOR_SESSION_COOKIE], cookies[EMULATOR_JSESSIONID_COOKIE]];
    for (const id of candidates) {
      if (!id) continue;
      const session = this.store.getSession(id);
      if (session) return session;
    }
    return undefined;
  }

  private resolveOrCreateSession(request: Request): { session: SyntheticSession; created: boolean } {
    const existing = this.findSessionFromCookies(request);
    if (existing) return { session: existing, created: false };
    return { session: this.store.createSession(), created: true };
  }

  private handleLanding(request: Request): Response {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return textResponse('Method Not Allowed', 405);
    }
    const { session, created } = this.resolveOrCreateSession(request);
    const nonce = this.store.issueNonce(session);
    const html = renderLoginPage({ nonce, newLocation: '', announcements: null });
    return htmlResponse(html, 200, created ? sessionCookieHeaders(session.id) : []);
  }

  private async handleLoginRoute(request: Request, url: URL): Promise<Response> {
    const method = request.method.toUpperCase();
    const { session, created } = this.resolveOrCreateSession(request);
    const baseCookies = created ? sessionCookieHeaders(session.id) : [];
    const action = url.searchParams.get('action') ?? '';

    if (method === 'GET' || method === 'HEAD') {
      if (action === 'logout') {
        // Inferred standard Learn logout behavior: invalidate session and redirect to "/".
        this.store.deleteSession(session.id);
        return redirectResponse('/', clearSessionCookieHeaders());
      }

      const newLocation = url.searchParams.get('new_loc') ?? '';
      const nonce = this.store.issueNonce(session);
      const announcements = this.store.maintenanceNotice ? [this.store.maintenanceNotice] : [];
      // Observed: both /webapps/login/ and guest_login render the login page with the
      // System Announcements block; guest_login does not mark the session as guest.
      const html = renderLoginPage({ nonce, newLocation, announcements });
      return htmlResponse(html, 200, baseCookies);
    }

    if (method === 'POST') {
      return this.handleLoginPost(request, session, baseCookies);
    }

    return textResponse('Method Not Allowed', 405);
  }

  private async handleLoginPost(
    request: Request,
    session: SyntheticSession,
    baseCookies: string[],
  ): Promise<Response> {
    let form: Record<string, string>;
    try {
      form = await readFormData(request);
    } catch {
      return htmlResponse(
        '<!DOCTYPE html><html><head><title>Bad Request</title></head><body><h1>Bad Request</h1></body></html>',
        400,
        baseCookies,
      );
    }

    const rawNewLocation = form.new_loc ?? '';
    const announcements = this.store.maintenanceNotice ? [this.store.maintenanceNotice] : [];

    const renderErrorPage = (message: string): Response => {
      const freshNonce = this.store.issueNonce(session);
      const html = renderLoginPage({
        nonce: freshNonce,
        newLocation: safeNewLocation(rawNewLocation),
        errorMessage: message,
        announcements,
      });
      return htmlResponse(html, 200, baseCookies);
    };

    const nonce = form[EMULATOR_NONCE_FIELD] ?? null;
    if (!this.store.validateNonce(session, nonce)) {
      return renderErrorPage(EMULATOR_LOGIN_SESSION_EXPIRED_MESSAGE);
    }

    const action = form.action ?? 'login';

    if (action === 'guest_login') {
      // Synthetic handling for a POSTed guest_login action: stay on the login page,
      // include the maintenance announcement, and do not authenticate the session.
      const freshNonce = this.store.issueNonce(session);
      const html = renderLoginPage({
        nonce: freshNonce,
        newLocation: safeNewLocation(rawNewLocation),
        announcements,
      });
      return htmlResponse(html, 200, baseCookies);
    }

    if (action === 'logout') {
      this.store.deleteSession(session.id);
      return redirectResponse('/', clearSessionCookieHeaders());
    }

    const userName = (form.user_id ?? '').trim();
    const password = form.password ?? '';
    const user = userName && password ? this.store.authenticate(userName, password) : null;

    if (!user) {
      return renderErrorPage(BLACKBOARD_INVALID_LOGIN_MESSAGE);
    }

    session.authenticated = true;
    session.userId = user.id;
    this.store.issueNonce(session);
    const location = safeNewLocation(rawNewLocation) || EMULATOR_GUEST_NEW_LOC_DEFAULT;
    return redirectResponse(location, baseCookies);
  }

  private handleCatalog(request: Request, url: URL): Response {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return textResponse('Method Not Allowed', 405);
    }
    const session = this.findSessionFromCookies(request);

    if (!session || !session.authenticated) {
      const newLocation = url.pathname + (url.search || '');
      const location = '/webapps/login/?action=guest_login&new_loc=' + encodeURIComponent(newLocation);
      return redirectResponse(location);
    }

    const catalogType = url.searchParams.get('type') ?? 'Course';
    const courses = this.store.courses.filter((course) => !course.organization);
    const rows = renderCourseRows(courses, (courseId) => this.instructorNames(courseId));
    return htmlResponse(renderCatalogPage(rows, catalogType), 200);
  }

  private instructorNames(courseId: string): string {
    const names: string[] = [];
    for (const membership of this.store.memberships) {
      if (membership.courseId !== courseId) continue;
      if ((membership.courseRoleId ?? '').toLowerCase() !== 'instructor') continue;
      const user = this.store.userForId(membership.userId);
      if (!user) continue;
      const display =
        [user.name?.given, user.name?.family].filter(Boolean).join(' ') || user.userName;
      names.push(display);
    }
    return names.join(', ');
  }

  // --- REST API routes ----------------------------------------------------

  private async handleRestApi(request: Request, url: URL, path: string): Promise<Response> {
    const method = request.method.toUpperCase();

    if (path === '/learn/api/public/v1/oauth2/token') {
      if (method !== 'POST') {
        return restError(405, 'Request method not supported.');
      }
      return this.handleTokenRequest(request, url);
    }

    // Authentication is checked before resource routing so unknown REST paths also
    // return the observed 401 body when unauthenticated.
    const token = extractBearerToken(request.headers.get('authorization'));
    if (!token || !this.store.validateAccessToken(token)) {
      return jsonResponse(restExceptionBody(401, API_UNAUTHENTICATED_MESSAGE), 401);
    }

    const apiMatch = /^\/learn\/api\/public\/(v1|v3)(\/.*)?$/.exec(path);
    if (!apiMatch) {
      return notFoundResponse();
    }
    const version = apiMatch[1] ?? 'v1';
    const restPath = apiMatch[2] ?? '';
    const segments = restPath
      .split('/')
      .filter((segment) => segment.length > 0)
      .map((segment) => decodeSegment(segment));

    return this.routeRestResource(method, url, version, segments);
  }

  private handleTokenRequest(request: Request, url: URL): Response {
    const authorization = request.headers.get('authorization');
    if (!authorization) {
      // Observed live body (status is numeric in the live response):
      // {"status":400,"message":"Missing request header 'Authorization' for method parameter of type String","extraInfo":"..."}
      return restError(400, OAUTH_MISSING_AUTHORIZATION_MESSAGE, {
        extraInfo: 'The Authorization header is required for the token endpoint.',
      });
    }

    const basic = parseBasicAuthorization(authorization);
    if (!basic || basic.username !== this.store.apiKey || basic.password !== this.store.apiSecret) {
      // Synthetic OAuth2 client error (not captured live).
      return restError(401, 'Invalid client credentials.', { code: 'invalid_client' });
    }

    const grantType = url.searchParams.get('grant_type');
    if (grantType !== 'client_credentials') {
      // Synthetic OAuth2 grant error (not captured live).
      return restError(
        400,
        "Unsupported or missing grant_type parameter; expected 'client_credentials'.",
        { code: 'unsupported_grant_type' },
      );
    }

    const token = this.store.issueAccessToken(basic.username);
    return jsonResponse(token, 200, [], { 'cache-control': 'no-store', pragma: 'no-cache' });
  }

  private routeRestResource(method: string, url: URL, version: string, segments: string[]): Response {
    if (method !== 'GET') {
      return restError(405, 'Request method not supported.');
    }

    const root = segments[0];

    if (root === 'courses') {
      const courseParam = segments[1];
      if (!courseParam) return this.listCourses(url, version);
      if (segments.length === 2) return this.getCourse(courseParam, version);

      if (segments[2] === 'users') {
        const userId = segments[3];
        if (!userId && segments.length === 3) return this.listCourseUsers(url, courseParam);
        if (userId && segments.length === 4) return this.getCourseUser(url, courseParam, userId);
        return notFoundResponse();
      }

      if (segments[2] === 'gradebook') {
        if (segments[3] === 'columns') {
          const columnParam = segments[4];
          if (!columnParam && segments.length === 4) return this.listGradebookColumns(url, courseParam);
          if (!columnParam) return notFoundResponse();
          if (segments.length === 5) return this.getGradebookColumn(courseParam, columnParam);

          if (segments[5] === 'attempts') {
            const attemptId = segments[6];
            if (!attemptId && segments.length === 6) return this.listAttempts(url, courseParam, columnParam);
            if (attemptId && segments.length === 7) {
              return this.getAttempt(courseParam, columnParam, attemptId);
            }
            return notFoundResponse();
          }

          if (segments[5] === 'users') {
            const userId = segments[6];
            if (!userId && segments.length === 6) return this.listColumnGrades(url, courseParam, columnParam);
            if (userId && segments.length === 7) {
              return this.getColumnGrade(courseParam, columnParam, userId);
            }
            return notFoundResponse();
          }
          return notFoundResponse();
        }

        if (segments[3] === 'users') {
          const userId = segments[4];
          if (userId && segments.length === 5) {
            return this.listGradebookUserGrades(url, courseParam, userId);
          }
        }
      }

      return notFoundResponse();
    }

    if (root === 'users') {
      const userId = segments[1];
      if (!userId) return this.listUsers(url);
      if (segments.length === 2) return this.getUser(userId);
      return notFoundResponse();
    }

    if (root === 'terms') {
      const termId = segments[1];
      if (!termId) return this.listTerms(url);
      if (segments.length === 2) return this.getTerm(termId);
      return notFoundResponse();
    }

    return notFoundResponse();
  }

  private listCourses(url: URL, version: string): Response {
    const paging = parsePagingParams(url, this.store.pageLimit);
    if (typeof paging === 'string') return restError(400, paging);

    const courseId = getParam(url, 'courseId');
    const name = getParam(url, 'name');
    const description = getParam(url, 'description');
    const externalId = getParam(url, 'externalId');
    const dataSourceId = getParam(url, 'dataSourceId');
    const availability = getParam(url, 'availability.available');
    const organization = getBooleanParam(url, 'organization');
    const allowGuests = getBooleanParam(url, 'allowGuests');
    const termParam = getParam(url, 'termId');
    let termId: string | null = null;
    if (termParam) {
      const term = this.store.findTerm(termParam);
      termId = term?.id ?? termParam;
    }

    let items: Course[] = this.store.courses.slice();
    if (courseId) items = items.filter((course) => containsText(course.courseId, courseId));
    if (name) items = items.filter((course) => containsText(course.name, name));
    if (description) items = items.filter((course) => containsText(course.description, description));
    if (externalId) items = items.filter((course) => containsText(course.externalId, externalId));
    if (dataSourceId) items = items.filter((course) => equalsIgnoreCase(course.dataSourceId, dataSourceId));
    if (availability) {
      items = items.filter((course) => equalsIgnoreCase(course.availability?.available, availability));
    }
    if (termId) items = items.filter((course) => course.termId === termId);
    if (organization !== null) items = items.filter((course) => Boolean(course.organization) === organization);
    if (allowGuests !== null) items = items.filter((course) => Boolean(course.allowGuests) === allowGuests);

    if (version === 'v3') {
      items = items.map((course) => ({ ...course, closedComplete: false }));
    }

    return jsonResponse(paginate(url, items, paging));
  }

  private getCourse(courseParam: string, version: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const result = version === 'v3' ? { ...course, closedComplete: false } : course;
    return jsonResponse(result);
  }

  private listUsers(url: URL): Response {
    const paging = parsePagingParams(url, this.store.pageLimit);
    if (typeof paging === 'string') return restError(400, paging);

    const userName = getParam(url, 'userName');
    const externalId = getParam(url, 'externalId');
    const studentId = getParam(url, 'studentId');
    const email = getParam(url, 'contact.email');
    const dataSourceId = getParam(url, 'dataSourceId');

    let items: User[] = this.store.users.slice();
    if (userName) items = items.filter((user) => containsText(user.userName, userName));
    if (externalId) items = items.filter((user) => containsText(user.externalId, externalId));
    if (studentId) items = items.filter((user) => containsText(user.studentId, studentId));
    if (email) items = items.filter((user) => containsText(user.contact?.email, email));
    if (dataSourceId) items = items.filter((user) => equalsIgnoreCase(user.dataSourceId, dataSourceId));

    return jsonResponse(paginate(url, items, paging));
  }

  private getUser(userParam: string): Response {
    const user = this.store.findUser(userParam);
    if (!user) return restError(404, 'User not found: ' + userParam);
    return jsonResponse(user);
  }

  private listTerms(url: URL): Response {
    const paging = parsePagingParams(url, this.store.pageLimit);
    if (typeof paging === 'string') return restError(400, paging);

    const externalId = getParam(url, 'externalId');
    const dataSourceId = getParam(url, 'dataSourceId');
    const availability = getParam(url, 'availability.available');

    let items: Term[] = this.store.terms.slice();
    if (externalId) items = items.filter((term) => containsText(term.externalId, externalId));
    if (dataSourceId) items = items.filter((term) => equalsIgnoreCase(term.dataSourceId, dataSourceId));
    if (availability) {
      items = items.filter((term) => equalsIgnoreCase(term.availability?.available, availability));
    }

    return jsonResponse(paginate(url, items, paging));
  }

  private getTerm(termParam: string): Response {
    const term = this.store.findTerm(termParam);
    if (!term) return restError(404, 'Term not found: ' + termParam);
    return jsonResponse(term);
  }

  private listCourseUsers(url: URL, courseParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const paging = parsePagingParams(url, this.store.pageLimit);
    if (typeof paging === 'string') return restError(400, paging);

    const role = getParam(url, 'role');
    const userFilter = getParam(url, 'userId');
    const expand = getParam(url, 'expand');

    let items = this.store.membershipsForCourse(course.id);
    if (role) {
      items = items.filter((membership) => equalsIgnoreCase(membership.courseRoleId, role));
    }
    if (userFilter) {
      const user = this.store.findUser(userFilter);
      const resolvedUserId = user?.id ?? userFilter;
      items = items.filter((membership) => membership.userId === resolvedUserId);
    }

    if (expand && expand.split(',').map((part) => part.trim().toLowerCase()).includes('user')) {
      items = items.map((membership) => {
        const user = this.store.userForId(membership.userId);
        return user ? { ...membership, user } : membership;
      });
    }

    return jsonResponse(paginate(url, items, paging));
  }

  private getCourseUser(url: URL, courseParam: string, userParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);

    let membership = this.store.findMembership(course.id, userParam);
    if (!membership) return restError(404, 'Course membership not found for user: ' + userParam);

    const expand = getParam(url, 'expand');
    if (expand && expand.split(',').map((part) => part.trim().toLowerCase()).includes('user')) {
      const user = this.store.userForId(membership.userId);
      if (user) membership = { ...membership, user };
    }
    return jsonResponse(membership);
  }

  private listGradebookColumns(url: URL, courseParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const paging = parsePagingParams(url, this.store.pageLimit);
    if (typeof paging === 'string') return restError(400, paging);

    const contentId = getParam(url, 'contentId');
    let items: GradeColumn[] = this.store.columnsForCourse(course.id);
    if (contentId) items = items.filter((column) => column.contentId === contentId);

    return jsonResponse(paginate(url, items, paging));
  }

  private getGradebookColumn(courseParam: string, columnParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const column = this.store.findColumn(course.id, columnParam);
    if (!column) return restError(404, 'Grade column not found: ' + columnParam);
    return jsonResponse(column);
  }

  private listAttempts(url: URL, courseParam: string, columnParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const column = this.store.findColumn(course.id, columnParam);
    if (!column) return restError(404, 'Grade column not found: ' + columnParam);
    const paging = parsePagingParams(url, this.store.pageLimit);
    if (typeof paging === 'string') return restError(400, paging);

    let items: Attempt[] = this.store.attemptsForColumn(course.id, column.id);

    const userFilter = getParam(url, 'userId');
    if (userFilter) {
      const user = this.store.findUser(userFilter);
      const resolvedUserId = user?.id ?? userFilter;
      items = items.filter((attempt) => attempt.userId === resolvedUserId);
    }

    const statusesParam = getParam(url, 'attemptStatuses');
    if (statusesParam) {
      const wanted = statusesParam
        .split(',')
        .map((status) => status.trim().toLowerCase())
        .filter((status) => status.length > 0);
      if (wanted.length > 0) {
        items = items.filter((attempt) => wanted.includes((attempt.status ?? '').toLowerCase()));
      }
    }

    return jsonResponse(paginate(url, items, paging));
  }

  private getAttempt(courseParam: string, columnParam: string, attemptParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const column = this.store.findColumn(course.id, columnParam);
    if (!column) return restError(404, 'Grade column not found: ' + columnParam);
    const attempt = this.store.findAttempt(course.id, column.id, attemptParam);
    if (!attempt) return restError(404, 'Attempt not found: ' + attemptParam);
    return jsonResponse(attempt);
  }

  private listColumnGrades(url: URL, courseParam: string, columnParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const column = this.store.findColumn(course.id, columnParam);
    if (!column) return restError(404, 'Grade column not found: ' + columnParam);
    const paging = parsePagingParams(url, this.store.pageLimit);
    if (typeof paging === 'string') return restError(400, paging);

    let items: Grade[] = this.store.gradesForColumn(course.id, column.id);
    const userFilter = getParam(url, 'userId');
    if (userFilter) {
      const user = this.store.findUser(userFilter);
      const resolvedUserId = user?.id ?? userFilter;
      items = items.filter((grade) => grade.userId === resolvedUserId);
    }

    return jsonResponse(paginate(url, items, paging));
  }

  private getColumnGrade(courseParam: string, columnParam: string, userParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const column = this.store.findColumn(course.id, columnParam);
    if (!column) return restError(404, 'Grade column not found: ' + columnParam);
    const grade = this.store.findGrade(course.id, column.id, userParam);
    if (!grade) return restError(404, 'Grade not found for user: ' + userParam);
    return jsonResponse(grade);
  }

  private listGradebookUserGrades(url: URL, courseParam: string, userParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const user = this.store.findUser(userParam);
    if (!user) return restError(404, 'User not found: ' + userParam);
    const paging = parsePagingParams(url, this.store.pageLimit);
    if (typeof paging === 'string') return restError(400, paging);

    const items = this.store.gradesForUser(course.id, user.id);
    return jsonResponse(paginate(url, items, paging));
  }
}
