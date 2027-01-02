import { redact } from './redact';
import { AjaxProRemoteError, EdusoftError, EdusoftHttpError, type AjaxProErrorInfo } from './errors';
import type { HttpSession } from './http';

export interface AjaxProDateTime {
  __type: 'System.DateTime';
  Year: number;
  Month: number;
  Day: number;
  Hour: number;
  Minute: number;
  Second: number;
  Millisecond: number;
}

const ESCAPES: Record<string, string> = {
  '\b': '\\b',
  '\t': '\\t',
  '\n': '\\n',
  '\f': '\\f',
  '\r': '\\r',
  '"': '\\"',
  '\\': '\\\\',
};

function encodeString(value: string): string {
  const escaped = value.replace(/[\x00-\x1f\\"]/g, (character) => {
    const mapped = ESCAPES[character];
    if (mapped) return mapped;
    const code = character.charCodeAt(0);
    return `\\u00${Math.floor(code / 16).toString(16)}${(code % 16).toString(16)}`;
  });
  return `"${escaped}"`;
}

export function toAjaxProDateTime(date: Date, options: { noUtcTime?: boolean } = {}): AjaxProDateTime {
  const noUtcTime = options.noUtcTime ?? false;
  return {
    __type: 'System.DateTime',
    Year: noUtcTime ? date.getFullYear() : date.getUTCFullYear(),
    Month: (noUtcTime ? date.getMonth() : date.getUTCMonth()) + 1,
    Day: noUtcTime ? date.getDate() : date.getUTCDate(),
    Hour: noUtcTime ? date.getHours() : date.getUTCHours(),
    Minute: noUtcTime ? date.getMinutes() : date.getUTCMinutes(),
    Second: noUtcTime ? date.getSeconds() : date.getUTCSeconds(),
    Millisecond: noUtcTime ? date.getMilliseconds() : date.getUTCMilliseconds(),
  };
}

export interface AjaxProSerializeOptions {
  noUtcTime?: boolean;
}

function serializeValue(value: unknown, options: AjaxProSerializeOptions): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') return Number.isFinite(value) ? value.toString() : 'null';
  if (typeof value === 'boolean') return value.toString();
  if (typeof value === 'string') return encodeString(value);
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'function' || typeof value === 'symbol') return 'null';
  if (value instanceof Date) return serializeValue(toAjaxProDateTime(value, options), options);
  if (Array.isArray(value)) {
    return `[${value.map((item) => serializeValue(item, options)).join(',')}]`;
  }

  const record = value as Record<string, unknown>;
  if (typeof (record as { toJSON?: unknown }).toJSON === 'function') {
    return serializeValue((record as { toJSON: () => unknown }).toJSON(), options);
  }

  const entries: string[] = [];
  for (const [key, item] of Object.entries(record)) {
    if (typeof item === 'function' || typeof item === 'undefined' || typeof item === 'symbol') continue;
    entries.push(`${encodeString(key)}:${serializeValue(item, options)}`);
  }
  return `{${entries.join(',')}}`;
}

/** Mirrors AjaxPro.toJSON from /ajaxpro/core.ashx (AjaxPro 7.7.31.1). */
export function serializeAjaxPro(value: unknown, options: AjaxProSerializeOptions = {}): string {
  return serializeValue(value, options);
}

export interface AjaxProEnvelope<T = unknown> {
  value: T | null;
  error: AjaxProErrorInfo | null;
  raw: string;
  json: unknown;
}

