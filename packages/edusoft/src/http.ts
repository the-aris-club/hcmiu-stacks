import { EdusoftError, EdusoftHttpError, EdusoftWriteBlockedError } from './errors';
import { isReadPost } from './write-guard';

export interface Cookie {
  name: string;
  value: string;
  domain?: string;
  hostOnly: boolean;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  expiresAt?: number;
  sameSite?: string;
}

export interface CookieSetOptions {
  domain?: string;
  hostOnly?: boolean;
  path?: string;
  secure?: boolean;
  httpOnly?: boolean;
  maxAgeSeconds?: number;
  expires?: Date | string;
  sameSite?: string;
}

export interface CookieJarLike {
  setCookie(name: string, value: string, options?: CookieSetOptions): void;
  storeFromResponse(headers: Headers, requestUrl?: string): void;
  getCookieHeader(url: string): string;
  snapshot(): readonly Cookie[];
  clear(): void;
}

function defaultCookiePath(pathname: string): string {
  if (!pathname || !pathname.startsWith('/')) return '/';
  const lastSlash = pathname.lastIndexOf('/');
  if (lastSlash <= 0) return '/';
  return pathname.slice(0, lastSlash);
}

function normalizeDomain(domain: string): string {
  return domain.trim().replace(/^\./, '').toLowerCase();
}

function hostMatches(hostname: string, cookie: Cookie): boolean {
  const host = hostname.toLowerCase();
  if (!cookie.domain) return true;
  if (host === cookie.domain) return true;
  return !cookie.hostOnly && host.endsWith(`.${cookie.domain}`);
}

function pathMatches(requestPath: string, cookiePath: string): boolean {
  if (requestPath === cookiePath) return true;
  if (!requestPath.startsWith(cookiePath)) return false;
  return cookiePath.endsWith('/') || requestPath.charAt(cookiePath.length) === '/';
}

function encodeCookieValue(value: string): string {
  return value.replace(/[\r\n;]/g, '');
}

export class MemoryCookieJar implements CookieJarLike {
  private cookies = new Map<string, Cookie>();
  private readonly now: () => number;

  constructor(options: { now?: () => number } = {}) {
    this.now = options.now ?? (() => Date.now());
  }

  private key(cookie: Pick<Cookie, 'name' | 'domain' | 'path'>): string {
    return `${cookie.name}|${cookie.domain ?? ''}|${cookie.path}`;
  }

  setCookie(name: string, value: string, options: CookieSetOptions = {}): void {
    const expiresAt = options.maxAgeSeconds !== undefined
      ? this.now() + options.maxAgeSeconds * 1000
      : options.expires instanceof Date
        ? options.expires.getTime()
        : typeof options.expires === 'string'
          ? Date.parse(options.expires)
          : undefined;

    const cookie: Cookie = {
      name,
      value,
      domain: options.domain ? normalizeDomain(options.domain) : undefined,
      hostOnly: options.hostOnly ?? !options.domain,
      path: options.path && options.path.startsWith('/') ? options.path : '/',
      secure: options.secure ?? false,
      httpOnly: options.httpOnly ?? false,
      expiresAt: Number.isFinite(expiresAt) ? expiresAt : undefined,
      sameSite: options.sameSite,
    };

    const key = this.key(cookie);
    if (cookie.expiresAt !== undefined && cookie.expiresAt <= this.now()) {
      this.cookies.delete(key);
      return;
    }
    this.cookies.set(key, cookie);
  }

  storeFromResponse(headers: Headers, requestUrl?: string): void {
    const headersWithCookies = headers as Headers & {
      getSetCookie?: () => string[];
      raw?: () => Record<string, string[]>;
    };
    let setCookies = headersWithCookies.getSetCookie?.() ?? [];
    if (setCookies.length === 0 && typeof headersWithCookies.raw === 'function') {
      setCookies = headersWithCookies.raw()['set-cookie'] ?? [];
    }
    const parsedUrl = requestUrl ? new URL(requestUrl) : null;

    for (const header of setCookies) {
      const parts = header.split(';').map((part) => part.trim()).filter(Boolean);
      const first = parts.shift();
      if (!first) continue;
      const equals = first.indexOf('=');
      if (equals <= 0) continue;
      const name = first.slice(0, equals).trim();
      const value = first.slice(equals + 1).trim();
      const options: CookieSetOptions = {
        path: parsedUrl ? defaultCookiePath(parsedUrl.pathname) : '/',
        hostOnly: true,
      };
      let domainAttribute: string | undefined;
      let hasMaxAge = false;

      for (const part of parts) {
        const attrEquals = part.indexOf('=');
        const attrName = (attrEquals === -1 ? part : part.slice(0, attrEquals)).trim().toLowerCase();
        const attrValue = attrEquals === -1 ? '' : part.slice(attrEquals + 1).trim();
        if (attrName === 'path') options.path = attrValue || '/';
        else if (attrName === 'domain') {
          domainAttribute = attrValue;
          options.domain = attrValue;
          options.hostOnly = false;
        } else if (attrName === 'secure') options.secure = true;
        else if (attrName === 'httponly') options.httpOnly = true;
        else if (attrName === 'max-age') {
          const seconds = Number.parseInt(attrValue, 10);
          if (Number.isFinite(seconds)) {
            options.maxAgeSeconds = seconds;
            hasMaxAge = true;
          }
        } else if (attrName === 'expires') {
          if (!hasMaxAge) options.expires = attrValue;
        } else if (attrName === 'samesite') options.sameSite = attrValue;
      }

      if (parsedUrl) {
        if (domainAttribute && !parsedUrl.hostname.toLowerCase().endsWith(normalizeDomain(domainAttribute))) {
          continue;
        }
        options.domain ??= parsedUrl.hostname;
        options.hostOnly = options.hostOnly ?? true;
      } else if (!options.domain) {
        options.hostOnly = true;
      }

      this.setCookie(name, value, options);
    }
  }

