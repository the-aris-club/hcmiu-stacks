/** Strips secrets and personal data from text kept on errors. Opaque IDs and prose survive. */
const RULES: Array<[RegExp, string]> = [
  // WebForms state and anti-forgery values in markup
  [/((?:id|name)="(?:__VIEWSTATE[A-Z]*|__EVENTVALIDATION|[^"]*NonceUtil\.nonce[^"]*)"[^>]*?value=")[^"]*/gi, '$1[redacted]'],
  // password inputs
  [/(type="password"[^>]*?value=")[^"]+/gi, '$1[redacted]'],
  // form or query encoded secrets
  [/\b((?:__VIEWSTATE[A-Z]*|__EVENTVALIDATION|password|passwd|txtMatKhau|access_token|client_secret|httpSessionId|scriptSessionId)=)[^&\s"'<]+/gi, '$1[redacted]'],
  [/("(?:access_token|refresh_token|password|client_secret)"\s*:\s*")[^"]*/gi, '$1[redacted]'],
  // session cookies and authorization headers
  [/\b((?:ASP\.NET_SessionId|JSESSIONID|s_session_id)=)[^;\s"'<]+/gi, '$1[redacted]'],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9+/._~-]{8,}=*/g, '$1 [redacted]'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted-email]'],
];

export function redact(text: string): string {
  return RULES.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), text);
}
