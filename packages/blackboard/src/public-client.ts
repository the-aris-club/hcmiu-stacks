import { BlackboardError, BlackboardHttpError, BlackboardLoginError, BlackboardSessionError, BlackboardWriteBlockedError } from './errors';
import { isReadGet, isReadPost } from './write-guard';
import { MemoryCookieJar, type CookieJarLike } from './http';
import { parseCatalogPage, parseGuestLoginPage, type CatalogPage, type GuestLoginPage } from './pages/catalog';
import { buildLoginFormBody, parseLoginPage, type LoginPage } from './pages/login';
import type { FetchLike } from './types';

/**
 * Public HCMIU Blackboard Learn web client.
 *
 * Observed behaviors (REA; never re-probed live in tests):
 *   - Root "/" is a custom HCMIU landing page (Blackboard Learn 3900.13.0-rel.31+9040981)
 *     carrying a login form posting to /webapps/login/ (ev_e41ca96c83d4869b60a8c88769de0b43af98827d11c18c7bb7f441a671b42f6e).
 *   - /webapps/login/ renders the standard Learn login page with a fresh
 *     blackboard.platform.security.NonceUtil.nonce each render
 *     (ev_f37c3fb443b6091572b5493d6c0ac6ca8789265581587fcce6f41132d95291e6).
 *   - Failed authentication returns HTTP 200 with #loginErrorMessage and a fresh nonce.
 *     This client performs exactly one login POST per login() call and never retries.
 *   - Unauthenticated GET /webapps/blackboard/execute/viewCatalog?type=Course returns
 *     302 to /webapps/login/?action=guest_login&new_loc=...
 *   - GET /webapps/login/?action=guest_login may return the login page with a maintenance
 *     announcement and no guest session (ev_645414195eb1352d4b03699849b3531db68ffbed1eabb0759b6729b8a528b531).
 *
 * Inferred / not captured live:
 *   - Logout endpoint /webapps/login/?action=logout (standard Learn convention).
 *   - The authenticated catalog page markup and any authenticated-only UI flow.
 */

export const DEFAULT_BLACKBOARD_BASE_URL = 'https://blackboard.hcmiu.edu.vn';

const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 5;
const HTML_ACCEPT = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8';
const DEFAULT_USER_AGENT = '@hocxa/blackboard/0.1 (synthetic tests; no live probing)';

export interface BlackboardClientOptions {
  baseUrl?: string;
  fetch?: FetchLike;
  cookieJar?: CookieJarLike;
  timeoutMs?: number;
  userAgent?: string;
  /** Permits requests that can change server state. Off by default (ADR 0006). */
  allowWrites?: boolean;
}

export interface BlackboardRawPage {
  url: string;
  status: number;
  html: string;
  contentType: string | null;
}

export interface BlackboardParsedPage extends BlackboardRawPage {
  loginPage: LoginPage;
}

export interface BlackboardLoginResult {
  authenticated: true;
  /** Absolute URL of the redirect target (new_loc or the default catalog URL). */
  location: string;
  /** URL of the final page after following the success redirect. */
  url: string;
  status: number;
  html: string;
  loginPage: LoginPage;
}

export interface BlackboardLogoutResult {
  url: string;
  status: number;
  location: string | null;
  html: string;
}

export interface GuestLoginOutcome {
  /** Whether the server appears to have granted a guest session (observed HCMIU result: false). */
  granted: boolean;
  url: string;
  status: number;
  html: string;
  maintenanceNotice: string | null;
  loginPage: LoginPage;
  page: GuestLoginPage;
}

export interface CatalogFetchResult {
  requestedUrl: string;
  url: string;
  status: number;
  html: string;
  catalog: CatalogPage;
  authenticated: boolean;
  redirectLocation: string | null;
  guestLogin: GuestLoginOutcome | null;
}

interface FetchResult extends BlackboardRawPage {
  headers: Headers;
  location: string | null;
  redirectStatus: number | null;
}

interface FollowOptions {
  detectLogin?: boolean;
}

interface RawRequestInit {
  method?: string;
  headers?: HeadersInit;
  body?: BodyInit | null;
  signal?: AbortSignal;
}

