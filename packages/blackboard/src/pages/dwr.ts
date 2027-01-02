/**
 * Safe parser for Blackboard DWR "plaincall" responses.
 *
 * Observed authenticated DWR endpoint:
 *   POST /webapps/portal/dwr_open/call/plaincall/<Service>.<method>.dwr
 * Request body is newline-separated parameters (not URL-encoded):
 *   callCount=1
 *   c0-scriptName=NautilusViewService
 *   c0-methodName=getUnreadCountViewInfo
 *   c0-id=0
 *   c0-param0=string:<course id>
 *   batchId=1
 *   page=/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1
 *   httpSessionId=<portal-scoped JSESSIONID value>
 *   scriptSessionId=<session id + random digits>
 *
 * Responses start with an ignored "throw '...';" prologue followed by
 * //#DWR-INSERT / //#DWR-REPLY comments, variable assignments such as
 * "var s0={};s0.blogTotalUnreadCount=0;s0.items=s4;" and a final
 * dwr.engine._remoteHandleCallback('batch','call',{...}) or
 * dwr.engine._remoteHandleException(...).
 *
 * This module parses that small JavaScript data subset with a recursive-descent
 * reader. It never evaluates script and ignores any HTML/script in the payload.
 */

export type DwrParam = string | number | boolean | null | undefined;

export interface DwrPlainCallRequest {
  scriptName: string;
  methodName: string;
  params: DwrParam[];
  page: string;
  httpSessionId: string;
  scriptSessionId: string;
  batchId?: string | number;
  callId?: string | number;
  callCount?: number;
}

export interface DwrExceptionInfo {
  javaClassName?: string;
  message: string;
  [key: string]: unknown;
}

export interface DwrCallResult<T = unknown> {
  value: T | null;
  exception: DwrExceptionInfo | null;
  batchId: string | null;
  callId: string | null;
  callbackFound: boolean;
  parseError: string | null;
  raw: string;
}

export function encodeDwrParam(value: DwrParam): string {
  if (value === null || value === undefined) return 'null:null';
  if (typeof value === 'string') return 'string:' + value.replace(/\r\n|\r|\n/g, '\\n');
  if (typeof value === 'number') return 'number:' + String(value);
  if (typeof value === 'boolean') return 'boolean:' + (value ? 'true' : 'false');
  return 'null:null';
}

export function buildDwrPlainCallBody(request: DwrPlainCallRequest): string {
  const lines: string[] = [];
  lines.push('callCount=' + String(request.callCount ?? 1));
  lines.push('c0-scriptName=' + request.scriptName);
  lines.push('c0-methodName=' + request.methodName);
  lines.push('c0-id=' + String(request.callId ?? 0));
  request.params.forEach((param, index) => {
    lines.push('c0-param' + String(index) + '=' + encodeDwrParam(param));
  });
  lines.push('batchId=' + String(request.batchId ?? 1));
  lines.push('page=' + request.page);
  lines.push('httpSessionId=' + request.httpSessionId);
  lines.push('scriptSessionId=' + request.scriptSessionId);
  return lines.join('\n');
}

class DataReader {
  private index = 0;

  get position(): number {
    return this.index;
  }

  constructor(
    private readonly source: string,
    private readonly variables: Record<string, unknown>,
  ) {}

  private skipWhitespace(): void {
    while (this.index < this.source.length && /\s/.test(this.source[this.index] ?? '')) {
      this.index += 1;
    }
  }

  private peek(): string {
    return this.source[this.index] ?? '';
  }

  private expect(char: string): void {
    this.skipWhitespace();
    if (this.peek() !== char) {
      throw new Error('Expected "' + char + '" at offset ' + String(this.index));
    }
    this.index += 1;
  }

