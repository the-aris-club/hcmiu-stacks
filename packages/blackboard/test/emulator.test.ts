import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import {
  BlackboardEmulator,
  EMULATOR_LOGIN_SESSION_EXPIRED_MESSAGE,
  OAUTH_MISSING_AUTHORIZATION_MESSAGE,
  type RunningBlackboardEmulator,
} from '../src/emulator/server';
import { BLACKBOARD_INVALID_LOGIN_MESSAGE, parseLoginPage } from '../src/pages/login';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NONCE_FIELD = 'blackboard.platform.security.NonceUtil.nonce';

let emulator: BlackboardEmulator;
let running: RunningBlackboardEmulator;

beforeAll(() => {
  emulator = new BlackboardEmulator({ pageLimit: 2 });
  running = emulator.start({ port: 0 });
});

afterAll(() => {
  emulator.close();
});

function getSetCookies(headers: Headers): string[] {
  const withGetSetCookie = headers as Headers & { getSetCookie?: () => string[] };
  return withGetSetCookie.getSetCookie?.() ?? [];
}

function cookieHeaderFrom(setCookies: string[]): string {
  return setCookies
    .map((cookie) => cookie.split(';')[0] ?? '')
    .filter((part) => part.length > 0)
    .join('; ');
}

async function startSession(): Promise<{ cookies: string; nonce: string; setCookies: string[] }> {
  const response = await fetch(running.url + '/');
  const setCookies = getSetCookies(response.headers);
  const page = parseLoginPage(await response.text());
  return { cookies: cookieHeaderFrom(setCookies), nonce: page.nonce ?? '', setCookies };
}

interface PostLoginInput {
  cookies: string;
  nonce: string;
  userName?: string;
  password?: string;
  newLoc?: string;
  action?: string;
}

async function postLogin(input: PostLoginInput): Promise<Response> {
  const body = new URLSearchParams();
  body.set('user_id', input.userName ?? 'student.demo');
  body.set('password', input.password ?? 'demo-pass-1234');
  body.set('login', 'Login');
  body.set('action', input.action ?? 'login');
  body.set('new_loc', input.newLoc ?? '');
  body.set(NONCE_FIELD, input.nonce);
  return fetch(running.url + '/webapps/login/', {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      cookie: input.cookies,
    },
    body: body.toString(),
  });
}

