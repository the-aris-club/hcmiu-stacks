import type { Course } from '../types';
import type {
  SyntheticAnnouncement,
  SyntheticAssignment,
  SyntheticAssignmentAttempt,
  SyntheticContentItem,
  SyntheticDiscussionForum,
  SyntheticGroup,
  SyntheticStaffContact,
} from './state';
import { escapeHtml } from './templates';

/**
 * Synthetic HTML renderers for the authenticated Blackboard Learn student UI.
 *
 * Markup mirrors the structure observed during read-only REA (portal tabs,
 * module ids, content_listContainer items, announcementList, uploadAssignmentForm,
 * currentAttempt_*, gradeTableNew rows, course tools links and group modules).
 * All data is fake and every interactive endpoint is intentionally read-only.
 */

export const STUDENT_UI_TITLE = 'Blackboard Learn';

export interface PortalTabRenderInfo {
  id: string;
  label: string;
  tabGroupId: string;
}

export interface PortalModuleRenderInfo {
  id: string;
  title: string;
  extId?: string;
  /** HTML fragment placed inside div.moduleContent. */
  bodyHtml: string;
}

export interface GlobalToolLink {
  label: string;
  href: string;
}

export const GLOBAL_TOOL_LINKS: GlobalToolLink[] = [
  {
    label: 'Announcements',
    href: '/webapps/blackboard/execute/announcement?method=search&context=mybb&handle=my_announcements&tabId=_1_1',
  },
  {
    label: 'Calendar',
    href: '/webapps/blackboard/execute/viewCalendar?calcontext=personal&view=day&filter=showAll&tabId=_1_1',
  },
  {
    label: 'Tasks',
    href: '/webapps/blackboard/execute/taskEditList?tabId=_1_1',
  },
  {
    label: 'My Grades',
    href: '/webapps/gradebook/do/student/viewCourses?tabId=_1_1',
  },
  {
    label: 'Send Email',
    href: '/webapps/blackboard/execute/myEmailTool?tabId=_1_1',
  },
  {
    label: 'User Directory',
    href: '/webapps/blackboard/execute/userManager?context=Directory&actionString=Directory&tabId=_1_1',
  },
  {
    label: 'Address Book',
    href: '/webapps/blackboard/execute/addressBook/manage?action=display&nav_item=my_addressbook&tabId=_1_1',
  },
  {
    label: 'Personal Information',
    href: '/webapps/blackboard/execute/personalInfo?tabId=_1_1',
  },
  {
    label: 'Goal Performance',
    href: '/webapps/bbgs-goal-performance-BBLEARN/app/progress/program/?tabId=_1_1',
  },
  {
    label: 'Goals',
    href: '/webapps/goal/execute/documentSubDocManagement?cmd=enter&tabId=_1_1',
  },
  {
    label: 'Application Authorization',
    href: '/webapps/api-gateway/launch-auth-management?tabId=_1_1',
  },
];

function anchor(label: string, href: string, id?: string): string {
  const idAttr = id ? ' id="' + escapeHtml(id) + '"' : '';
  return '<a' + idAttr + ' href="' + escapeHtml(href) + '">' + escapeHtml(label) + '</a>';
}

export function renderPortalTabs(activeTabGroupId: string): string {
  const tabs: PortalTabRenderInfo[] = [
    { id: 'IU', label: 'IU', tabGroupId: '_1_1' },
    { id: 'Courses.label', label: 'Courses', tabGroupId: '_2_1' },
  ];
  const cells = tabs
    .map((tab) => {
      const href = '/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=' + tab.tabGroupId;
      const active = tab.tabGroupId === activeTabGroupId;
      return (
        '<td id="' +
        escapeHtml(tab.id) +
        '" class="' +
        (active ? 'active' : '') +
        '"><a href="' +
        escapeHtml(href) +
        '"' +
        (active ? ' class="active" aria-current="true"' : '') +
        '>' +
        escapeHtml(tab.label) +
        '</a></td>'
      );
    })
    .join('');
  return '<table id="appTabList" role="presentation"><tr>' + cells + '</tr></table>';
}

