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

export function renderCatalogPage(
  rows: CatalogRowRender[],
  catalogType: string,
  searchText = '',
): string {
  const bodyRows = rows
    .map((row) => {
      return [
        '      <tr>',
        '        <th>' + escapeHtml(row.courseId) + '</th>',
        '        <td><span class="mobile-table-label">Course Name:</span> <span class="table-data-cell-value">' +
          escapeHtml(row.title) +
          '</span></td>',
        '        <td><span class="mobile-table-label">Instructor:</span> <span class="table-data-cell-value">' +
          escapeHtml(row.instructors) +
          '</span></td>',
        '        <td><span class="mobile-table-label">Description:</span> <span class="table-data-cell-value">' +
          escapeHtml(row.description) +
          '</span></td>',
        '      </tr>',
      ].join('\n');
    })
    .join('\n');

  const encodedType = encodeURIComponent(catalogType);
  const baseQuery =
    'type=' +
    encodedType +
    '&command=SavedSearch&numResults=25&searchText=' +
    encodeURIComponent(searchText);
  const sortLinks = [
    '<a href="?sortCol=identifier&amp;sortDir=DESCENDING&amp;' + baseQuery + '">Course ID</a>',
    '<a href="?sortCol=name&amp;sortDir=ASCENDING&amp;' + baseQuery + '">Course Name</a>',
  ].join(' ');
  const pagingLinks = [
    '<a href="?startIndex=25&amp;' + baseQuery + '">Next</a>',
    '<a href="?editPaging=false&amp;showAll=true&amp;showAllMax=1000&amp;' + baseQuery + '&amp;startIndex=0">Show All</a>',
    '<a href="?editPaging=true&amp;' + baseQuery + '">Go</a>',
  ].join(' ');

  const options = (items: Array<[string, string]>, selectedValue: string): string =>
    items
      .map(
        ([value, label]) =>
          '<option value="' +
          escapeHtml(value) +
          '"' +
          (value === selectedValue ? ' selected' : '') +
          '>' +
          escapeHtml(label) +
          '</option>',
      )
      .join('');

  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <title>Browse Course Catalog – Blackboard Learn</title>',
    '</head>',
    '<body class="catalog-page">',
    '<header>',
    '  <div class="site-name">',
    '    <h3>BLACKBOARD</h3>',
    '    <p>International University</p>',
    '  </div>',
    '</header>',
    '<main id="catalog">',
    '  <h1 class="hideoff hideFromQuickLinks">Open Quick Links</h1>',
    '  <h2 class="hideFromQuickLinks">Page Landmarks</h2>',
    '  <h2 class="hideFromQuickLinks">Content Outline</h2>',
    '  <h2 class="hideFromQuickLinks">Keyboard Shortcuts</h2>',
    '  <h1 class="hideoff hideFromQuickLinks"></h1>',
    '  <h1 id="pageTitleHeader"><span id="pageTitleText">Browse Course Catalog</span></h1>',
    '  <form id="searchForm" name="myForm" method="get" action="/webapps/blackboard/execute/viewCatalog">',
    '    <input type="hidden" name="id" id="id" value="">',
    '    <input type="hidden" name="type" id="type" value="' + escapeHtml(catalogType) + '">',
    '    <input type="hidden" name="command" id="command" value="SavedSearch">',
    '    <input type="hidden" name="moduleId" id="moduleId" value="">',
    '    <input type="hidden" name="dateSearchDate_datetime" id="dateSearchDate" value="">',
    '    <input type="hidden" name="pickdate" value="">',
    '    <input type="hidden" name="pickname" value="">',
    '    <select name="searchField">' +
      options(
        [
          ['CourseId', 'ID'],
          ['CourseName', 'Name'],
          ['CourseDescription', 'Description'],
          ['Instructor', 'Instructor'],
          ['Term', 'Term'],
        ],
        'CourseName',
      ) +
      '</select>',
    '    <select name="searchOperator">' +
      options(
        [
          ['Contains', 'Contains'],
          ['Equals', 'Equal to'],
          ['StartsWith', 'Starts with'],
          ['NotBlank', 'Not blank'],
        ],
        'Contains',
      ) +
      '</select>',
    '    <input type="text" name="searchText" id="searchText" value="' + escapeHtml(searchText) + '">',
    '    <select name="dateSearchOperator">' +
      options(
        [
          ['GreaterThan', 'After'],
          ['LessThan', 'Before'],
        ],
        'LessThan',
      ) +
      '</select>',
    '    <input type="text" name="dateSearchDate_date" id="dp_dateSearchDate_date" value="">',
    '    <input type="submit" value="Go">',
    '  </form>',
    '  <div class="listActions">',
    '    <h3 class="hideoff">List Actions (Above List)</h3>',
    '    <h3 class="hideoff">Paging Options</h3>',
    '  </div>',
    '  <table id="listContainer_datatable" class="inventory sortable $wrappingTableClass">',
    '    <thead>',
    '      <tr>',
    '        <th>Course ID</th>',
    '        <th>Course Name</th>',
    '        <th>Instructor</th>',
    '        <th>Description</th>',
    '      </tr>',
    '    </thead>',
    '    <tbody>',
    bodyRows,
    '    </tbody>',
    '  </table>',
    '  <div class="sortLinks">' + sortLinks + '</div>',
    '  <div class="pagingLinks">' + pagingLinks + '</div>',
    '</main>',
    '</body>',
    '</html>',
  ].join('\n');
}
