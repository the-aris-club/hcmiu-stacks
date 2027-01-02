import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import {
  BlackboardEmulator,
  BlackboardRestClient,
  BlackboardWriteBlockedError,
  LEARN_OPERATIONS,
  type LearnOperation,
} from '../src';

const emulator = new BlackboardEmulator();
let running: ReturnType<BlackboardEmulator['start']>;
let api: BlackboardRestClient;

beforeAll(() => {
  running = emulator.start({ port: 0 });
  api = new BlackboardRestClient({ baseUrl: running.url, key: 'demo-key', secret: 'demo-secret', allowWrites: true });
});
afterAll(() => running.close());

const params = (operation: string) =>
  Object.fromEntries([...operation.matchAll(/\{(\w+)\}/g)].map((match) => [match[1]!, 'synthetic']));

describe('published Learn operations', () => {
  test('every operation has an emulator route', async () => {
    const missing: string[] = [];
    for (const operation of Object.keys(LEARN_OPERATIONS) as LearnOperation[]) {
      if (operation.includes('/oauth2/')) continue;
      try {
        await api.call(operation, { params: params(operation), ...(operation.startsWith('GET') ? {} : { body: {} }) });
      } catch (error) {
        const status = (error as { status?: number }).status;
        // A 404 for a made-up ID means the route exists; anything else is a gap.
        const itemMiss = status === 404 && operation.includes('{');
        const binary = operation.endsWith('/download');
        if (!itemMiss && !binary && status !== 400) missing.push(operation + ' -> ' + String(status ?? error));
      }
    }
    expect(missing).toEqual([]);
  });

  test('an instructor-style create, update, read and delete round-trips', async () => {
    const courseId = '_course_spec';
    const base = '/learn/api/public/v1/courses/{courseId}/announcements' as const;
    const created = await api.call<{ id: string }>(`POST ${base}`, { params: { courseId }, body: { title: 'demo' } });
    const item = { courseId, announcementId: created.id };
    await api.call(`PATCH ${base}/{announcementId}`, { params: item, body: { title: 'edited' } });
    expect(await api.call<{ title: string }>(`GET ${base}/{announcementId}`, { params: item })).toMatchObject({ title: 'edited' });
    await api.call(`DELETE ${base}/{announcementId}`, { params: item });
    await expect(api.call(`GET ${base}/{announcementId}`, { params: item })).rejects.toMatchObject({ status: 404 });
  });

  test('writes stay locked and path traversal is refused', async () => {
    const locked = new BlackboardRestClient({ baseUrl: running.url, key: 'demo-key', secret: 'demo-secret' });
    await expect(locked.call('DELETE /learn/api/public/v1/users/{userId}', { params: { userId: 'x' } })).rejects.toThrow(BlackboardWriteBlockedError);
    await expect(api.call('GET /learn/api/public/v1/users/{userId}', { params: { userId: '..' } })).rejects.toThrow('invalid path parameter');
  });
});