  parseValue(): unknown {
    this.skipWhitespace();
    const ch = this.peek();
    if (!ch) throw new Error('Unexpected end of DWR expression');
    if (ch === '{') return this.parseObject();
    if (ch === '[') return this.parseArray();
    if (ch === '"' || ch === "'") return this.parseString();
    if (ch === '-' || ch === '+' || (ch >= '0' && ch <= '9')) return this.parseNumber();
    if (ch === '(') {
      this.index += 1;
      const value = this.parseValue();
      this.skipWhitespace();
      if (this.peek() !== ')') throw new Error('Expected ")" at offset ' + String(this.index));
      this.index += 1;
      return value;
    }
    if (/[A-Za-z_$]/.test(ch)) return this.parseIdentifierOrReference();
    throw new Error('Unexpected token "' + ch + '" at offset ' + String(this.index));
  }

  private parseString(): string {
    const quote = this.peek();
    this.index += 1;
    let result = '';
    while (this.index < this.source.length) {
      const ch = this.source[this.index] ?? '';
      this.index += 1;
      if (ch === quote) return result;
      if (ch !== '\\') {
        result += ch;
        continue;
      }
      const escaped = this.source[this.index] ?? '';
      this.index += 1;
      switch (escaped) {
        case 'n':
          result += '\n';
          break;
        case 'r':
          result += '\r';
          break;
        case 't':
          result += '\t';
          break;
        case 'b':
          result += '\b';
          break;
        case 'f':
          result += '\f';
          break;
        case 'v':
          result += '\v';
          break;
        case '0':
          result += '\0';
          break;
        case 'x': {
          const hex = this.source.slice(this.index, this.index + 2);
          this.index += 2;
          result += String.fromCharCode(Number.parseInt(hex, 16));
          break;
        }
        case 'u': {
          const hex = this.source.slice(this.index, this.index + 4);
          this.index += 4;
          result += String.fromCharCode(Number.parseInt(hex, 16));
          break;
        }
        default:
          result += escaped;
      }
    }
    throw new Error('Unterminated DWR string');
  }

  private parseNumber(): number {
    const start = this.index;
    if (this.peek() === '-' || this.peek() === '+') this.index += 1;
    while (/[0-9.eE+\-]/.test(this.peek())) this.index += 1;
    const raw = this.source.slice(start, this.index);
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new Error('Invalid number: ' + raw);
    return value;
  }

  private parseArray(): unknown[] {
    this.expect('[');
    const result: unknown[] = [];
    this.skipWhitespace();
    if (this.peek() === ']') {
      this.index += 1;
      return result;
    }
    while (this.index < this.source.length) {
      result.push(this.parseValue());
      this.skipWhitespace();
      const ch = this.peek();
      if (ch === ',') {
        this.index += 1;
        this.skipWhitespace();
        if (this.peek() === ']') {
          this.index += 1;
          return result;
        }
        continue;
      }
      if (ch === ']') {
        this.index += 1;
        return result;
      }
      throw new Error('Expected "," or "]" in DWR array at offset ' + String(this.index));
    }
    throw new Error('Unterminated DWR array');
  }

  private parseObject(): Record<string, unknown> {
    this.expect('{');
    const result: Record<string, unknown> = {};
    this.skipWhitespace();
    if (this.peek() === '}') {
      this.index += 1;
      return result;
    }
    while (this.index < this.source.length) {
      this.skipWhitespace();
      let key: string;
      if (this.peek() === '"' || this.peek() === "'") {
        key = this.parseString();
      } else {
        const start = this.index;
        while (/[A-Za-z0-9_$]/.test(this.peek())) this.index += 1;
        if (this.index === start) throw new Error('Expected object key at offset ' + String(this.index));
        key = this.source.slice(start, this.index);
      }
      this.expect(':');
      result[key] = this.parseValue();
      this.skipWhitespace();
      const ch = this.peek();
      if (ch === ',') {
        this.index += 1;
        this.skipWhitespace();
        if (this.peek() === '}') {
          this.index += 1;
          return result;
        }
        continue;
      }
      if (ch === '}') {
        this.index += 1;
        return result;
      }
      throw new Error('Expected "," or "}" in DWR object at offset ' + String(this.index));
    }
    throw new Error('Unterminated DWR object');
  }

