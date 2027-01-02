import { SpecResources } from './spec-resources';
import { BlackboardError } from '../errors';
import { BLACKBOARD_INVALID_LOGIN_MESSAGE } from '../pages/login';
import type {
  Attempt,
  Course,
  CourseMembership,
  Grade,
  GradeColumn,
  PagedResults,
  Paging,
  RestException,
  Term,
  User,
} from '../types';
import {
  BlackboardEmulatorStore,
  cloneData,
  type BlackboardEmulatorStoreOptions,
  type SyntheticSession,
} from './state';
import { renderCatalogPage, renderCourseRows, renderLoginPage, escapeHtml } from './templates';
import {
  GLOBAL_TOOL_LINKS,
  NOTIFICATION_MATRIX_ROWS,
  renderAddressBookPage,
  renderAnnouncementsPage,
  renderAssignmentHistoryPage,
  renderAssignmentViewPage,
  renderCalendarPage,
  renderContentListPage,
  renderCourseHomePage,
  renderCourseToolsPage,
  renderDiscussionsPage,
  renderGoalPerformancePage,
  renderGoalsPage,
  renderGroupPage,
  renderMyBlackboardContentPage,
  renderMyGradesPage,
  renderNotificationGeneralSettingsPage,
  renderNotificationMatrixPage,
  renderNotificationSettingsHub,
  renderPersonalInformationPage,
  renderPortalAnnouncementModule,
  renderPortalCourseListFragment,
  renderPortalModuleLinks,
  renderPortalNoItems,
  renderPortalPage,
  renderPortalRefreshXml,
  renderSendEmailPage,
  renderStaffContactsPage,
  renderStudentErrorPage,
  renderStudentToolPage,
  renderTasksPage,
  renderUserDirectoryPage,
  syntheticCourseTools,
  type MyGradesRowRender,
} from './student-templates';

/**
 * Synthetic HCMIU Blackboard Learn emulator.
 *
 * Reproduces observed behavior without ever touching live HCMIU hosts:
 *   - "/" HCMIU landing page with login form, fresh nonce, s_session_id + JSESSIONID cookies
 *   - GET/POST /webapps/login/: failure -> 200 with #loginErrorMessage + fresh nonce,
 *     success -> 302 to new_loc or /webapps/blackboard/execute/viewCatalog?type=Course
 *   - GET /webapps/login/?action=guest_login: login page with maintenance notice, no guest session
 *   - GET /webapps/blackboard/execute/viewCatalog?type=Course unauthenticated:
 *     302 /webapps/login/?action=guest_login&new_loc=%2Fwebapps%2Fblackboard%2Fexecute%2FviewCatalog%3Ftype%3DCourse
 *   - OAuth2 token endpoint (query grant_type, Basic auth), including observed 400 when Authorization is missing
 *   - Bearer-protected /learn/api/public/v1|v3/* endpoints with observed 401 body,
 *     offset/limit paging and synthetic typed data.
 *
 * Inferred/synthetic pieces (commented where they appear):
 *   - Logout route, session-expired login error text, authenticated catalog markup,
 *     OAuth invalid-credentials / unsupported-grant errors, and REST paging defaults.
 */

export const EMULATOR_SESSION_COOKIE = 's_session_id';
export const EMULATOR_JSESSIONID_COOKIE = 'JSESSIONID';
export const EMULATOR_NONCE_FIELD = 'blackboard.platform.security.NonceUtil.nonce';
export const EMULATOR_CATALOG_PATH = '/webapps/blackboard/execute/viewCatalog';
export const EMULATOR_PORTAL_PATH = '/webapps/portal';
export const EMULATOR_PORTAL_DEFAULT_LOCATION =
  '/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1';
export const EMULATOR_GUEST_NEW_LOC_DEFAULT = EMULATOR_PORTAL_DEFAULT_LOCATION;

/** Observed live response text (missing Authorization on the token endpoint). */
export const OAUTH_MISSING_AUTHORIZATION_MESSAGE =
  "Missing request header 'Authorization' for method parameter of type String";
/** Observed live response text (missing/invalid bearer token on REST endpoints). */
export const API_UNAUTHENTICATED_MESSAGE = 'API request is not authenticated.';
/** Synthetic emulator-only message for an invalid/missing nonce. */
export const EMULATOR_LOGIN_SESSION_EXPIRED_MESSAGE =
  'Your login session has expired. Please reload the page and try again.';

const HTML_CONTENT_TYPE = 'text/html; charset=utf-8';
const JSON_CONTENT_TYPE = 'application/json;charset=UTF-8';

export interface BlackboardEmulatorOptions extends BlackboardEmulatorStoreOptions {
  store?: BlackboardEmulatorStore;
}

export interface StartBlackboardEmulatorOptions {
  port?: number;
  hostname?: string;
}

export interface RunningBlackboardEmulator {
  url: string;
  port: number;
  hostname: string;
  store: BlackboardEmulatorStore;
  server: ReturnType<typeof Bun.serve>;
  close: () => void;
}

function normalizePath(pathname: string): string {
  if (pathname.length > 1) return pathname.replace(/\/+$/, '');
  return pathname;
}

function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get('cookie');
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const equals = part.indexOf('=');
    if (equals <= 0) continue;
    const name = part.slice(0, equals).trim();
    const raw = part.slice(equals + 1).trim();
    try {
      result[name] = decodeURIComponent(raw);
    } catch {
      result[name] = raw;
    }
  }
  return result;
}

function sessionCookieHeaders(sessionId: string): string[] {
  const value = encodeURIComponent(sessionId);
  return [
    EMULATOR_SESSION_COOKIE + '=' + value + '; Path=/; HttpOnly; SameSite=Lax',
    EMULATOR_JSESSIONID_COOKIE + '=' + value + '; Path=/; HttpOnly; SameSite=Lax',
  ];
}

function portalSessionCookieHeader(sessionId: string): string {
  return (
    EMULATOR_JSESSIONID_COOKIE +
    '=' +
    encodeURIComponent(sessionId) +
    '; Path=' +
    EMULATOR_PORTAL_PATH +
    '; HttpOnly; SameSite=Lax'
  );
}

function clearSessionCookieHeaders(): string[] {
  return [
    EMULATOR_SESSION_COOKIE + '=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax',
    EMULATOR_JSESSIONID_COOKIE + '=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax',
    EMULATOR_JSESSIONID_COOKIE +
      '=; Path=' +
      EMULATOR_PORTAL_PATH +
      '; Max-Age=0; HttpOnly; SameSite=Lax',
  ];
}

function htmlResponse(html: string, status = 200, cookies: string[] = []): Response {
  const headers = new Headers();
  headers.set('content-type', HTML_CONTENT_TYPE);
  headers.set('cache-control', 'no-store');
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(html, { status, headers });
}

function textResponse(text: string, status: number): Response {
  const headers = new Headers();
  headers.set('content-type', 'text/plain; charset=utf-8');
  return new Response(text, { status, headers });
}

function xmlResponse(text: string, status = 200, cookies: string[] = []): Response {
  const headers = new Headers();
  headers.set('content-type', 'application/xml;charset=UTF-8');
  headers.set('cache-control', 'no-store');
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(text, { status, headers });
}

function dwrResponse(text: string, status = 200): Response {
  const headers = new Headers();
  headers.set('content-type', 'text/plain; charset=UTF-8');
  headers.set('cache-control', 'no-store');
  return new Response(text, { status, headers });
}

function redirectResponse(location: string, cookies: string[] = []): Response {
  const headers = new Headers();
  headers.set('location', location);
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(null, { status: 302, headers });
}

