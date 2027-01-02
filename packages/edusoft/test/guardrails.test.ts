import { describe, expect, test } from 'bun:test';
import { detectPostbackError, EdusoftHttpError, redact } from '../src';

describe('guardrails', () => {
  test('redacts secrets on errors but keeps opaque IDs and prose', () => {
    const snippet = '<input name="__VIEWSTATE" id="__VIEWSTATE" value="dDwtMTA7Oz4=" /> ASP.NET_SessionId=abc123; a@b.example course IT001IU full';
    const error = new EdusoftHttpError({ status: 500, method: 'POST', url: 'http://edusoft.test', bodySnippet: snippet });
    expect(error.bodySnippet).not.toContain('dDwtMTA7Oz4=');
    expect(error.bodySnippet).not.toContain('abc123');
    expect(error.bodySnippet).not.toContain('a@b.example');
    expect(error.bodySnippet).toContain('course IT001IU full');
    expect(redact('password=hunter22&x=1')).toBe('password=[redacted]&x=1');
  });

  test('recognises rejected WebForms state', () => {
    expect(detectPostbackError('Invalid postback or callback argument.')).toBe('EVENT_VALIDATION');
    expect(detectPostbackError('Validation of viewstate MAC failed.')).toBe('VIEWSTATE');
    expect(detectPostbackError('<html>ok</html>')).toBeNull();
  });

  test('test processes cannot reach a non-loopback host', async () => {
    await expect(fetch('https://edusoftweb.hcmiu.edu.vn/')).rejects.toThrow('Tests may not reach');
  });
});