  private parseIdentifierOrReference(): unknown {
    const start = this.index;
    while (/[A-Za-z0-9_$]/.test(this.peek())) this.index += 1;
    const name = this.source.slice(start, this.index);
    let value: unknown;
    switch (name) {
      case 'true':
        value = true;
        break;
      case 'false':
        value = false;
        break;
      case 'null':
      case 'undefined':
        value = null;
        break;
      case 'NaN':
        value = Number.NaN;
        break;
      default:
        if (Object.prototype.hasOwnProperty.call(this.variables, name)) value = this.variables[name];
        else throw new Error('Unknown DWR identifier: ' + name);
    }
    // Support simple property/element access (s0.foo, s0['foo']).
    while (true) {
      this.skipWhitespace();
      const ch = this.peek();
      if (ch === '.') {
        this.index += 1;
        const propStart = this.index;
        while (/[A-Za-z0-9_$]/.test(this.peek())) this.index += 1;
        const prop = this.source.slice(propStart, this.index);
        value =
          value && typeof value === 'object'
            ? (value as Record<string, unknown>)[prop]
            : undefined;
        continue;
      }
      if (ch === '[') {
        this.index += 1;
        const key = this.parseValue();
        this.skipWhitespace();
        if (this.peek() !== ']') throw new Error('Expected "]" in DWR member access');
        this.index += 1;
        value =
          value && typeof value === 'object'
            ? (value as Record<string, unknown>)[String(key)]
            : undefined;
        continue;
      }
      break;
    }
    return value;
  }
}

function parseExpression(expression: string, variables: Record<string, unknown>): unknown {
  const reader = new DataReader(expression, variables);
  const value = reader.parseValue();
  // Ensure no trailing non-whitespace garbage remains.
  const trailing = expression.slice(reader.position).trim();
  if (trailing) throw new Error('Unexpected trailing DWR content: ' + trailing.slice(0, 40));
  return value;
}

function splitTopLevel(source: string, separator: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let quote: string | null = null;
  let escaped = false;
  let depth = 0;
  for (let index = 0; index < source.length; index += 1) {
    const ch = source[index] ?? '';
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    if (ch === separator && depth === 0) {
      parts.push(source.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(source.slice(start));
  return parts;
}

function findBalancedCall(source: string, marker: string): { args: string; end: number } | null {
  const start = source.indexOf(marker);
  if (start < 0) return null;
  let index = start + marker.length;
  let depth = 1;
  let quote: string | null = null;
  let escaped = false;
  let argStart = index;
  for (; index < source.length; index += 1) {
    const ch = source[index] ?? '';
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) {
        return { args: source.slice(argStart, index), end: index + 1 };
      }
    }
  }
  return null;
}

function splitStatements(source: string): string[] {
  // Remove line comments that are not inside strings by a small scanner, then
  // split on top-level semicolons.
  let cleaned = '';
  let quote: string | null = null;
  let escaped = false;
  for (let index = 0; index < source.length; index += 1) {
    const ch = source[index] ?? '';
    if (quote) {
      cleaned += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cleaned += ch;
      continue;
    }
    if (ch === '/' && source[index + 1] === '/') {
      while (index < source.length && source[index] !== '\n') index += 1;
      cleaned += '\n';
      continue;
    }
    cleaned += ch;
  }
  return splitTopLevel(cleaned, ';').map((statement) => statement.trim()).filter(Boolean);
}

function parseAssignmentStatement(
  statement: string,
  variables: Record<string, unknown>,
): boolean {
  // Find top-level '=' outside brackets/strings.
  let quote: string | null = null;
  let escaped = false;
  let depth = 0;
  let equals = -1;
  for (let index = 0; index < statement.length; index += 1) {
    const ch = statement[index] ?? '';
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === '=' && depth === 0) {
      equals = index;
      break;
    }
  }
  if (equals < 0) return false;

  let target = statement.slice(0, equals).trim();
  const valueExpression = statement.slice(equals + 1).trim();
  if (target.startsWith('var ')) target = target.slice(4).trim();

  const nameMatch = /^([A-Za-z_$][\w$]*)/.exec(target);
  if (!nameMatch) return false;
  const name = nameMatch[1] ?? '';
  let rest = target.slice(name.length).trim();
  const path: Array<string | number> = [];

  while (rest.length > 0) {
    if (rest.startsWith('.')) {
      const match = /^\.([A-Za-z_$][\w$]*)/.exec(rest);
      if (!match) return false;
      path.push(match[1] ?? '');
      rest = rest.slice(match[0].length).trim();
      continue;
    }
    if (rest.startsWith('[')) {
      const close = rest.indexOf(']');
      if (close < 0) return false;
      const keyExpression = rest.slice(1, close).trim();
      const key = parseExpression(keyExpression, variables);
      path.push(typeof key === 'number' ? key : String(key));
      rest = rest.slice(close + 1).trim();
      continue;
    }
    return false;
  }

  const value = parseExpression(valueExpression, variables);
  if (path.length === 0) {
    variables[name] = value;
    return true;
  }

  let container = variables[name];
  if (container === undefined) {
    // DWR sometimes references arrays before a "var" declaration in earlier
    // statements; create a container conservatively.
    container = typeof path[0] === 'number' ? [] : {};
    variables[name] = container;
  }
  if (!container || typeof container !== 'object') return false;
  let current = container as Record<string | number, unknown>;
  for (let index = 0; index < path.length - 1; index += 1) {
    const key = path[index] ?? '';
    const next = current[key];
    if (!next || typeof next !== 'object') {
      const created: Record<string | number, unknown> | unknown[] = typeof path[index + 1] === 'number' ? [] : {};
      current[key] = created;
      current = created as Record<string | number, unknown>;
    } else {
      current = next as Record<string | number, unknown>;
    }
  }
  current[path[path.length - 1] ?? ''] = value;
  return true;
}

