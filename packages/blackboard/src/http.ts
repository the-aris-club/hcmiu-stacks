/**
 * Minimal in-memory cookie jar.
 *
 * Captured HCMIU Blackboard root responses set two cookies: `s_session_id` and
 * `JSESSIONID` (REA Evidence: ev_e41ca96c83d4869b60a8c88769de0b43af98827d11c18c7bb7f441a671b42f6e).
 * Blackboard also scopes/deletes JSESSIONID on several paths in its client script;
 * path matching here follows RFC 6265-style directory matching.
 */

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

function getSetCookieHeaders(headers: Headers): string[] {
  const headersWithCookies = headers as Headers & {
    getSetCookie?: () => string[];
    raw?: () => Record<string, string[]>;
  };
  let setCookies = headersWithCookies.getSetCookie?.() ?? [];
  if (setCookies.length === 0 && typeof headersWithCookies.raw === 'function') {
    setCookies = headersWithCookies.raw()['set-cookie'] ?? [];
  }
  return setCookies;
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
    const expiresAt =
      options.maxAgeSeconds !== undefined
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
    const setCookies = getSetCookieHeaders(headers);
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
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return '';
    }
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
    return Array.from(this.cookies.values()).map((cookie) => ({ ...cookie }));
  }

  clear(): void {
    this.cookies.clear();
  }
}
