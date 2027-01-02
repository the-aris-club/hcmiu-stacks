/**
 * Request classification for the write lock (ADR 0006). Some POSTs are reads
 * (login, catalog search, module refresh, some DWR calls) and some GET links
 * change state (portal detach_module, new assignment attempts), so both methods
 * are judged against what is known to be read-only.
 */

const READ_PAGES = new Set(
  [
    '/',
    '/webapps/login',
    '/webapps/portal/execute/tabs/tabAction',
    '/webapps/assignment/uploadAssignment',
    '/webapps/assignment/download',
    '/webapps/bb-mygrades-BBLEARN/myGrades',
    '/webapps/bb-social-learning-BBLEARN/execute/mybb',
    '/webapps/bbgs-goal-performance-BBLEARN/app/progress/program',
    '/webapps/api-gateway/launch-auth-management',
    '/webapps/blackboard/content/launchLink.jsp',
    '/webapps/blackboard/content/listContent.jsp',
    '/webapps/blackboard/execute/addressBook/manage',
    '/webapps/blackboard/execute/announcement',
    '/webapps/blackboard/execute/course/tools/settings',
    '/webapps/blackboard/execute/courseMain',
    '/webapps/blackboard/execute/launcher',
    '/webapps/blackboard/execute/modulepage/view',
    '/webapps/blackboard/execute/modulepage/viewGroup',
    '/webapps/blackboard/execute/myEmailTool',
    '/webapps/blackboard/execute/nautilus/configureUserGeneralSettings',
    '/webapps/blackboard/execute/nautilus/configureUserNotificationSettings',
    '/webapps/blackboard/execute/nautilus/displayNotificationSettings',
    '/webapps/blackboard/execute/nautilus/notificationSettingsCaret',
    '/webapps/blackboard/execute/personalInfo',
    '/webapps/blackboard/execute/staffinfo/manageStaffInfo',
    '/webapps/blackboard/execute/taskEditList',
    '/webapps/blackboard/execute/userManager',
    '/webapps/blackboard/execute/viewCalendar',
    '/webapps/blackboard/execute/viewCatalog',
    '/webapps/blackboard/execute/viewExtendedHelp',
    '/webapps/calendar/viewPersonal',
    '/webapps/calendar/calendarData/selectedCalendarEvents',
    '/webapps/discussionboard/do/conference',
    '/webapps/goal/execute/documentSubDocManagement',
    '/webapps/gradebook/do/student/viewCourses',
    '/webapps/gradebook/do/student/viewGrades',
  ].map((path) => path.toLowerCase()),
);

/** Query parameters that select what a page does, with the values that only look. */
const ACTION_PARAMS = ['action', 'cmd', 'command', 'dispatch', 'method'];
const READ_ACTIONS = new Set([
  'display',
  'view',
  'viewShowHideTool',
  'search',
  'showHistory',
  'enter',
  'list',
  'SavedSearch',
  'guest_login',
  // ends only the caller's own session
  'logout',
]);

export function isReadGet(url: string): boolean {
  const { pathname, searchParams } = new URL(url);
  const path = pathname.replace(/(.)\/$/, '$1').toLowerCase();
  if (pathname.startsWith('/bbcswebdav/')) return true;
  if (!READ_PAGES.has(path)) return false;
  // Portal edit and detach actions travel in forwardUrl; return links use index.jsp.
  if (searchParams.getAll('forwardUrl').some((value) => value !== 'index.jsp')) return false;
  return ACTION_PARAMS.every((name) => searchParams.getAll(name).every((value) => READ_ACTIONS.has(value)));
}

const READ_DWR_METHODS = new Set([
  'NautilusViewService.getViewInfo',
  'NautilusViewService.getUnreadCountViewInfo',
  'NautilusViewService.getEwsViewInfo',
]);

export function isReadPost(url: string, body: string): boolean {
  const path = new URL(url).pathname;
  if (path === '/webapps/login/' || path === '/webapps/login') return true;

  const dwr = /^\/webapps\/portal\/dwr_open\/call\/plaincall\/([^/]+)\.dwr$/.exec(path)?.[1];
  if (dwr !== undefined) return READ_DWR_METHODS.has(decodeURIComponent(dwr));

  const params = new URLSearchParams(body);
  if (path === '/webapps/portal/execute/tabs/tabAction') return params.get('action') === 'refreshAjaxModule';
  if (path === '/webapps/blackboard/execute/viewCatalog') return params.get('command') === 'NewSearch';
  return false;
}