function jsonResponse(
  body: unknown,
  status = 200,
  cookies: string[] = [],
  extraHeaders: Record<string, string> = {},
): Response {
  const headers = new Headers();
  headers.set('content-type', JSON_CONTENT_TYPE);
  for (const [key, value] of Object.entries(extraHeaders)) headers.set(key, value);
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

function restExceptionBody(
  status: number,
  message: string,
  extras: Partial<RestException> = {},
): RestException {
  return { ...extras, status, message };
}

function restError(status: number, message: string, extras: Partial<RestException> = {}): Response {
  return jsonResponse(restExceptionBody(status, message, extras), status);
}

/** Responses meaning "no hand-written route", as opposed to a missing record. */
const UNROUTED = new WeakSet<Response>();

function notFoundResponse(): Response {
  const response = restError(404, 'Resource not found.');
  UNROUTED.add(response);
  return response;
}

async function readFormData(request: Request): Promise<Record<string, string>> {
  const contentType = (request.headers.get('content-type') ?? '').toLowerCase();
  const result: Record<string, string> = {};

  if (contentType.includes('application/x-www-form-urlencoded')) {
    const text = await request.text();
    const params = new URLSearchParams(text);
    for (const [key, value] of params.entries()) {
      if (result[key] === undefined) result[key] = value;
    }
    return result;
  }

  if (contentType.includes('multipart/form-data')) {
    const formData = await request.formData();
    for (const [key, value] of formData.entries()) {
      if (typeof value === 'string' && result[key] === undefined) result[key] = value;
    }
    return result;
  }

  const text = await request.text();
  if (text) {
    const params = new URLSearchParams(text);
    for (const [key, value] of params.entries()) {
      if (result[key] === undefined) result[key] = value;
    }
  }
  return result;
}

function safeNewLocation(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '';
  if (trimmed.includes('\r') || trimmed.includes('\n')) return '';
  return trimmed;
}

function decodeBase64Utf8(value: string): string | null {
  try {
    const binary = atob(value);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function parseBasicAuthorization(header: string): { username: string; password: string } | null {
  const match = /^Basic\s+(.+)$/i.exec(header.trim());
  if (!match) return null;
  const encoded = match[1];
  if (!encoded) return null;
  const decoded = decodeBase64Utf8(encoded);
  if (decoded === null) return null;
  const colon = decoded.indexOf(':');
  if (colon < 0) return null;
  return { username: decoded.slice(0, colon), password: decoded.slice(colon + 1) };
}

function extractBearerToken(header: string | null): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) return null;
  const token = match[1]?.trim();
  return token ? token : null;
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function getParam(url: URL, name: string): string | null {
  const value = url.searchParams.get(name);
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function getBooleanParam(url: URL, name: string): boolean | null {
  const value = getParam(url, name);
  if (value === null) return null;
  if (value.toLowerCase() === 'true') return true;
  if (value.toLowerCase() === 'false') return false;
  return null;
}

function containsText(value: string | undefined, needle: string): boolean {
  return (value ?? '').toLowerCase().includes(needle.toLowerCase());
}

function equalsIgnoreCase(value: string | undefined, expected: string): boolean {
  return (value ?? '').toLowerCase() === expected.toLowerCase();
}

function parsePagingParams(url: URL, defaultLimit: number): { offset: number; limit: number } | string {
  const offsetRaw = url.searchParams.get('offset');
  const limitRaw = url.searchParams.get('limit');
  let offset = 0;
  let limit = defaultLimit;

  if (offsetRaw !== null && offsetRaw.trim() !== '') {
    if (!/^\d+$/.test(offsetRaw.trim())) return "Invalid 'offset' parameter.";
    offset = Number.parseInt(offsetRaw.trim(), 10);
    if (!Number.isSafeInteger(offset)) return "Invalid 'offset' parameter.";
  }

  if (limitRaw !== null && limitRaw.trim() !== '') {
    if (!/^\d+$/.test(limitRaw.trim())) return "Invalid 'limit' parameter.";
    limit = Number.parseInt(limitRaw.trim(), 10);
    if (!Number.isSafeInteger(limit) || limit <= 0) return "Invalid 'limit' parameter.";
    if (limit > 1000) limit = 1000;
  }

  return { offset, limit };
}

function paginate<T>(
  url: URL,
  items: T[],
  paging: { offset: number; limit: number },
): PagedResults<T> {
  const start = paging.offset;
  const end = start + paging.limit;
  const results = items.slice(start, end);
  const pagingResult: Paging = {};

  if (end < items.length) {
    const nextParams = new URLSearchParams(url.searchParams);
    nextParams.set('offset', String(end));
    nextParams.set('limit', String(paging.limit));
    pagingResult.nextPage = url.pathname + '?' + nextParams.toString();
  }
  if (start > 0) {
    const previousParams = new URLSearchParams(url.searchParams);
    const previousOffset = Math.max(0, start - paging.limit);
    previousParams.set('offset', String(previousOffset));
    previousParams.set('limit', String(paging.limit));
    pagingResult.previousPage = url.pathname + '?' + previousParams.toString();
  }

  return { results: cloneData(results), paging: pagingResult };
}

export class BlackboardEmulator {
  private readonly specResources = new SpecResources();
  readonly store: BlackboardEmulatorStore;
  private server: ReturnType<typeof Bun.serve> | null = null;
  private boundUrl: string | null = null;
  private boundPort: number | null = null;

  constructor(options: BlackboardEmulatorOptions = {}) {
    this.store = options.store ?? new BlackboardEmulatorStore(options);
  }

  get url(): string {
    if (!this.boundUrl) {
      throw new BlackboardError('BlackboardEmulator is not running. Call start() first.');
    }
    return this.boundUrl;
  }

  get port(): number {
    if (this.boundPort === null) {
      throw new BlackboardError('BlackboardEmulator is not running. Call start() first.');
    }
    return this.boundPort;
  }

  get running(): boolean {
    return this.server !== null;
  }

  start(options: StartBlackboardEmulatorOptions = {}): RunningBlackboardEmulator {
    if (this.server) {
      throw new BlackboardError('BlackboardEmulator is already running');
    }

    const hostname = options.hostname ?? '127.0.0.1';
    const requestedPort = options.port ?? 0;

    const server = Bun.serve({
      port: requestedPort,
      hostname,
      fetch: async (request) => {
        try {
          return await this.handle(request);
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error);
          return jsonResponse(restExceptionBody(500, 'Emulator internal error: ' + detail), 500);
        }
      },
    });

    const boundPort = server.port ?? requestedPort;
    const displayHost = hostname === '0.0.0.0' || hostname === '::' ? '127.0.0.1' : hostname;
    this.server = server;
    this.boundPort = boundPort;
    this.boundUrl = 'http://' + displayHost + ':' + String(boundPort);

    return {
      url: this.boundUrl,
      port: boundPort,
      hostname,
      store: this.store,
      server,
      close: () => {
        this.close();
      },
    };
  }

  close(): void {
    if (!this.server) return;
    const server = this.server;
    this.server = null;
    this.boundUrl = null;
    this.boundPort = null;
    void server.stop(true);
  }

  /** Request dispatcher; exposed for direct Request/Response testing. */
  async handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = normalizePath(url.pathname);

    if (path === '/webapps/calendar/calendarData/selectedCalendarEvents' || path.startsWith('/bbcswebdav/')) {
      if (request.method !== 'GET') return textResponse('Method Not Allowed', 405);
      const auth = this.requireStudentSession(request, url);
      if (auth instanceof Response) return auth;
      if (path.startsWith('/bbcswebdav/')) return textResponse('Synthetic course file', 200);
      return jsonResponse([
        {
          id: 'synthetic-event-1',
          title: 'Synthetic assignment due',
          start: '2027-01-10T16:00:00.000Z',
          end: '2027-01-10T16:00:00.000Z',
          calendarId: 'demo',
          calendarName: 'Synthetic course',
          eventType: 'Assignment',
          allDay: false,
        },
      ]);
    }

    if (path.startsWith('/learn/api/public/')) {
      return this.handleRestApi(request, url, path);
    }

    if (path === '/') {
      return this.handleLanding(request);
    }

    if (path === '/webapps/login') {
      return this.handleLoginRoute(request, url);
    }

    if (path === EMULATOR_CATALOG_PATH) {
      return this.handleCatalog(request, url);
    }

    if (path === '/webapps/portal/execute/tabs/tabAction') {
      return this.handlePortalTab(request, url);
    }

    if (path.startsWith('/webapps/portal/dwr_open/call/plaincall/')) {
      return this.handleDwrCall(request, url, path);
    }

    if (path === '/webapps/blackboard/execute/launcher') {
      return this.handleCourseLauncher(request, url);
    }

    if (path === '/webapps/blackboard/content/launchLink.jsp') {
      return this.handleContentLaunchLink(request, url);
    }

    if (path === '/webapps/blackboard/execute/modulepage/view') {
      return this.handleCourseHome(request, url);
    }

    if (path === '/webapps/blackboard/content/listContent.jsp') {
      return this.handleContentList(request, url);
    }

    if (path === '/webapps/blackboard/execute/announcement') {
      return this.handleAnnouncement(request, url);
    }

    if (path === '/webapps/blackboard/execute/staffinfo/manageStaffInfo') {
      return this.handleStaffContacts(request, url);
    }

    if (path === '/webapps/discussionboard/do/conference') {
      return this.handleDiscussions(request, url);
    }

    if (path === '/webapps/assignment/uploadAssignment') {
      return this.handleAssignment(request, url);
    }

    if (path === '/webapps/assignment/download') {
      return this.handleAssignmentDownload(request, url);
    }

    if (path === '/webapps/bb-mygrades-BBLEARN/myGrades' || path === '/webapps/gradebook/do/student/viewGrades') {
      return this.handleMyGrades(request, url);
    }

    if (path === '/webapps/blackboard/execute/course/tools/settings') {
      return this.handleCourseTools(request, url);
    }

    if (path === '/webapps/blackboard/execute/modulepage/viewGroup') {
      return this.handleGroup(request, url);
    }

    if (path === '/webapps/blackboard/execute/viewCalendar') {
      return this.handleGlobalTool(request, url, 'calendar');
    }

    if (path === '/webapps/blackboard/execute/taskEditList') {
      return this.handleGlobalTool(request, url, 'tasks');
    }

    if (path === '/webapps/gradebook/do/student/viewCourses') {
      return this.handleGlobalTool(request, url, 'my-grades');
    }

    if (path === '/webapps/blackboard/execute/myEmailTool') {
      return this.handleGlobalTool(request, url, 'send-email');
    }

    if (path === '/webapps/blackboard/execute/userManager') {
      return this.handleGlobalTool(request, url, 'user-directory');
    }

    if (path === '/webapps/blackboard/execute/addressBook/manage') {
      return this.handleGlobalTool(request, url, 'address-book');
    }

    if (path === '/webapps/blackboard/execute/personalInfo') {
      return this.handleGlobalTool(request, url, 'personal-information');
    }

    if (path === '/webapps/blackboard/execute/nautilus/notificationSettingsCaret') {
      return this.handleGlobalTool(request, url, 'notification-settings');
    }

    if (path === '/webapps/blackboard/execute/nautilus/configureUserGeneralSettings') {
      return this.handleGlobalTool(request, url, 'notification-general');
    }

    if (path === '/webapps/blackboard/execute/nautilus/displayNotificationSettings') {
      return this.handleGlobalTool(request, url, 'notification-course');
    }

    if (path === '/webapps/blackboard/execute/nautilus/configureUserNotificationSettings') {
      return this.handleGlobalTool(request, url, 'notification-bulk');
    }

    if (path === '/webapps/bbgs-goal-performance-BBLEARN/app/progress/program') {
      return this.handleGlobalTool(request, url, 'goal-performance');
    }

    if (path === '/webapps/goal/execute/documentSubDocManagement') {
      return this.handleGlobalTool(request, url, 'goals');
    }

    if (path === '/webapps/blackboard/execute/viewExtendedHelp') {
      return this.handleGlobalTool(request, url, 'generic');
    }

    if (path === '/webapps/api-gateway/launch-auth-management') {
      return htmlResponse(
        '<!DOCTYPE html><html><head><title>Not Found</title></head><body><h1>404 Not Found</h1></body></html>',
        404,
      );
    }

    return htmlResponse(
      '<!DOCTYPE html><html><head><title>Not Found</title></head><body><h1>404 Not Found</h1></body></html>',
      404,
    );
  }

  // --- Public-page routes -------------------------------------------------

  private findSessionFromCookies(request: Request): SyntheticSession | undefined {
    const cookies = parseCookies(request);
    const candidates = [cookies[EMULATOR_SESSION_COOKIE], cookies[EMULATOR_JSESSIONID_COOKIE]];
    for (const id of candidates) {
      if (!id) continue;
      const session = this.store.getSession(id);
      if (session) return session;
    }
    return undefined;
  }

  private resolveOrCreateSession(request: Request): { session: SyntheticSession; created: boolean } {
    const existing = this.findSessionFromCookies(request);
    if (existing) return { session: existing, created: false };
    return { session: this.store.createSession(), created: true };
  }

  private handleLanding(request: Request): Response {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return textResponse('Method Not Allowed', 405);
    }
    const { session, created } = this.resolveOrCreateSession(request);
    const nonce = this.store.issueNonce(session);
    const html = renderLoginPage({ nonce, newLocation: '', announcements: null });
    return htmlResponse(html, 200, created ? sessionCookieHeaders(session.id) : []);
  }

  private async handleLoginRoute(request: Request, url: URL): Promise<Response> {
    const method = request.method.toUpperCase();
    const { session, created } = this.resolveOrCreateSession(request);
    const baseCookies = created ? sessionCookieHeaders(session.id) : [];
    const action = url.searchParams.get('action') ?? '';

    if (method === 'GET' || method === 'HEAD') {
      if (action === 'logout') {
        // Inferred standard Learn logout behavior: invalidate session and redirect to "/".
        this.store.deleteSession(session.id);
        return redirectResponse('/', clearSessionCookieHeaders());
      }

      const newLocation = url.searchParams.get('new_loc') ?? '';
      const nonce = this.store.issueNonce(session);
      const announcements = this.store.maintenanceNotice ? [this.store.maintenanceNotice] : [];
      // Observed: both /webapps/login/ and guest_login render the login page with the
      // System Announcements block; guest_login does not mark the session as guest.
      const html = renderLoginPage({ nonce, newLocation, announcements });
      return htmlResponse(html, 200, baseCookies);
    }

    if (method === 'POST') {
      return this.handleLoginPost(request, session, baseCookies);
    }

    return textResponse('Method Not Allowed', 405);
  }

  private async handleLoginPost(
    request: Request,
    session: SyntheticSession,
    baseCookies: string[],
  ): Promise<Response> {
    let form: Record<string, string>;
    try {
      form = await readFormData(request);
    } catch {
      return htmlResponse(
        '<!DOCTYPE html><html><head><title>Bad Request</title></head><body><h1>Bad Request</h1></body></html>',
        400,
        baseCookies,
      );
    }

    const rawNewLocation = form.new_loc ?? '';
    const announcements = this.store.maintenanceNotice ? [this.store.maintenanceNotice] : [];

    const renderErrorPage = (message: string): Response => {
      const freshNonce = this.store.issueNonce(session);
      const html = renderLoginPage({
        nonce: freshNonce,
        newLocation: safeNewLocation(rawNewLocation),
        errorMessage: message,
        announcements,
      });
      return htmlResponse(html, 200, baseCookies);
    };

    const nonce = form[EMULATOR_NONCE_FIELD] ?? null;
    if (!this.store.validateNonce(session, nonce)) {
      return renderErrorPage(EMULATOR_LOGIN_SESSION_EXPIRED_MESSAGE);
    }

    const action = form.action ?? 'login';

    if (action === 'guest_login') {
      // Synthetic handling for a POSTed guest_login action: stay on the login page,
      // include the maintenance announcement, and do not authenticate the session.
      const freshNonce = this.store.issueNonce(session);
      const html = renderLoginPage({
        nonce: freshNonce,
        newLocation: safeNewLocation(rawNewLocation),
        announcements,
      });
      return htmlResponse(html, 200, baseCookies);
    }

    if (action === 'logout') {
      this.store.deleteSession(session.id);
      return redirectResponse('/', clearSessionCookieHeaders());
    }


    const userName = (form.user_id ?? '').trim();
    const password = form.password ?? '';
    const user = userName && password ? this.store.authenticate(userName, password) : null;

    if (!user) {
      return renderErrorPage(BLACKBOARD_INVALID_LOGIN_MESSAGE);
    }

    session.authenticated = true;
    session.userId = user.id;
    this.store.issueNonce(session);
    const location = safeNewLocation(rawNewLocation) || EMULATOR_GUEST_NEW_LOC_DEFAULT;
    // Observed live behavior: the portal gets its own path-scoped JSESSIONID
    // (/webapps/portal) in addition to the root/login cookies.
    return redirectResponse(location, [...baseCookies, portalSessionCookieHeader(session.id)]);
  }

  private async handleCatalog(request: Request, url: URL): Promise<Response> {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD' && method !== 'POST') {
      return textResponse('Method Not Allowed', 405);
    }
    const session = this.findSessionFromCookies(request);

    if (!session || !session.authenticated) {
      const newLocation = url.pathname + (url.search || '');
      const location = '/webapps/login/?action=guest_login&new_loc=' + encodeURIComponent(newLocation);
      return redirectResponse(location);
    }

    let catalogType = url.searchParams.get('type') ?? 'Course';
    let searchText = (url.searchParams.get('searchText') ?? '').trim();
    let command = url.searchParams.get('command') ?? 'SavedSearch';
    let searchField = url.searchParams.get('searchField') ?? '';
    let searchOperator = url.searchParams.get('searchOperator') ?? 'Contains';
    if (method === 'POST') {
      let form: Record<string, string>;
      try {
        form = await readFormData(request);
      } catch {
        return textResponse('Bad Request', 400);
      }
      catalogType = form.type?.trim() || catalogType;
      searchText = (form.searchText ?? '').trim();
      command = form.command?.trim() || command;
      searchField = form.searchField?.trim() || searchField;
      searchOperator = form.searchOperator?.trim() || searchOperator;
    }

    let courses = this.store.courses.filter((course) => !course.organization);
    if (searchText) {
      const needle = searchText.toLowerCase();
      const matchesOperator = (value: string): boolean => {
        const haystack = value.toLowerCase();
        if (searchOperator === 'Equals') return haystack === needle;
        if (searchOperator === 'StartsWith') return haystack.startsWith(needle);
        if (searchOperator === 'NotBlank') return haystack.trim().length > 0;
        return haystack.includes(needle);
      };
      const courseValues = (course: (typeof courses)[number]): Record<string, string> => ({
        CourseId: course.courseId,
        CourseName: course.name,
        CourseDescription: course.description ?? '',
        Instructor: this.instructorNames(course.id),
        Term: course.termId ? this.store.findTerm(course.termId)?.name ?? course.termId : '',
      });
      // The live GET form sends searchField/searchOperator with
      // command=SavedSearch. The legacy POST NewSearch form only sends
      // searchText and keeps the broad search across ID/name/description.
      const usesField = Boolean(searchField) && (command === 'SavedSearch' || method === 'POST');
      courses = courses.filter((course) => {
        const values = courseValues(course);
        if (usesField) return matchesOperator(values[searchField] ?? '');
        return [course.courseId, course.name, course.description ?? '']
          .some((value) => value.toLowerCase().includes(needle));
      });
    }
    const rows = renderCourseRows(courses, (courseId) => this.instructorNames(courseId));
    return htmlResponse(renderCatalogPage(rows, catalogType, searchText), 200);
  }

  private instructorNames(courseId: string): string {
    const names: string[] = [];
    for (const membership of this.store.memberships) {
      if (membership.courseId !== courseId) continue;
      if ((membership.courseRoleId ?? '').toLowerCase() !== 'instructor') continue;
      const user = this.store.userForId(membership.userId);
      if (!user) continue;
      const display =
        [user.name?.given, user.name?.family].filter(Boolean).join(' ') || user.userName;
      names.push(display);
    }
    return names.join(', ');
  }

  // --- Authenticated student web UI routes -------------------------------

  private requireStudentSession(
    request: Request,
    url: URL,
  ): Response | { session: SyntheticSession; user: User } {
    const session = this.findSessionFromCookies(request);
    if (!session || !session.authenticated || !session.userId) {
      const newLocation = url.pathname + (url.search || '');
      return redirectResponse(
        '/webapps/login/?action=guest_login&new_loc=' + encodeURIComponent(newLocation),
      );
    }
    const user = this.store.userForId(session.userId);
    if (!user) {
      return redirectResponse(
        '/webapps/login/?action=guest_login&new_loc=' +
          encodeURIComponent(url.pathname + (url.search || '')),
      );
    }
    return { session, user };
  }

  private requireCourseForUser(courseId: string | null, userId: string): Course | null {
    if (!courseId) return null;
    const course = this.store.findCourse(courseId);
    if (!course || course.organization) return null;
    const allowed = this.store
      .studentCoursesForUser(userId)
      .some((candidate) => candidate.id === course.id);
    return allowed ? course : null;
  }

  private async handlePortalTab(request: Request, url: URL): Promise<Response> {
    const method = request.method.toUpperCase();
    const auth = this.requireStudentSession(request, url);
    if (auth instanceof Response) return auth;

    const courses = this.store.studentCoursesForUser(auth.user.id);
    const roleFor = (courseId: string): string => {
      const membership = this.store.memberships.find(
        (candidate) => candidate.courseId === courseId && candidate.userId === auth.user.id,
      );
      return membership?.courseRoleId ?? 'Student';
    };
    const courseListHtml = renderPortalCourseListFragment(
      courses.map((course) => ({ id: course.id, name: course.name, role: roleFor(course.id) })),
    );
    const globalAnnouncements = this.store.studentAnnouncementsForCourse(null);
    const whatsNewLinks = courses
      .flatMap((course) =>
        this.store.studentAnnouncementsForCourse(course.id).map((announcement) => ({
          label: course.name + ': ' + announcement.title,
          href:
            '/webapps/blackboard/execute/announcement?method=search&context=course&course_id=' +
            encodeURIComponent(course.id) +
            '&announcementId=' +
            encodeURIComponent(announcement.id),
        })),
      )
      .slice(0, 5);

    if (method === 'POST') {
      let form: Record<string, string>;
      try {
        form = await readFormData(request);
      } catch {
        return textResponse('Bad Request', 400);
      }
      if ((form.action ?? '') !== 'refreshAjaxModule') {
        return textResponse('Method Not Allowed', 405);
      }
      const modId = form.modId ?? '';
      let fragment: string;
      if (modId === '_22_1' || modId === '_3_1') {
        fragment = courseListHtml;
      } else if (modId === '_45_1') {
        fragment = renderPortalModuleLinks(GLOBAL_TOOL_LINKS);
      } else if (modId === '_1_1') {
        fragment = renderPortalAnnouncementModule(globalAnnouncements);
      } else if (modId === '_59_1') {
        fragment = renderPortalModuleLinks([
          {
            label: 'Edit Notification Settings',
            href: '/webapps/blackboard/execute/nautilus/notificationSettingsCaret?action=display',
          },
          { label: 'Actions', href: '#' },
        ]);
      } else if (modId === '_56_1') {
        fragment = renderPortalModuleLinks([
          {
            label: 'Edit Notification Settings',
            href: '/webapps/blackboard/execute/nautilus/notificationSettingsCaret?action=display',
          },
          ...whatsNewLinks,
          { label: 'Actions', href: '#' },
        ]);
      } else {
        fragment = renderPortalNoItems();
      }
      return xmlResponse(renderPortalRefreshXml(fragment), 200);
    }

    if (method !== 'GET' && method !== 'HEAD') {
      return textResponse('Method Not Allowed', 405);
    }

    const requestedTab = url.searchParams.get('tab_tab_group_id') ?? '_1_1';
    const tabGroupId = requestedTab === '_2_1' ? '_2_1' : '_1_1';
    const notificationSettingsLink = {
      label: 'Edit Notification Settings',
      href: '/webapps/blackboard/execute/nautilus/notificationSettingsCaret?action=display',
    };
    const coursesSearchForm = [
      '<form method="post" action="/webapps/blackboard/execute/viewCatalog">',
      '  <input type="hidden" name="type" id="type" value="Course">',
      '  <input type="hidden" name="command" id="command" value="NewSearch">',
      '  <input type="text" name="searchText" id="orgSearchText" value="" size="15">',
      '  <input type="submit" class="button-4" value="Go">',
      '</form>',
    ].join('\n');

    const modules =
      tabGroupId === '_2_1'
        ? [
            {
              id: '_54_1',
              title: 'Course Search',
              extId: 'portal/coursesearch',
              bodyHtml: coursesSearchForm,
            },
            {
              id: '_3_1',
              title: 'My Courses',
              extId: 'learning/advancedcourses',
              bodyHtml: [
                '<a class="moduleDetachLink" href="/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_2_1"></a>',
                '<div class="moduleContent loading">Please wait while the module loads...</div>',
              ].join('\n'),
            },
            {
              id: '_22_1',
              title: 'Course List',
              extId: 'learning/coursetab-courses',
              bodyHtml: [
                '<a class="moduleDetachLink" href="/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_2_1"></a>',
                '<div id="div_22_1" class="moduleContent loading">Please wait while the module loads...</div>',
              ].join('\n'),
            },
            {
              id: '_23_1',
              title: 'Course Catalog',
              extId: 'learning/course-catalog',
              bodyHtml: [
                '<a class="moduleDetachLink" href="/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_2_1"></a>',
                '<div class="moduleContent loading">Please wait while the module loads...</div>',
              ].join('\n'),
            },
          ]
        : [
            {
              id: '_45_1',
              title: 'Tools',
              extId: 'portal/tools/my_institution',
              bodyHtml: renderPortalModuleLinks(GLOBAL_TOOL_LINKS),
            },
            {
              id: '_59_1',
              title: 'Alerts',
              extId: 'platform/nautilus-alerts',
              bodyHtml: renderPortalModuleLinks([
                notificationSettingsLink,
                { label: 'Actions', href: '#' },
              ]),
            },
            {
              id: '_56_1',
              title: "What's New",
              extId: 'platform/nautilus-whats-new',
              bodyHtml: renderPortalModuleLinks([
                notificationSettingsLink,
                ...whatsNewLinks,
                { label: 'Actions', href: '#' },
              ]),
            },
            {
              id: '_1_1',
              title: 'My Announcements',
              extId: 'platform/my-announcements',
              bodyHtml: renderPortalAnnouncementModule(globalAnnouncements),
            },
            {
              id: '_6_1',
              title: 'My Tasks',
              extId: 'platform/my-tasks',
              bodyHtml: renderPortalNoItems('No tasks due.'),
            },
            {
              id: '_3_1',
              title: 'My Courses',
              extId: 'learning/advancedcourses',
              bodyHtml: courseListHtml,
            },
            {
              id: '_71_1',
              title: 'Reports',
              extId: 'bbgs/settingsRptFrmwrk.module.reportlist.title',
              bodyHtml: renderPortalNoItems('No reports.'),
            },
          ];

    const heading = tabGroupId === '_2_1' ? 'Courses' : 'My Institution';
    const html = renderPortalPage({
      activeTabGroupId: tabGroupId,
      pageTitle: heading,
      heading,
      modules,
    });
    return htmlResponse(html, 200);
  }

  private renderDwrException(className: string, message: string): string {
    const safeClass = className.replace(/"/g, '');
    const safeMessage = message.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    return (
      "throw 'allowScriptTagRemoting is false.';\n" +
      '//#DWR-INSERT\n' +
      '//#DWR-REPLY\n' +
      "dwr.engine._remoteHandleException('1','0',{javaClassName:\"" +
      safeClass +
      '\",message:\"' +
      safeMessage +
      '\"});\n'
    );
  }

  private renderDwrReply(
    service: string,
    method: string,
    params: string[],
    userId: string,
  ): string {
    const prologue =
      "throw 'allowScriptTagRemoting is false.';\n//#DWR-INSERT\n//#DWR-REPLY\n";
    const callback = (statements: string[]): string =>
      prologue +
      statements.join('\n') +
      "\ndwr.engine._remoteHandleCallback('1','0',s0);\n";

    if (service === 'NautilusViewService' && method === 'getUnreadCountViewInfo') {
      if (params.length !== 1) {
        return this.renderDwrException('java.lang.Throwable', 'Error');
      }
      return callback([
        'var s0={};var s1={};var s2={};var s3={};var s4=[];',
        's1.blogTotalUnreadCount=2;s1.blogUnreadCount=1;',
        's2.forumTotalUnreadCount=3;s2.forumUnreadCount=1;',
        's3.journalTotalUnreadCount=0;s3.journalUnreadCount=0;',
        's0.blogUnreadInfo=s1;s0.discussionBoardUnreadInfo=s2;s0.journalUnreadInfo=s3;s0.resources=s4;',
      ]);
    }

    if (service === 'NautilusViewService' && method === 'getViewInfo') {
      // Live re-probes with zero, one and two string arguments all returned
      // java.lang.Throwable with message "Error".
      return this.renderDwrException('java.lang.Throwable', 'Error');
    }

    if (service === 'NautilusViewService' && method === 'getEwsViewInfo') {
      if (params.length !== 1) {
        return this.renderDwrException('java.lang.Throwable', 'Error');
      }
      return callback([
        'var s0={};',
        's0.actionsList=null;',
        's0.courseIdToCourseNameMap=null;',
        's0.courseIdToEwsDisplayMap=null;',
        's0.courseIdsList=null;',
        's0.courseLinks=null;',
        's0.ewsIdToEwsDisplayMap=null;',
      ]);
    }

    return this.renderDwrException(
      'java.lang.IllegalArgumentException',
      'Unknown DWR method: ' + service + '.' + method,
    );
  }

  private async handleDwrCall(request: Request, url: URL, path: string): Promise<Response> {
    if (request.method.toUpperCase() !== 'POST') {
      return textResponse('Method Not Allowed', 405);
    }
    const auth = this.requireStudentSession(request, url);
    if (auth instanceof Response) return auth;

    let bodyText = '';
    try {
      bodyText = await request.text();
    } catch {
      bodyText = '';
    }
    const fields: Record<string, string> = {};
    for (const line of bodyText.split(/\r?\n/)) {
      const equals = line.indexOf('=');
      if (equals <= 0) continue;
      const key = line.slice(0, equals).trim();
      const value = line.slice(equals + 1);
      if (key && fields[key] === undefined) fields[key] = value;
    }

    if (fields.httpSessionId && fields.httpSessionId !== auth.session.id) {
      return dwrResponse(this.renderDwrException('java.lang.SecurityException', 'Invalid session'));
    }

    const prefix = '/webapps/portal/dwr_open/call/plaincall/';
    const tail = path.slice(prefix.length);
    if (!tail.endsWith('.dwr')) {
      return dwrResponse(
        this.renderDwrException('java.lang.IllegalArgumentException', 'Invalid DWR endpoint'),
      );
    }
    const base = tail.slice(0, -4);
    const dot = base.indexOf('.');
    const service = dot >= 0 ? base.slice(0, dot) : base;
    const method = dot >= 0 ? base.slice(dot + 1) : '';
    const paramEntries = Object.entries(fields).filter(([key]) => /^c0-param\d+$/.test(key));
    paramEntries.sort(
      (a, b) =>
        Number(a[0].slice('c0-param'.length)) - Number(b[0].slice('c0-param'.length)),
    );
    const params = paramEntries.map(([, raw]) => {
      const colon = raw.indexOf(':');
      return colon >= 0 ? raw.slice(colon + 1) : raw;
    });

    return dwrResponse(this.renderDwrReply(service, method, params, auth.user.id));
  }

  private handleCourseLauncher(request: Request, url: URL): Response {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') return textResponse('Method Not Allowed', 405);
    const auth = this.requireStudentSession(request, url);
    if (auth instanceof Response) return auth;
    const id = url.searchParams.get('id') ?? url.searchParams.get('course_id');
    const course = this.requireCourseForUser(id, auth.user.id);
    if (!course) return htmlResponse('<!DOCTYPE html><html><body>404 Not Found</body></html>', 404);
    return redirectResponse(
      '/webapps/blackboard/execute/modulepage/view?course_id=' +
        encodeURIComponent(course.id) +
        '&cmp_tab_id=_2_1&mode=view',
    );
  }

  private handleContentLaunchLink(request: Request, url: URL): Response {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') return textResponse('Method Not Allowed', 405);
    const auth = this.requireStudentSession(request, url);
    if (auth instanceof Response) return auth;
    const courseId = url.searchParams.get('course_id');
    const course = this.requireCourseForUser(courseId, auth.user.id);
    if (!course) return htmlResponse('<!DOCTYPE html><html><body>404 Not Found</body></html>', 404);

    const tocId = url.searchParams.get('toc_id');
    const toolId = url.searchParams.get('tool_id');
    let target: string | null = null;
    if (tocId) {
      target =
        '/webapps/blackboard/execute/modulepage/view?course_id=' +
        encodeURIComponent(course.id) +
        '&cmp_tab_id=_2_1&mode=view';
    } else if (toolId === '_136_1') {
      target =
        '/webapps/blackboard/execute/announcement?method=search&context=course&course_id=' +
        encodeURIComponent(course.id) +
        '&mode=view';
    } else if (toolId === '_153_1') {
      target =
        '/webapps/blackboard/execute/staffinfo/manageStaffInfo?course_id=' +
        encodeURIComponent(course.id) +
        '&mode=view';
    } else if (toolId === '_144_1') {
      target =
        '/webapps/discussionboard/do/conference?action=list_forums&course_id=' +
        encodeURIComponent(course.id) +
        '&nav=discussion_board_entry&mode=view';
    } else if (toolId === '_9_1') {
      target =
        '/webapps/blackboard/execute/course/tools/settings?dispatch=viewShowHideTool&course_id=' +
        encodeURIComponent(course.id) +
        '&family=course_tools_area&mode=view';
    } else if (toolId === '_158_1') {
      target =
        '/webapps/bb-mygrades-BBLEARN/myGrades?course_id=' +
        encodeURIComponent(course.id) +
        '&stream_name=mygrades&is_stream=false';
    } else if (toolId === '_160_1') {
      target = '/webapps/blackboard/execute/viewExtendedHelp';
    }
    if (!target) {
      target =
        '/webapps/blackboard/content/listContent.jsp?course_id=' +
        encodeURIComponent(course.id) +
        '&mode=view';
    }
    return redirectResponse(target);
  }

  private handleCourseHome(request: Request, url: URL): Response {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') return textResponse('Method Not Allowed', 405);
    const auth = this.requireStudentSession(request, url);
    if (auth instanceof Response) return auth;
    const course = this.requireCourseForUser(url.searchParams.get('course_id'), auth.user.id);
    if (!course) return htmlResponse('<!DOCTYPE html><html><body>404 Not Found</body></html>', 404);
    const rootItems = this.store.studentContentForCourse(course.id, null);
    const groups = this.store.studentGroupsForCourse(course.id);
    const announcements = this.store.studentAnnouncementsForCourse(course.id);
    return htmlResponse(
      renderCourseHomePage({
        course,
        rootItems,
        groups,
        announcementsCount: announcements.length,
      }),
      200,
    );
  }

  private handleContentList(request: Request, url: URL): Response {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') return textResponse('Method Not Allowed', 405);
    const auth = this.requireStudentSession(request, url);
    if (auth instanceof Response) return auth;
    const course = this.requireCourseForUser(url.searchParams.get('course_id'), auth.user.id);
    if (!course) return htmlResponse('<!DOCTYPE html><html><body>404 Not Found</body></html>', 404);

    const requestedContentId = (url.searchParams.get('content_id') ?? '').trim() || null;
    let parentId: string | null = null;
    let contentId: string | null = requestedContentId;
    if (requestedContentId) {
      const item = this.store.studentContent.find(
        (candidate) => candidate.courseId === course.id && candidate.id === requestedContentId,
      );
      if (item?.kind === 'folder') {
        parentId = item.id;
      } else {
        contentId = null;
      }
    }
    const items = this.store.studentContentForCourse(course.id, parentId);
    const assignmentForItem = new Map(
      this.store.studentAssignments
        .filter((assignment) => assignment.courseId === course.id)
        .map((assignment) => [assignment.contentId, assignment] as const),
    );
    const groupForCourse = this.store.studentGroupsForCourse(course.id)[0];
    return htmlResponse(
      renderContentListPage({ course, contentId, parentId, items, assignmentForItem, groupForCourse }),
      200,
    );
  }

  private handleAnnouncement(request: Request, url: URL): Response {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') return textResponse('Method Not Allowed', 405);
    const auth = this.requireStudentSession(request, url);
    if (auth instanceof Response) return auth;

    const courseId = (url.searchParams.get('course_id') ?? '').trim() || null;
    let course: Course | null = null;
    if (courseId) {
      course = this.requireCourseForUser(courseId, auth.user.id);
      if (!course) return htmlResponse('<!DOCTYPE html><html><body>404 Not Found</body></html>', 404);
    }
    const context =
      (url.searchParams.get('context') ?? '').trim() || (course ? 'course' : 'institution');
    const announcements = course
      ? this.store.studentAnnouncementsForCourse(course.id)
      : this.store.studentAnnouncementsForCourse(null);
    const viewChoice = url.searchParams.get('viewChoice') ?? 'all';
    return htmlResponse(
      renderAnnouncementsPage({
        courseId: course?.id ?? null,
        courseName: course?.name ?? null,
        context,
        announcements,
        viewChoice,
      }),
      200,
    );
  }

  private handleStaffContacts(request: Request, url: URL): Response {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') return textResponse('Method Not Allowed', 405);
    const auth = this.requireStudentSession(request, url);
    if (auth instanceof Response) return auth;
    const course = this.requireCourseForUser(url.searchParams.get('course_id'), auth.user.id);
    if (!course) return htmlResponse('<!DOCTYPE html><html><body>404 Not Found</body></html>', 404);
    const contacts = this.store.studentContactsForCourse(course.id);
    return htmlResponse(renderStaffContactsPage({ course, contacts }), 200);
  }

  private handleDiscussions(request: Request, url: URL): Response {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') return textResponse('Method Not Allowed', 405);
    const auth = this.requireStudentSession(request, url);
    if (auth instanceof Response) return auth;
    const course = this.requireCourseForUser(url.searchParams.get('course_id'), auth.user.id);
    if (!course) return htmlResponse('<!DOCTYPE html><html><body>404 Not Found</body></html>', 404);
    const forums = this.store.studentDiscussionsForCourse(course.id);
    return htmlResponse(renderDiscussionsPage({ course, forums }), 200);
  }

  private handleAssignment(request: Request, url: URL): Response {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      return textResponse('Method Not Allowed: synthetic emulator is read-only', 405);
    }
    const auth = this.requireStudentSession(request, url);
    if (auth instanceof Response) return auth;
    const course = this.requireCourseForUser(url.searchParams.get('course_id'), auth.user.id);
    if (!course) return htmlResponse('<!DOCTYPE html><html><body>404 Not Found</body></html>', 404);

    const action = url.searchParams.get('action') ?? '';
    if (action === 'showHistory') {
      const identifier =
        url.searchParams.get('outcome_definition_id') ??
        url.searchParams.get('content_id') ??
        url.searchParams.get('outcome_id') ??
        '';
      let assignment = this.store.findStudentAssignment(course.id, identifier);
      if (!assignment) {
        const outcomeId = url.searchParams.get('outcome_id') ?? '';
        if (outcomeId) assignment = this.store.findStudentAssignment(course.id, outcomeId);
      }
      if (!assignment) {
        return htmlResponse('<!DOCTYPE html><html><body>404 Not Found</body></html>', 404);
      }
      const attempts = assignment.attempts.filter((attempt) => attempt.userId === auth.user.id);
      return htmlResponse(renderAssignmentHistoryPage({ course, assignment, attempts }), 200);
    }

    const contentId = url.searchParams.get('content_id') ?? '';
    const assignment = this.store.findStudentAssignment(course.id, contentId);
    if (!assignment) {
      return htmlResponse('<!DOCTYPE html><html><body>404 Not Found</body></html>', 404);
    }
    const attempts = assignment.attempts.filter((attempt) => attempt.userId === auth.user.id);
    return htmlResponse(renderAssignmentViewPage({ course, assignment, attempts }), 200);
  }

  private handleAssignmentDownload(request: Request, url: URL): Response {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') return textResponse('Method Not Allowed', 405);
    const auth = this.requireStudentSession(request, url);
    if (auth instanceof Response) return auth;
    const course = this.requireCourseForUser(url.searchParams.get('course_id'), auth.user.id);
    if (!course) return htmlResponse('<!DOCTYPE html><html><body>404 Not Found</body></html>', 404);
    const attemptId = url.searchParams.get('attempt_id') ?? '';
    const fileId = url.searchParams.get('file_id') ?? '';
    const assignment = this.store.studentAssignments.find(
      (candidate) =>
        candidate.courseId === course.id &&
        candidate.attempts.some(
          (attempt) =>
            attempt.userId === auth.user.id &&
            attempt.attemptId === attemptId &&
            attempt.fileId === fileId,
        ),
    );
    if (!assignment) {
      return htmlResponse('<!DOCTYPE html><html><body>404 Not Found</body></html>', 404);
    }
    return textResponse('Synthetic attachment content for ' + (url.searchParams.get('fileName') ?? 'file'), 200);
  }

  private handleMyGrades(request: Request, url: URL): Response {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') return textResponse('Method Not Allowed', 405);
    const auth = this.requireStudentSession(request, url);
    if (auth instanceof Response) return auth;
    const courseId = url.searchParams.get('course_id');
    if (!courseId) return redirectResponse('/webapps/gradebook/do/student/viewCourses');
    const course = this.requireCourseForUser(courseId, auth.user.id);
    if (!course) return htmlResponse('<!DOCTYPE html><html><body>404 Not Found</body></html>', 404);

    const columns = this.store.columnsForCourse(course.id);
    const grades = this.store.gradesForUser(course.id, auth.user.id);
    const courseAssignments = this.store.studentAssignments.filter(
      (assignment) => assignment.courseId === course.id,
    );
    const rows: MyGradesRowRender[] = columns.map((column) => {
      const grade = grades.find((candidate) => candidate.columnId === column.id);
      const assignment = column.name.toLowerCase().includes('assignment')
        ? courseAssignments[0]
        : undefined;
      const attempts = assignment
        ? assignment.attempts.filter((attempt) => attempt.userId === auth.user.id)
        : [];
      const historyUrl = assignment
        ? '/webapps/assignment/uploadAssignment?action=showHistory&course_id=' +
          encodeURIComponent(course.id) +
          '&outcome_definition_id=' +
          encodeURIComponent(assignment.contentId) +
          (attempts[0] ? '&outcome_id=' + encodeURIComponent(attempts[0].attemptId) : '')
        : null;
      const submitted = Boolean(grade);
      const due = column.grading?.due ?? '';
      const activityDate = submitted ? attempts[0]?.submittedAt ?? due : due;
      const activityType =
        column.grading?.type === 'Attempts' ? 'Test' : assignment ? 'Assignment' : 'Grade Item';
      return {
        id: column.id,
        title: column.name,
        category: 'Synthetic Category',
        activityDate,
        activityType,
        grade: grade?.text ?? '',
        pointsPossible: String(column.score?.possible ?? ''),
        status: submitted ? 'Graded' : 'Not Submitted',
        submitted,
        upcoming: !submitted,
        historyUrl,
        receiptUrl: submitted
          ? '/webapps/gradebook/do/instructor/viewAttemptReceipts?course_id=' +
            encodeURIComponent(course.id) +
            '&user_id=' +
            encodeURIComponent(auth.user.id) +
            '&is_stream=false'
          : null,
      };
    });

    return htmlResponse(renderMyGradesPage({ course, rows, userId: auth.user.id }), 200);
  }

  private handleCourseTools(request: Request, url: URL): Response {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') return textResponse('Method Not Allowed', 405);
    const auth = this.requireStudentSession(request, url);
    if (auth instanceof Response) return auth;
    const course = this.requireCourseForUser(url.searchParams.get('course_id'), auth.user.id);
    if (!course) return htmlResponse('<!DOCTYPE html><html><body>404 Not Found</body></html>', 404);
    return htmlResponse(
      renderCourseToolsPage({
        course,
        tools: syntheticCourseTools(course.id),
        nonce: this.store.issueNonce(auth.session),
      }),
      200,
    );
  }

  private handleGroup(request: Request, url: URL): Response {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') return textResponse('Method Not Allowed', 405);
    const auth = this.requireStudentSession(request, url);
    if (auth instanceof Response) return auth;
    const course = this.requireCourseForUser(url.searchParams.get('course_id'), auth.user.id);
    if (!course) return htmlResponse('<!DOCTYPE html><html><body>404 Not Found</body></html>', 404);
    const groups = this.store.studentGroupsForCourse(course.id);
    const requestedGroupId = url.searchParams.get('group_id') ?? url.searchParams.get('groupId');
    const group = requestedGroupId
      ? this.store.findStudentGroup(course.id, requestedGroupId)
      : groups[0];
    if (!group) return htmlResponse('<!DOCTYPE html><html><body>404 Not Found</body></html>', 404);
    const assignment = this.store.studentAssignments.find(
      (candidate) => candidate.courseId === course.id && candidate.groupId === group.id,
    );
    return htmlResponse(renderGroupPage({ course, group, assignment }), 200);
  }

  private renderSimpleTable(headers: string[], rows: string[][], id: string): string {
    const head =
      '<tr>' + headers.map((header) => '<th>' + escapeHtml(header) + '</th>').join('') + '</tr>';
    const body = rows
      .map(
        (row) =>
          '<tr>' + row.map((cell) => '<td>' + escapeHtml(cell) + '</td>').join('') + '</tr>',
      )
      .join('');
    return (
      '<table id="' +
      escapeHtml(id) +
      '"><thead>' +
      head +
      '</thead><tbody>' +
      body +
      '</tbody></table>'
    );
  }

  private handleGlobalTool(request: Request, url: URL, kind: string): Response {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') return textResponse('Method Not Allowed', 405);
    const auth = this.requireStudentSession(request, url);
    if (auth instanceof Response) return auth;
    const courses = this.store.studentCoursesForUser(auth.user.id);
    const nonce = this.store.issueNonce(auth.session);

    if (kind === 'calendar') {
      return htmlResponse(renderCalendarPage(), 200);
    }

    if (kind === 'tasks') {
      return htmlResponse(renderTasksPage(nonce), 200);
    }

    if (kind === 'my-grades') {
      // Live /webapps/gradebook/do/student/viewCourses renders the My Blackboard
      // Content shell rather than a course-link table.
      return htmlResponse(renderMyBlackboardContentPage(), 200);
    }

    if (kind === 'send-email') {
      return htmlResponse(renderSendEmailPage(courses), 200);
    }

    if (kind === 'user-directory') {
      return htmlResponse(renderUserDirectoryPage(), 200);
    }

    if (kind === 'address-book') {
      return htmlResponse(renderAddressBookPage(nonce), 200);
    }

    if (kind === 'personal-information') {
      return htmlResponse(renderPersonalInformationPage(auth.user.id), 200);
    }

    if (kind === 'notification-settings') {
      return htmlResponse(renderNotificationSettingsHub(courses), 200);
    }

    if (kind === 'notification-general') {
      return htmlResponse(renderNotificationGeneralSettingsPage(nonce), 200);
    }

    if (kind === 'notification-course') {
      const course = this.requireCourseForUser(url.searchParams.get('course_id'), auth.user.id);
      if (!course) {
        return htmlResponse(
          '<!DOCTYPE html><html><body>404 Not Found</body></html>',
          404,
        );
      }
      const heading = 'Current Notification Setting: ' + course.name;
      return htmlResponse(
        renderNotificationMatrixPage({
          title: heading + ' – Blackboard Learn',
          heading,
          formAction:
            '/webapps/blackboard/execute/nautilus/displayNotificationSettings?action=save',
          formName: 'settingsForm',
          nonce,
          rows: NOTIFICATION_MATRIX_ROWS,
        }),
        200,
      );
    }

    if (kind === 'notification-bulk') {
      const contextType = url.searchParams.get('contextType') ?? '';
      const enrollmentType = url.searchParams.get('enrollmentType') ?? '';
      // Observed live contract: contextType is a case-sensitive Java enum
      // (COURSE); lowercase course/institution and other values render an
      // HTTP 200 Error page instead of a settings matrix.
      if (contextType !== 'COURSE') {
        const value = contextType || 'null';
        return htmlResponse(
          renderStudentErrorPage(
            'No enum constant blackboard.platform.nautilus.internal.NotificationMethodSetting.ContextType.' +
              value,
          ),
          200,
        );
      }
      if (enrollmentType !== 'students' && enrollmentType !== 'student') {
        const value = enrollmentType || 'null';
        return htmlResponse(
          renderStudentErrorPage(
            'No enum constant blackboard.platform.nautilus.internal.NotificationMethodSetting.EnrollmentType.' +
              value,
          ),
          200,
        );
      }
      return htmlResponse(
        renderNotificationMatrixPage({
          title: 'Change Settings – Blackboard Learn',
          heading: 'Change Settings',
          formAction:
            '/webapps/blackboard/execute/nautilus/configureUserNotificationSettings?action=save',
          formName: 'settingsForm',
          nonce,
          rows: NOTIFICATION_MATRIX_ROWS,
        }),
        200,
      );
    }

    if (kind === 'goal-performance') {
      const displayName =
        [auth.user.name?.given, auth.user.name?.family].filter(Boolean).join(' ') ||
        auth.user.userName;
      return htmlResponse(renderGoalPerformancePage(displayName), 200);
    }

    if (kind === 'goals') {
      return htmlResponse(renderGoalsPage(nonce), 200);
    }

    return htmlResponse(
      renderStudentToolPage({
        title: 'Help',
        heading: 'Help',
        bodyHtml:
          '<p>Synthetic Blackboard Learn help page.</p><ul><li><a href="/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1">Home</a></li></ul>',
      }),
      200,
    );
  }

  // --- REST API routes ----------------------------------------------------

  private async handleRestApi(request: Request, url: URL, path: string): Promise<Response> {
    const method = request.method.toUpperCase();

    if (path === '/learn/api/public/v1/oauth2/token') {
      if (method !== 'POST') {
        return restError(405, 'Request method not supported.');
      }
      return this.handleTokenRequest(request, url);
    }

    // Authentication is checked before resource routing so unknown REST paths also
    // return the observed 401 body when unauthenticated.
    const token = extractBearerToken(request.headers.get('authorization'));
    if (!token || !this.store.validateAccessToken(token)) {
      return jsonResponse(restExceptionBody(401, API_UNAUTHENTICATED_MESSAGE), 401);
    }

    const apiMatch = /^\/learn\/api\/public\/(v1|v3)(\/.*)?$/.exec(path);
    if (!apiMatch) {
      return (await this.specResources.handle(request, path)) ?? notFoundResponse();
    }
    const version = apiMatch[1] ?? 'v1';
    const restPath = apiMatch[2] ?? '';
    const segments = restPath
      .split('/')
      .filter((segment) => segment.length > 0)
      .map((segment) => decodeSegment(segment));

    // Hand-written routes win; anything they do not know falls through to the spec handler.
    const spec = request.clone();
    const handWritten = this.routeRestResource(method, url, version, segments);
    if (!UNROUTED.has(handWritten) && handWritten.status !== 405) return handWritten;
    return (await this.specResources.handle(spec, path)) ?? handWritten;
  }

  private handleTokenRequest(request: Request, url: URL): Response {
    const authorization = request.headers.get('authorization');
    if (!authorization) {
      // Observed live body (status is numeric in the live response):
      // {"status":400,"message":"Missing request header 'Authorization' for method parameter of type String","extraInfo":"..."}
      return restError(400, OAUTH_MISSING_AUTHORIZATION_MESSAGE, {
        extraInfo: 'The Authorization header is required for the token endpoint.',
      });
    }

    const basic = parseBasicAuthorization(authorization);
    if (!basic || basic.username !== this.store.apiKey || basic.password !== this.store.apiSecret) {
      // Synthetic OAuth2 client error (not captured live).
      return restError(401, 'Invalid client credentials.', { code: 'invalid_client' });
    }

    const grantType = url.searchParams.get('grant_type');
    if (grantType !== 'client_credentials') {
      // Synthetic OAuth2 grant error (not captured live).
      return restError(
        400,
        "Unsupported or missing grant_type parameter; expected 'client_credentials'.",
        { code: 'unsupported_grant_type' },
      );
    }

    const token = this.store.issueAccessToken(basic.username);
    return jsonResponse(token, 200, [], { 'cache-control': 'no-store', pragma: 'no-cache' });
  }

  private routeRestResource(method: string, url: URL, version: string, segments: string[]): Response {
    if (method !== 'GET') {
      return restError(405, 'Request method not supported.');
    }

    const root = segments[0];

    if (root === 'courses') {
      const courseParam = segments[1];
      if (!courseParam) return this.listCourses(url, version);
      if (segments.length === 2) return this.getCourse(courseParam, version);

      if (segments[2] === 'users') {
        const userId = segments[3];
        if (!userId && segments.length === 3) return this.listCourseUsers(url, courseParam);
        if (userId && segments.length === 4) return this.getCourseUser(url, courseParam, userId);
        return notFoundResponse();
      }

      if (segments[2] === 'gradebook') {
        if (segments[3] === 'columns') {
          const columnParam = segments[4];
          if (!columnParam && segments.length === 4) return this.listGradebookColumns(url, courseParam);
          if (!columnParam) return notFoundResponse();
          if (segments.length === 5) return this.getGradebookColumn(courseParam, columnParam);

          if (segments[5] === 'attempts') {
            const attemptId = segments[6];
            if (!attemptId && segments.length === 6) return this.listAttempts(url, courseParam, columnParam);
            if (attemptId && segments.length === 7) {
              return this.getAttempt(courseParam, columnParam, attemptId);
            }
            return notFoundResponse();
          }

          if (segments[5] === 'users') {
            const userId = segments[6];
            if (!userId && segments.length === 6) return this.listColumnGrades(url, courseParam, columnParam);
            if (userId && segments.length === 7) {
              return this.getColumnGrade(courseParam, columnParam, userId);
            }
            return notFoundResponse();
          }
          return notFoundResponse();
        }

        if (segments[3] === 'users') {
          const userId = segments[4];
          if (userId && segments.length === 5) {
            return this.listGradebookUserGrades(url, courseParam, userId);
          }
        }
      }

      return notFoundResponse();
    }

    if (root === 'users') {
      const userId = segments[1];
      if (!userId) return this.listUsers(url);
      if (segments.length === 2) return this.getUser(userId);
      return notFoundResponse();
    }

    if (root === 'terms') {
      const termId = segments[1];
      if (!termId) return this.listTerms(url);
      if (segments.length === 2) return this.getTerm(termId);
      return notFoundResponse();
    }

    return notFoundResponse();
  }

  private listCourses(url: URL, version: string): Response {
    const paging = parsePagingParams(url, this.store.pageLimit);
    if (typeof paging === 'string') return restError(400, paging);

    const courseId = getParam(url, 'courseId');
    const name = getParam(url, 'name');
    const description = getParam(url, 'description');
    const externalId = getParam(url, 'externalId');
    const dataSourceId = getParam(url, 'dataSourceId');
    const availability = getParam(url, 'availability.available');
    const organization = getBooleanParam(url, 'organization');
    const allowGuests = getBooleanParam(url, 'allowGuests');
    const termParam = getParam(url, 'termId');
    let termId: string | null = null;
    if (termParam) {
      const term = this.store.findTerm(termParam);
      termId = term?.id ?? termParam;
    }

    let items: Course[] = this.store.courses.slice();
    if (courseId) items = items.filter((course) => containsText(course.courseId, courseId));
    if (name) items = items.filter((course) => containsText(course.name, name));
    if (description) items = items.filter((course) => containsText(course.description, description));
    if (externalId) items = items.filter((course) => containsText(course.externalId, externalId));
    if (dataSourceId) items = items.filter((course) => equalsIgnoreCase(course.dataSourceId, dataSourceId));
    if (availability) {
      items = items.filter((course) => equalsIgnoreCase(course.availability?.available, availability));
    }
    if (termId) items = items.filter((course) => course.termId === termId);
    if (organization !== null) items = items.filter((course) => Boolean(course.organization) === organization);
    if (allowGuests !== null) items = items.filter((course) => Boolean(course.allowGuests) === allowGuests);

    if (version === 'v3') {
      items = items.map((course) => ({ ...course, closedComplete: false }));
    }

    return jsonResponse(paginate(url, items, paging));
  }

  private getCourse(courseParam: string, version: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const result = version === 'v3' ? { ...course, closedComplete: false } : course;
    return jsonResponse(result);
  }

  private listUsers(url: URL): Response {
    const paging = parsePagingParams(url, this.store.pageLimit);
    if (typeof paging === 'string') return restError(400, paging);

    const userName = getParam(url, 'userName');
    const externalId = getParam(url, 'externalId');
    const studentId = getParam(url, 'studentId');
    const email = getParam(url, 'contact.email');
    const dataSourceId = getParam(url, 'dataSourceId');

    let items: User[] = this.store.users.slice();
    if (userName) items = items.filter((user) => containsText(user.userName, userName));
    if (externalId) items = items.filter((user) => containsText(user.externalId, externalId));
    if (studentId) items = items.filter((user) => containsText(user.studentId, studentId));
    if (email) items = items.filter((user) => containsText(user.contact?.email, email));
    if (dataSourceId) items = items.filter((user) => equalsIgnoreCase(user.dataSourceId, dataSourceId));

    return jsonResponse(paginate(url, items, paging));
  }

  private getUser(userParam: string): Response {
    const user = this.store.findUser(userParam);
    if (!user) return restError(404, 'User not found: ' + userParam);
    return jsonResponse(user);
  }

  private listTerms(url: URL): Response {
    const paging = parsePagingParams(url, this.store.pageLimit);
    if (typeof paging === 'string') return restError(400, paging);

    const externalId = getParam(url, 'externalId');
    const dataSourceId = getParam(url, 'dataSourceId');
    const availability = getParam(url, 'availability.available');

    let items: Term[] = this.store.terms.slice();
    if (externalId) items = items.filter((term) => containsText(term.externalId, externalId));
    if (dataSourceId) items = items.filter((term) => equalsIgnoreCase(term.dataSourceId, dataSourceId));
    if (availability) {
      items = items.filter((term) => equalsIgnoreCase(term.availability?.available, availability));
    }

    return jsonResponse(paginate(url, items, paging));
  }

  private getTerm(termParam: string): Response {
    const term = this.store.findTerm(termParam);
    if (!term) return restError(404, 'Term not found: ' + termParam);
    return jsonResponse(term);
  }

  private listCourseUsers(url: URL, courseParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const paging = parsePagingParams(url, this.store.pageLimit);
    if (typeof paging === 'string') return restError(400, paging);

    const role = getParam(url, 'role');
    const userFilter = getParam(url, 'userId');
    const expand = getParam(url, 'expand');

    let items = this.store.membershipsForCourse(course.id);
    if (role) {
      items = items.filter((membership) => equalsIgnoreCase(membership.courseRoleId, role));
    }
    if (userFilter) {
      const user = this.store.findUser(userFilter);
      const resolvedUserId = user?.id ?? userFilter;
      items = items.filter((membership) => membership.userId === resolvedUserId);
    }

    if (expand && expand.split(',').map((part) => part.trim().toLowerCase()).includes('user')) {
      items = items.map((membership) => {
        const user = this.store.userForId(membership.userId);
        return user ? { ...membership, user } : membership;
      });
    }

    return jsonResponse(paginate(url, items, paging));
  }

  private getCourseUser(url: URL, courseParam: string, userParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);

    let membership = this.store.findMembership(course.id, userParam);
    if (!membership) return restError(404, 'Course membership not found for user: ' + userParam);

    const expand = getParam(url, 'expand');
    if (expand && expand.split(',').map((part) => part.trim().toLowerCase()).includes('user')) {
      const user = this.store.userForId(membership.userId);
      if (user) membership = { ...membership, user };
    }
    return jsonResponse(membership);
  }

  private listGradebookColumns(url: URL, courseParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const paging = parsePagingParams(url, this.store.pageLimit);
    if (typeof paging === 'string') return restError(400, paging);

    const contentId = getParam(url, 'contentId');
    let items: GradeColumn[] = this.store.columnsForCourse(course.id);
    if (contentId) items = items.filter((column) => column.contentId === contentId);

    return jsonResponse(paginate(url, items, paging));
  }

  private getGradebookColumn(courseParam: string, columnParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const column = this.store.findColumn(course.id, columnParam);
    if (!column) return restError(404, 'Grade column not found: ' + columnParam);
    return jsonResponse(column);
  }

  private listAttempts(url: URL, courseParam: string, columnParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const column = this.store.findColumn(course.id, columnParam);
    if (!column) return restError(404, 'Grade column not found: ' + columnParam);
    const paging = parsePagingParams(url, this.store.pageLimit);
    if (typeof paging === 'string') return restError(400, paging);

    let items: Attempt[] = this.store.attemptsForColumn(course.id, column.id);

    const userFilter = getParam(url, 'userId');
    if (userFilter) {
      const user = this.store.findUser(userFilter);
      const resolvedUserId = user?.id ?? userFilter;
      items = items.filter((attempt) => attempt.userId === resolvedUserId);
    }

    const statusesParam = getParam(url, 'attemptStatuses');
    if (statusesParam) {
      const wanted = statusesParam
        .split(',')
        .map((status) => status.trim().toLowerCase())
        .filter((status) => status.length > 0);
      if (wanted.length > 0) {
        items = items.filter((attempt) => wanted.includes((attempt.status ?? '').toLowerCase()));
      }
    }

    return jsonResponse(paginate(url, items, paging));
  }

  private getAttempt(courseParam: string, columnParam: string, attemptParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const column = this.store.findColumn(course.id, columnParam);
    if (!column) return restError(404, 'Grade column not found: ' + columnParam);
    const attempt = this.store.findAttempt(course.id, column.id, attemptParam);
    if (!attempt) return restError(404, 'Attempt not found: ' + attemptParam);
    return jsonResponse(attempt);
  }

  private listColumnGrades(url: URL, courseParam: string, columnParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const column = this.store.findColumn(course.id, columnParam);
    if (!column) return restError(404, 'Grade column not found: ' + columnParam);
    const paging = parsePagingParams(url, this.store.pageLimit);
    if (typeof paging === 'string') return restError(400, paging);

    let items: Grade[] = this.store.gradesForColumn(course.id, column.id);
    const userFilter = getParam(url, 'userId');
    if (userFilter) {
      const user = this.store.findUser(userFilter);
      const resolvedUserId = user?.id ?? userFilter;
      items = items.filter((grade) => grade.userId === resolvedUserId);
    }

    return jsonResponse(paginate(url, items, paging));
  }

  private getColumnGrade(courseParam: string, columnParam: string, userParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const column = this.store.findColumn(course.id, columnParam);
    if (!column) return restError(404, 'Grade column not found: ' + columnParam);
    const grade = this.store.findGrade(course.id, column.id, userParam);
    if (!grade) return restError(404, 'Grade not found for user: ' + userParam);
    return jsonResponse(grade);
  }

  private listGradebookUserGrades(url: URL, courseParam: string, userParam: string): Response {
    const course = this.store.findCourse(courseParam);
    if (!course) return restError(404, 'Course not found: ' + courseParam);
    const user = this.store.findUser(userParam);
    if (!user) return restError(404, 'User not found: ' + userParam);
    const paging = parsePagingParams(url, this.store.pageLimit);
    if (typeof paging === 'string') return restError(400, paging);

    const items = this.store.gradesForUser(course.id, user.id);
    return jsonResponse(paginate(url, items, paging));
  }
}