function isRedirectStatus(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

export class BlackboardClient {
  readonly baseUrl: string;
  readonly cookieJar: CookieJarLike;
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;
  private readonly userAgent: string;
  readonly allowWrites: boolean;

  constructor(options: BlackboardClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_BLACKBOARD_BASE_URL).replace(/\/+$/, '');
    this.fetchImpl = options.fetch ?? fetch;
    this.cookieJar = options.cookieJar ?? new MemoryCookieJar();
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
    this.allowWrites = options.allowWrites === true;
  }

  /** Fetches the public root landing page ("/") and parses its login form. */
  async fetchLanding(): Promise<BlackboardParsedPage> {
    const result = await this.follow(this.resolveUrl('/'), { method: 'GET', headers: { accept: HTML_ACCEPT } });
    this.ensureHtmlOk(result);
    return { ...this.toRawPage(result), loginPage: parseLoginPage(result.html) };
  }

  /** Fetches GET /webapps/login/ and parses the standard Learn login form. */
  async fetchLoginPage(): Promise<BlackboardParsedPage> {
    const result = await this.follow(this.resolveUrl('/webapps/login/'), {
      method: 'GET',
      headers: { accept: HTML_ACCEPT },
    });
    this.ensureHtmlOk(result);
    return { ...this.toRawPage(result), loginPage: parseLoginPage(result.html) };
  }

  /**
   * Authenticates against the public UI with a single POST to the form action.
   * The nonce and hidden fields come from a fresh GET of /webapps/login/.
   *
   * On failure the server responds HTTP 200 with #loginErrorMessage; this method
   * throws BlackboardLoginError('INVALID_CREDENTIALS', <page message>) and does not
   * retry. On success (302) it stores session cookies, follows the redirect, and
   * returns the resulting page.
   */
  async login(
    username: string,
    password: string,
    options: { newLocation?: string } = {},
  ): Promise<BlackboardLoginResult> {
    const page = await this.fetchLoginPage();
    if (
      !page.loginPage.hasLoginForm ||
      !page.loginPage.nonce ||
      !page.loginPage.usernameField ||
      !page.loginPage.passwordField ||
      !page.loginPage.submitField
    ) {
      throw new BlackboardLoginError(
        'UNEXPECTED_PAGE',
        'Blackboard login page did not contain the expected login form or nonce',
        page.url,
      );
    }

    const body = buildLoginFormBody(page.loginPage, {
      username,
      password,
      newLocation: options.newLocation,
    });
    const actionUrl = this.resolveUrl(page.loginPage.formAction ?? '/webapps/login/', page.url);

    const posted = await this.sendOnce(actionUrl, {
      method: 'POST',
      headers: {
        accept: HTML_ACCEPT,
        'content-type': 'application/x-www-form-urlencoded',
        referer: page.url,
      },
      body: body.toString(),
    });

    if (posted.redirectStatus !== null && posted.location) {
      const final = await this.follow(posted.location, { method: 'GET', headers: { accept: HTML_ACCEPT } });
      return {
        authenticated: true,
        location: posted.location,
        url: final.url,
        status: final.status,
        html: final.html,
        loginPage: parseLoginPage(final.html),
      };
    }

    const parsed = parseLoginPage(posted.html);

    if (parsed.errorMessage) {
      throw new BlackboardLoginError('INVALID_CREDENTIALS', parsed.errorMessage, posted.url);
    }

    if (posted.status === 401 || posted.status === 403) {
      throw new BlackboardLoginError(
        'INVALID_CREDENTIALS',
        'The username or password you typed is incorrect. Please try again. If you still can\'t log in, contact your system administrator.',
        posted.url,
      );
    }

    if (posted.status >= 400) {
      throw new BlackboardHttpError({
        status: posted.status,
        method: 'POST',
        url: posted.url,
        bodySnippet: posted.html.slice(0, 500),
        message: 'Blackboard login failed with HTTP ' + String(posted.status),
      });
    }

    throw new BlackboardLoginError(
      'UNEXPECTED_PAGE',
      'Blackboard login did not return a redirect or #loginErrorMessage',
      posted.url,
    );
  }

  /**
   * Fetches the catalog page with the current cookies.
   *
   * Observed unauthenticated behavior: 302 to
   * /webapps/login/?action=guest_login&new_loc=...; this method follows that
   * guest-login URL and reports kind 'login-required' with the guest outcome
   * (on HCMIU: maintenance announcement, no guest session).
   * The authenticated 200 catalog page is an emulator/synthetic reconstruction.
   */
  async fetchCatalog(type = 'Course'): Promise<CatalogFetchResult> {
    const requestedUrl = this.resolveUrl(
      '/webapps/blackboard/execute/viewCatalog?type=' + encodeURIComponent(type),
    );
    const first = await this.sendOnce(requestedUrl, { method: 'GET', headers: { accept: HTML_ACCEPT } });

    if (first.redirectStatus !== null && first.location) {
      const redirectLocation = first.location;
      if (this.isLoginLocation(redirectLocation)) {
        const guestLogin = await this.fetchGuestLoginOutcome(redirectLocation);
        const catalog = parseCatalogPage(guestLogin.html);
        return {
          requestedUrl,
          url: guestLogin.url,
          status: guestLogin.status,
          html: guestLogin.html,
          catalog,
          authenticated: false,
          redirectLocation,
          guestLogin,
        };
      }

      const final = await this.follow(redirectLocation, { method: 'GET', headers: { accept: HTML_ACCEPT } });
      this.ensureHtmlOk(final);
      const catalog = parseCatalogPage(final.html);
      if (catalog.requiresLogin && this.isLoginLocation(final.url)) {
        const guestLogin = this.buildGuestOutcome(final);
        return {
          requestedUrl,
          url: final.url,
          status: final.status,
          html: final.html,
          catalog,
          authenticated: false,
          redirectLocation: final.url,
          guestLogin,
        };
      }
      return {
        requestedUrl,
        url: final.url,
        status: final.status,
        html: final.html,
        catalog,
        authenticated: !catalog.requiresLogin,
        redirectLocation: null,
        guestLogin: null,
      };
    }

    this.ensureHtmlOk(first);
    const catalog = parseCatalogPage(first.html);
    return {
      requestedUrl,
      url: first.url,
      status: first.status,
      html: first.html,
      catalog,
      authenticated: !catalog.requiresLogin,
      redirectLocation: null,
      guestLogin: null,
    };
  }

  /**
   * Requests GET /webapps/login/?action=guest_login.
   * Observed HCMIU behavior: stays on the login page with the maintenance notice
   * and does not establish a guest session.
   */
  async guestLogin(): Promise<GuestLoginOutcome> {
    return this.fetchGuestLoginOutcome();
  }

  /**
   * Fetches a page in the authenticated browser session.
   * Throws BlackboardSessionError when the server redirects to /webapps/login/ or
   * returns a page containing the login form (session missing/expired).
   */
  async fetchAuthenticated(pathOrUrl: string, init: RawRequestInit = {}): Promise<BlackboardRawPage> {
    const url = this.resolveUrl(pathOrUrl);
    const requestInit: RawRequestInit = {
      method: init.method ?? 'GET',
      headers: { accept: HTML_ACCEPT, ...(init.headers ? undefined : {}) },
      body: init.body,
      signal: init.signal,
    };
    if (init.headers) requestInit.headers = init.headers;

    const final = await this.follow(url, requestInit, { detectLogin: true });
    const loginPage = parseLoginPage(final.html);
    if (loginPage.hasLoginForm) {
      throw new BlackboardSessionError('Blackboard session is missing or expired', final.url);
    }
    this.ensureHttpOk(final);
    return this.toRawPage(final);
  }

  /**
   * Logs out via /webapps/login/?action=logout (inferred standard Learn endpoint;
   * not captured in the local artifacts), follows the redirect, and clears the
   * in-memory cookie jar.
   */
  async logout(): Promise<BlackboardLogoutResult> {
    const url = this.resolveUrl('/webapps/login/?action=logout');
    const first = await this.sendOnce(url, { method: 'GET', headers: { accept: HTML_ACCEPT } });
    const location = first.location;
    let final = first;
    if (first.redirectStatus !== null && first.location) {
      final = await this.follow(first.location, { method: 'GET', headers: { accept: HTML_ACCEPT } });
    }
    this.cookieJar.clear();
    return {
      url: final.url,
      status: final.status,
      location,
      html: final.html,
    };
  }

  /** Resolves a relative or absolute URL against the client base URL (or an explicit base). */
  resolveUrl(pathOrUrl: string, base: string = this.baseUrl + '/'): string {
    try {
      return new URL(pathOrUrl, base).toString();
    } catch {
      throw new BlackboardError('Invalid Blackboard URL: ' + pathOrUrl);
    }
  }

  private isLoginLocation(url: string): boolean {
    try {
      const parsed = new URL(url);
      return parsed.pathname === '/webapps/login' || parsed.pathname.startsWith('/webapps/login/');
    } catch {
      return false;
    }
  }

  private async fetchGuestLoginOutcome(urlOverride?: string): Promise<GuestLoginOutcome> {
    const url = urlOverride
      ? this.resolveUrl(urlOverride)
      : this.resolveUrl('/webapps/login/?action=guest_login');
    const final = await this.follow(url, { method: 'GET', headers: { accept: HTML_ACCEPT } });
    this.ensureHtmlOk(final);
    return this.buildGuestOutcome(final);
  }

  private buildGuestOutcome(result: FetchResult): GuestLoginOutcome {
    const page = parseGuestLoginPage(result.html);
    return {
      granted: page.granted,
      url: result.url,
      status: result.status,
      html: result.html,
      maintenanceNotice: page.maintenanceNotice,
      loginPage: page.loginPage,
      page,
    };
  }

  private toRawPage(result: FetchResult): BlackboardRawPage {
    return {
      url: result.url,
      status: result.status,
      html: result.html,
      contentType: result.contentType,
    };
  }

  private ensureHttpOk(result: FetchResult): void {
    if (result.status >= 400) {
      throw new BlackboardHttpError({
        status: result.status,
        method: 'GET',
        url: result.url,
        bodySnippet: result.html.slice(0, 500),
        message: 'Blackboard HTTP ' + String(result.status) + ' for GET ' + result.url,
      });
    }
  }

  private ensureHtmlOk(result: FetchResult): void {
    this.ensureHttpOk(result);
  }

  private mergeHeaders(init: RawRequestInit): Headers {
    const headers = new Headers(init.headers);
    if (!headers.has('user-agent')) headers.set('user-agent', this.userAgent);
    if (!headers.has('accept')) headers.set('accept', HTML_ACCEPT);
    return headers;
  }

  private buildInit(init: RawRequestInit, headers: Headers): RequestInit {
    const requestInit: RequestInit = {
      method: init.method ?? 'GET',
      headers,
      redirect: 'manual',
    };
    if (init.body !== undefined && init.body !== null) requestInit.body = init.body;
    const signal = init.signal ?? (this.timeoutMs > 0 ? AbortSignal.timeout(this.timeoutMs) : undefined);
    if (signal) requestInit.signal = signal;
    return requestInit;
  }

  /** A GET without redirect following or body decoding, for binary responses. */
  protected async fetchRawResponse(url: string): Promise<Response> {
    const headers = this.mergeHeaders({});
    const cookieHeader = this.cookieJar.getCookieHeader(url);
    if (cookieHeader) headers.set('cookie', cookieHeader);
    const response = await this.fetchImpl(url, this.buildInit({}, headers));
    this.cookieJar.storeFromResponse(response.headers, url);
    return response;
  }

  /** Sends one HTTP request without following redirects, storing any Set-Cookie headers. */
  private async sendOnce(url: string, init: RawRequestInit): Promise<FetchResult> {
    const method = (init.method ?? 'GET').toUpperCase();
    if (!this.allowWrites) {
      const body = init.body instanceof URLSearchParams ? init.body.toString() : typeof init.body === 'string' ? init.body : '';
      const read = method === 'GET' || method === 'HEAD' ? isReadGet(url) : method === 'POST' && isReadPost(url, body);
      if (!read) throw new BlackboardWriteBlockedError(method, url);
    }
    const headers = this.mergeHeaders(init);
    const cookieHeader = this.cookieJar.getCookieHeader(url);
    if (cookieHeader && !headers.has('cookie')) headers.set('cookie', cookieHeader);

    const response = await this.fetchImpl(url, this.buildInit(init, headers));
    this.cookieJar.storeFromResponse(response.headers, url);

    const html = await response.text();
    const status = response.status;
    const rawLocation = response.headers.get('location');
    let location: string | null = null;
    if (isRedirectStatus(status) && rawLocation) {
      try {
        location = new URL(rawLocation, url).toString();
      } catch {
        location = null;
      }
    }

    return {
      url,
      status,
      html,
      contentType: response.headers.get('content-type'),
      headers: response.headers,
      location,
      redirectStatus: location && isRedirectStatus(status) ? status : null,
    };
  }

  private async follow(url: string, init: RawRequestInit, options: FollowOptions = {}): Promise<FetchResult> {
    let currentUrl = url;
    let currentInit: RawRequestInit = { ...init };

    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
      const result = await this.sendOnce(currentUrl, currentInit);
      if (result.redirectStatus !== null && result.location) {
        if (options.detectLogin && this.isLoginLocation(result.location)) {
          throw new BlackboardSessionError('Blackboard session is missing or expired', result.location);
        }
        currentUrl = result.location;
        const keepBody = result.redirectStatus === 307 || result.redirectStatus === 308;
        currentInit = {
          ...currentInit,
          method: keepBody ? currentInit.method : 'GET',
          body: keepBody ? currentInit.body : undefined,
        };
        continue;
      }
      return result;
    }

    throw new BlackboardError('Too many redirects while fetching ' + url);
  }
}
