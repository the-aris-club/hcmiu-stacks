/** Fails when a tracked or new file holds a value from .env, a live session cookie or a real email. */
import { existsSync, readFileSync } from 'node:fs';

export interface Finding {
  file: string;
  kind: string;
}

const EMAIL = /[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const ALLOWED_DOMAIN = /(\.invalid|\.test|\.example|example\.(com|org|net)|anthropic\.com)$/i;
const COOKIE = /(ASP\.NET_SessionId|JSESSIONID|s_session_id)=[A-Za-z0-9]{20,}/;

export function scanText(file: string, text: string, secrets: Map<string, string>): Finding[] {
  const findings: Finding[] = [];
  for (const [name, value] of secrets) if (text.includes(value)) findings.push({ file, kind: `.env ${name}` });
  if (COOKIE.test(text)) findings.push({ file, kind: 'session cookie' });
  for (const match of text.matchAll(EMAIL)) {
    if (!ALLOWED_DOMAIN.test(match[1] ?? '')) findings.push({ file, kind: 'email address' });
  }
  return findings;
}

function envSecrets(path: string): Map<string, string> {
  const secrets = new Map<string, string>();
  if (!existsSync(path)) return secrets;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    const value = match?.[2]?.replace(/^["']|["']$/g, '') ?? '';
    if (match && value.length >= 6) secrets.set(match[1]!, value);
  }
  return secrets;
}

if (import.meta.main) {
  const list = Bun.spawnSync(['git', 'ls-files', '--cached', '--others', '--exclude-standard', 'packages', 'docs', 'scripts', '*.md']);
  const secrets = envSecrets('.env');
  const findings = list.stdout
    .toString()
    .split('\n')
    .filter((file) => file && existsSync(file))
    .flatMap((file) => scanText(file, readFileSync(file, 'utf8'), secrets));
  for (const finding of findings) console.error(`${finding.file}: ${finding.kind}`);
  console.log(`${findings.length} finding(s)`);
  process.exit(findings.length ? 1 : 0);
}
