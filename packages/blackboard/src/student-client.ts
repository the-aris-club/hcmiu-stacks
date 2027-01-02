import { BlackboardError, BlackboardHttpError, BlackboardSessionError } from './errors';
import { parseCalendarEvents, type CalendarEvent } from './pages/calendar';
import { parseCatalogPage, type CatalogPage } from './pages/catalog';
import {
  parseAnnouncementsPage,
  parseAssignmentPage,
  parseContentListPage,
  parseCourseHomePage,
  parseCourseToolsPage,
  parseDiscussionsPage,
  parseGroupPage,
  parseMyGradesPage,
  parseStaffContactsPage,
  type AnnouncementPage,
  type AssignmentPage,
  type ContentListPage,
  type CourseHomePage,
  type CourseToolsPage,
  type DiscussionsPage,
  type GroupPage,
  type MyGradesPage,
  type StaffContactsPage,
} from './pages/course';
import {
  buildDwrPlainCallBody,
  parseDwrResponse,
  type DwrCallResult,
  type DwrParam,
} from './pages/dwr';
import {
  parsePortalModuleFragment,
  parsePortalPage,
  unwrapPortalModuleResponse,
  type PortalCourseListing,
  type PortalModuleFragment,
  type PortalPageInfo,
} from './pages/portal';
import { parseStudentToolPage, type StudentToolPage, type StudentToolKind } from './pages/tools';
import { BlackboardClient, type BlackboardRawPage } from './public-client';

/**
 * Authenticated Blackboard Learn student web UI client.
 *
 * This layer sits on top of BlackboardClient's cookie/session handling and is
 * intentionally separate from the Learn REST client. It exposes read-only
 * methods mapped to the authenticated pages observed during REA:
 *
 *   - GET  /webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1
 *   - POST /webapps/portal/execute/tabs/tabAction (refreshAjaxModule)
 *   - POST /webapps/portal/dwr_open/call/plaincall/<Service>.<method>.dwr
 *   - GET  /webapps/blackboard/execute/launcher?type=Course&id=...
 *   - GET  /webapps/blackboard/execute/modulepage/view?course_id=...
 *   - GET  /webapps/blackboard/content/listContent.jsp
 *   - GET  /webapps/blackboard/execute/announcement
 *   - GET  /webapps/blackboard/execute/staffinfo/manageStaffInfo
 *   - GET  /webapps/discussionboard/do/conference
 *   - GET  /webapps/assignment/uploadAssignment?mode=view|action=showHistory
 *   - GET  /webapps/bb-mygrades-BBLEARN/myGrades
 *   - GET  /webapps/blackboard/content/launchLink.jsp?tool_id=_9_1 (course tools
 *     redirecting to /webapps/blackboard/execute/course/tools/settings)
 *   - GET  /webapps/blackboard/execute/modulepage/viewGroup
 *   - GET  /webapps/blackboard/execute/nautilus/notificationSettingsCaret
 *
 * No write endpoints (submit/save/delete/upload/email) are implemented. Forms
 * are parsed into descriptors so callers can inspect them without submitting.
 */

export interface PortalModuleRefreshInput {
  modId: string;
  tabId?: string;
  tabGroupId?: string;
}

export interface PortalModuleRefreshResult extends BlackboardRawPage {
  fragmentHtml: string;
  fragment: PortalModuleFragment;
  courses: PortalCourseListing[];
}

export interface DwrCallOptions {
  page?: string;
  batchId?: string | number;
  callId?: string | number;
}

export interface DwrCallHttpResult<T> extends BlackboardRawPage {
  result: DwrCallResult<T>;
}

function cookiePathMatches(requestPath: string, cookiePath: string): boolean {
  if (requestPath === cookiePath) return true;
  if (!requestPath.startsWith(cookiePath)) return false;
  return cookiePath.endsWith('/') || requestPath.charAt(cookiePath.length) === '/';
}

