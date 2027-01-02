import { redact } from './redact';
export class EdusoftError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class EdusoftHttpError extends EdusoftError {
  readonly status: number;
  readonly method: string;
  readonly url: string;
  readonly bodySnippet: string;

  constructor(input: { status: number; method: string; url: string; bodySnippet?: string; message?: string }) {
    super(input.message ?? `Edusoft HTTP ${input.status} for ${input.method} ${input.url}`);
    this.status = input.status;
    this.method = input.method;
    this.url = input.url;
    this.bodySnippet = redact(input.bodySnippet ?? '');
  }
}

/** A request that could change server state was made without allowWrites. */
export class EdusoftWriteBlockedError extends EdusoftError {
  constructor(readonly method: string, readonly url: string) {
    super(`Write blocked: ${method} ${url} requires allowWrites: true`);
  }
}

export type EdusoftPostbackErrorCode = 'VIEWSTATE' | 'EVENT_VALIDATION';

/** The server rejected the WebForms state sent with a postback. Re-fetch the page before retrying. */
export class EdusoftPostbackError extends EdusoftError {
  constructor(readonly code: EdusoftPostbackErrorCode, readonly url: string) {
    super(`Edusoft rejected the postback (${code}): ${url}`);
  }
}

export class EdusoftSessionError extends EdusoftError {
  readonly url?: string;
  constructor(message = 'Edusoft session is missing or expired', url?: string) {
    super(url ? `${message}: ${url}` : message);
    this.url = url;
  }
}

export type EdusoftLoginErrorCode = 'INVALID_CREDENTIALS' | 'SERVER_OVERLOAD' | 'SESSION_REUSE' | 'UNKNOWN';

export class EdusoftLoginError extends EdusoftError {
  readonly code: EdusoftLoginErrorCode;
  readonly url?: string;
  constructor(code: EdusoftLoginErrorCode, message: string, url?: string) {
    super(message);
    this.code = code;
    this.url = url;
  }
}

export interface AjaxProErrorInfo {
  Message?: string;
  Type?: string;
  Stack?: string;
  TargetSite?: string;
  Source?: string;
  Status?: number;
  [key: string]: unknown;
}

export class AjaxProRemoteError extends EdusoftError {
  readonly remote: AjaxProErrorInfo;
  readonly method: string;
  readonly url?: string;

  constructor(remote: AjaxProErrorInfo, method: string, url?: string) {
    super(remote.Message ?? `AjaxPro remote error in ${method}`);
    this.remote = remote;
    this.method = method;
    this.url = url;
  }
}
