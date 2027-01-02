import { describe, expect, test } from 'bun:test';
import { BlackboardRestClient, BlackboardStudentClient, BlackboardWriteBlockedError, isReadPost } from '../src';

const HOST = 'http://blackboard.test';

describe('blackboard write lock', () => {
  test('blocks non-GET REST requests before fetching a token', async () => {
    let sent = 0;
    const fakeFetch = async () => { sent += 1; return new Response('{}'); };
    const rest = new BlackboardRestClient({ baseUrl: HOST, key: 'demo-key', secret: 'demo-secret', fetch: fakeFetch });
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      await expect(rest.request(method, '/learn/api/public/v1/announcements')).rejects.toThrow(BlackboardWriteBlockedError);
    }
    expect(sent).toBe(0);
  });

  test('blocks unknown web posts', async () => {
    const client = new BlackboardStudentClient({ baseUrl: HOST, fetch: async () => new Response('') });
    await expect(
      client.fetchAuthenticated('/webapps/assignment/uploadAssignment?action=submit', { method: 'POST', body: 'a=1' }),
    ).rejects.toThrow(BlackboardWriteBlockedError);
  });

  test('allows only the known read posts', () => {
    const dwr = HOST + '/webapps/portal/dwr_open/call/plaincall/NautilusViewService.';
    expect(isReadPost(HOST + '/webapps/login/', '')).toBe(true);
    expect(isReadPost(HOST + '/webapps/blackboard/execute/viewCatalog', 'command=NewSearch')).toBe(true);
    expect(isReadPost(dwr + 'getViewInfo.dwr', '')).toBe(true);
    expect(isReadPost(dwr + 'markRead.dwr', '')).toBe(false);
    expect(isReadPost(HOST + '/webapps/portal/execute/tabs/tabAction', 'action=removeModule')).toBe(false);
  });
});