export class BlackboardStudentClient extends BlackboardClient {
  /**
   * Returns the JSESSIONID value scoped to /webapps/portal (required for DWR).
   * Falls back to any JSESSIONID cookie only when no portal-scoped cookie exists.
   */
  getPortalSessionId(): string | null {
    const portalPath = new URL('/webapps/portal/dwr_open/call/plaincall/NautilusViewService.getUnreadCountViewInfo.dwr', this.baseUrl).pathname;
    const jsessionCookies = this.cookieJar
      .snapshot()
      .filter((cookie) => cookie.name === 'JSESSIONID');
    const scoped = jsessionCookies
      .filter((cookie) => cookiePathMatches(portalPath, cookie.path))
      .sort((a, b) => b.path.length - a.path.length);
    if (scoped[0]) return scoped[0].value;
    return jsessionCookies[0]?.value ?? null;
  }

  /** Fetches an authenticated portal tab page (default: institution/IU tab _1_1). */
  async fetchPortal(tabGroupId = '_1_1'): Promise<BlackboardRawPage & { portal: PortalPageInfo }> {
    const raw = await this.fetchAuthenticated(
      '/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=' + encodeURIComponent(tabGroupId),
    );
    return { ...raw, portal: parsePortalPage(raw.html, raw.url) };
  }