export function parseDwrResponse<T = unknown>(text: string): DwrCallResult<T> {
  const raw = text;
  const variables: Record<string, unknown> = {};
  const callbackMarker = 'dwr.engine._remoteHandleCallback(';
  const exceptionMarker = 'dwr.engine._remoteHandleException(';

  const callback = findBalancedCall(text, callbackMarker);
  const exceptionCall = callback ? null : findBalancedCall(text, exceptionMarker);
  const call = callback ?? exceptionCall;

  if (!call) {
    return {
      value: null,
      exception: null,
      batchId: null,
      callId: null,
      callbackFound: false,
      parseError: 'No DWR callback or exception found',
      raw,
    };
  }

  const statementsSource = text.slice(0, Math.max(0, text.indexOf(callback ? callbackMarker : exceptionMarker)));
  try {
    for (const statement of splitStatements(statementsSource)) {
      if (statement.startsWith('throw ') || statement.startsWith('dwr.')) continue;
      parseAssignmentStatement(statement, variables);
    }

    const args = splitTopLevel(call.args, ',').map((part) => part.trim());
    if (callback) {
      const batchId = args[0] ? String(parseExpression(args[0], variables) ?? '') : null;
      const callId = args[1] ? String(parseExpression(args[1], variables) ?? '') : null;
      const value = args[2] ? (parseExpression(args[2], variables) as T) : null;
      return {
        value,
        exception: null,
        batchId,
        callId,
        callbackFound: true,
        parseError: null,
        raw,
      };
    }

    const exceptionValue = args[2] ? parseExpression(args[2], variables) : {};
    const exceptionObject =
      exceptionValue && typeof exceptionValue === 'object'
        ? (exceptionValue as Record<string, unknown>)
        : {};
    const message =
      typeof exceptionObject.message === 'string' ? exceptionObject.message : 'Unknown DWR exception';
    const batchId = args[0] ? String(parseExpression(args[0], variables) ?? '') : null;
    const callId = args[1] ? String(parseExpression(args[1], variables) ?? '') : null;
    const exception: DwrExceptionInfo = {
      ...exceptionObject,
      message,
    };
    return {
      value: null,
      exception,
      batchId,
      callId,
      callbackFound: true,
      parseError: null,
      raw,
    };
  } catch (error) {
    return {
      value: null,
      exception: null,
      batchId: null,
      callId: null,
      callbackFound: true,
      parseError: error instanceof Error ? error.message : String(error),
      raw,
    };
  }
}