export function renderPortalPage(options: {
  activeTabGroupId: string;
  pageTitle: string;
  heading: string;
  modules: PortalModuleRenderInfo[];
}): string {
  const modulesHtml = options.modules
    .map((module) => {
      const extComment = module.extId ? '<!-- extid:' + escapeHtml(module.extId) + ' -->' : '';
      return [
        '<div class="portlet" id="module:' + escapeHtml(module.id) + '">',
        extComment,
        '  <div class="moduleTitle"><h2>' + escapeHtml(module.title) + '</h2></div>',
        '  <div class="moduleContent">',
        module.bodyHtml,
        '  </div>',
        '</div>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <title>' + escapeHtml(STUDENT_UI_TITLE) + ' - ' + escapeHtml(options.pageTitle) + '</title>',
    '</head>',
    '<body class="portal-page">',
    '<header class="global-nav">',
    '  <a href="/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1">Home</a>',
    '  <a href="/webapps/blackboard/execute/viewExtendedHelp">Help</a>',
    '  <a href="/webapps/login/?action=logout">Logout</a>',
    '</header>',
    renderPortalTabs(options.activeTabGroupId),
    '<div id="content">',
    '  <h1 class="hideoff hideFromQuickLinks">Open Quick Links</h1>',
    '  <h2 class="hideFromQuickLinks">Page Landmarks</h2>',
    '  <h1 class="hideoff">' + escapeHtml(options.heading) + '</h1>',
    modulesHtml,
    '</div>',
    '</body>',
    '</html>',
  ].join('\n');
}

export function renderPortalModuleLinks(links: GlobalToolLink[]): string {
  const items = links
    .map((link) => '<li>' + anchor(link.label, link.href) + '</li>')
    .join('\n');
  return '<ul class="portletList-img">\n' + items + '\n</ul>';
}

export function renderPortalAnnouncementModule(announcements: SyntheticAnnouncement[]): string {
  if (announcements.length === 0) return '<div class="noItems">No announcements.</div>';
  return renderPortalModuleLinks(
    announcements.map((announcement) => ({
      label: announcement.title,
      href:
        '/webapps/blackboard/execute/announcement?method=search&context=institution&announcementId=' +
        announcement.id,
    })),
  );
}

export function renderPortalNoItems(message = 'No items.'): string {
  return '<div class="noItems">' + escapeHtml(message) + '</div>';
}

export interface PortalCourseListRenderInfo {
  id: string;
  name: string;
  role: string;
  instructor?: string | null;
}

export function renderPortalCourseListFragment(courses: PortalCourseListRenderInfo[]): string {
  if (courses.length === 0) {
    return '<div class="noItems">No courses found.</div>\n<div id="_22_1termCourses_noterm"></div>';
  }
  const groups = new Map<string, PortalCourseListRenderInfo[]>();
  for (const course of courses) {
    const role = course.role || 'Student';
    const existing = groups.get(role);
    if (existing) existing.push(course);
    else groups.set(role, [course]);
  }
  const sections = [...groups.entries()]
    .map(([role, groupCourses]) => {
      const items = groupCourses
        .map((course) => {
          const href =
            '/webapps/blackboard/execute/launcher?type=Course&id=' +
            encodeURIComponent(course.id) +
            '&url=';
          const instructor = (course.instructor || 'Demo Instructor').replace(/;+$/g, '');
          return [
            '<li>',
            "  <img alt='' src='/images/ci/icons/bookopen_li.gif' width='12' height='12' />",
            '  ' + anchor(course.name, href),
            '  <div class="courseInformation">',
            '    <span class="courseRole">Instructor:</span>',
            '    <span class="name">' + escapeHtml(instructor + ';') + '</span>',
            '  </div>',
            '</li>',
          ].join('\n');
        })
        .join('\n');
      return [
        '<h3>Courses where you are: ' + escapeHtml(role) + '</h3>',
        '<ul class="portletList-img courseListing coursefakeclass " dir="ltr">',
        items,
        '</ul>',
      ].join('\n');
    })
    .join('\n');
  return [
    '<div class="noItems" style="display:none">All of your courses are hidden.</div>',
    '<div id="_22_1termCourses_noterm">',
    sections,
    '</div>',
  ].join('\n');
}

export function renderPortalRefreshXml(fragmentHtml: string): string {
  const safe = fragmentHtml.replace(/]]>/g, ']]]]><![CDATA[>');
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<contents><![CDATA[' +
    safe +
    ']]></contents>'
  );
}

export interface CourseMenuItemRender {
  label: string;
  href: string;
}

export function renderCourseHomePage(options: {
  course: Course;
  rootItems: SyntheticContentItem[];
  groups: SyntheticGroup[];
  announcementsCount: number;
}): string {
  const courseId = options.course.id;
  const firstFolder = options.rootItems.find((item) => item.kind === 'folder');
  const contentHref =
    '/webapps/blackboard/content/listContent.jsp?course_id=' +
    encodeURIComponent(courseId) +
    (firstFolder ? '&content_id=' + encodeURIComponent(firstFolder.id) : '') +
    '&mode=view';
  const menu: CourseMenuItemRender[] = [
    {
      label: 'Home Page',
      href:
        '/webapps/blackboard/content/launchLink.jsp?course_id=' +
        encodeURIComponent(courseId) +
        '&toc_id=_home&mode=view&mode=view',
    },
    {
      label: 'Announcements',
      href:
        '/webapps/blackboard/content/launchLink.jsp?course_id=' +
        encodeURIComponent(courseId) +
        '&tool_id=_136_1&tool_type=TOOL&mode=view',
    },
    {
      label: 'Staff Contacts',
      href:
        '/webapps/blackboard/content/launchLink.jsp?course_id=' +
        encodeURIComponent(courseId) +
        '&tool_id=_153_1&tool_type=TOOL&mode=view',
    },
    {
      label: 'Discussions',
      href:
        '/webapps/blackboard/content/launchLink.jsp?course_id=' +
        encodeURIComponent(courseId) +
        '&tool_id=_144_1&tool_type=TOOL&mode=view',
    },
    {
      label: 'Assignments',
      href: contentHref,
    },
    {
      label: 'Tools',
      href:
        '/webapps/blackboard/content/launchLink.jsp?course_id=' +
        encodeURIComponent(courseId) +
        '&tool_id=_9_1&tool_type=TOOL&mode=view',
    },
    {
      label: 'My Grades',
      href:
        '/webapps/blackboard/content/launchLink.jsp?course_id=' +
        encodeURIComponent(courseId) +
        '&tool_id=_158_1&tool_type=TOOL&mode=view',
    },
    {
      label: 'Help',
      href:
        '/webapps/blackboard/content/launchLink.jsp?course_id=' +
        encodeURIComponent(courseId) +
        '&tool_id=_160_1&tool_type=TOOL&mode=view',
    },
  ];
  if (options.groups.length > 0) {
    const group = options.groups[0]!;
    menu.splice(1, 0, {
      label: 'My Groups',
      href:
        '/webapps/blackboard/execute/modulepage/viewGroup?course_id=' +
        encodeURIComponent(courseId) +
        '&group_id=' +
        encodeURIComponent(group.id),
    });
  }

  return renderStudentShell({
    title: 'Home Page - ' + options.course.name,
    heading: 'Home Page',
    body: [
      '<nav id="courseMenu" aria-label="Course menu">',
      '  <ul id="courseMenuPalette_contents">',
      ...menu.map((item) => '    <li>' + anchor(item.label, item.href) + '</li>'),
      '  </ul>',
      '</nav>',
      '<section id="courseHomeContent">',
      '  <p>' + escapeHtml(options.course.name) + '</p>',
      '  <p>' + escapeHtml(options.course.description ?? '') + '</p>',
      '  <p>' + escapeHtml(String(options.announcementsCount)) + ' announcements in this course.</p>',
      '</section>',
    ].join('\n'),
    activeTabGroupId: '_2_1',
  });
}

export function renderContentListPage(options: {
  course: Course;
  contentId: string | null;
  parentId: string | null;
  items: SyntheticContentItem[];
  assignmentForItem: Map<string, SyntheticAssignment>;
  groupForCourse: SyntheticGroup | undefined;
}): string {
  const courseId = options.course.id;
  const rows = options.items
    .map((item) => {
      const assignment = options.assignmentForItem.get(item.id);
      let primaryHref = '#';
      if (item.kind === 'folder') {
        primaryHref =
          '/webapps/blackboard/content/listContent.jsp?course_id=' +
          encodeURIComponent(courseId) +
          '&content_id=' +
          encodeURIComponent(item.id) +
          '&mode=view';
      } else if (item.kind === 'assignment') {
        primaryHref =
          '/webapps/assignment/uploadAssignment?content_id=' +
          encodeURIComponent(item.id) +
          '&course_id=' +
          encodeURIComponent(courseId) +
          (assignment?.groupId ? '&group_id=' + encodeURIComponent(assignment.groupId) : '') +
          '&mode=view';
      } else if (item.kind === 'file') {
        primaryHref =
          '/bbcswebdav/pid-' +
          encodeURIComponent(item.id) +
          '-dt-content-rid-' +
          encodeURIComponent(item.id) +
          '/xid-' +
          encodeURIComponent(item.id) +
          '/' +
          encodeURIComponent(item.fileName ?? 'file.txt');
      } else if (item.kind === 'link') {
        primaryHref = item.href ?? '#';
      }
      const detailLinks: string[] = [];
      if (item.kind === 'file') {
        detailLinks.push(anchor(item.fileName ?? item.title, primaryHref));
      } else if (assignment) {
        const historyHref =
          '/webapps/assignment/uploadAssignment?action=showHistory&course_id=' +
          encodeURIComponent(courseId) +
          '&outcome_definition_id=' +
          encodeURIComponent(item.id) +
          (assignment.attempts[0]
            ? '&outcome_id=' + encodeURIComponent(assignment.attempts[0].attemptId)
            : '');
        detailLinks.push(anchor('View Submission History', historyHref));
      }
      return [
        '<li id="contentListItem:' + escapeHtml(item.id) + '" class="contentListItem">',
        '  <div class="item" ID="' + escapeHtml(item.id) + '">',
        '    <img class="item_icon" src="/images/ci/icons/discussion_tn.gif" alt="' +
          escapeHtml(item.iconAlt) +
          '">',
        '    <h3>' + anchor(item.title, primaryHref) + '</h3>',
        '    <div class="details">',
        '      <p>' + escapeHtml(item.description) + '</p>',
        detailLinks.length > 0 ? '      <div class="attachments">' + detailLinks.join(' ') + '</div>' : '',
        '    </div>',
        '  </div>',
        '</li>',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  const empty = rows.length === 0 ? '<div class="noItems">No content items found.</div>' : '';
  const breadcrumb = options.parentId
    ? '<a href="/webapps/blackboard/content/listContent.jsp?course_id=' +
      encodeURIComponent(courseId) +
      '&mode=view">Course Content</a>'
    : anchor('Course Content', '/webapps/blackboard/content/listContent.jsp?course_id=' + encodeURIComponent(courseId) + '&mode=view');

  return renderStudentShell({
    title: 'Content - ' + options.course.name,
    heading: 'Content',
    activeTabGroupId: '_2_1',
    body: [
      '<div id="breadcrumbs">' + breadcrumb + '</div>',
      '<ul id="content_listContainer" class="contentList">',
      rows,
      '</ul>',
      empty,
      '<form id="contentForm" name="contentForm" method="post" action="/webapps/blackboard/content/listContent.jsp?course_id=' +
        encodeURIComponent(courseId) +
        (options.contentId ? '&content_id=' + encodeURIComponent(options.contentId) : '') +
        '">',
      '  <input type="hidden" name="rstatus" value="">',
      '  <input type="hidden" name="reviewed_content_id" value="">',
      '  <input type="hidden" name="action" value="view">',
      '  <input type="hidden" name="isPaged" value="false">',
      '</form>',
    ].join('\n'),
  });
}

export function renderAnnouncementsPage(options: {
  courseId: string | null;
  courseName: string | null;
  context: string;
  announcements: SyntheticAnnouncement[];
  viewChoice: string;
}): string {
  const courseId = options.courseId ?? '';
  const items = options.announcements
    .map((announcement) => {
      const href =
        '/webapps/blackboard/execute/announcement?method=search&context=' +
        encodeURIComponent(options.context) +
        '&course_id=' +
        encodeURIComponent(courseId) +
        '&announcementId=' +
        encodeURIComponent(announcement.id) +
        '&viewChoice=' +
        encodeURIComponent(options.viewChoice);
      const attachments = announcement.attachments
        .map((attachment) =>
          anchor(
            attachment.fileName,
            '/bbcswebdav/pid-' +
              encodeURIComponent(attachment.id) +
              '-dt-announcement-rid-' +
              encodeURIComponent(attachment.id) +
              '/xid-' +
              encodeURIComponent(attachment.id) +
              '/' +
              encodeURIComponent(attachment.fileName),
          ),
        )
        .join(' ');
      return [
        '<li id="' + escapeHtml(announcement.id) + '">',
        '  <h3 class="item">' + anchor(announcement.title, href) + '</h3>',
        '  <div class="details">',
        '    <p>' + escapeHtml(announcement.body) + '</p>',
        attachments ? '    <div class="attachments">' + attachments + '</div>' : '',
        '  </div>',
        '  <div class="announcementInfo">' + escapeHtml(announcement.metadata) + '</div>',
        '</li>',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  const empty = options.announcements.length === 0 ? '<div class="noItems">No announcements found.</div>' : '';

  return renderStudentShell({
    title: 'Announcements' + (options.courseName ? ' - ' + options.courseName : ''),
    heading: 'Announcements',
    activeTabGroupId: options.courseId ? '_2_1' : '_1_1',
    body: [
      '<form id="announcementForm" name="announcementForm" method="post" action="/webapps/blackboard/execute/announcement">',
      '  <input type="hidden" name="method" value="search">',
      '  <input type="hidden" name="viewChoice" value="' + escapeHtml(options.viewChoice) + '">',
      '  <input type="hidden" name="editMode" value="false">',
      '  <input type="hidden" name="tabAction" value="search">',
      '  <input type="hidden" name="announcementId" value="">',
      '  <input type="hidden" name="course_id" value="' + escapeHtml(courseId) + '">',
      '  <input type="hidden" name="context" value="' + escapeHtml(options.context) + '">',
      '  <input type="hidden" name="internalHandle" value="' + escapeHtml(courseId) + '">',
      '  <input type="hidden" name="searchSelect" value="all">',
      '</form>',
      '<div id="announcementFilters">',
      ...(options.context === 'course'
        ? [
            '  <a id="annFilter2Id" class="active" href="javascript:Announcement.searchAnnouncements(\'2\')">Course (active tab)</a>',
            '  <a id="annFilter1Id" href="javascript:Announcement.searchAnnouncements(\'1\')">Institution</a>',
          ]
        : [
            '  <a id="annFilter3Id" class="active" href="javascript:Announcement.searchAnnouncements(\'3\')">View All (active tab)</a>',
            '  <a id="annFilter2Id" href="javascript:Announcement.searchAnnouncements(\'2\')">Courses &amp; Organizations</a>',
            '  <a id="annFilter1Id" href="javascript:Announcement.searchAnnouncements(\'1\')">Institution</a>',
          ]),
      '</div>',
      '<ul id="announcementList" class="announcementList">',
      items,
      '</ul>',
      empty,
    ].join('\n'),
  });
}

export function renderStaffContactsPage(options: {
  course: Course;
  contacts: SyntheticStaffContact[];
}): string {
  const items = options.contacts
    .map((contact) => {
      return [
        '<li id="contentListItem:' + escapeHtml(contact.id) + '" class="contentListItem">',
        '  <div class="item">',
        '    <h3>' + escapeHtml(contact.name) + '</h3>',
        '    <div class="details">',
        '      <strong>Role</strong>' + escapeHtml(contact.role) + '<br>',
        '      <strong>Email</strong><a href="mailto:' + escapeHtml(contact.email) + '">' + escapeHtml(contact.email) + '</a><br>',
        '      <strong>Office Location</strong>' + escapeHtml(contact.officeLocation) + '<br>',
        '      <strong>Office Hours</strong>' + escapeHtml(contact.officeHours) + '<br>',
        '      <strong>Phone</strong>' + escapeHtml(contact.phone) + '<br>',
        '    </div>',
        '  </div>',
        '</li>',
      ].join('\n');
    })
    .join('\n');
  const empty = options.contacts.length === 0 ? '<div class="noItems">No staff contacts found.</div>' : '';

  return renderStudentShell({
    title: 'Staff Contacts - ' + options.course.name,
    heading: 'Staff Contacts',
    activeTabGroupId: '_2_1',
    body: [
      '<form id="removeContactForm" method="post" action="/webapps/blackboard/execute/staffinfo/manageContacts">',
      '  <input type="hidden" name="course_id" value="' + escapeHtml(options.course.id) + '">',
      '</form>',
      '<form id="removeFolderForm" name="manageStaffInfoForm" method="post" action="/webapps/blackboard/execute/staffinfo/manageStaffInfo">',
      '  <input type="hidden" name="course_id" value="' + escapeHtml(options.course.id) + '">',
      '</form>',
      '<ul id="content_listContainer" class="contentList staffInfoList">',
      items,
      '</ul>',
      empty,
    ].join('\n'),
  });
}

export function renderDiscussionsPage(options: {
  course: Course;
  forums: SyntheticDiscussionForum[];
}): string {
  const forumsHtml =
    options.forums.length === 0
      ? '<div class="noItems">No forums have been created for this course.</div>'
      : '<ul class="forumList">' +
        options.forums
          .map(
            (forum) =>
              '<li>' +
              anchor(
                forum.title,
                '/webapps/discussionboard/do/forum?forum_id=' +
                  encodeURIComponent(forum.id) +
                  '&course_id=' +
                  encodeURIComponent(options.course.id),
              ) +
              '<div class="details">' +
              escapeHtml(forum.description) +
              '</div></li>',
          )
          .join('') +
        '</ul>';

  return renderStudentShell({
    title: 'Discussion Board - ' + options.course.name,
    heading: 'Discussion Board',
    activeTabGroupId: '_2_1',
    body: [
      '<form id="searchForm" name="searchForm" method="get" action="/webapps/discussionboard/do/conference">',
      '  <input type="hidden" name="forum_id" value="">',
      '  <input type="hidden" name="conf_id" value="">',
      '  <input type="hidden" name="nav" value="discussion_board_entry">',
      '  <input type="hidden" name="tab_id" value="_1_1">',
      '  <input type="hidden" name="course_id" value="' + escapeHtml(options.course.id) + '">',
      '  <input type="text" name="searchKey" id="searchKey" value="">',
      '  <select name="filterSearch" id="filterSearch">',
      '    <option value="all">All</option>',
      '    <option value="unread">Unread</option>',
      '    <option value="read">Read</option>',
      '  </select>',
      '  <input type="checkbox" name="dateRange" value="true">',
      '  <input type="text" name="startDate" value="">',
      '  <input type="text" name="endDate" value="">',
      '</form>',
      '<form id="conferenceFormId" name="conferenceForm" method="post" action="/webapps/discussionboard/do/conference">',
      '  <input type="hidden" name="course_id" value="' + escapeHtml(options.course.id) + '">',
      '</form>',
      forumsHtml,
    ].join('\n'),
  });
}

export function renderAssignmentViewPage(options: {
  course: Course;
  assignment: SyntheticAssignment;
  attempts: SyntheticAssignmentAttempt[];
}): string {
  const courseId = options.course.id;
  const attempts = options.attempts;
  const historyLink =
    attempts.length > 0
      ? anchor(
          'View Submission History',
          '/webapps/assignment/uploadAssignment?action=showHistory&course_id=' +
            encodeURIComponent(courseId) +
            '&outcome_definition_id=' +
            encodeURIComponent(options.assignment.contentId) +
            '&outcome_id=' +
            encodeURIComponent(attempts[0]!.attemptId),
        )
      : '';

  return renderStudentShell({
    title: options.assignment.title + ' - ' + options.course.name,
    heading: options.assignment.title,
    activeTabGroupId: '_2_1',
    body: [
      '<div id="assignmentInfo">',
      '  <p>' + escapeHtml(options.assignment.instructions) + '</p>',
      '  <p>Due: ' + escapeHtml(options.assignment.dueDate ?? 'No due date (synthetic)') + '</p>',
      historyLink ? '  <p>' + historyLink + '</p>' : '',
      '</div>',
      '<form id="uploadAssignmentFormId" name="uploadAssignmentForm" method="post" action="/webapps/assignment/uploadAssignment?action=view" enctype="multipart/form-data">',
      '  <input type="hidden" id="ajaxNonceId" name="blackboard.platform.security.NonceUtil.nonce.ajax" value="synthetic-ajax-nonce">',
      '  <input type="hidden" name="isAjaxSubmit" value="false">',
      '  <input type="hidden" name="course_id" value="' + escapeHtml(courseId) + '">',
      '  <input type="hidden" name="content_id" value="' + escapeHtml(options.assignment.contentId) + '">',
      '  <input type="hidden" name="attempt_id" value="_new">',
      '  <input type="hidden" name="mode" value="view">',
      '  <input type="hidden" name="remove_file_id" value="">',
      '  <input type="hidden" name="dispatch" value="view">',
      '  <input type="hidden" name="recallUrl" value="">',
      '  <input type="hidden" name="lu_link_id" value="">',
      '  <input type="hidden" name="studentSubmission.text_f" value="studentSubmission.text">',
      '  <input type="hidden" name="studentSubmission.text_w" value="studentSubmission.text">',
      '  <input type="hidden" name="studentSubmission.type" value="html">',
      '  <input type="hidden" name="student_commentstext_f" value="student_commentstext">',
      '  <input type="hidden" name="student_commentstext_w" value="student_commentstext">',
      '  <input type="hidden" name="student_commentstype" value="plain">',
      '  <textarea name="studentSubmission.text" id="studentSubmission.text"></textarea>',
      '  <input type="file" name="newFile_chooseLocalFile" id="newFile_chooseLocalFile">',
      '  <textarea name="student_commentstext" id="student_commentstext"></textarea>',
      '  <input type="button" name="bottom_Cancel" value="Cancel">',
      '  <input type="button" name="bottom_Save Draft" value="Save Draft">',
      '  <input type="submit" name="bottom_Submit" value="Submit">',
      '</form>',
      '<p class="syntheticNote">Read-only synthetic emulator: submission writes are disabled.</p>',
    ].join('\n'),
  });
}

export function renderAssignmentHistoryPage(options: {
  course: Course;
  assignment: SyntheticAssignment;
  attempts: SyntheticAssignmentAttempt[];
}): string {
  const courseId = options.course.id;
  const attempts = options.attempts;
  const latestGrade = [...attempts].reverse().find((attempt) => attempt.grade !== null)?.grade ?? '';
  const pointsPossible = attempts[0]?.pointsPossible ?? '100';
  const attemptBlocks = attempts
    .map((attempt, index) => {
      const prefix = index === 0 ? 'currentAttempt' : 'currentAttempt_' + String(index);
      const downloadHref = attempt.fileId
        ? '/webapps/assignment/download?course_id=' +
          encodeURIComponent(courseId) +
          '&attempt_id=' +
          encodeURIComponent(attempt.attemptId) +
          '&file_id=' +
          encodeURIComponent(attempt.fileId) +
          '&fileName=' +
          encodeURIComponent(attempt.fileName ?? 'submission.txt')
        : null;
      const headerId = index === 0 ? 'currentAttempt_header' : 'currentAttempt_header_' + String(index);
      const gradeId = index === 0 ? 'currentAttempt_grade' : 'currentAttempt_grade_' + String(index);
      const pointsId =
        index === 0
          ? 'currentAttempt_pointsPossible'
          : 'currentAttempt_pointsPossible_' + String(index);
      const submissionId =
        index === 0 ? 'currentAttempt_submission' : 'currentAttempt_submission_' + String(index);
      const listId =
        index === 0 ? 'currentAttempt_submissionList' : 'currentAttempt_submissionList_' + String(index);
      const fileAnchor = downloadHref
        ? '<a id="currentAttempt_attemptFile_' +
          escapeHtml(attempt.fileId ?? 'file') +
          '" href="' +
          escapeHtml(downloadHref) +
          '">' +
          escapeHtml(attempt.fileName ?? 'submission.txt') +
          '</a>'
        : '';
      return [
        '<div id="' + prefix + '">',
        '  <div id="' + headerId + '">Attempt ' + String(index + 1) + ' (' + escapeHtml(attempt.status) + ')</div>',
        '  <div id="' + gradeId + '">' + escapeHtml(attempt.grade ?? '') + '</div>',
        '  <div id="' + pointsId + '">' + escapeHtml(attempt.pointsPossible) + '</div>',
        '  <div id="' + submissionId + '">',
        '    <div class="submissionText">' + escapeHtml(attempt.text) + '</div>',
        '    <div id="' + listId + '">' + fileAnchor + '</div>',
        '  </div>',
        attempt.feedback ? '  <div class="feedback">' + escapeHtml(attempt.feedback) + '</div>' : '',
        '  <div class="attemptMeta">Submitted ' + escapeHtml(attempt.submittedAt) + '</div>',
        '</div>',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  const emptyAttempts =
    attempts.length === 0 ? '<div class="noItems">No submission attempts yet.</div>' : '';

  return renderStudentShell({
    title: 'Submission History - ' + options.assignment.title,
    heading: 'Submission History',
    activeTabGroupId: '_2_1',
    body: [
      '<div id="previewer" class="previewer"></div>',
      '<div id="inlineGrader" class="inlineGrader"></div>',
      '<div id="contentDetails">',
      '  <div id="assignmentInfo">',
      '    <h2>' + escapeHtml(options.assignment.title) + '</h2>',
      '    <p>' + escapeHtml(options.assignment.instructions) + '</p>',
      '  </div>',
      '</div>',
      '<div id="aggregateGradeForm">',
      '  <div id="aggregateGrade">' + escapeHtml(latestGrade) + '</div>',
      '  <div id="aggregateGrade_pointsPossible">' + escapeHtml(pointsPossible) + '</div>',
      '</div>',
      attemptBlocks,
      emptyAttempts,
    ].join('\n'),
  });
}

export interface MyGradesRowRender {
  id: string;
  title: string;
  category: string;
  activityDate: string;
  activityType: string;
  grade: string;
  pointsPossible: string;
  status: string;
  submitted: boolean;
  upcoming: boolean;
  historyUrl: string | null;
  receiptUrl: string | null;
}

export function renderMyGradesPage(options: {
  course: Course;
  rows: MyGradesRowRender[];
  userId: string;
}): string {
  const rowsHtml = options.rows
    .map((row, index) => {
      const titleHref =
        row.historyUrl ??
        '/webapps/gradebook/do/student/viewGrades?course_id=' +
          encodeURIComponent(options.course.id) +
          '&callback=viewGrades&column_id=' +
          encodeURIComponent(row.id);
      const statusAlt = row.status || (row.submitted ? 'Graded' : 'Not Submitted');
      const receipt = row.receiptUrl
        ? '<div class="eval-links">' + anchor('View Receipt', row.receiptUrl) + '</div>'
        : '';
      return [
        '<div id="row_' + String(index) + '" class="sortable_item_row ' +
          (row.submitted ? 'submitted_item_row' : 'upcoming_item_row') +
          '">',
        '  <div class="cell gradable">',
        '    ' + anchor(row.title, titleHref),
        '    <div class="itemCat">' + escapeHtml(row.category) + '</div>',
        '    ' + receipt,
        '  </div>',
        '  <div class="cell activity">',
        '    <div class="lastActivityDate">' + escapeHtml(row.activityDate) + '</div>',
        '    <div class="activityType">' + escapeHtml(row.activityType) + '</div>',
        '  </div>',
        '  <div class="cell grade">',
        '    <div class="grade">' + escapeHtml(row.grade) + '</div>',
        '    <div class="pointsPossible">/ ' + escapeHtml(row.pointsPossible) + '</div>',
        '  </div>',
        '  <div class="cell gradeStatus">',
        '    <img src="/images/ci/icons/grade_success.png" alt="' + escapeHtml(statusAlt) + '" title="' + escapeHtml(statusAlt) + '">',
        '  </div>',
        '</div>',
      ].join('\n');
    })
    .join('\n');

  const empty = options.rows.length === 0 ? '<div class="noItems">No grades are available yet.</div>' : '';

  return renderStudentShell({
    title: 'My Grades - ' + options.course.name,
    heading: 'My Grades',
    activeTabGroupId: '_2_1',
    body: [
      '<div class="myGradesHeader">',
      '  <select id="sortby" name="sortby">',
      '    <option value="courseOrder">Course Order</option>',
      '    <option value="dueDate">Due Date</option>',
      '    <option value="title">Title</option>',
      '  </select>',
      '  <a href="#" onclick="mygrades.filter(\'A\', true); return false;">All</a>',
      '  <a href="#" onclick="mygrades.filter(\'G\', true); return false;">Graded</a>',
      '  <a href="#" onclick="mygrades.filter(\'U\', true); return false;">Upcoming</a>',
      '</div>',
      '<div id="gradeTableNew" class="gradeTableNew">',
      '  <div class="grades_header">',
      '    <div class="cell gradable">Item</div>',
      '    <div class="cell activity">Activity</div>',
      '    <div class="cell grade">Grade</div>',
      '    <div class="cell gradeStatus">Status</div>',
      '  </div>',
      '  <div id="grades_wrapper">',
      rowsHtml,
      '  </div>',
      '</div>',
      empty,
    ].join('\n'),
  });
}

export function syntheticCourseTools(courseId: string): GlobalToolLink[] {
  const c = encodeURIComponent(courseId);
  return [
    { label: 'Achievements', href: '/webapps/achievements/studentViewAchievements.form?course_id=' + c },
    { label: 'Announcements', href: '/webapps/blackboard/execute/announcement?method=search&context=course&course_id=' + c },
    { label: 'Blackboard Collaborate', href: '/webapps/bb-collaborate-BBLEARN/list?environment=course&course_id=' + c },
    { label: 'Blogs', href: '/webapps/blackboard/execute/blogTopicList?mode=view&course_id=' + c + '&type=blogs' },
    { label: 'Calendar', href: '/webapps/blackboard/execute/viewCalendar?calcontext=course&view=month&filter=all&course_id=' + c },
    { label: 'Contacts', href: '/webapps/blackboard/execute/staffinfo/manageStaffInfo?course_id=' + c + '&mode=view' },
    { label: 'Course Messages', href: '/webapps/blackboard/messaging/course/folderList.jsp?course_id=' + c },
    { label: 'Discussion Board', href: '/webapps/discussionboard/do/conference?action=list_forums&course_id=' + c + '&nav=discussion_board_entry' },
    { label: 'Glossary', href: '/webapps/blackboard/glossary/links/glossary.jsp?course_id=' + c },
    { label: 'Goal Performance', href: '/webapps/bbgs-goal-performance-BBLEARN/app/progress/course/students/me?course_id=' + c },
    { label: 'Groups', href: '/webapps/bb-group-mgmt-LEARN/execute/groupContentList?course_id=' + c + '&action=list' },
    { label: 'Journals', href: '/webapps/blackboard/execute/blogTopicList?mode=view&course_id=' + c + '&type=journal' },
    { label: 'McGraw-Hill Higher Education', href: '/webapps/Bb-McGrawHill-BBLEARN/app/universal/tools?course_id=' + c },
    { label: 'My Activity and Grade Projection', href: '/webapps/telemetry/predict/launch?course_id=' + c },
    { label: 'My Grades', href: '/webapps/gradebook/do/student/viewGrades?course_id=' + c + '&callback=viewGrades' },
    { label: 'Roster', href: '/webapps/blackboard/execute/searchRoster?course_id=' + c + '&operation=search&action=view&context=course&type=SEARCH' },
    { label: 'Send Email', href: '/webapps/blackboard/email/caret.jsp?family=default&course_id=' + c },
    { label: 'Tasks', href: '/webapps/blackboard/execute/taskEditList?course_id=' + c },
    { label: 'Wikis', href: '/webapps/Bb-wiki-BBLEARN/wikiList?course_id=' + c },
  ];
}

export function renderCourseToolsPage(options: {
  course: Course;
  tools: GlobalToolLink[];
  nonce?: string;
}): string {
  const items = options.tools
    .map((tool) => '<li>' + anchor(tool.label, tool.href) + '</li>')
    .join('\n');
  return renderStudentShell({
    title: 'Tools - ' + options.course.name,
    heading: 'Tools',
    activeTabGroupId: '_2_1',
    body: [
      '<ul id="courseToolsList" class="courseToolsList">',
      items,
      '</ul>',
      '<form id="toggleForm" method="post" action="/webapps/blackboard/execute/course/tools/settings">',
      '  <input type="hidden" name="blackboard.platform.security.NonceUtil.nonce" value="' + escapeHtml(options.nonce ?? 'synthetic-tool-nonce') + '">',
      '  <input type="hidden" name="dispatch" value="showHideTool">',
      '  <input type="hidden" name="course_id" value="' + escapeHtml(options.course.id) + '">',
      '  <input type="hidden" name="application" value="">',
      '  <input type="hidden" name="visible" value="">',
      '</form>',
    ].join('\n'),
  });
}

export function renderGroupPage(options: {
  course: Course;
  group: SyntheticGroup;
  assignment: SyntheticAssignment | undefined;
}): string {
  const courseId = options.course.id;
  const groupId = options.group.id;
  const toolLinks: GlobalToolLink[] = [
    { label: 'File Exchange', href: '/webapps/bb-group-mgmt-LEARN/execute/groupFileExchange?course_id=' + encodeURIComponent(courseId) + '&group_id=' + encodeURIComponent(groupId) },
    { label: 'Group Blog', href: '/webapps/blackboard/execute/blogTopicList?course_id=' + encodeURIComponent(courseId) + '&group_id=' + encodeURIComponent(groupId) + '&type=blogs' },
    { label: 'Group Discussion Board', href: '/webapps/discussionboard/do/conference?action=list_forums&course_id=' + encodeURIComponent(courseId) + '&group_id=' + encodeURIComponent(groupId) },
    { label: 'Group Journal', href: '/webapps/blackboard/execute/blogTopicList?course_id=' + encodeURIComponent(courseId) + '&group_id=' + encodeURIComponent(groupId) + '&type=journal' },
    { label: 'Group Tasks', href: '/webapps/blackboard/execute/taskEditList?course_id=' + encodeURIComponent(courseId) + '&group_id=' + encodeURIComponent(groupId) },
    { label: 'Group Wiki', href: '/webapps/Bb-wiki-BBLEARN/wikiList?course_id=' + encodeURIComponent(courseId) + '&group_id=' + encodeURIComponent(groupId) },
    { label: 'Send Email', href: '/webapps/blackboard/email/caret.jsp?family=default&course_id=' + encodeURIComponent(courseId) + '&group_id=' + encodeURIComponent(groupId) },
  ];
  const assignmentLinks =
    options.assignment && options.assignment.groupId
      ? [
          anchor(
            options.assignment.title,
            '/webapps/assignment/uploadAssignment?content_id=' +
              encodeURIComponent(options.assignment.contentId) +
              '&course_id=' +
              encodeURIComponent(courseId) +
              '&group_id=' +
              encodeURIComponent(groupId) +
              '&mode=view',
          ),
        ]
      : [];

  const moduleHtml = (id: string, title: string, bodyHtml: string): string =>
    [
      '<div class="portlet" id="module:' + escapeHtml(id) + '">',
      '  <div class="moduleTitle"><h2>' + escapeHtml(title) + '</h2></div>',
      '  <div class="moduleContent">' + bodyHtml + '</div>',
      '</div>',
    ].join('\n');

  return renderStudentShell({
    title: 'Group: ' + options.group.name,
    heading: 'Group: ' + options.group.name,
    activeTabGroupId: '_2_1',
    body: [
      moduleHtml(
        'group_properties',
        'Group Properties',
        '<p>' +
          escapeHtml(options.group.description) +
          '</p><p>Members: ' +
          escapeHtml(options.group.members.join(', ')) +
          '</p>',
      ),
      moduleHtml(
        'group_tools',
        'Group Tools',
        '<ul>' + toolLinks.map((tool) => '<li>' + anchor(tool.label, tool.href) + '</li>').join('') + '</ul>',
      ),
      moduleHtml(
        'group_assignments',
        'Group Assignments',
        assignmentLinks.length > 0 ? '<ul>' + assignmentLinks.map((link) => '<li>' + link + '</li>').join('') + '</ul>' : '<div class="noItems">No group assignments.</div>',
      ),
    ].join('\n'),
  });
}

export function renderStudentShell(options: {
  title: string;
  heading: string;
  body: string;
  activeTabGroupId?: string;
}): string {
  const tab = options.activeTabGroupId ?? '_1_1';
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <title>' + escapeHtml(options.title) + '</title>',
    '</head>',
    '<body class="student-page">',
    '<header class="global-nav">',
    '  <a href="/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=' + escapeHtml(tab) + '">Home</a>',
    '  <a href="/webapps/blackboard/execute/viewExtendedHelp">Help</a>',
    '  <a href="/webapps/login/?action=logout">Logout</a>',
    '</header>',
    '<div id="content">',
    '  <h1 class="hideoff hideFromQuickLinks">Open Quick Links</h1>',
    '  <h2 class="hideFromQuickLinks">Page Landmarks</h2>',
    '  <h1 id="pageTitleHeader"><span id="pageTitleText">' + escapeHtml(options.heading) + '</span></h1>',
    options.body,
    '</div>',
    '</body>',
    '</html>',
  ].join('\n');
}

export function renderStudentToolPage(options: {
  title: string;
  heading: string;
  bodyHtml: string;
  activeTabGroupId?: string;
}): string {
  return renderStudentShell({
    title: options.title,
    heading: options.heading,
    body: options.bodyHtml,
    activeTabGroupId: options.activeTabGroupId ?? '_1_1',
  });
}

export interface NotificationMatrixRowRender {
  label: string;
  code: string;
  mobile?: boolean;
  checked?: boolean;
  disabled?: boolean;
}

/** Observed live event labels and identifier codes from #setting_table. */
export const NOTIFICATION_MATRIX_ROWS: NotificationMatrixRowRender[] = [
  { label: 'Announcement Available', code: 'AN::AN_AVAIL', mobile: true },
  { label: 'Assignment Available', code: 'AS::AS_AVAIL' },
  { label: 'Assignment Due', code: 'AS::DUE' },
  { label: 'Assignment Needs Grading', code: 'AS::AS_ATTEMPT' },
  { label: 'Assignment Past Due', code: 'AS::OVERDUE' },
  { label: 'Blog Needs Grading', code: 'BL::BL_ATTEMPT' },
  { label: 'Content Item Available', code: 'CO::CO_AVAIL', mobile: true },
  { label: 'Course/Organization Available', code: 'CR::CR_AVAIL', mobile: true },
  { label: 'Course Message Received', code: 'CM::CM_RCVD' },
  { label: 'Discussion Board Forum Needs Grading', code: 'DF::DF_ATTEMPT' },
  { label: 'Discussion Board Thread Needs Grading', code: 'DT::DT_ATTEMPT' },
  { label: 'event.SC_GRA_UPDATED', code: 'SC::SC_GRA_UPDATED' },
  { label: 'Item Due', code: 'GB::DUE' },
  { label: 'Item Graded', code: 'GB::GB_GRA_UPDATED', mobile: true },
  { label: 'Journal Needs Grading', code: 'JN::JN_ATTEMPT' },
  { label: 'SCORM Content Item Available', code: 'SC::SC_AVAIL' },
  { label: 'SCORM Content Item Due', code: 'SC::DUE' },
  { label: 'SCORM Content Item Past Due', code: 'SC::OVERDUE' },
  { label: 'Survey Available', code: 'SU::SU_AVAIL' },
  { label: 'Survey Due', code: 'SU::DUE' },
  { label: 'Survey Overdue', code: 'SU::OVERDUE' },
  { label: 'Test Available', code: 'TE::TE_AVAIL', mobile: true },
  { label: 'Test Due', code: 'TE::DUE', mobile: true },
  { label: 'Test Overdue', code: 'TE::OVERDUE', mobile: true },
  { label: 'Unread Blog Posts', code: 'ZZ::blogs' },
  { label: 'Unread Discussion Board Messages', code: 'ZZ::discussions' },
  { label: 'Unread Journal Entries', code: 'ZZ::journals' },
  { label: 'Wiki Needs Grading', code: 'WK::WK_ATTEMPT' },
];

export function renderNotificationSettingsHub(courses: Course[]): string {
  const courseLinks = courses
    .map(
      (course) =>
        '<li>' +
        anchor(
          course.name,
          '/webapps/blackboard/execute/nautilus/displayNotificationSettings?action=display&course_id=' +
            encodeURIComponent(course.id),
        ) +
        '</li>',
    )
    .join('\n');
  return renderStudentToolPage({
    title: 'Edit Notification Settings – Blackboard Learn',
    heading: 'Edit Notification Settings',
    bodyHtml: [
      '<p>' + anchor('Edit General Settings', '/webapps/blackboard/execute/nautilus/configureUserGeneralSettings?action=display') + '</p>',
      '<h2>Course Notification Settings</h2>',
      '<ul class="notificationCourseList">',
      courseLinks,
      '</ul>',
      '<p>' + anchor('Courses I am taking', '/webapps/blackboard/execute/nautilus/configureUserNotificationSettings?action=display&contextType=COURSE&enrollmentType=students') + '</p>',
    ].join('\n'),
  });
}

export function renderNotificationGeneralSettingsPage(nonce = 'synthetic-general-nonce'): string {
  return renderStudentToolPage({
    title: 'General Settings – Blackboard Learn',
    heading: 'General Settings',
    bodyHtml: [
      '<form id="settingsForm" name="configureUserGeneralSettingsForm" method="post" action="/webapps/blackboard/execute/nautilus/configureUserGeneralSettings?action=save">',
      '  <input type="hidden" name="blackboard.platform.security.NonceUtil.nonce" value="' + escapeHtml(nonce) + '">',
      '  <fieldset><legend>Course due date reminders</legend>',
      '    <input type="radio" name="courseSendDueDateReminders" id="courseSendDueDateRemindersNo" value="false">',
      '    <input type="radio" name="courseSendDueDateReminders" id="courseSendDueDateRemindersYes" value="true" checked>',
      '    <input type="text" name="courseReminderPeriod" id="courseReminderPeriod" value="7">',
      '  </fieldset>',
      '  <fieldset><legend>Organization due date reminders</legend>',
      '    <input type="radio" name="orgSendDueDateReminders" id="orgSendDueDateRemindersNo" value="false">',
      '    <input type="radio" name="orgSendDueDateReminders" id="orgSendDueDateRemindersYes" value="true" checked>',
      '    <input type="text" name="orgReminderPeriod" id="orgReminderPeriod" value="7">',
      '  </fieldset>',
      '  <input type="button" name="bottom_Cancel" id="bottom_Cancel" value="Cancel">',
      '  <input type="submit" name="bottom_Submit" id="bottom_Submit" value="Submit">',
      '</form>',
    ].join('\n'),
  });
}

function renderNotificationMatrixCell(
  prefix: 'NF' | 'DA' | 'MO',
  code: string,
  applicable: boolean,
  checked = true,
): string {
  if (!applicable) {
    return '<input type="checkbox" name="notApplicable" value="N" disabled>';
  }
  const base =
    prefix === 'NF' ? 'NF::' + code + '$$NF' : prefix === 'DA' ? 'DA::' + code : 'MO::' + code;
  const originalSuffix = prefix === 'NF' ? '_ORIGINAL' : '$$ORIGINAL';
  const disabled = prefix === 'MO' ? '' : ' disabled';
  const checkedAttr = checked ? ' checked' : '';
  return [
    '<input type="checkbox" name="' + escapeHtml(base) + '" value="Y"' + checkedAttr + disabled + '>',
    '<input type="hidden" name="' + escapeHtml(base + originalSuffix) + '" value="N">',
    '<input type="hidden" name="TEMP::' + escapeHtml(base) + '" value="">',
  ].join('');
}

export function renderNotificationMatrixPage(options: {
  title: string;
  heading: string;
  formAction: string;
  formName?: string;
  nonce?: string;
  tableClassName?: string;
  rows: NotificationMatrixRowRender[];
}): string {
  const rowsHtml = options.rows
    .map((row) => {
      const mobile = row.mobile ?? false;
      const checked = row.checked ?? true;
      return [
        '<tr>',
        '  <td>' + renderNotificationMatrixCell('NF', row.code, true, checked) + '</td>',
        '  <th>' + escapeHtml(row.label) + '</th>',
        '  <td>' + renderNotificationMatrixCell('DA', row.code, true, checked) + '</td>',
        '  <td>' + renderNotificationMatrixCell('MO', row.code, mobile, checked) + '</td>',
        '</tr>',
      ].join('\n');
    })
    .join('\n');
  return renderStudentToolPage({
    title: options.title,
    heading: options.heading,
    bodyHtml: [
      '<form id="settingsForm" name="' + escapeHtml(options.formName ?? 'settingsForm') + '" method="post" action="' + escapeHtml(options.formAction) + '">',
      '  <input type="hidden" name="blackboard.platform.security.NonceUtil.nonce" value="' + escapeHtml(options.nonce ?? 'synthetic-notification-nonce') + '">',
      '  <table id="setting_table" class="' + escapeHtml(options.tableClassName ?? 'attachments ${htmlClassName}') + '">',
      '    <thead>',
      '      <tr>',
      '        <th>On/OffCheck to select all items <input type="checkbox" name="NFSelectAll" value="Y" checked></th>',
      '        <th>Notification</th>',
      '        <th>DashboardCheck to select all items <input type="checkbox" name="DABox" value="Y"></th>',
      '        <th>MobileCheck to select all items <input type="checkbox" name="MOBox" value="Y"></th>',
      '      </tr>',
      '    </thead>',
      '    <tbody>',
      rowsHtml,
      '    </tbody>',
      '  </table>',
      '  <input type="button" name="bottom_Cancel" id="bottom_Cancel" value="Cancel">',
      '  <input type="submit" name="bottom_Submit" id="bottom_Submit" value="Submit">',
      '</form>',
    ].join('\n'),
  });
}

export function renderStudentErrorPage(
  message: string,
  errorId = '00000000-0000-4000-8000-000000000404',
): string {
  const receiptText = message + 'For reference, the Error ID is ' + errorId + '.';
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <title>Error – Blackboard Learn</title>',
    '</head>',
    '<body class="student-page">',
    '<header class="global-nav">',
    '  <a href="/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1">Home</a>',
    '</header>',
    '<div id="contentPanel" class="contentPaneWide error ok">',
    '  <div id="content">',
    '    <h1 class="hideoff hideFromQuickLinks">Open Quick Links</h1>',
    '    <h2 class="hideFromQuickLinks">Page Landmarks</h2>',
    '    <h1 id="pageTitleHeader"><span id="pageTitleText">Error</span></h1>',
    '    <div id="bbNG.receiptTag.content">' + escapeHtml(receiptText) + '</div>',
    '  </div>',
    '</div>',
    '</body>',
    '</html>',
  ].join('\n');
}

export function renderCalendarPage(): string {
  return renderStudentToolPage({
    title: 'Calendar – Blackboard Learn',
    heading: 'Calendar',
    bodyHtml: [
      '<form id="calendarsForm" method="get">',
      '  <div id="checkUncheckAll" class="container clearfix">',
      '    <a href="#checkAll">Select Allcalendar sources</a> / <a href="#uncheckAll">Unselect Allcalendar sources</a>',
      '  </div>',
      '  <div id="calendars" class="calendar-list customP"></div>',
      '</form>',
      '<a href="#">Day</a> <a href="#">Week</a> <a href="#">Month</a>',
    ].join('\n'),
  });
}

export function renderTasksPage(nonce = 'synthetic-task-nonce'): string {
  return renderStudentToolPage({
    title: 'Tasks – Blackboard Learn',
    heading: 'Tasks',
    bodyHtml: [
      '<form id="searchForm" name="searchForm" method="post" action="/webapps/blackboard/execute/taskEditList">',
      '  <input type="hidden" name="course_id" value="">',
      '  <input type="hidden" name="group_id" value="">',
      '  <input type="hidden" name="method" value="search">',
      '  <input type="hidden" name="status" value="all">',
      '  <input type="hidden" name="mode" value="view">',
      '  <select name="filter" id="filter"><option value="all">All Tasks</option><option value="personal">My Tasks</option></select>',
      '</form>',
      '<form name="tasksForm" method="post" action="/webapps/blackboard/execute/taskEditList">',
      '  <input type="hidden" name="blackboard.platform.security.NonceUtil.nonce" value="' + escapeHtml(nonce) + '">',
      '  <input type="hidden" name="course_id" value="">',
      '  <input type="hidden" name="group_id" value="">',
      '  <input type="hidden" name="method" value="search">',
      '  <input type="hidden" name="status" value="all">',
      '  <input type="hidden" name="mode" value="view">',
      '</form>',
      '<p>' + anchor('Create Personal Task', '/webapps/blackboard/execute/taskEdit') + '</p>',
      '<a href="javascript:void(0)" onclick="$(\'searchForm\').submit(); return false;">Go</a>',
      '<div class="noItems">No items found.</div>',
    ].join('\n'),
  });
}

export function renderSendEmailPage(courses: Course[]): string {
  const links = courses
    .map((course) => {
      const href =
        '/webapps/blackboard/execute/courseMain?course_id=' +
        encodeURIComponent(course.id) +
        '&sc=' +
        encodeURIComponent(
          '/webapps/blackboard/email/caret.jsp?family=send_email&course_id=' + course.id,
        );
      return '<li>' + anchor(course.name, href) + '</li>';
    })
    .join('\n');
  return renderStudentToolPage({
    title: 'Send Email – Blackboard Learn',
    heading: 'Send Email',
    bodyHtml: [
      '<div class="containerdiv">',
      '  <div class="container clearfix">',
      '    <p>Courses participating in: Select a course to send email.</p>',
      '    <ul>' + links + '</ul>',
      '  </div>',
      '</div>',
    ].join('\n'),
  });
}

export function renderUserDirectoryPage(): string {
  return renderStudentToolPage({
    title: 'Users – Blackboard Learn',
    heading: 'Users',
    bodyHtml: [
      '<form id="searchForm" name="userManagerForm" method="post" action="/webapps/blackboard/execute/userManager?context=institution&actionString=search">',
      '  <input type="hidden" name="actionString" value="search">',
      '  <input type="hidden" name="navType" value="Directory">',
      '  <input type="hidden" name="allowChooseDirectoryUser" value="true">',
      '  <input type="hidden" name="selectMultiple" value="false">',
      '  <input type="hidden" name="bodyClass" value="user-directory">',
      '  <input type="hidden" name="hideEditPrivacyOptionsButton" value="false">',
      '  <input type="hidden" name="showNameColumnsOnly" value="false">',
      '  <select name="userInfoSearchKeyString" id="userInfoSearchKeyString">',
      '    <option value="UserName">Username</option>',
      '    <option value="GivenName">First Name</option>',
      '    <option value="FamilyName">Last Name</option>',
      '    <option value="Email">Email</option>',
      '  </select>',
      '  <select name="userInfoSearchOperatorString">',
      '    <option value="Contains">Contains</option>',
      '    <option value="Equals">Equal to</option>',
      '    <option value="StartsWith">Starts with</option>',
      '    <option value="NotBlank">Not blank</option>',
      '  </select>',
      '  <input type="text" name="userInfoSearchText" id="userInfoSearchText" value="">',
      '</form>',
      '<p>' + anchor('Edit My Privacy Options', '/webapps/blackboard/execute/userPrivacy') + '</p>',
      '<a href="javascript:void(0)" onclick="$(\'searchForm\').submit(); return false;">Go</a>',
    ].join('\n'),
  });
}

export function renderAddressBookPage(nonce = 'synthetic-address-nonce'): string {
  return renderStudentToolPage({
    title: 'Address Book – Blackboard Learn',
    heading: 'Address Book',
    bodyHtml: [
      '<form id="searchForm" name="ManageAddressBookForm" method="post" action="/webapps/blackboard/execute/addressBook/manage">',
      '  <input type="hidden" name="action" value="search">',
      '  <input type="hidden" name="id" value="">',
      '  <input type="hidden" name="nav_item" value="my_addressbook">',
      '  <input type="hidden" name="course_id" value="">',
      '  <input type="radio" name="searchField" id="lastNamew" value="LastName" checked>',
      '  <input type="radio" name="searchField" id="emailo" value="Email">',
      '  <select name="searchType" id="search_type">',
      '    <option value="Contains">Contains</option>',
      '    <option value="NotContains">Does not contain</option>',
      '    <option value="StartsWith">Starts with</option>',
      '    <option value="Equals">Equal to</option>',
      '    <option value="NotEquals">Not equal to</option>',
      '  </select>',
      '  <input type="text" name="searchText" id="searchTextBox" value="">',
      '</form>',
      '<form id="manageForm" name="ManageAddressBookForm" method="post" action="/webapps/blackboard/execute/addressBook/manage">',
      '  <input type="hidden" name="blackboard.platform.security.NonceUtil.nonce" value="' + escapeHtml(nonce) + '">',
      '  <input type="hidden" name="action" value="">',
      '  <input type="hidden" name="id" value="">',
      '  <input type="hidden" name="nav_item" value="my_addressbook">',
      '  <input type="hidden" name="course_id" value="">',
      '</form>',
      '<p><a href="#" onclick="dispatch(\'add\'); return false;">Create Contact</a></p>',
      '<a href="javascript:void(0)" onclick="search(); return false;">Go</a>',
      '<div class="noItems">No entries found.</div>',
    ].join('\n'),
  });
}

export function renderPersonalInformationPage(userId: string): string {
  const id = encodeURIComponent(userId);
  return renderStudentToolPage({
    title: 'Personal Information – Blackboard Learn',
    heading: 'Personal Information',
    bodyHtml: [
      '<ul class="personalInformationLinks">',
      '  <li>' + anchor('Edit Personal Information', '/webapps/blackboard/execute/launcher?type=PersonalInfo&id=' + id + '&url=') + '</li>',
      '  <li>' + anchor('Change Password', '/webapps/blackboard/execute/launcher?type=PersonalInfoPasswordChange&id=' + id + '&url=') + '</li>',
      '  <li>' + anchor('Personalize My Settings', '/webapps/blackboard/execute/myPlacesSettings?command=edit') + '</li>',
      '  <li>' + anchor('Change Personal Settings', '/webapps/blackboard/execute/personalSettings?command=edit') + '</li>',
      '  <li>' + anchor('Set Privacy Options', '/webapps/blackboard/execute/userPrivacy?navItem=my_inst_personal_privacy_options') + '</li>',
      '</ul>',
    ].join('\n'),
  });
}

export function renderGoalPerformancePage(displayName: string): string {
  return renderStudentToolPage({
    title: 'Goal Performance: ' + displayName + ' – Blackboard Learn',
    heading: 'Goal Performance: ' + displayName,
    bodyHtml: [
      '<div class="containerdiv">',
      '  <p>No goal performance data is available for this synthetic account.</p>',
      '  <p>' + anchor('View Scale', '') + ' ' + anchor('OK', '/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1') + '</p>',
      '</div>',
    ].join('\n'),
  });
}

export function renderGoalsPage(nonce = 'synthetic-goals-nonce'): string {
  return renderStudentToolPage({
    title: 'Goals – Blackboard Learn',
    heading: 'Goals',
    bodyHtml: [
      '<form name="searchForm" method="post" action="">',
      '  <select name="searchHelper.stateSearch" id="stateSearch"><option value="">All Sources</option><option value="DEFAULT">System</option></select>',
      '  <select name="searchHelper.typeSearch" id="typeSearch"><option value="">All Set Types</option></select>',
      '  <input type="checkbox" name="searchHelper.docSearchStatus" id="docSearchStatus_A" value="ACTIVE">',
      '  <input type="checkbox" name="searchHelper.docSearchStatus" id="docSearchStatus_I" value="INACTIVE">',
      '  <input type="checkbox" name="searchHelper.docSearchStatus" id="docSearchStatus_R" value="REVIEW">',
      '  <input type="submit" value="Go">',
      '</form>',
      '<form name="StandardImportForm" method="post" action="/webapps/goal/execute/standardImport" enctype="multipart/form-data">',
      '  <input type="hidden" name="blackboard.platform.security.NonceUtil.nonce" value="' + escapeHtml(nonce) + '">',
      '  <input type="hidden" name="cmd" value="import">',
      '  <input type="hidden" name="package_attachmentType" value="">',
      '  <input type="file" name="package_LocalFile0" id="package_chooseLocalFile">',
      '  <input type="button" id="package_localBrowse" value="Browse Local Files">',
      '  <input type="button" id="package_cancelFileButton" value="Do not attach">',
      '  <input type="radio" name="importDocStatus" id="importDocStatus_A" value="ACTIVE">',
      '  <input type="radio" name="importDocStatus" id="importDocStatus_I" value="INACTIVE" checked>',
      '  <input type="radio" name="importDocStatus" id="importDocStatus_R" value="REVIEW">',
      '  <input type="button" id="Cancel" value="Cancel">',
      '  <input type="submit" id="Submit" value="Submit">',
      '</form>',
      '<form id="renameCategoryForm" name="renameCategoryForm" method="get" action="">',
      '  <input type="hidden" name="subDoc_id" value="">',
      '  <input type="text" name="name" id="renameCategoryInput" value="">',
      '</form>',
      '<form name="StandardDocumentCreateForm" method="post" action="/webapps/goal/execute/createDocument">',
      '  <input type="hidden" name="blackboard.platform.security.NonceUtil.nonce.ajax" value="' + escapeHtml(nonce) + '">',
      '  <input type="hidden" name="docId" value=""><input type="hidden" name="fType" value=""><input type="hidden" name="fState" value=""><input type="hidden" name="fStatus" value="">',
      '  <input type="text" name="docName" id="docName" value=""><input type="text" name="docType" id="docType" value="">',
      '  <input type="radio" name="docStatus" id="docStatus_A" value="ACTIVE" checked>',
      '  <input type="radio" name="docStatus" id="docStatus_I" value="INACTIVE">',
      '  <input type="radio" name="docStatus" id="docStatus_R" value="REVIEW">',
      '  <input type="button" id="createDocumentFormCancel" value="Cancel">',
      '  <input type="submit" id="createDocumentFormSubmit" value="Submit">',
      '</form>',
      '<form name="StandardCategoryCreateForm" method="post" action="/webapps/goal/execute/createCategory">',
      '  <input type="hidden" name="blackboard.platform.security.NonceUtil.nonce.ajax" value="' + escapeHtml(nonce) + '">',
      '  <input type="hidden" name="docId" value=""><input type="hidden" name="subDocId" value="">',
      '  <input type="text" name="subDocName" id="subDocName" value="">',
      '  <input type="radio" name="subDocStatus" id="subDocStatus_S" value="true" checked>',
      '  <input type="radio" name="subDocStatus" id="subDocStatus_H" value="false">',
      '  <input type="button" id="createCategoryFormCancel" value="Cancel">',
      '  <input type="submit" id="createCategoryFormSubmit" value="Submit">',
      '</form>',
      '<form name="LearningStandardCreateForm" method="post" action="/webapps/goal/execute/createStandard">',
      '  <input type="hidden" name="blackboard.platform.security.NonceUtil.nonce.ajax" value="' + escapeHtml(nonce) + '">',
      '  <input type="hidden" name="parentSubDocId" value=""><input type="hidden" name="parentStId" value=""><input type="hidden" name="currentStId" value=""><input type="hidden" name="addAnother" value=""><input type="hidden" name="addChild" value=""><input type="hidden" name="layer" value=""><input type="hidden" name="docEditable" value="">',
      '  <input type="text" name="stdId" id="stdId" value=""><input type="text" name="batchUid" id="batchUid" value=""><textarea name="stdText" id="stdText"></textarea><input type="text" name="stdType" id="stdType" value="">',
      '  <input type="radio" name="stdAlignmentStatus" id="stdAlignmentStatus_A" value="Active" checked>',
      '  <input type="radio" name="stdAlignmentStatus" id="stdAlignmentStatus_I" value="Inactive">',
      '  <input type="radio" name="stdAlignmentStatus" id="stdAlignmentStatus_R" value="Restricted">',
      '  <input type="button" name="SubmitAddAnother" id="submitAddAnother" value="Save and Add Another">',
      '  <input type="button" name="SubmitAddChild" id="submitAddChild" value="Save and Add Child">',
      '  <input type="button" id="createStandardFormCancel" value="Cancel">',
      '  <input type="submit" id="createStandardFormSubmit" value="Submit">',
      '</form>',
      '<div class="noItems">No Goals found</div>',
    ].join('\n'),
  });
}

export function renderMyBlackboardContentPage(): string {
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <title>My Blackboard Content – Blackboard Learn</title>',
    '</head>',
    '<body class="student-page">',
    '<header class="global-nav">',
    '  <a href="/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1">Home</a>',
    '  <a href="/webapps/blackboard/execute/viewExtendedHelp">Help</a>',
    '  <a href="/webapps/login/?action=logout">Logout</a>',
    '</header>',
    '<div id="content">',
    '  <h1 class="hideoff hideFromQuickLinks">Open Quick Links</h1>',
    '  <h2 class="hideFromQuickLinks">Page Landmarks</h2>',
    '  <h1 class="hideoff">My Blackboard Content</h1>',
    '  <div class="mybb-div">',
    '    <ul id="mybbListTools">',
    '      <li id="MyGradesOnMyBb_____MyGradesTool"><span class="menu-icon grades"></span>My Grades</li>',
    '      <li id="calendar-mybb_____calendar-tool"><span class="menu-icon calendar"></span>Calendar</li>',
    '    </ul>',
    '    <iframe id="mybbCanvas" class="cloud-iframe" title="My Blackboard content"></iframe>',
    '  </div>',
    '</div>',
    '</body>',
    '</html>',
  ].join('\n');
}