export function parseAjaxProResponse<T = unknown>(body: string): AjaxProEnvelope<T> {
  const raw = body;
  const trimmed = body.trim();
  if (!trimmed) {
    return { value: null, error: null, raw, json: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (cause) {
    throw new EdusoftError(`Invalid AjaxPro JSON response: ${redact(trimmed).slice(0, 120)}`, { cause });
  }

  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const record = parsed as Record<string, unknown>;
    const error = record.error;
    if (error && typeof error === 'object') {
      return { value: null, error: error as AjaxProErrorInfo, raw, json: parsed };
    }
    if ('value' in record) {
      return { value: (record.value ?? null) as T | null, error: null, raw, json: parsed };
    }
  }

  return { value: null, error: null, raw, json: parsed };
}

export const PROXY_URLS = {
  DefaultMaster: '/ajaxpro/EduSoft.Web.DefaultMaster,EduSoft.Web.ashx',
  DangNhap: '/ajaxpro/EduSoft.Web.UC.DangNhap,EduSoft.Web.ashx',
  DangKyMonHoc: '/ajaxpro/EduSoft.Web.UC.DangKyMonHoc,EduSoft.Web.ashx',
  Footer: '/ajaxpro/EduSoft.Web.UC.Footer,EduSoft.Web.ashx',
  GioiThieu: '/ajaxpro/EduSoft.Web.UC.GioiThieu,EduSoft.Web.ashx',
  Logout: '/ajaxpro/EduSoft.Web.UC.Logout,EduSoft.Web.ashx',
  ThoiKhoaBieu: '/ajaxpro/EduSoft.Web.UC.ThoiKhoaBieu,EduSoft.Web.ashx',
} as const;

export type EdusoftProxyName = keyof typeof PROXY_URLS;

export const PROXY_METHODS = {
  DefaultMaster: ['CheckGoogle'],
  DangNhap: ['CheckGoogle', 'CheckLogin365'],
  DangKyMonHoc: [
    'ThayDoiLoaiDK',
    'DangKySelectedChange',
    'LuuVaoKetQuaDangKy',
    'XoaKQDKTheoMaDK',
    'KiemTraTrungNhom',
    'LuuDanhSachDangKy',
    'LuuDanhSachDangKy_HopLe',
    'LuuNguyenVong',
    'LocTheoMonHoc',
    'LoadChuongTrinhDaoTaoHeNganh',
    'LoadChuongTrinhDaoTaoKhoiLop',
    'LoadDanhSachKhoaLop',
    'LocTheoMaKhoa',
    'LocTheoCTDTHeNganh',
    'LocTheoCTDTKhoiLop',
    'LocTheoMHTuChon',
    'ShowDSDaDangKy',
    'LoadNhomTo',
  ],
  Footer: [],
  GioiThieu: ['GetHitCounter'],
  Logout: ['ChangeLanguage', 'ChangeFont'],
  ThoiKhoaBieu: ['LoadDatatablePrint'],
} as const satisfies Record<EdusoftProxyName, readonly string[]>;

export interface AjaxProClientOptions {
  token?: string;
  timeoutMs?: number;
}

export class AjaxProClient {
  private readonly http: HttpSession;
  private tokenValue: string;
  private readonly timeoutMs?: number;

  constructor(http: HttpSession, options: AjaxProClientOptions = {}) {
    this.http = http;
    this.tokenValue = options.token ?? '';
    this.timeoutMs = options.timeoutMs;
  }

  get token(): string {
    return this.tokenValue;
  }

  set token(value: string) {
    this.tokenValue = value;
  }

  async invoke<T = unknown>(
    url: string,
    method: string,
    args: Record<string, unknown> = {},
    options: { timeoutMs?: number } = {},
  ): Promise<T> {
    const headers: Record<string, string> = {
      'content-type': 'text/plain; charset=utf-8',
      'x-ajaxpro-method': method,
      accept: '*/*',
    };
    if (this.tokenValue) headers['x-ajaxpro-token'] = this.tokenValue;

    const response = await this.http.post(url, serializeAjaxPro(args), {
      headers,
      timeoutMs: options.timeoutMs ?? this.timeoutMs,
    });
    if (response.status < 200 || response.status >= 300) {
      throw new EdusoftHttpError({
        status: response.status,
        method: 'POST',
        url: response.url,
        bodySnippet: response.body.slice(0, 300),
      });
    }

    const envelope = parseAjaxProResponse<T>(response.body);
    if (envelope.error) {
      throw new AjaxProRemoteError(envelope.error, method, response.url);
    }
    return envelope.value as T;
  }

  async call<T = unknown>(proxy: EdusoftProxyName, method: string, args: Record<string, unknown> = {}): Promise<T> {
    const allowed = PROXY_METHODS[proxy] as readonly string[];
    if (!allowed.includes(method)) {
      throw new EdusoftError(`Unknown AjaxPro method ${proxy}.${method}`);
    }
    return this.invoke<T>(PROXY_URLS[proxy], method, args);
  }
}