describe('BlackboardEmulator public pages', () => {
  test('GET / serves the HCMIU landing page with session cookies and a fresh nonce', async () => {
    const sessionsBefore = emulator.store.sessionCount();
    const response = await fetch(running.url + '/');

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');

    const setCookies = getSetCookies(response.headers);
    expect(setCookies.some((cookie) => cookie.startsWith('s_session_id='))).toBe(true);
    expect(setCookies.some((cookie) => cookie.startsWith('JSESSIONID='))).toBe(true);
    expect(setCookies.every((cookie) => cookie.includes('HttpOnly'))).toBe(true);

    const page = parseLoginPage(await response.text());
    expect(page.title).toBe('Blackboard Learn');
    expect(page.heading).toBe('BLACKBOARD International University');
    expect(page.hasLoginForm).toBe(true);
    expect(page.formAction).toBe('/webapps/login/');
    expect(page.method).toBe('POST');
    expect(page.form?.name).toBe('login');
    expect(page.usernameField?.name).toBe('user_id');
    expect(page.passwordField?.type).toBe('password');
    expect(page.submitField).toEqual({ name: 'login', id: 'entry-login', type: 'submit', value: 'Login' });
    expect(page.hidden.action).toBe('login');
    expect(page.nonce).toMatch(UUID_PATTERN);
    expect(page.errorMessage).toBeNull();
    expect(page.maintenanceNotice).toBeNull();
    expect(emulator.store.sessionCount()).toBe(sessionsBefore + 1);
  });

  test('GET /webapps/login/ renders a fresh nonce on each request and includes maintenance announcement', async () => {
    const session = await startSession();
    const first = await fetch(running.url + '/webapps/login/', { headers: { cookie: session.cookies } });
    const page1 = parseLoginPage(await first.text());
    const second = await fetch(running.url + '/webapps/login/', { headers: { cookie: session.cookies } });
    const page2 = parseLoginPage(await second.text());

    expect(page1.hasLoginForm).toBe(true);
    expect(page1.nonce).toMatch(UUID_PATTERN);
    expect(page2.nonce).toMatch(UUID_PATTERN);
    expect(page2.nonce).not.toBe(page1.nonce);
    expect(page2.nonce).not.toBe(session.nonce);
    expect(page1.maintenanceNotice).toContain('maintenance');
    expect(page2.maintenanceNotice).toContain('maintenance');
  });

  test('failed login returns HTTP 200 with #loginErrorMessage and a fresh nonce', async () => {
    const session = await startSession();
    const authenticatedBefore = emulator.store.authenticatedSessionCount();

    const response = await postLogin({
      cookies: session.cookies,
      nonce: session.nonce,
      password: 'definitely-wrong-password',
    });

    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('id="loginErrorMessage"');
    const page = parseLoginPage(html);
    expect(page.errorMessage).toBe(BLACKBOARD_INVALID_LOGIN_MESSAGE);
    expect(page.hasLoginForm).toBe(true);
    expect(page.nonce).toMatch(UUID_PATTERN);
    expect(page.nonce).not.toBe(session.nonce);
    expect(html).not.toContain('definitely-wrong-password');
    expect(emulator.store.authenticatedSessionCount()).toBe(authenticatedBefore);

    // The failed attempt rotated the nonce, so replaying the old nonce fails cleanly.
    const replay = await postLogin({ cookies: session.cookies, nonce: session.nonce });
    expect(replay.status).toBe(200);
    const replayPage = parseLoginPage(await replay.text());
    expect(replayPage.errorMessage).toBe(EMULATOR_LOGIN_SESSION_EXPIRED_MESSAGE);
    expect(emulator.store.authenticatedSessionCount()).toBe(authenticatedBefore);
  });

  test('successful login redirects to the portal and authenticates the session', async () => {
    const session = await startSession();
    const response = await postLogin({ cookies: session.cookies, nonce: session.nonce });

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(
      '/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1',
    );
    expect(
      getSetCookies(response.headers).some(
        (cookie) =>
          cookie.startsWith('JSESSIONID=') &&
          cookie.includes('Path=/webapps/portal') &&
          cookie.includes('HttpOnly'),
      ),
    ).toBe(true);

    const portal = await fetch(
      running.url + '/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1',
      { headers: { cookie: session.cookies } },
    );
    expect(portal.status).toBe(200);
    const portalHtml = await portal.text();
    expect(portalHtml).toContain('id="appTabList"');
    expect(portalHtml).toContain('module:_1_1');

    const catalog = await fetch(running.url + '/webapps/blackboard/execute/viewCatalog?type=Course', {
      headers: { cookie: session.cookies },
    });
    expect(catalog.status).toBe(200);
    const html = await catalog.text();
    expect(html).toContain('id="listContainer_datatable"');
    expect(html).toContain('name="myForm"');
    expect(html).toContain('value="SavedSearch"');
    expect(html).toContain('DEMO101');
    expect(html).not.toContain('ORG-DEMO');
  });

  test('login redirect honors a local new_loc and rejects protocol-relative locations', async () => {
    const accepted = await startSession();
    const target = '/webapps/blackboard/execute/viewCatalog?type=Course&view=demo';
    const acceptedResponse = await postLogin({
      cookies: accepted.cookies,
      nonce: accepted.nonce,
      newLoc: target,
    });
    expect(acceptedResponse.status).toBe(302);
    expect(acceptedResponse.headers.get('location')).toBe(target);

    const rejected = await startSession();
    const rejectedResponse = await postLogin({
      cookies: rejected.cookies,
      nonce: rejected.nonce,
      newLoc: '//evil.example/redirect',
    });
    expect(rejectedResponse.status).toBe(302);
    expect(rejectedResponse.headers.get('location')).toBe(
      '/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1',
    );
  });

  test('POST /webapps/login/ without a valid nonce fails and does not authenticate', async () => {
    const session = await startSession();
    const authenticatedBefore = emulator.store.authenticatedSessionCount();

    const response = await postLogin({
      cookies: session.cookies,
      nonce: session.nonce + '-tampered',
    });

    expect(response.status).toBe(200);
    const page = parseLoginPage(await response.text());
    expect(page.errorMessage).toBe(EMULATOR_LOGIN_SESSION_EXPIRED_MESSAGE);
    expect(page.nonce).toMatch(UUID_PATTERN);
    expect(emulator.store.authenticatedSessionCount()).toBe(authenticatedBefore);
  });

  test('guest login returns the login page with maintenance notice and creates no guest session', async () => {
    const authenticatedBefore = emulator.store.authenticatedSessionCount();
    const response = await fetch(
      running.url +
        '/webapps/login/?action=guest_login&new_loc=%2Fwebapps%2Fblackboard%2Fexecute%2FviewCatalog%3Ftype%3DCourse',
    );

    expect(response.status).toBe(200);
    const page = parseLoginPage(await response.text());
    expect(page.hasLoginForm).toBe(true);
    expect(page.maintenanceNotice).toContain('maintenance');
    expect(page.newLocation).toBe('/webapps/blackboard/execute/viewCatalog?type=Course');
    expect(emulator.store.authenticatedSessionCount()).toBe(authenticatedBefore);
    expect(getSetCookies(response.headers).some((cookie) => cookie.startsWith('s_session_id='))).toBe(true);
  });

  test('unauthenticated catalog request returns the observed guest-login redirect', async () => {
    const response = await fetch(running.url + '/webapps/blackboard/execute/viewCatalog?type=Course', {
      redirect: 'manual',
    });

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(
      '/webapps/login/?action=guest_login&new_loc=%2Fwebapps%2Fblackboard%2Fexecute%2FviewCatalog%3Ftype%3DCourse',
    );
  });

  test('logout clears cookies, redirects to / and invalidates the session', async () => {
    const session = await startSession();
    const login = await postLogin({ cookies: session.cookies, nonce: session.nonce });
    expect(login.status).toBe(302);

    const logout = await fetch(running.url + '/webapps/login/?action=logout', {
      redirect: 'manual',
      headers: { cookie: session.cookies },
    });
    expect(logout.status).toBe(302);
    expect(logout.headers.get('location')).toBe('/');
    const cleared = getSetCookies(logout.headers);
    expect(cleared.some((cookie) => cookie.startsWith('s_session_id=;') && cookie.includes('Max-Age=0'))).toBe(true);
    expect(cleared.some((cookie) => cookie.startsWith('JSESSIONID=;') && cookie.includes('Max-Age=0'))).toBe(true);

    const afterLogout = await fetch(running.url + '/webapps/blackboard/execute/viewCatalog?type=Course', {
      redirect: 'manual',
      headers: { cookie: session.cookies },
    });
    expect(afterLogout.status).toBe(302);
    expect(afterLogout.headers.get('location')).toContain('/webapps/login/?action=guest_login');
  });
});

