import type { Course } from '../types';

/**
 * Synthetic HTML templates for the Blackboard emulator.
 *
 * The login form structure and error/message markers follow the observed HCMIU
 * pages (root, /webapps/login/, failed login, guest login maintenance).
 * The authenticated catalog page is an inferred reconstruction for local tests;
 * it was never captured from the live site.
 */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

export interface LoginPageRenderOptions {
  nonce: string;
  newLocation?: string | null;
  errorMessage?: string | null;
  /** Announcement texts to render in #loginAnnouncements. */
  announcements?: string[] | null;
}

export function renderLoginPage(options: LoginPageRenderOptions): string {
  const nonce = escapeHtml(options.nonce);
  const newLocation = escapeHtml(options.newLocation ?? '');
  const announcements = options.announcements ?? [];
  const announcementHtml =
    announcements.length > 0
      ? [
          '<div id="loginAnnouncements">',
          '  <h3>System Announcements</h3>',
          '  <ul>',
          ...announcements.map(
            (text) => '    <li><strong>' + escapeHtml(text) + '</strong></li>',
          ),
          '  </ul>',
          '</div>',
        ].join('\n')
      : '';
  const errorHtml = options.errorMessage
    ? '<div id="loginErrorMessage" class="receipt bad editmode alert-box alert" role="alert" data-alert>' +
      escapeHtml(options.errorMessage) +
      '</div>'
    : '';

  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    '  <title>Blackboard Learn</title>',
    '</head>',
    '<body id="learn-oe-body" class="login-page">',
    '<header>',
    '  <div class="site-name">',
    '    <h3>BLACKBOARD</h3>',
    '    <p>International University</p>',
    '  </div>',
    '  <nav>',
    '    <a href="/webapps/blackboard/execute/viewCatalog?type=Course">Course Catalogue</a>',
    '    <a href="/webapps/login/?action=guest_login">Guest Access</a>',
    '    <a href="/webapps/blackboard/password">Forgot Your Password?</a>',
    '  </nav>',
    '</header>',
    '<section id="login-form-outer">',
    '  <div id="loginPageContainer">',
    '    <div id="loginPane">',
    '      <div id="loginContainer">',
    '        <div class="clearfix loginBody">',
    errorHtml ? '          ' + errorHtml : '',
    '          <div id="loginBox">',
    '            <noscript>',
    '              <div class="receipt bad editmode alert-box alert">Please enable JavaScript in your browser for the Blackboard application to function.</div>',
    '            </noscript>',
    '            <h2>Have an account?</h2>',
    '            <form action="/webapps/login/" onsubmit="return validate_form( this, false, true );" method="POST" name="login" >',
    '              <input type="text" name="user_id" id="user_id" size="25" maxlength="50" autocomplete="off"/>',
    '              <input size="25" name="password" id="password" type="password" autocomplete="off"/>',
    '              <input id="entry-login" type="submit" value="Login" name="login" class="button expand"/>',
    '              <input type="hidden" name="action" value="login" />',
    '              <input type="hidden" name="new_loc" value="' + newLocation + '" />',
    "              <input type='hidden' name='blackboard.platform.security.NonceUtil.nonce' value='" + nonce + "'>",
    '            </form>',
    '          </div>',
    '        </div>',
    announcementHtml,
    '        <div id="loginText">',
    '          <p>Welcome to the Blackboard e-Education platform (synthetic emulator).</p>',
    '        </div>',
    '      </div>',
    '    </div>',
    '  </div>',
    '</section>',
    '</body>',
    '</html>',
  ]
    .filter((line) => line !== '')
    .join('\n');
}

export interface CatalogRowRender {
  courseId: string;
  title: string;
  description: string;
  instructors: string;
}

export function renderCourseRows(courses: Course[], instructorLookup: (courseId: string) => string): CatalogRowRender[] {
  return courses.map((course) => ({
    courseId: course.courseId,
    title: course.name,
    description: course.description ?? '',
    instructors: instructorLookup(course.id),
  }));
}

export function renderCatalogPage(rows: CatalogRowRender[], catalogType: string): string {
  const bodyRows = rows
    .map((row) => {
      const href =
        '/webapps/blackboard/execute/viewCatalog?type=' +
        encodeURIComponent(catalogType) +
        '&courseId=' +
        encodeURIComponent(row.courseId);
      return (
        '        <tr data-course-id="' +
        escapeHtml(row.courseId) +
        '">' +
        '<td>' +
        escapeHtml(row.courseId) +
        '</td>' +
        '<td><a href="' +
        escapeHtml(href) +
        '">' +
        escapeHtml(row.title) +
        '</a></td>' +
        '<td>' +
        escapeHtml(row.description) +
        '</td>' +
        '<td>' +
        escapeHtml(row.instructors) +
        '</td></tr>'
      );
    })
    .join('\n');

  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <title>Blackboard Learn</title>',
    '</head>',
    '<body class="catalog-page">',
    '<header>',
    '  <div class="site-name">',
    '    <h3>BLACKBOARD</h3>',
    '    <p>International University</p>',
    '  </div>',
    '</header>',
    '<main id="catalog">',
    '  <h1>Course Catalogue</h1>',
    '  <p>Synthetic authenticated catalog page generated by the emulator (inferred; not captured live).</p>',
    '  <table id="catalogTable">',
    '    <thead>',
    '      <tr><th>Course ID</th><th>Title</th><th>Description</th><th>Instructors</th></tr>',
    '    </thead>',
    '    <tbody>',
    bodyRows,
    '    </tbody>',
    '  </table>',
    '</main>',
    '</body>',
    '</html>',
  ].join('\n');
}
