import { redact } from './redact';
import type { RestException } from './types';

export class BlackboardError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class BlackboardHttpError extends BlackboardError {
  readonly status: number;
  readonly method: string;
  readonly url: string;
  readonly bodySnippet: string;

  constructor(input: {
    status: number;
    method: string;
    url: string;
    bodySnippet?: string;
    message?: string;
    cause?: unknown;
  }) {
    super(
      input.message ?? `Blackboard HTTP ${input.status} for ${input.method} ${input.url}`,
      input.cause !== undefined ? { cause: input.cause } : undefined,
    );
    this.status = input.status;
    this.method = input.method;
    this.url = input.url;
    this.bodySnippet = redact(input.bodySnippet ?? '');
  }
}

export type BlackboardLoginErrorCode =
  | 'INVALID_CREDENTIALS'
  | 'UNEXPECTED_PAGE'
  | 'SESSION_EXPIRED'
  | 'UNKNOWN';

export class BlackboardLoginError extends BlackboardError {
  readonly code: BlackboardLoginErrorCode;
  readonly url?: string;

  constructor(code: BlackboardLoginErrorCode, message: string, url?: string) {
    super(message);
    this.code = code;
    this.url = url;
  }
}

/** A request that could change server state was made without allowWrites. */
export class BlackboardWriteBlockedError extends BlackboardError {
  constructor(readonly method: string, readonly url: string) {
    super(`Write blocked: ${method} ${url} requires allowWrites: true`);
  }
}

export class BlackboardSessionError extends BlackboardError {
  readonly url?: string;

  constructor(message = 'Blackboard session is missing or expired', url?: string) {
    super(message);
    this.url = url;
  }
}

export interface BlackboardApiErrorInput {
  status: number;
  method: string;
  url: string;
  body?: unknown;
  rawText?: string;
  headers?: Headers;
  message?: string;
}

/**
 * Typed representation of a Blackboard REST failure.
 *
 * Live observations:
 *   - Missing bearer token -> HTTP 401 {"status":401,"message":"API request is not authenticated."}
 *   - Missing Authorization on /oauth2/token -> HTTP 400
 *     {"status":400,"message":"Missing request header 'Authorization' for method parameter of type String","extraInfo":"..."}
 *
 * The RestException schema in Learn 3900.121.0 declares `status` as a string,
 * while the live error bodies observed use a numeric status. Both are accepted.
 */
export class BlackboardApiError extends BlackboardHttpError {
  readonly body: unknown;
  readonly apiMessage: string;
  readonly apiStatus: number | string | undefined;
  readonly code: string | undefined;
  readonly developerMessage: string | undefined;
  readonly extraInfo: string | undefined;
  readonly rest: RestException | undefined;
  readonly responseHeaders: Headers | undefined;

  constructor(input: BlackboardApiErrorInput) {
    const bodyObject =
      input.body !== null && typeof input.body === 'object' && !Array.isArray(input.body)
        ? (input.body as Record<string, unknown>)
        : undefined;

    const bodyMessage = typeof bodyObject?.message === 'string' ? bodyObject.message : undefined;
    const message =
      input.message ??
      bodyMessage ??
      `Blackboard API HTTP ${input.status} for ${input.method} ${input.url}`;

    const rawText =
      input.rawText ??
      (input.body !== undefined ? JSON.stringify(input.body) : '');

    super({
      status: input.status,
      method: input.method,
      url: input.url,
      message,
      bodySnippet: rawText.slice(0, 2000),
    });

    this.body = input.body;
    this.apiMessage = bodyMessage ?? message;
    const rawStatus = bodyObject?.status;
    this.apiStatus = typeof rawStatus === 'number' || typeof rawStatus === 'string' ? rawStatus : undefined;
    this.code = typeof bodyObject?.code === 'string' ? bodyObject.code : undefined;
    this.developerMessage =
      typeof bodyObject?.developerMessage === 'string' ? bodyObject.developerMessage : undefined;
    this.extraInfo = typeof bodyObject?.extraInfo === 'string' ? bodyObject.extraInfo : undefined;
    this.responseHeaders = input.headers;

    if (bodyMessage !== undefined) {
      this.rest = {
        message: bodyMessage,
        status: this.apiStatus,
        code: this.code,
        developerMessage: this.developerMessage,
        extraInfo: this.extraInfo,
      };
    } else {
      this.rest = undefined;
    }
  }
}