describe('BlackboardEmulator REST API', () => {
  test('token endpoint reproduces observed missing-Authorization 400 and issues bearer tokens', async () => {
    const tokenUrl = running.url + '/learn/api/public/v1/oauth2/token?grant_type=client_credentials';

    const missing = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    });
    expect(missing.status).toBe(400);
    expect(missing.headers.get('content-type')).toBe('application/json;charset=UTF-8');
    const missingBody = (await missing.json()) as { status: number; message: string; extraInfo?: string };
    expect(missingBody.status).toBe(400);
    expect(missingBody.message).toBe(OAUTH_MISSING_AUTHORIZATION_MESSAGE);
    expect(missingBody.message).toBe(
      "Missing request header 'Authorization' for method parameter of type String",
    );
    expect(typeof missingBody.extraInfo).toBe('string');

    const basic = 'Basic ' + btoa(emulator.store.apiKey + ':' + emulator.store.apiSecret);
    const valid = await fetch(tokenUrl, {
      method: 'POST',
      headers: { authorization: basic, 'content-type': 'application/x-www-form-urlencoded' },
    });
    expect(valid.status).toBe(200);
    const token = (await valid.json()) as { access_token: string; token_type: string; expires_in: number };
    expect(token.token_type).toBe('Bearer');
    expect(token.expires_in).toBe(3600);
    expect(token.access_token).toMatch(/^bb-demo-/);

    const noGrant = await fetch(running.url + '/learn/api/public/v1/oauth2/token', {
      method: 'POST',
      headers: { authorization: basic },
    });
    expect(noGrant.status).toBe(400);
    const noGrantBody = (await noGrant.json()) as { status: number; code?: string };
    expect(noGrantBody.status).toBe(400);
    expect(noGrantBody.code).toBe('unsupported_grant_type');

    const badBasic = await fetch(tokenUrl, {
      method: 'POST',
      headers: { authorization: 'Basic ' + btoa('wrong:creds') },
    });
    expect(badBasic.status).toBe(401);
  });

  test('REST endpoints require Bearer auth and return paginated synthetic typed data', async () => {
    for (const path of [
      '/learn/api/public/v1/courses',
      '/learn/api/public/v3/courses',
      '/learn/api/public/v1/users',
      '/learn/api/public/v1/terms',
    ]) {
      const unauth = await fetch(running.url + path);
      expect(unauth.status).toBe(401);
      expect(unauth.headers.get('content-type')).toBe('application/json;charset=UTF-8');
      expect(await unauth.json()).toEqual({ status: 401, message: 'API request is not authenticated.' });
    }

    const token = emulator.store.issueAccessToken();
    const headers = { authorization: 'Bearer ' + token.access_token };

    const pageResponse = await fetch(running.url + '/learn/api/public/v1/courses', { headers });
    expect(pageResponse.status).toBe(200);
    expect(pageResponse.headers.get('content-type')).toBe('application/json;charset=UTF-8');
    const page = (await pageResponse.json()) as {
      results: Array<{ courseId: string }>;
      paging: { nextPage?: string };
    };
    expect(page.results.map((course) => course.courseId)).toEqual(['DEMO101', 'DEMO102']);
    expect(page.paging.nextPage).toContain('offset=2');
    expect(page.paging.nextPage).toContain('limit=2');

    const page2Response = await fetch(running.url + page.paging.nextPage!, { headers });
    expect(page2Response.status).toBe(200);
    const page2 = (await page2Response.json()) as { results: Array<{ courseId: string }> };
    expect(page2.results.map((course) => course.courseId)).toEqual(['DEMO201', 'DEMO202']);

    const v3Response = await fetch(running.url + '/learn/api/public/v3/courses?limit=1', { headers });
    expect(v3Response.status).toBe(200);
    const v3Page = (await v3Response.json()) as {
      results: Array<{ courseId: string; closedComplete?: boolean }>;
    };
    expect(v3Page.results[0]?.closedComplete).toBe(false);

    const usersResponse = await fetch(running.url + '/learn/api/public/v1/users?limit=2', { headers });
    const users = (await usersResponse.json()) as {
      results: Array<{ id: string }>;
      paging: { nextPage?: string };
    };
    expect(users.results.length).toBe(2);
    expect(users.paging.nextPage).toBeDefined();

    const membersResponse = await fetch(
      running.url + '/learn/api/public/v1/courses/DEMO101/users?expand=user&limit=2',
      { headers },
    );
    const members = (await membersResponse.json()) as {
      results: Array<{ userId: string; user?: { userName: string } }>;
    };
    expect(members.results[0]?.user?.userName).toBe('student.demo');

    const missing = await fetch(running.url + '/learn/api/public/v1/courses/NOPE', { headers });
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ status: 404, message: 'Course not found: NOPE' });

    const unknownWithAuth = await fetch(running.url + '/learn/api/public/v1/does-not-exist', { headers });
    expect(unknownWithAuth.status).toBe(404);
    expect(((await unknownWithAuth.json()) as { status: number }).status).toBe(404);

    const unknownWithoutAuth = await fetch(running.url + '/learn/api/public/v1/does-not-exist');
    expect(unknownWithoutAuth.status).toBe(401);
  });

  test('expired or revoked bearer tokens receive 401', async () => {
    const token = emulator.store.issueAccessToken();
    const headers = { authorization: 'Bearer ' + token.access_token };
    expect(emulator.store.validateAccessToken(token.access_token)).toBe(true);

    emulator.store.expireAllAccessTokens();
    const expired = await fetch(running.url + '/learn/api/public/v1/users', { headers });
    expect(expired.status).toBe(401);

    const token2 = emulator.store.issueAccessToken();
    const headers2 = { authorization: 'Bearer ' + token2.access_token };
    expect((await fetch(running.url + '/learn/api/public/v1/users', { headers: headers2 })).status).toBe(200);

    emulator.store.revokeAllAccessTokens();
    const revoked = await fetch(running.url + '/learn/api/public/v1/users', { headers: headers2 });
    expect(revoked.status).toBe(401);
  });
});

describe('BlackboardEmulator lifecycle', () => {
  test('start({ port: 0 }) returns url/store/close and close() stops the server', async () => {
    const temp = new BlackboardEmulator({ pageLimit: 1 });
    const tempRunning = temp.start({ port: 0 });

    expect(tempRunning.url).toBe(temp.url);
    expect(tempRunning.store).toBe(temp.store);
    expect(tempRunning.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(tempRunning.port).toBe(temp.port);
    expect(tempRunning.url).toBe('http://127.0.0.1:' + String(tempRunning.port));

    const response = await fetch(tempRunning.url + '/');
    expect(response.status).toBe(200);

    tempRunning.close();
    expect(temp.running).toBe(false);
    expect(tempRunning.store).toBe(temp.store);
    expect(() => temp.url).toThrow();
    expect(() => tempRunning.close()).not.toThrow();
  });
});