  getCookieHeader(url: string): string {
    const parsed = new URL(url);
    const now = this.now();
    const matches: Cookie[] = [];
    for (const cookie of this.cookies.values()) {
      if (cookie.expiresAt !== undefined && cookie.expiresAt <= now) {
        this.cookies.delete(this.key(cookie));
        continue;
      }
      if (cookie.secure && parsed.protocol !== 'https:') continue;
      if (!hostMatches(parsed.hostname, cookie)) continue;
      if (!pathMatches(parsed.pathname || '/', cookie.path)) continue;
      matches.push(cookie);
    }
    matches.sort((a, b) => b.path.length - a.path.length);
    return matches.map((cookie) => `${cookie.name}=${encodeCookieValue(cookie.value)}`).join('; ');
  }

  snapshot(): readonly Cookie[] {
    return [...this.cookies.values()].map((cookie) => ({ ...cookie }));
  }

  clear(): void {
    this.cookies.clear();
  }
}

export interface HttpRequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  redirect?: 'follow' | 'manual';
  timeoutMs?: number;
}

export interface HttpResponse {
  status: number;
  statusText: string;
  headers: Headers;
  url: string;
  body: string;
  redirectChain: string[];
}

export interface HttpClientOptions {
  baseUrl?: string;
  fetch?: typeof fetch;
  cookieJar?: CookieJarLike;
  timeoutMs?: number;
  userAgent?: string;
  /** Permits requests that can change server state. Off by default (ADR 0006). */
  allowWrites?: boolean;
}

const DEFAULT_USER_AGENT = '@hcmiu/edusoft/0.1 (+clean-room protocol client)';

export class HttpSession {
  readonly baseUrl: string;
  readonly cookieJar: CookieJarLike;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly userAgent: string;
  readonly allowWrites: boolean;

  constructor(options: HttpClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? 'https://edusoftweb.hcmiu.edu.vn').replace(/\/$/, '');
    this.cookieJar = options.cookieJar ?? new MemoryCookieJar();
    this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
    this.allowWrites = options.allowWrites === true;
  }

  resolve(pathOrUrl: string): string {
    return new URL(pathOrUrl, `${this.baseUrl}/`).toString();
  }

  async request(pathOrUrl: string, options: HttpRequestOptions = {}): Promise<HttpResponse> {
    const redirectMode = options.redirect ?? 'follow';
    let url = this.resolve(pathOrUrl);
    let method = (options.method ?? 'GET').toUpperCase();
    let body = options.body;
    let headers: Record<string, string> = { ...(options.headers ?? {}) };
    const redirectChain: string[] = [url];
    const maxRedirects = 10;

    if (!this.allowWrites && method !== 'GET' && method !== 'HEAD') {
      if (method !== 'POST' || !isReadPost(url, headers, body ?? '')) throw new EdusoftWriteBlockedError(method, url);
    }

    for (let redirects = 0; ; redirects += 1) {
      const requestHeaders: Record<string, string> = {
        'user-agent': this.userAgent,
        ...headers,
      };
      const cookieHeader = this.cookieJar.getCookieHeader(url);
      if (cookieHeader && !Object.keys(requestHeaders).some((key) => key.toLowerCase() === 'cookie')) {
        requestHeaders.cookie = cookieHeader;
      }

      const timeoutMs = options.timeoutMs ?? this.timeoutMs;
      let response: Response;
      try {
        response = await this.fetchImpl(url, {
          method,
          headers: requestHeaders,
          body: method === 'GET' || method === 'HEAD' ? undefined : body,
          redirect: 'manual',
          signal: timeoutMs > 0 ? AbortSignal.timeout(timeoutMs) : undefined,
        });
      } catch (cause) {
        throw new EdusoftError(`Network error for ${method} ${url}`, { cause });
      }

      this.cookieJar.storeFromResponse(response.headers, url);

      const location = response.headers.get('location');
      const isRedirect = response.status >= 300 && response.status < 400 && location;
      if (redirectMode === 'follow' && isRedirect) {
        if (redirects >= maxRedirects) {
          throw new EdusoftHttpError({ status: response.status, method, url, message: `Too many redirects for ${url}` });
        }
        const nextUrl = new URL(location, url).toString();
        if (response.status === 301 || response.status === 302 || response.status === 303) {
          method = 'GET';
          body = undefined;
          headers = Object.fromEntries(
            Object.entries(headers).filter(([key]) => !['content-type', 'content-length'].includes(key.toLowerCase())),
          );
        }
        url = nextUrl;
        redirectChain.push(url);
        continue;
      }

      const text = await response.text();
      return {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
        url,
        body: text,
        redirectChain,
      };
    }
  }

  async get(pathOrUrl: string, options: Omit<HttpRequestOptions, 'method'> = {}): Promise<HttpResponse> {
    return this.request(pathOrUrl, { ...options, method: 'GET' });
  }

  async post(pathOrUrl: string, body: string, options: Omit<HttpRequestOptions, 'method' | 'body'> = {}): Promise<HttpResponse> {
    return this.request(pathOrUrl, { ...options, method: 'POST', body });
  }

  async postForm(
    pathOrUrl: string,
    form: URLSearchParams | Record<string, string>,
    options: Omit<HttpRequestOptions, 'method' | 'body'> = {},
  ): Promise<HttpResponse> {
    const params = form instanceof URLSearchParams ? form : new URLSearchParams(form);
    const headers = { 'content-type': 'application/x-www-form-urlencoded', ...(options.headers ?? {}) };
    return this.request(pathOrUrl, { ...options, method: 'POST', body: params.toString(), headers });
  }
}
