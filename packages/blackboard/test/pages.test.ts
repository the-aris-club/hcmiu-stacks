import { describe, expect, test } from 'bun:test';
import { readFixture } from './helpers';
import { parseHtml } from '../src/html';
import { parseCatalogPage, parseGuestLoginPage } from '../src/pages/catalog';
import { findPageHeading } from '../src/pages/controls';
import {
  BLACKBOARD_INVALID_LOGIN_MESSAGE,
  BLACKBOARD_NONCE_FIELD,
  buildLoginFormBody,
  parseLoginPage,
} from '../src/pages/login';

const rootHtml = await readFixture('root-login.html');
const loginHtml = await readFixture('login.html');
const errorHtml = await readFixture('login-error.html');
const newLocHtml = await readFixture('login-with-new-loc.html');
const guestHtml = await readFixture('guest-maintenance.html');
const catalogHtml = await readFixture('catalog-authenticated.html');

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

describe('parseLoginPage', () => {
  test('parses the HCMIU root login page structure', () => {
    const page = parseLoginPage(rootHtml);

    expect(page.title).toBe('Blackboard Learn');
    expect(page.heading).toBe('BLACKBOARD International University');
    expect(page.hasLoginForm).toBe(true);
    expect(page.formAction).toBe('/webapps/login/');
    expect(page.method).toBe('POST');
    expect(page.form?.name).toBe('login');
    expect(page.form?.onsubmit).toBe('return validate_form( this, false, true );');

    expect(page.usernameField).toEqual({ name: 'user_id', id: 'user_id', type: 'text', value: '' });
    expect(page.passwordField).toEqual({ name: 'password', id: 'password', type: 'password', value: '' });
    expect(page.submitField).toEqual({ name: 'login', id: 'entry-login', type: 'submit', value: 'Login' });

    expect(page.nonceFieldName).toBe(BLACKBOARD_NONCE_FIELD);
    expect(page.nonce).toBe('00000000-0000-4000-8000-000000000001');
    expect(page.nonce).toMatch(UUID_PATTERN);
    expect(page.hidden.action).toBe('login');
    expect(page.hidden.new_loc).toBe('');
    expect(page.newLocation).toBe('');

    expect(page.errorMessage).toBeNull();
    expect(page.hasErrorMessage).toBe(false);

    expect(page.links.courseCatalog).toBe(
      'http://blackboard.hcmiu.edu.vn/webapps/blackboard/execute/viewCatalog?type=Course',
    );
    expect(page.links.guestAccess).toBe('/webapps/login/?action=guest_login');
    expect(page.links.forgotPassword).toBe('/webapps/blackboard/password');

    expect(page.maintenanceNotice).toBeNull();
    expect(page.announcements).toEqual([]);
  });

  test('finds the maintenance announcement on the standard login page', () => {
    const page = parseLoginPage(loginHtml);
    expect(page.title).toBe('Blackboard Learn');
    expect(page.hasLoginForm).toBe(true);
    expect(page.nonce).toBe('00000000-0000-4000-8000-000000000002');
    expect(page.errorMessage).toBeNull();
    expect(page.announcements.length).toBe(1);
    expect(page.maintenanceNotice).toContain('maintenance');
  });

  test('extracts #loginErrorMessage text and decodes entities', () => {
    const page = parseLoginPage(errorHtml);
    expect(page.hasLoginForm).toBe(true);
    expect(page.hasErrorMessage).toBe(true);
    expect(page.errorMessage).toBe(BLACKBOARD_INVALID_LOGIN_MESSAGE);
    expect(page.errorMessage).toBe(
      "The username or password you typed is incorrect. Please try again. If you still can't log in, contact your system administrator.",
    );
    expect(page.nonce).toBe('00000000-0000-4000-8000-000000000003');
  });

  test('parses hidden new_loc for redirect-after-login pages', () => {
    const page = parseLoginPage(newLocHtml);
    expect(page.hasLoginForm).toBe(true);
    expect(page.newLocation).toBe('/webapps/blackboard/execute/viewCatalog?type=Course');
    expect(page.hidden.new_loc).toBe('/webapps/blackboard/execute/viewCatalog?type=Course');
  });

  test('handles HTML without a login form without throwing', () => {
    const page = parseLoginPage('<html><head><title>Empty</title></head><body><p>Nothing</p></body></html>');
    expect(page.title).toBe('Empty');
    expect(page.hasLoginForm).toBe(false);
    expect(page.form).toBeNull();
    expect(page.nonce).toBeNull();
    expect(page.errorMessage).toBeNull();
  });
});