  /** Refreshes a lazy portal module using the observed refreshAjaxModule POST contract. */
  async refreshPortalModule(input: PortalModuleRefreshInput): Promise<PortalModuleRefreshResult> {
    const tabGroupId = input.tabGroupId ?? input.tabId ?? '_1_1';
    const body = new URLSearchParams();
    body.set('action', 'refreshAjaxModule');
    body.set('modId', input.modId);
    body.set('tabId', input.tabId ?? tabGroupId);
    body.set('tab_tab_group_id', tabGroupId);
    const raw = await this.fetchAuthenticated('/webapps/portal/execute/tabs/tabAction', {
      method: 'POST',
      headers: {
        accept: 'application/xml, text/xml, */*',
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
    const fragmentHtml = unwrapPortalModuleResponse(raw.html);
    const fragment = parsePortalModuleFragment(fragmentHtml);
    return { ...raw, fragmentHtml, fragment, courses: fragment.courses };
  }

  /** Refreshes the Courses tab course-list module (_22_1) and returns its listings. */
  async fetchCourseList(): Promise<PortalModuleRefreshResult> {
    return this.refreshPortalModule({ modId: '_22_1', tabId: '_2_1', tabGroupId: '_2_1' });
  }

  /** Follows the course launcher redirect to the course home/menu page. */
  async fetchCourseHome(courseId: string): Promise<BlackboardRawPage & { course: CourseHomePage }> {
    const raw = await this.fetchAuthenticated(
      '/webapps/blackboard/execute/launcher?type=Course&id=' +
        encodeURIComponent(courseId) +
        '&url=',
    );
    return { ...raw, course: parseCourseHomePage(raw.html, raw.url) };
  }

  /** Fetches a course content list (root when contentId is omitted; folder otherwise). */
  async fetchContentList(
    courseId: string,
    contentId?: string,
  ): Promise<BlackboardRawPage & { content: ContentListPage }> {
    let path =
      '/webapps/blackboard/content/listContent.jsp?course_id=' +
      encodeURIComponent(courseId) +
      '&mode=view';
    if (contentId) path += '&content_id=' + encodeURIComponent(contentId);
    const raw = await this.fetchAuthenticated(path);
    return { ...raw, content: parseContentListPage(raw.html, raw.url) };
  }

  /** Fetches course-scoped announcements. */
  async fetchAnnouncements(
    courseId: string,
    viewChoice = 'all',
  ): Promise<BlackboardRawPage & { announcements: AnnouncementPage }> {
    const raw = await this.fetchAuthenticated(
      '/webapps/blackboard/execute/announcement?method=search&context=course&course_id=' +
        encodeURIComponent(courseId) +
        '&viewChoice=' +
        encodeURIComponent(viewChoice) +
        '&mode=view',
    );
    return { ...raw, announcements: parseAnnouncementsPage(raw.html, raw.url) };
  }

  /** Fetches institution-wide announcements shown in the IU portal/global tools. */
  async fetchGlobalAnnouncements(
    viewChoice = 'all',
  ): Promise<BlackboardRawPage & { announcements: AnnouncementPage }> {
    const raw = await this.fetchAuthenticated(
      '/webapps/blackboard/execute/announcement?method=search&context=institution&viewChoice=' +
        encodeURIComponent(viewChoice),
    );
    return { ...raw, announcements: parseAnnouncementsPage(raw.html, raw.url) };
  }

  /** Fetches the Staff Contacts page for a course. */
  async fetchStaffContacts(
    courseId: string,
  ): Promise<BlackboardRawPage & { contacts: StaffContactsPage }> {
    const raw = await this.fetchAuthenticated(
      '/webapps/blackboard/execute/staffinfo/manageStaffInfo?course_id=' +
        encodeURIComponent(courseId) +
        '&mode=view',
    );
    return { ...raw, contacts: parseStaffContactsPage(raw.html, raw.url) };
  }

  /** Fetches the course Discussion Board listing page. */
  async fetchDiscussions(
    courseId: string,
  ): Promise<BlackboardRawPage & { discussions: DiscussionsPage }> {
    const raw = await this.fetchAuthenticated(
      '/webapps/discussionboard/do/conference?action=list_forums&course_id=' +
        encodeURIComponent(courseId) +
        '&nav=discussion_board_entry&mode=view',
    );
    return { ...raw, discussions: parseDiscussionsPage(raw.html, raw.url) };
  }

  /** Fetches an assignment's read-only view page (including its upload form descriptor). */
  async fetchAssignment(
    courseId: string,
    contentId: string,
    groupId?: string,
  ): Promise<BlackboardRawPage & { assignment: AssignmentPage }> {
    let path =
      '/webapps/assignment/uploadAssignment?content_id=' +
      encodeURIComponent(contentId) +
      '&course_id=' +
      encodeURIComponent(courseId);
    if (groupId) path += '&group_id=' + encodeURIComponent(groupId);
    path += '&mode=view';
    const raw = await this.fetchAuthenticated(path);
    return { ...raw, assignment: parseAssignmentPage(raw.html, raw.url) };
  }

  /** Fetches submission history/attempts for a My Grades outcome or assignment content id. */
  async fetchAssignmentHistory(
    courseId: string,
    outcomeDefinitionId: string,
    outcomeId?: string,
  ): Promise<BlackboardRawPage & { assignment: AssignmentPage }> {
    let path =
      '/webapps/assignment/uploadAssignment?action=showHistory&course_id=' +
      encodeURIComponent(courseId) +
      '&outcome_definition_id=' +
      encodeURIComponent(outcomeDefinitionId);
    if (outcomeId) path += '&outcome_id=' + encodeURIComponent(outcomeId);
    path += '&mode=view';
    const raw = await this.fetchAuthenticated(path);
    return { ...raw, assignment: parseAssignmentPage(raw.html, raw.url) };
  }

  /** Calendar events in a time window (observed JSON endpoint of the web calendar). */
  async fetchCalendarEvents(from: Date, to: Date): Promise<CalendarEvent[]> {
    const raw = await this.fetchAuthenticated(
      `/webapps/calendar/calendarData/selectedCalendarEvents?start=${from.getTime()}&end=${to.getTime()}`,
    );
    return parseCalendarEvents(raw.html);
  }

  /**
   * Downloads a course file from a /bbcswebdav/ link on this host. The link shape
   * is observed; the download response itself is inferred.
   */
  async downloadFile(href: string, options: { maxBytes?: number } = {}): Promise<{ bytes: Uint8Array; contentType: string | null; url: string }> {
    const maxBytes = options.maxBytes ?? 50 * 1024 * 1024;
    const origin = new URL(this.baseUrl).origin;
    let url = new URL(href, this.baseUrl + '/');
    for (let hop = 0; hop < 5; hop += 1) {
      if (url.origin !== origin || !url.pathname.startsWith('/bbcswebdav/')) {
        throw new BlackboardError('Refusing to download from outside /bbcswebdav/ on this host: ' + url.pathname);
      }
      const response = await this.fetchRawResponse(url.toString());
      const location = response.headers.get('location');
      if (response.status >= 300 && response.status < 400 && location) {
        url = new URL(location, url);
        continue;
      }
      if (!response.ok) {
        throw new BlackboardHttpError({ status: response.status, method: 'GET', url: url.toString() });
      }
      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
        size += chunk.byteLength;
        if (size > maxBytes) throw new BlackboardError(`Download exceeds ${maxBytes} bytes`);
        chunks.push(chunk);
      }
      const bytes = new Uint8Array(size);
      chunks.reduce((offset, chunk) => (bytes.set(chunk, offset), offset + chunk.byteLength), 0);
      return { bytes, contentType: response.headers.get('content-type'), url: url.toString() };
    }
    throw new BlackboardError('Too many redirects while downloading');
  }

  /** Fetches the My Grades page for a course. */
  async fetchMyGrades(courseId: string): Promise<BlackboardRawPage & { grades: MyGradesPage }> {
    const raw = await this.fetchAuthenticated(
      '/webapps/bb-mygrades-BBLEARN/myGrades?course_id=' +
        encodeURIComponent(courseId) +
        '&stream_name=mygrades&is_stream=false',
    );
    return { ...raw, grades: parseMyGradesPage(raw.html, raw.url) };
  }

  /**
   * Fetches a course's Tools page through the observed launchLink redirect.
   * Direct /course/tools/settings?dispatch=view with the old guessed
   * parameters returns an HTTP 200 Error page on live Learn.
   */
  async fetchCourseTools(
    courseId: string,
  ): Promise<BlackboardRawPage & { tools: CourseToolsPage }> {
    const raw = await this.fetchAuthenticated(
      '/webapps/blackboard/content/launchLink.jsp?course_id=' +
        encodeURIComponent(courseId) +
        '&tool_id=_9_1&tool_type=TOOL&mode=view',
    );
    return { ...raw, tools: parseCourseToolsPage(raw.html, raw.url) };
  }

  /** Fetches a group site page (group_id is optional only in the synthetic emulator). */
  async fetchGroup(
    courseId: string,
    groupId?: string,
  ): Promise<BlackboardRawPage & { group: GroupPage }> {
    let path =
      '/webapps/blackboard/execute/modulepage/viewGroup?course_id=' +
      encodeURIComponent(courseId);
    if (groupId) path += '&group_id=' + encodeURIComponent(groupId);
    path += '&mode=view';
    const raw = await this.fetchAuthenticated(path);
    return { ...raw, group: parseGroupPage(raw.html, raw.url) };
  }

  /** Fetches and parses any authenticated global student tool page. */
  async fetchTool(
    pathOrUrl: string,
    kind: StudentToolKind = 'generic',
  ): Promise<BlackboardRawPage & { tool: StudentToolPage }> {
    const raw = await this.fetchAuthenticated(pathOrUrl);
    return { ...raw, tool: parseStudentToolPage(raw.html, raw.url, kind) };
  }

  /** Notification hub: general settings, per-course links, bulk settings link. */
  async fetchNotificationSettings(): Promise<BlackboardRawPage & { tool: StudentToolPage }> {
    return this.fetchTool(
      '/webapps/blackboard/execute/nautilus/notificationSettingsCaret?action=display',
      'notification-settings',
    );
  }

  async fetchNotificationGeneralSettings(): Promise<BlackboardRawPage & { tool: StudentToolPage }> {
    return this.fetchTool(
      '/webapps/blackboard/execute/nautilus/configureUserGeneralSettings?action=display',
      'notification-general',
    );
  }

  async fetchNotificationCourseSettings(
    courseId: string,
  ): Promise<BlackboardRawPage & { tool: StudentToolPage }> {
    return this.fetchTool(
      '/webapps/blackboard/execute/nautilus/displayNotificationSettings?action=display&course_id=' +
        encodeURIComponent(courseId),
      'notification-course',
    );
  }

  async fetchNotificationBulkSettings(): Promise<BlackboardRawPage & { tool: StudentToolPage }> {
    return this.fetchTool(
      '/webapps/blackboard/execute/nautilus/configureUserNotificationSettings?action=display&contextType=COURSE&enrollmentType=students',
      'notification-bulk',
    );
  }

  /**
   * Submits the legacy catalog NewSearch form read-only via POST.
   * Live Learn also renders a GET #searchForm[name=myForm] with
   * command=SavedSearch; both paths were verified read-only live.
   */
  async searchCatalog(
    searchText: string,
    type = 'Course',
  ): Promise<BlackboardRawPage & { catalog: CatalogPage; searchText: string }> {
    const body = new URLSearchParams();
    body.set('type', type);
    body.set('command', 'NewSearch');
    body.set('searchText', searchText);
    const raw = await this.fetchAuthenticated('/webapps/blackboard/execute/viewCatalog', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    return { ...raw, catalog: parseCatalogPage(raw.html), searchText };
  }

  /**
   * Submits the live catalog GET form contract
   * (#searchForm[name=myForm], command=SavedSearch) read-only.
   */
  async browseCatalog(
    searchText: string,
    type = 'Course',
    searchField = 'CourseName',
    searchOperator = 'Contains',
  ): Promise<BlackboardRawPage & { catalog: CatalogPage; searchText: string }> {
    const query = new URLSearchParams();
    query.set('type', type);
    query.set('command', 'SavedSearch');
    query.set('searchField', searchField);
    query.set('searchOperator', searchOperator);
    query.set('searchText', searchText);
    const raw = await this.fetchAuthenticated(
      '/webapps/blackboard/execute/viewCatalog?' + query.toString(),
    );
    return { ...raw, catalog: parseCatalogPage(raw.html), searchText };
  }

  /**
   * Calls a Blackboard DWR plaincall endpoint using the portal-scoped JSESSIONID.
   * Returns the parsed DWR callback/exception result without evaluating script.
   */
  async dwrCall<T = unknown>(
    service: string,
    method: string,
    params: DwrParam[] = [],
    options: DwrCallOptions = {},
  ): Promise<DwrCallHttpResult<T>> {
    const sessionId = this.getPortalSessionId();
    const defaultPage = '/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1';
    if (!sessionId) {
      throw new BlackboardSessionError(
        'Blackboard portal session cookie (JSESSIONID) is missing',
        this.resolveUrl(defaultPage),
      );
    }
    const body = buildDwrPlainCallBody({
      scriptName: service,
      methodName: method,
      params,
      page: options.page ?? defaultPage,
      httpSessionId: sessionId,
      scriptSessionId: '1' + String(Math.floor(Math.random() * 1_000_000_000)),
      batchId: options.batchId ?? 1,
      callId: options.callId ?? 0,
    });
    const path =
      '/webapps/portal/dwr_open/call/plaincall/' +
      encodeURIComponent(service) +
      '.' +
      encodeURIComponent(method) +
      '.dwr';
    const raw = await this.fetchAuthenticated(path, {
      method: 'POST',
      headers: { accept: 'text/javascript, */*', 'content-type': 'text/plain' },
      body,
    });
    return { ...raw, result: parseDwrResponse<T>(raw.html) };
  }

  /**
   * Nautilus unread counters (blogs, discussion board, journals, resources).
   * Live observed behavior: a zero-argument call returns a Throwable/servlet
   * Error; passing one course id returns the counters object.
   */
  async fetchUnreadCounts(courseId: string): Promise<DwrCallHttpResult<Record<string, unknown>>> {
    return this.dwrCall<Record<string, unknown>>(
      'NautilusViewService',
      'getUnreadCountViewInfo',
      [courseId],
    );
  }

  /** Nautilus course view info (notifications/sourceInfo/resources/userId/refreshTimestamp). */
  async fetchViewInfo(courseId: string): Promise<DwrCallHttpResult<Record<string, unknown>>> {
    return this.dwrCall<Record<string, unknown>>('NautilusViewService', 'getViewInfo', [courseId]);
  }

  /**
   * Nautilus EWS view info (observed all-null fields on live).
   * Requires one course id; zero arguments or more than one argument throw.
   */
  async fetchEwsViewInfo(courseId: string): Promise<DwrCallHttpResult<Record<string, unknown>>> {
    return this.dwrCall<Record<string, unknown>>('NautilusViewService', 'getEwsViewInfo', [courseId]);
  }
}
