import { expect, test } from 'bun:test';
import { scanText } from './scan-secrets';

test('scanner flags env values and real-looking emails only', () => {
  const secrets = new Map([['KEY', 'not-a-real-secret']]);
  const domain = 'school' + '.edu';
  expect(scanText('f', 'x not-a-real-secret y@' + domain, secrets).map((f) => f.kind)).toEqual(['.env KEY', 'email address']);
  expect(scanText('f', 'demo@example.invalid', secrets)).toEqual([]);
});