describe('buildLoginFormBody', () => {
  test('submits hidden fields, nonce, credentials and submit control', () => {
    const page = parseLoginPage(rootHtml);
    const body = buildLoginFormBody(page, { username: 'student.demo', password: 'demo-pass-1234' });

    expect(body.get('user_id')).toBe('student.demo');
    expect(body.get('password')).toBe('demo-pass-1234');
    expect(body.get('login')).toBe('Login');
    expect(body.get('action')).toBe('login');
    expect(body.get('new_loc')).toBe('');
    expect(body.get(BLACKBOARD_NONCE_FIELD)).toBe('00000000-0000-4000-8000-000000000001');
  });

  test('allows overriding new_loc', () => {
    const page = parseLoginPage(newLocHtml);
    const body = buildLoginFormBody(page, {
      username: 'student.demo',
      password: 'demo-pass-1234',
      newLocation: '/webapps/blackboard/execute/viewCatalog?type=Course&view=demo',
    });
    expect(body.get('new_loc')).toBe('/webapps/blackboard/execute/viewCatalog?type=Course&view=demo');
  });

  test('throws when the login form is missing', () => {
    const page = parseLoginPage('<html><body>no form</body></html>');
    expect(() => buildLoginFormBody(page, { username: 'u', password: 'p' })).toThrow();
  });
});

describe('catalog and guest page parsers', () => {
  test('parses the live-like authenticated catalog form and table markup', () => {
    const catalog = parseCatalogPage(catalogHtml);
    expect(catalog.title).toBe('Browse Course Catalog – Blackboard Learn');
    expect(catalog.heading).toBe('Browse Course Catalog');
    expect(catalog.requiresLogin).toBe(false);
    expect(catalog.catalogType).toBe('Course');
    expect(catalog.searchForm).toMatchObject({
      id: 'searchForm',
      name: 'myForm',
      method: 'GET',
      action: '/webapps/blackboard/execute/viewCatalog',
    });
    expect(catalog.searchForm?.hidden.type).toBe('Course');
    expect(catalog.searchForm?.hidden.command).toBe('SavedSearch');
    expect(catalog.searchForm?.selects.map((select) => select.name)).toEqual([
      'searchField',
      'searchOperator',
      'dateSearchOperator',
    ]);
    expect(catalog.courses.length).toBe(2);
    expect(catalog.courses[0]).toEqual({
      courseId: 'DEMO101',
      title: 'DEMO101 Demo Course: Foundations of Testing',
      description: 'Synthetic course used by the Blackboard emulator.',
      instructors: 'Demo Instructor',
      href: null,
      row: {
        'course id': 'DEMO101',
        'course name': 'DEMO101 Demo Course: Foundations of Testing',
        instructor: 'Demo Instructor',
        description: 'Synthetic course used by the Blackboard emulator.',
      },
    });
    expect(catalog.courses[1]?.courseId).toBe('DEMO102');
    expect(catalog.sortLinks.map((link) => link.text)).toEqual(['Course ID', 'Course Name']);
    expect(catalog.paginationLinks.map((link) => link.text)).toEqual(['Next', 'Show All', 'Go']);
  });

  test('findPageHeading ignores hidden accessibility headings and visible non-h1 brand headings', () => {
    expect(
      findPageHeading(
        parseHtml(
          '<h1 class="hideoff hideFromQuickLinks">Open Quick Links</h1>' +
            '<h2 class="hideFromQuickLinks">Page Landmarks</h2>' +
            '<h3>BLACKBOARD</h3>' +
            '<div class="moduleTitle"><h2>Tools</h2></div>',
        ),
      ),
    ).toBeNull();
    expect(
      findPageHeading(
        parseHtml(
          '<h3>BLACKBOARD</h3>' +
            '<h1 id="pageTitleHeader"><span id="pageTitleText">Browse Course Catalog</span></h1>',
        ),
      ),
    ).toBe('Browse Course Catalog');
  });

  test('recognizes a login page returned in place of the catalog', () => {
    const catalog = parseCatalogPage(loginHtml);
    expect(catalog.requiresLogin).toBe(true);
    expect(catalog.courses).toEqual([]);
    expect(catalog.maintenanceNotice).toContain('maintenance');

    const withNewLoc = parseCatalogPage(newLocHtml);
    expect(withNewLoc.requiresLogin).toBe(true);
    expect(withNewLoc.catalogType).toBe('Course');
  });

  test('interprets guest login page as not granted when a login form and maintenance notice are present', () => {
    const guest = parseGuestLoginPage(guestHtml);
    expect(guest.granted).toBe(false);
    expect(guest.hasLoginForm).toBe(true);
    expect(guest.maintenanceNotice).toContain('maintenance');
    expect(guest.loginPage.nonce).toBe('00000000-0000-4000-8000-000000000005');
    expect(guest.errorMessage).toBeNull();
  });

  test('treats a non-login page without maintenance as granted guest access', () => {
    const guest = parseGuestLoginPage(
      '<html><head><title>Blackboard Learn</title></head><body><h1>Course Catalogue</h1></body></html>',
    );
    expect(guest.granted).toBe(true);
    expect(guest.hasLoginForm).toBe(false);
  });
});
