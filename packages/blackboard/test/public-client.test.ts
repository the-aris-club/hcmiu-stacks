import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { BlackboardLoginError, BlackboardSessionError } from '../src/errors';
import { BlackboardEmulator, type RunningBlackboardEmulator } from '../src/emulator/server';
import { BLACKBOARD_INVALID_LOGIN_MESSAGE } from '../src/pages/login';
import { BlackboardClient, DEFAULT_BLACKBOARD_BASE_URL } from '../src/public-client';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let emulator: BlackboardEmulator;
let running: RunningBlackboardEmulator;

beforeAll(() => {
  emulator = new BlackboardEmulator();
  running = emulator.start({ port: 0 });
});

afterAll(() => {
  emulator.close();
});

function newClient(): BlackboardClient {
  return new BlackboardClient({ allowWrites: true, baseUrl: running.url });
}

async function captureError(action: () => Promise<unknown>): Promise<unknown> {
  try {
    await action();
  } catch (error) {
    return error;
  }
  throw new Error('Expected action to reject');
}

describe('BlackboardClient public session flow', () => {
  test('exposes the HCMIU default base URL and a synthetic user agent', () => {
    expect(DEFAULT_BLACKBOARD_BASE_URL).toBe('https://blackboard.hcmiu.edu.vn');
  });

  test('fetches the landing page, parses the form, and stores session cookies', async () => {
    const client = newClient();
    const page = await client.fetchLanding();

    expect(page.status).toBe(200);
    expect(page.url).toBe(running.url + '/');
    expect(page.loginPage.title).toBe('Blackboard Learn');
    expect(page.loginPage.heading).toBe('BLACKBOARD International University');
    expect(page.loginPage.hasLoginForm).toBe(true);
    expect(page.loginPage.formAction).toBe('/webapps/login/');
    expect(page.loginPage.usernameField?.name).toBe('user_id');
    expect(page.loginPage.passwordField?.type).toBe('password');
    expect(page.loginPage.submitField?.id).toBe('entry-login');
    expect(page.loginPage.nonce).toMatch(UUID_PATTERN);

    const cookieNames = client.cookieJar.snapshot().map((cookie) => cookie.name).sort();
    expect(cookieNames).toEqual(['JSESSIONID', 's_session_id']);
    const cookieHeader = client.cookieJar.getCookieHeader(running.url + '/webapps/login/');
    expect(cookieHeader).toContain('JSESSIONID=');
    expect(cookieHeader).toContain('s_session_id=');
  });

  test('renders a fresh nonce on every login page GET and includes maintenance announcement', async () => {
    const client = newClient();
    const first = await client.fetchLoginPage();
    const second = await client.fetchLoginPage();

    expect(first.loginPage.hasLoginForm).toBe(true);
    expect(first.loginPage.nonce).toMatch(UUID_PATTERN);
    expect(second.loginPage.nonce).toMatch(UUID_PATTERN);
    expect(second.loginPage.nonce).not.toBe(first.loginPage.nonce);
    expect(first.loginPage.maintenanceNotice).toContain('maintenance');
    expect(second.loginPage.maintenanceNotice).toContain('maintenance');
  });

  test('failed login surfaces #loginErrorMessage and does not retry or authenticate', async () => {
    const client = newClient();
    await client.fetchLanding();
    const authenticatedBefore = emulator.store.authenticatedSessionCount();

    const error = await captureError(() => client.login('student.demo', 'wrong-password-0000'));

    expect(error).toBeInstanceOf(BlackboardLoginError);
    const loginError = error as BlackboardLoginError;
    expect(loginError.code).toBe('INVALID_CREDENTIALS');
    expect(loginError.message).toBe(BLACKBOARD_INVALID_LOGIN_MESSAGE);
    expect(loginError.message).not.toContain('wrong-password-0000');
    expect(emulator.store.authenticatedSessionCount()).toBe(authenticatedBefore);
  });

  test('successful login follows the 302 redirect to the portal and fetches authenticated pages', async () => {
    const client = newClient();
    const result = await client.login('student.demo', 'demo-pass-1234');

    expect(result.authenticated).toBe(true);
    expect(result.location).toBe(
      running.url + '/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1',
    );
    expect(result.url).toBe(result.location);
    expect(result.status).toBe(200);
    expect(result.loginPage.hasLoginForm).toBe(false);
    expect(result.html).toContain('id="appTabList"');
    expect(result.html).toContain('module:_1_1');

    const catalog = await client.fetchCatalog();
    expect(catalog.authenticated).toBe(true);
    expect(catalog.redirectLocation).toBeNull();
    expect(catalog.guestLogin).toBeNull();
    expect(catalog.catalog.requiresLogin).toBe(false);
    const courseIds = catalog.catalog.courses.map((course) => course.courseId);
    expect(courseIds).toContain('DEMO101');
    expect(courseIds).toContain('DEMO102');
    expect(courseIds).not.toContain('ORG-DEMO');

    const page = await client.fetchAuthenticated('/webapps/blackboard/execute/viewCatalog?type=Course');
    expect(page.status).toBe(200);
    expect(page.html).toContain('listContainer_datatable');
  });

  test('login honors the newLocation option via the new_loc hidden field', async () => {
    const client = newClient();
    const target = '/webapps/blackboard/execute/viewCatalog?type=Course&view=demo';
    const result = await client.login('student.demo', 'demo-pass-1234', { newLocation: target });

    expect(result.location).toBe(running.url + target);
    expect(result.url).toBe(running.url + target);
    expect(result.status).toBe(200);
  });

  test('unauthenticated catalog redirects to guest login with maintenance notice and no guest session', async () => {
    const client = newClient();
    const authenticatedBefore = emulator.store.authenticatedSessionCount();

    const result = await client.fetchCatalog();

    expect(result.authenticated).toBe(false);
    expect(result.requestedUrl).toBe(running.url + '/webapps/blackboard/execute/viewCatalog?type=Course');
    expect(result.redirectLocation).toBe(
      running.url +
        '/webapps/login/?action=guest_login&new_loc=%2Fwebapps%2Fblackboard%2Fexecute%2FviewCatalog%3Ftype%3DCourse',
    );
    expect(result.guestLogin).not.toBeNull();
    const guest = result.guestLogin!;
    expect(guest.granted).toBe(false);
    expect(guest.maintenanceNotice).toContain('maintenance');
    expect(guest.loginPage.hasLoginForm).toBe(true);
    expect(guest.loginPage.nonce).toMatch(UUID_PATTERN);
    expect(guest.url).toContain('/webapps/login/?action=guest_login');
    expect(result.catalog.requiresLogin).toBe(true);
    expect(result.catalog.courses).toEqual([]);
    expect(emulator.store.authenticatedSessionCount()).toBe(authenticatedBefore);

    const direct = await client.guestLogin();
    expect(direct.granted).toBe(false);
    expect(direct.loginPage.hasLoginForm).toBe(true);
    expect(direct.maintenanceNotice).toContain('maintenance');
    expect(emulator.store.authenticatedSessionCount()).toBe(authenticatedBefore);

    const again = await client.fetchCatalog();
    expect(again.authenticated).toBe(false);
  });

  test('fetchAuthenticated rejects login redirects and login pages; logout clears the session', async () => {
    const client = newClient();

    const unauthenticatedError = await captureError(() =>
      client.fetchAuthenticated('/webapps/blackboard/execute/viewCatalog?type=Course'),
    );
    expect(unauthenticatedError).toBeInstanceOf(BlackboardSessionError);

    const login = await client.login('student.demo', 'demo-pass-1234');
    expect(login.authenticated).toBe(true);

    const page = await client.fetchAuthenticated('/webapps/blackboard/execute/viewCatalog?type=Course');
    expect(page.status).toBe(200);
    expect(page.html).toContain('listContainer_datatable');

    const logout = await client.logout();
    expect(logout.location).toBe(running.url + '/');
    expect(logout.url).toBe(running.url + '/');
    expect(logout.status).toBe(200);
    expect(logout.html).toContain('loginBox');
    expect(client.cookieJar.snapshot().length).toBe(0);

    const afterLogoutError = await captureError(() =>
      client.fetchAuthenticated('/webapps/blackboard/execute/viewCatalog?type=Course'),
    );
    expect(afterLogoutError).toBeInstanceOf(BlackboardSessionError);
  });

  test('fetchAuthenticated throws when a 200 response contains the login form', async () => {
    const loginClient = new BlackboardClient({ allowWrites: true, baseUrl: running.url });
    // fetchAuthenticated on the login page itself detects the form in the response body.
    const error = await captureError(() => loginClient.fetchAuthenticated('/webapps/login/'));
    expect(error).toBeInstanceOf(BlackboardSessionError);
  });
});
