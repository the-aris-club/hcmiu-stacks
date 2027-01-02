import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { BlackboardHttpError, BlackboardSessionError } from '../src/errors';
import { BlackboardEmulator, type RunningBlackboardEmulator } from '../src/emulator/server';
import { BlackboardStudentClient } from '../src/student-client';

let emulator: BlackboardEmulator;
let running: RunningBlackboardEmulator;

beforeAll(() => {
  emulator = new BlackboardEmulator();
  running = emulator.start({ port: 0 });
});

afterAll(() => {
  emulator.close();
});

async function loginStudent(): Promise<BlackboardStudentClient> {
  const client = new BlackboardStudentClient({ allowWrites: true, baseUrl: running.url });
  await client.login('student.demo', 'demo-pass-1234');
  return client;
}

async function captureError(action: () => Promise<unknown>): Promise<unknown> {
  try {
    await action();
  } catch (error) {
    return error;
  }
  throw new Error('Expected action to reject');
}

describe('BlackboardStudentClient authentication and portal', () => {
  test('requires an authenticated session and uses the portal-scoped JSESSIONID for DWR', async () => {
    const anonymous = new BlackboardStudentClient({ allowWrites: true, baseUrl: running.url });
    const error = await captureError(() => anonymous.fetchPortal());
    expect(error).toBeInstanceOf(BlackboardSessionError);

    const client = await loginStudent();
    const cookies = client.cookieJar.snapshot();
    const portalCookie = cookies.find(
      (cookie) => cookie.name === 'JSESSIONID' && cookie.path === '/webapps/portal',
    );
    expect(portalCookie).toBeDefined();
    expect(portalCookie?.httpOnly).toBe(true);
    expect(client.getPortalSessionId()).toBe(portalCookie?.value ?? null);
    expect(client.cookieJar.getCookieHeader(running.url + '/webapps/login/')).toContain(
      'JSESSIONID=',
    );
    expect(client.cookieJar.getCookieHeader(running.url + '/webapps/portal/execute/tabs/tabAction')).toContain(
      'JSESSIONID=',
    );
  });

  test('fetches portal tabs/modules for IU and Courses and falls back unknown tab groups to IU', async () => {
    const client = await loginStudent();
    const iu = await client.fetchPortal('_1_1');

    expect(iu.status).toBe(200);
    expect(iu.portal.tabs.map((tab) => ({ id: tab.id, label: tab.label, group: tab.tabGroupId }))).toEqual([
      { id: 'IU', label: 'IU', group: '_1_1' },
      { id: 'Courses.label', label: 'Courses', group: '_2_1' },
    ]);
    expect(iu.portal.heading).toBeNull();
    expect(iu.portal.activeTabGroupId).toBe('_1_1');
    expect(iu.portal.modules.map((module) => module.id)).toEqual([
      '_45_1',
      '_59_1',
      '_56_1',
      '_1_1',
      '_6_1',
      '_3_1',
      '_71_1',
    ]);
    const toolsModule = iu.portal.modules.find((module) => module.id === '_45_1');
    expect(toolsModule?.extId).toBe('portal/tools/my_institution');
    expect(toolsModule?.links.map((link) => link.text)).toEqual([
      'Announcements',
      'Calendar',
      'Tasks',
      'My Grades',
      'Send Email',
      'User Directory',
      'Address Book',
      'Personal Information',
      'Goal Performance',
      'Goals',
      'Application Authorization',
    ]);
    expect(toolsModule?.links.some((link) => link.href.includes('/webapps/api-gateway/launch-auth-management'))).toBe(true);
    expect(iu.portal.announcements).toContain('Synthetic Institution Notice');
    const alertsModule = iu.portal.modules.find((module) => module.id === '_59_1');
    expect(alertsModule?.empty).toBe(false);
    expect(alertsModule?.extId).toBe('platform/nautilus-alerts');
    expect(alertsModule?.links.map((link) => link.text)).toEqual([
      'Edit Notification Settings',
      'Actions',
    ]);
    expect(iu.portal.modules.find((module) => module.id === '_1_1')?.title).toBe('My Announcements');
    expect(iu.portal.modules.find((module) => module.id === '_71_1')?.extId).toBe(
      'bbgs/settingsRptFrmwrk.module.reportlist.title',
    );

    const courses = await client.fetchPortal('_2_1');
    expect(courses.portal.activeTabGroupId).toBe('_2_1');
    expect(
      courses.portal.modules.map((module) => ({
        id: module.id,
        title: module.title,
        extId: module.extId,
      })),
    ).toEqual([
      { id: '_54_1', title: 'Course Search', extId: 'portal/coursesearch' },
      { id: '_3_1', title: 'My Courses', extId: 'learning/advancedcourses' },
      { id: '_22_1', title: 'Course List', extId: 'learning/coursetab-courses' },
      { id: '_23_1', title: 'Course Catalog', extId: 'learning/course-catalog' },
    ]);
    const catalogModule = courses.portal.modules.find((module) => module.id === '_23_1');
    expect(catalogModule?.links).toEqual([]);
    expect(courses.html).not.toContain('Browse Course Catalog');
    expect(courses.html).toContain('action="/webapps/blackboard/execute/viewCatalog"');
    expect(courses.html).toContain('name="searchText"');
    expect(courses.html).toContain('id="orgSearchText"');
    expect(courses.html).toContain('value="NewSearch"');
    expect(courses.html).toContain('id="div_22_1"');

    const fallback = await client.fetchPortal('_9_9');
    expect(fallback.portal.activeTabGroupId).toBe('_1_1');
    expect(fallback.portal.tabs.find((tab) => tab.tabGroupId === '_1_1')?.active).toBe(true);
  });

  test('refreshes the lazy Courses tab course list module via refreshAjaxModule XML', async () => {
    const client = await loginStudent();
    const refreshed = await client.fetchCourseList();

    expect(refreshed.contentType).toContain('application/xml');
    expect(refreshed.fragmentHtml).not.toContain('<contents>');
    expect(refreshed.fragmentHtml).not.toContain('CDATA');
    expect(refreshed.fragment.empty).toBe(false);
    expect(refreshed.courses.map((course) => course.id)).toEqual([
      'course-demo-001',
      'course-demo-002',
      'course-demo-003',
    ]);
    expect(refreshed.courses[0]).toMatchObject({
      id: 'course-demo-001',
      name: 'DEMO101 Demo Course: Foundations of Testing',
      role: 'Student',
      instructor: 'Demo Instructor',
      instructorLabel: 'Instructor',
      sourceUrl: '',
    });
    expect(refreshed.courses[0]?.href).toContain(
      '/webapps/blackboard/execute/launcher?type=Course&id=course-demo-001&url=',
    );
    expect(refreshed.courses[0]?.href.endsWith('url=')).toBe(true);
  });

  test('searches the catalog with POST NewSearch and GET SavedSearch contracts', async () => {
    const client = await loginStudent();
    const results = await client.searchCatalog('Data Structures');
    expect(results.catalog.requiresLogin).toBe(false);
    expect(results.catalog.title).toBe('Browse Course Catalog – Blackboard Learn');
    expect(results.catalog.heading).toBe('Browse Course Catalog');
    expect(results.catalog.searchForm).toMatchObject({
      id: 'searchForm',
      name: 'myForm',
      method: 'GET',
    });
    expect(results.catalog.searchForm?.hidden.command).toBe('SavedSearch');
    expect(results.catalog.courses.map((course) => course.courseId)).toEqual(['DEMO102']);
    expect(results.searchText).toBe('Data Structures');

    const none = await client.searchCatalog('no-such-synthetic-course');
    expect(none.catalog.courses).toEqual([]);

    const browsed = await client.browseCatalog('Data Structures');
    expect(browsed.url).toContain('/webapps/blackboard/execute/viewCatalog');
    expect(browsed.url).toContain('command=SavedSearch');
    expect(browsed.url).toContain('searchField=CourseName');
    expect(browsed.url).toContain('searchOperator=Contains');
    expect(browsed.catalog.heading).toBe('Browse Course Catalog');
    expect(browsed.catalog.courses.map((course) => course.courseId)).toEqual(['DEMO102']);

    const byId = await client.browseCatalog('DEMO101', 'Course', 'CourseId', 'Equals');
    expect(byId.catalog.courses.map((course) => course.courseId)).toEqual(['DEMO101']);
  });
});

describe('BlackboardStudentClient course pages', () => {
  test('follows the launcher redirect and parses course home/menu/groups', async () => {
    const client = await loginStudent();
    const home = await client.fetchCourseHome('course-demo-001');

    expect(home.url).toContain('/webapps/blackboard/execute/modulepage/view');
    expect(home.url).toContain('course_id=course-demo-001');
    expect(home.course.title).toContain('Home Page');
    expect(home.course.heading).toBe('Home Page');
    expect(home.course.courseId).toBe('course-demo-001');

    const labels = home.course.menu.map((item) => item.label);
    expect(labels).toEqual(
      expect.arrayContaining([
        'Home Page',
        'Announcements',
        'Staff Contacts',
        'Discussions',
        'Assignments',
        'Tools',
        'My Grades',
        'Help',
      ]),
    );
    const menuByLabel = (label: string) => home.course.menu.find((item) => item.label === label);
    expect(menuByLabel('Home Page')).toMatchObject({ kind: 'home', tocId: '_home' });
    expect(menuByLabel('Announcements')).toMatchObject({ kind: 'tool', toolId: '_136_1' });
    expect(menuByLabel('Staff Contacts')).toMatchObject({ kind: 'tool', toolId: '_153_1' });
    expect(menuByLabel('Discussions')).toMatchObject({ kind: 'tool', toolId: '_144_1' });
    expect(menuByLabel('Random')).toBeUndefined();
    expect(menuByLabel('My Groups')).toBeUndefined();
    expect(home.course.groups).toEqual([]);

    const groupHome = await client.fetchCourseHome('course-demo-003');
    const groupMenu = groupHome.course.menu.find((item) => item.label === 'My Groups');
    expect(groupMenu).toMatchObject({ kind: 'group', groupId: 'group-demo-001' });
    expect(groupHome.course.groups.length).toBe(1);
    expect(groupHome.course.groups[0]?.href).toContain('group_id=group-demo-001');

    const other = await client.fetchCourseHome('course-demo-002');
    expect(other.course.menu.some((item) => item.label === 'My Groups')).toBe(false);
    expect(other.course.groups).toEqual([]);
  });

  test('parses root and nested content lists with folders, files, links, assignments and forms', async () => {
    const client = await loginStudent();
    const root = await client.fetchContentList('course-demo-001');

    expect(root.content.courseId).toBe('course-demo-001');
    expect(root.content.items.map((item) => item.title)).toEqual([
      'Week 1 Folder',
      'Synthetic Syllabus Link',
      'Synthetic Reading File',
    ]);
    const folder = root.content.items[0];
    expect(folder).toMatchObject({
      id: '_101_1',
      kind: 'folder',
      iconAlt: 'Folder',
      contentId: '_101_1',
    });
    expect(folder?.href).toContain('/webapps/blackboard/content/listContent.jsp');
    expect(folder?.href).toContain('content_id=_101_1');

    const linkItem = root.content.items[1];
    expect(linkItem).toMatchObject({ kind: 'link', href: 'https://example.invalid/syllabus' });
    const fileItem = root.content.items[2];
    expect(fileItem?.kind).toBe('file');
    expect(fileItem?.attachments.length).toBe(1);
    expect(fileItem?.attachments[0]?.href).toContain('/bbcswebdav/');
    expect(fileItem?.attachments[0]?.href).toContain('synthetic-reading.txt');

    const contentForm = root.content.forms.find((form) => form.id === 'contentForm');
    expect(contentForm?.method).toBe('POST');
    expect(contentForm?.action).toContain('/webapps/blackboard/content/listContent.jsp');
    expect(contentForm?.hidden.rstatus).toBe('');
    expect(contentForm?.hidden.reviewed_content_id).toBe('');
    expect(contentForm?.hidden.action).toBe('view');
    expect(contentForm?.hidden.isPaged).toBe('false');

    const nested = await client.fetchContentList('course-demo-001', '_101_1');
    expect(nested.content.contentId).toBe('_101_1');
    expect(nested.content.items.length).toBe(1);
    const assignment = nested.content.items[0];
    expect(assignment).toMatchObject({
      id: '_102_1',
      title: 'DEMO101 Demo Assignment 1',
      kind: 'assignment',
      contentId: '_102_1',
    });
    expect(assignment?.href).toContain('/webapps/assignment/uploadAssignment');
    expect(assignment?.href).toContain('content_id=_102_1');
    expect(assignment?.links.some((link) => link.href.includes('action=showHistory'))).toBe(true);
    expect(nested.content.breadcrumbs.some((crumb) => crumb.text === 'Course Content')).toBe(true);
  });

  test('parses announcement pages, filters, attachments, empty state and global announcements', async () => {
    const client = await loginStudent();
    const page = await client.fetchAnnouncements('course-demo-001');

    expect(page.announcements.courseId).toBe('course-demo-001');
    expect(page.announcements.items.length).toBe(2);
    const welcome = page.announcements.items[0];
    expect(welcome).toMatchObject({
      id: '_ann_1',
      title: 'Synthetic Welcome Announcement',
      metadataText: 'Posted by Demo Instructor on 2026-09-01',
    });
    expect(welcome?.body).toContain('Welcome to the synthetic DEMO101 course.');
    expect(welcome?.attachments.length).toBe(1);
    expect(welcome?.attachments[0]?.href).toContain('/bbcswebdav/');
    expect(welcome?.attachments[0]?.href).toContain('dt-announcement-rid');
    expect(page.announcements.filters.map((filter) => filter.value)).toEqual(['2', '1']);
    expect(page.announcements.filters.map((filter) => filter.label)).toEqual([
      'Course (active tab)',
      'Institution',
    ]);
    const announcementForm = page.announcements.forms.find((form) => form.id === 'announcementForm');
    expect(announcementForm?.method).toBe('POST');
    expect(announcementForm?.action).toBe('/webapps/blackboard/execute/announcement');
    expect(announcementForm?.hidden.method).toBe('search');
    expect(announcementForm?.hidden.course_id).toBe('course-demo-001');
    expect(announcementForm?.hidden.context).toBe('course');
    expect(announcementForm?.hidden.viewChoice).toBe('all');

    const empty = await client.fetchAnnouncements('course-demo-002');
    expect(empty.announcements.empty).toBe(true);
    expect(empty.announcements.items).toEqual([]);
    expect(empty.html).toContain('noItems');

    const global = await client.fetchGlobalAnnouncements();
    expect(global.announcements.context).toBe('institution');
    expect(global.announcements.filters.map((filter) => filter.value)).toEqual(['3', '2', '1']);
    expect(global.announcements.filters.map((filter) => filter.label)).toEqual([
      'View All (active tab)',
      'Courses & Organizations',
      'Institution',
    ]);
    expect(global.announcements.filters[0]?.href).toContain(
      "javascript:Announcement.searchAnnouncements('3')",
    );
    expect(global.announcements.items.map((item) => item.title)).toEqual([
      'Synthetic Institution Notice',
    ]);
  });

  test('parses staff contacts with labelled fields and empty state', async () => {
    const client = await loginStudent();
    const page = await client.fetchStaffContacts('course-demo-001');

    expect(page.contacts.courseId).toBe('course-demo-001');
    expect(page.contacts.empty).toBe(false);
    expect(page.contacts.contacts.length).toBe(1);
    const contact = page.contacts.contacts[0];
    expect(contact).toMatchObject({
      id: '_contact_1',
      name: 'Demo Instructor',
      email: 'instructor.demo@example.invalid',
      officeLocation: 'Room DEMO-101',
      officeHours: 'Monday 10:00-12:00',
    });
    expect(contact?.fields.map((field) => field.label)).toEqual([
      'Role',
      'Email',
      'Office Location',
      'Office Hours',
      'Phone',
    ]);
    expect(contact?.links.some((link) => link.href === 'mailto:instructor.demo@example.invalid')).toBe(true);
    expect(page.contacts.forms.map((form) => form.id)).toEqual([
      'removeContactForm',
      'removeFolderForm',
    ]);
    expect(page.contacts.forms[1]?.name).toBe('manageStaffInfoForm');

    const empty = await client.fetchStaffContacts('course-demo-002');
    expect(empty.contacts.empty).toBe(true);
    expect(empty.contacts.contacts).toEqual([]);
  });

  test('parses discussion search/conference forms, forum list and empty state', async () => {
    const client = await loginStudent();
    const empty = await client.fetchDiscussions('course-demo-001');

    expect(empty.discussions.empty).toBe(true);
    expect(empty.discussions.noItemsMessage).toBe('No forums have been created for this course.');
    expect(empty.discussions.searchForm?.name).toBe('searchForm');
    expect(empty.discussions.searchForm?.controls.map((control) => control.name)).toEqual(
      expect.arrayContaining(['searchKey', 'filterSearch', 'forum_id', 'conf_id', 'course_id']),
    );
    expect(empty.discussions.filters.map((filter) => filter.label)).toEqual(['All', 'Unread', 'Read']);
    expect(empty.discussions.forms.some((form) => form.id === 'conferenceFormId' && form.name === 'conferenceForm')).toBe(true);

    const withForum = await client.fetchDiscussions('course-demo-002');
    expect(withForum.discussions.empty).toBe(false);
    expect(withForum.discussions.forums.length).toBe(1);
    expect(withForum.discussions.forums[0]).toMatchObject({
      id: 'forum-demo-001',
      title: 'Synthetic Q&A Forum',
    });
    expect(withForum.discussions.forums[0]?.href).toContain('forum_id=forum-demo-001');
  });

  test('parses active assignment forms and submission history attempts/downloads', async () => {
    const client = await loginStudent();
    const active = await client.fetchAssignment('course-demo-002', '_201_1');

    expect(active.assignment.hasSubmissionForm).toBe(true);
    expect(active.assignment.courseId).toBe('course-demo-002');
    expect(active.assignment.contentId).toBe('_201_1');
    expect(active.assignment.mode).toBe('view');
    expect(active.assignment.title).toBe('DEMO102 Data Structures Assignment');
    expect(active.assignment.assignment.instructions).toContain('Submit a synthetic data-structure exercise.');
    const form = active.assignment.submissionForm;
    expect(form?.id).toBe('uploadAssignmentFormId');
    expect(form?.name).toBe('uploadAssignmentForm');
    expect(form?.method).toBe('POST');
    expect(form?.enctype).toBe('multipart/form-data');
    expect(form?.action).toContain('/webapps/assignment/uploadAssignment');
    expect(form?.hidden['blackboard.platform.security.NonceUtil.nonce.ajax']).toBe('synthetic-ajax-nonce');
    expect(form?.hidden.course_id).toBe('course-demo-002');
    expect(form?.hidden.content_id).toBe('_201_1');
    expect(form?.hidden.isAjaxSubmit).toBe('false');
    expect(form?.fileInputs.map((input) => input.name)).toEqual(['newFile_chooseLocalFile']);
    expect(form?.textareas.map((textarea) => textarea.name)).toEqual([
      'studentSubmission.text',
      'student_commentstext',
    ]);
    expect(form?.buttons.map((button) => button.name)).toEqual([
      'bottom_Cancel',
      'bottom_Save Draft',
      'bottom_Submit',
    ]);
    expect(active.assignment.attempts).toEqual([]);

    const history = await client.fetchAssignmentHistory(
      'course-demo-001',
      '_102_1',
      'attempt-demo-101',
    );
    expect(history.assignment.history).toBe(true);
    expect(history.assignment.title).toBe('Submission History');
    expect(history.assignment.assignment.instructions).toContain('DEMO101 Demo Assignment 1');
    expect(history.assignment.attempts.length).toBe(1);
    const attempt = history.assignment.attempts[0];
    expect(attempt).toMatchObject({
      id: 'currentAttempt',
      grade: '90',
      pointsPossible: '100',
      feedback: 'Synthetic inline feedback for Demo Assignment 1.',
    });
    expect(attempt?.submissionText).toContain('Synthetic submission text for Demo Assignment 1.');
    expect(attempt?.files.length).toBe(1);
    expect(attempt?.files[0]?.href).toContain('/webapps/assignment/download');
    expect(attempt?.files[0]?.attemptId).toBe('attempt-demo-101');
    expect(attempt?.files[0]?.fileId).toBe('file-demo-101');
    expect(attempt?.files[0]?.fileName).toBe('demo-submission.txt');
    expect(history.assignment.grade).toBe('90');
    expect(history.assignment.pointsPossible).toBe('100');
    expect(history.assignment.downloadLinks.length).toBe(1);

    const historyView = await client.fetchAssignment('course-demo-001', '_102_1');
    expect(historyView.assignment.hasSubmissionForm).toBe(true);
    expect(historyView.assignment.links.some((link) => link.href.includes('action=showHistory'))).toBe(true);
  });

  test('parses My Grades rows, filters, sorting and receipts', async () => {
    const client = await loginStudent();
    const grades = await client.fetchMyGrades('course-demo-001');

    expect(grades.grades.courseId).toBe('course-demo-001');
    expect(grades.grades.rows.length).toBe(3);
    const assignment = grades.grades.rows.find((row) => row.title === 'DEMO101 Demo Assignment 1');
    expect(assignment).toMatchObject({
      category: 'Synthetic Category',
      activityType: 'Assignment',
      grade: '90',
      pointsPossible: '100',
      status: 'Graded',
      isSubmitted: true,
      isUpcoming: false,
    });
    expect(assignment?.historyUrl).toContain('/webapps/assignment/uploadAssignment');
    expect(assignment?.historyUrl).toContain('action=showHistory');
    expect(assignment?.historyUrl).toContain('outcome_definition_id=_102_1');
    expect(assignment?.historyUrl).toContain('outcome_id=attempt-demo-101');
    expect(grades.grades.rows.some((row) => row.title === 'DEMO101 Demo Quiz 1' && row.grade === '8.5')).toBe(true);
    expect(grades.grades.filters.map((filter) => filter.value)).toEqual(['A', 'G', 'U']);
    expect(grades.grades.sortOptions.map((option) => option.value)).toEqual([
      'courseOrder',
      'dueDate',
      'title',
    ]);
    expect(grades.grades.receiptsLinks.length).toBeGreaterThan(0);
    expect(grades.grades.receiptsLinks[0]?.href).toContain('viewAttemptReceipts');
    expect(grades.grades.empty).toBe(false);

    const upcoming = await client.fetchMyGrades('course-demo-003');
    expect(upcoming.grades.rows.length).toBe(1);
    expect(upcoming.grades.rows[0]).toMatchObject({
      title: 'DEMO201 Demo Assignment 1',
      isUpcoming: true,
      isSubmitted: false,
      status: 'Not Submitted',
    });
    expect(upcoming.grades.rows[0]?.historyUrl).toContain('outcome_definition_id=_301_1');
  });

  test('parses course tools, group pages and toggle forms', async () => {
    const client = await loginStudent();
    const tools = await client.fetchCourseTools('course-demo-001');

    expect(tools.tools.courseId).toBe('course-demo-001');
    expect(tools.tools.heading).toBe('Tools');
    expect(tools.url).toContain('/webapps/blackboard/execute/course/tools/settings');
    expect(tools.url).toContain('dispatch=viewShowHideTool');
    expect(tools.url).toContain('family=course_tools_area');
    expect(tools.tools.tools.length).toBe(19);
    expect(tools.tools.tools.map((tool) => tool.name)).toEqual([
      'Achievements',
      'Announcements',
      'Blackboard Collaborate',
      'Blogs',
      'Calendar',
      'Contacts',
      'Course Messages',
      'Discussion Board',
      'Glossary',
      'Goal Performance',
      'Groups',
      'Journals',
      'McGraw-Hill Higher Education',
      'My Activity and Grade Projection',
      'My Grades',
      'Roster',
      'Send Email',
      'Tasks',
      'Wikis',
    ]);
    for (const tool of tools.tools.tools) {
      expect(tool.href.startsWith('/webapps/')).toBe(true);
    }
    const gradesTool = tools.tools.tools.find((tool) => tool.name === 'My Grades');
    expect(gradesTool?.href).toContain('course_id=course-demo-001');
    const toggleForm = tools.tools.forms.find((form) => form.id === 'toggleForm');
    expect(toggleForm?.method).toBe('POST');
    expect(toggleForm?.action).toBe('/webapps/blackboard/execute/course/tools/settings');
    expect(toggleForm?.hidden).toMatchObject({
      dispatch: 'showHideTool',
      course_id: 'course-demo-001',
      application: '',
      visible: '',
    });
    expect(toggleForm?.hidden['blackboard.platform.security.NonceUtil.nonce']).toBeTruthy();

    const group = await client.fetchGroup('course-demo-003', 'group-demo-001');
    expect(group.group.courseId).toBe('course-demo-003');
    expect(group.group.groupId).toBe('group-demo-001');
    expect(group.group.title).toBe('Group: Synthetic Study Group');
    expect(group.group.modules.map((module) => module.title)).toEqual([
      'Group Properties',
      'Group Tools',
      'Group Assignments',
    ]);
    expect(group.group.properties).toContain('A synthetic student group');
    expect(group.group.tools.map((tool) => tool.text)).toEqual([
      'File Exchange',
      'Group Blog',
      'Group Discussion Board',
      'Group Journal',
      'Group Tasks',
      'Group Wiki',
      'Send Email',
    ]);
    expect(group.group.assignments.length).toBe(1);
    expect(group.group.assignments[0]?.href).toContain('content_id=_301_1');
    expect(group.group.assignments[0]?.href).toContain('group_id=group-demo-001');
  });
});

describe('BlackboardStudentClient global tools and DWR', () => {
  test('parses global tools, notification settings and 404 Application Authorization', async () => {
    const client = await loginStudent();

    const hub = await client.fetchNotificationSettings();
    expect(hub.tool.kind).toBe('notification-settings');
    expect(hub.tool.heading).toBe('Edit Notification Settings');
    expect(hub.tool.notificationMatrix).toBeNull();
    expect(hub.tool.contentLinks.some((link) => link.text === 'Edit General Settings')).toBe(true);
    const courseSettingsLink = hub.tool.contentLinks.find(
      (link) => link.text === 'DEMO101 Demo Course: Foundations of Testing',
    );
    expect(courseSettingsLink?.href).toContain('/nautilus/displayNotificationSettings');
    expect(courseSettingsLink?.href).toContain('course_id=course-demo-001');
    const bulkLink = hub.tool.contentLinks.find((link) => link.text === 'Courses I am taking');
    expect(bulkLink?.href).toContain('contextType=COURSE');
    expect(bulkLink?.href).toContain('enrollmentType=students');

    const general = await client.fetchNotificationGeneralSettings();
    expect(general.tool.kind).toBe('notification-general');
    expect(general.tool.heading).toBe('General Settings');
    expect(general.tool.tables).toEqual([]);
    expect(general.tool.notificationMatrix).toBeNull();
    const generalForm = general.tool.forms[0];
    expect(generalForm).toMatchObject({
      id: 'settingsForm',
      name: 'configureUserGeneralSettingsForm',
      method: 'POST',
    });
    expect(generalForm?.action).toContain(
      '/webapps/blackboard/execute/nautilus/configureUserGeneralSettings?action=save',
    );
    expect(generalForm?.hidden['blackboard.platform.security.NonceUtil.nonce']).toBeTruthy();
    expect(generalForm?.controls.map((control) => control.name)).toEqual([
      'blackboard.platform.security.NonceUtil.nonce',
      'courseSendDueDateReminders',
      'courseSendDueDateReminders',
      'courseReminderPeriod',
      'orgSendDueDateReminders',
      'orgSendDueDateReminders',
      'orgReminderPeriod',
      'bottom_Cancel',
      'bottom_Submit',
    ]);
    expect(
      generalForm?.controls.find((control) => control.id === 'courseSendDueDateRemindersYes')
        ?.checked,
    ).toBe(true);
    expect(
      generalForm?.controls.find((control) => control.id === 'orgSendDueDateRemindersYes')
        ?.checked,
    ).toBe(true);
    expect(
      generalForm?.controls.find((control) => control.name === 'courseReminderPeriod')?.value,
    ).toBe('7');
    expect(
      generalForm?.controls.find((control) => control.name === 'orgReminderPeriod')?.value,
    ).toBe('7');

    const courseSettings = await client.fetchNotificationCourseSettings('course-demo-001');
    expect(courseSettings.tool.kind).toBe('notification-course');
    expect(courseSettings.tool.heading).toContain('DEMO101 Demo Course');
    expect(courseSettings.tool.forms[0]).toMatchObject({
      id: 'settingsForm',
      name: 'settingsForm',
      method: 'POST',
    });
    expect(courseSettings.tool.tables[0]?.id).toBe('setting_table');
    const matrix = courseSettings.tool.notificationMatrix;
    expect(matrix).not.toBeNull();
    expect(matrix?.tableId).toBe('setting_table');
    expect(matrix?.className).toBe('attachments ${htmlClassName}');
    expect(matrix?.selectAll).toEqual({
      notification: 'NFSelectAll',
      dashboard: 'DABox',
      mobile: 'MOBox',
    });
    expect(matrix?.rows.length).toBe(28);
    expect(matrix?.rows.map((row) => row.label)).toContain('Announcement Available');
    expect(matrix?.rows.map((row) => row.label)).toContain('event.SC_GRA_UPDATED');
    expect(matrix?.rows.map((row) => row.label)).toContain('Wiki Needs Grading');
    expect(matrix?.rows.find((row) => row.label === 'Announcement Available')).toEqual({
      label: 'Announcement Available',
      notification: {
        applicable: true,
        notApplicable: false,
        checkboxName: 'NF::AN::AN_AVAIL$$NF',
        checked: true,
        disabled: true,
        originalName: 'NF::AN::AN_AVAIL$$NF_ORIGINAL',
        tempName: 'TEMP::NF::AN::AN_AVAIL$$NF',
        controlNames: [
          'NF::AN::AN_AVAIL$$NF',
          'NF::AN::AN_AVAIL$$NF_ORIGINAL',
          'TEMP::NF::AN::AN_AVAIL$$NF',
        ],
      },
      dashboard: {
        applicable: true,
        notApplicable: false,
        checkboxName: 'DA::AN::AN_AVAIL',
        checked: true,
        disabled: true,
        originalName: 'DA::AN::AN_AVAIL$$ORIGINAL',
        tempName: 'TEMP::DA::AN::AN_AVAIL',
        controlNames: [
          'DA::AN::AN_AVAIL',
          'DA::AN::AN_AVAIL$$ORIGINAL',
          'TEMP::DA::AN::AN_AVAIL',
        ],
      },
      mobile: {
        applicable: true,
        notApplicable: false,
        checkboxName: 'MO::AN::AN_AVAIL',
        checked: true,
        disabled: false,
        originalName: 'MO::AN::AN_AVAIL$$ORIGINAL',
        tempName: 'TEMP::MO::AN::AN_AVAIL',
        controlNames: [
          'MO::AN::AN_AVAIL',
          'MO::AN::AN_AVAIL$$ORIGINAL',
          'TEMP::MO::AN::AN_AVAIL',
        ],
      },
    });
    expect(matrix?.rows.find((row) => row.label === 'Assignment Available')?.mobile).toEqual({
      applicable: false,
      notApplicable: true,
      checkboxName: null,
      checked: false,
      disabled: false,
      originalName: null,
      tempName: null,
      controlNames: ['notApplicable'],
    });

    const bulk = await client.fetchNotificationBulkSettings();
    expect(bulk.tool.kind).toBe('notification-bulk');
    expect(bulk.tool.heading).toBe('Change Settings');
    expect(bulk.tool.forms[0]).toMatchObject({ id: 'settingsForm', name: 'settingsForm' });
    expect(bulk.tool.forms[0]?.action).toContain(
      '/webapps/blackboard/execute/nautilus/configureUserNotificationSettings?action=save',
    );
    expect(bulk.tool.notificationMatrix?.rows.length).toBe(28);

    const invalidBulk = await client.fetchTool(
      '/webapps/blackboard/execute/nautilus/configureUserNotificationSettings?action=display&contextType=institution&enrollmentType=students',
      'notification-bulk',
    );
    expect(invalidBulk.status).toBe(200);
    expect(invalidBulk.tool.heading).toBe('Error');
    expect(invalidBulk.tool.notificationMatrix).toBeNull();
    expect(invalidBulk.tool.errorMessage).toContain(
      'No enum constant blackboard.platform.nautilus.internal.NotificationMethodSetting.ContextType.institution',
    );
    expect(invalidBulk.tool.errorMessage).toContain('For reference, the Error ID is');
    expect(invalidBulk.html).toContain('id="contentPanel"');
    expect(invalidBulk.html).toContain('error');

    const lowercaseContext = await client.fetchTool(
      '/webapps/blackboard/execute/nautilus/configureUserNotificationSettings?action=display&contextType=course&enrollmentType=students',
      'notification-bulk',
    );
    expect(lowercaseContext.tool.heading).toBe('Error');
    expect(lowercaseContext.tool.errorMessage).toContain('ContextType.course');

    const personal = await client.fetchTool(
      '/webapps/blackboard/execute/personalInfo?tabId=_1_1',
      'personal-information',
    );
    expect(personal.tool.heading).toBe('Personal Information');
    expect(personal.tool.forms).toEqual([]);
    expect(personal.tool.tables).toEqual([]);
    expect(personal.tool.contentLinks.map((link) => link.text)).toEqual([
      'Edit Personal Information',
      'Change Password',
      'Personalize My Settings',
      'Change Personal Settings',
      'Set Privacy Options',
    ]);
    expect(personal.tool.contentLinks[0]?.href).toContain(
      '/webapps/blackboard/execute/launcher?type=PersonalInfo',
    );

    const directory = await client.fetchTool(
      '/webapps/blackboard/execute/userManager?context=institution&actionString=search',
      'user-directory',
    );
    expect(directory.tool.heading).toBe('Users');
    expect(directory.tool.tables).toEqual([]);
    const directoryForm = directory.tool.forms.find((form) => form.id === 'searchForm');
    expect(directoryForm).toMatchObject({
      name: 'userManagerForm',
      method: 'POST',
    });
    expect(directoryForm?.action).toContain('/webapps/blackboard/execute/userManager');
    expect(
      directoryForm?.selects
        .find((select) => select.name === 'userInfoSearchKeyString')
        ?.options.map((option) => option.value),
    ).toEqual(['UserName', 'GivenName', 'FamilyName', 'Email']);
    expect(directory.tool.contentLinks.some((link) => link.text === 'Edit My Privacy Options')).toBe(
      true,
    );

    const addressBook = await client.fetchTool(
      '/webapps/blackboard/execute/addressBook/manage?action=display',
      'address-book',
    );
    expect(addressBook.tool.heading).toBe('Address Book');
    expect(addressBook.tool.tables).toEqual([]);
    expect(addressBook.tool.forms.map((form) => ({ id: form.id, name: form.name }))).toEqual([
      { id: 'searchForm', name: 'ManageAddressBookForm' },
      { id: 'manageForm', name: 'ManageAddressBookForm' },
    ]);
    expect(addressBook.tool.noItemsMessage).toBe('No entries found.');

    const globalGrades = await client.fetchTool(
      '/webapps/gradebook/do/student/viewCourses?tabId=_1_1',
      'my-grades',
    );
    expect(globalGrades.tool.title).toBe('My Blackboard Content – Blackboard Learn');
    expect(globalGrades.tool.heading).toBeNull();
    expect(globalGrades.tool.tables).toEqual([]);
    expect(globalGrades.tool.courseLinks).toEqual([]);
    expect(globalGrades.html).toContain('id="mybbCanvas"');

    const calendar = await client.fetchTool(
      '/webapps/blackboard/execute/viewCalendar?calcontext=institution',
      'calendar',
    );
    expect(calendar.tool.heading).toBe('Calendar');
    expect(calendar.tool.tables).toEqual([]);
    expect(calendar.tool.forms[0]).toMatchObject({ id: 'calendarsForm', method: 'GET' });
    expect(calendar.tool.contentLinks.map((link) => link.text)).toEqual(
      expect.arrayContaining(['Day', 'Week', 'Month', 'Select Allcalendar sources']),
    );

    const tasks = await client.fetchTool('/webapps/blackboard/execute/taskEditList', 'tasks');
    expect(tasks.tool.heading).toBe('Tasks');
    expect(tasks.tool.tables).toEqual([]);
    expect(tasks.tool.forms.map((form) => ({ id: form.id, name: form.name }))).toEqual([
      { id: 'searchForm', name: 'searchForm' },
      { id: '', name: 'tasksForm' },
    ]);
    expect(
      tasks.tool.forms[0]?.selects
        .find((select) => select.name === 'filter')
        ?.options.map((option) => option.value),
    ).toEqual(['all', 'personal']);
    expect(tasks.tool.noItemsMessage).toBe('No items found.');

    const goals = await client.fetchTool('/webapps/goal/execute/documentSubDocManagement?cmd=list', 'goals');
    expect(goals.tool.heading).toBe('Goals');
    expect(goals.tool.tables).toEqual([]);
    expect(goals.tool.noItemsMessage).toBe('No Goals found');
    expect(goals.tool.forms.map((form) => form.name)).toEqual([
      'searchForm',
      'StandardImportForm',
      'renameCategoryForm',
      'StandardDocumentCreateForm',
      'StandardCategoryCreateForm',
      'LearningStandardCreateForm',
    ]);
    expect(
      goals.tool.forms.find((form) => form.name === 'StandardImportForm')?.fileInputs.map(
        (input) => input.name,
      ),
    ).toEqual(['package_LocalFile0']);

    const performance = await client.fetchTool(
      '/webapps/bbgs-goal-performance-BBLEARN/app/progress/program/',
      'goal-performance',
    );
    expect(performance.tool.heading).toBe('Goal Performance: Demo Student');
    expect(performance.tool.tables).toEqual([]);
    expect(performance.tool.forms).toEqual([]);
    expect(performance.tool.contentLinks.map((link) => link.text)).toEqual(['View Scale', 'OK']);
    expect(performance.tool.contentLinks[1]?.href).toContain(
      '/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1',
    );

    const help = await client.fetchTool('/webapps/blackboard/execute/viewExtendedHelp');
    expect(help.tool.heading).toBe('Help');

    const email = await client.fetchTool('/webapps/blackboard/execute/myEmailTool', 'send-email');
    expect(email.tool.heading).toBe('Send Email');
    expect(email.tool.forms).toEqual([]);
    expect(email.tool.tables).toEqual([]);
    const courseEmailLinks = email.tool.contentLinks.filter((link) =>
      link.href.includes('/webapps/blackboard/execute/courseMain'),
    );
    expect(courseEmailLinks.length).toBe(3);
    expect(courseEmailLinks[0]?.href).toContain('course_id=');
    expect(courseEmailLinks[0]?.href).toContain('sc=');
    const sc = new URL(courseEmailLinks[0]?.href ?? '', 'http://blackboard.local').searchParams.get(
      'sc',
    );
    expect(sc).toContain('/webapps/blackboard/email/caret.jsp');

    const error = await captureError(() =>
      client.fetchTool('/webapps/api-gateway/launch-auth-management?tabId=_1_1'),
    );
    expect(error).toBeInstanceOf(BlackboardHttpError);
    expect((error as BlackboardHttpError).status).toBe(404);
  });

  test('calls DWR plaincall endpoints with the portal session and parses callbacks/exceptions', async () => {
    const client = await loginStudent();

    const unread = await client.fetchUnreadCounts('course-demo-001');
    expect(unread.contentType).toContain('text/plain');
    expect(unread.result.callbackFound).toBe(true);
    expect(unread.result.parseError).toBeNull();
    expect(unread.result.exception).toBeNull();
    expect(unread.html).toContain('allowScriptTagRemoting is false');
    expect(unread.result.value).toMatchObject({
      blogUnreadInfo: { blogTotalUnreadCount: 2, blogUnreadCount: 1 },
      discussionBoardUnreadInfo: { forumTotalUnreadCount: 3, forumUnreadCount: 1 },
      journalUnreadInfo: { journalTotalUnreadCount: 0, journalUnreadCount: 0 },
      resources: [],
    });

    const unreadZeroArgs = await client.dwrCall(
      'NautilusViewService',
      'getUnreadCountViewInfo',
    );
    expect(unreadZeroArgs.result.callbackFound).toBe(true);
    expect(unreadZeroArgs.result.value).toBeNull();
    expect(unreadZeroArgs.result.exception).toEqual({
      javaClassName: 'java.lang.Throwable',
      message: 'Error',
    });

    const viewInfo = await client.fetchViewInfo('course-demo-001');
    expect(viewInfo.result.callbackFound).toBe(true);
    expect(viewInfo.result.value).toBeNull();
    expect(viewInfo.result.exception).toEqual({
      javaClassName: 'java.lang.Throwable',
      message: 'Error',
    });

    const ews = await client.fetchEwsViewInfo('course-demo-001');
    expect(ews.result.exception).toBeNull();
    expect(ews.result.value).toMatchObject({
      actionsList: null,
      courseIdToCourseNameMap: null,
      courseIdToEwsDisplayMap: null,
      courseIdsList: null,
      courseLinks: null,
      ewsIdToEwsDisplayMap: null,
    });

    const ewsZeroArgs = await client.dwrCall('NautilusViewService', 'getEwsViewInfo');
    expect(ewsZeroArgs.result.exception).toEqual({
      javaClassName: 'java.lang.Throwable',
      message: 'Error',
    });
    const ewsTwoArgs = await client.dwrCall('NautilusViewService', 'getEwsViewInfo', [
      'course-demo-001',
      'course-demo-002',
    ]);
    expect(ewsTwoArgs.result.exception).toEqual({
      javaClassName: 'java.lang.Throwable',
      message: 'Error',
    });

    const exception = await client.dwrCall('NautilusViewService', 'unknownMethod');
    expect(exception.result.callbackFound).toBe(true);
    expect(exception.result.value).toBeNull();
    expect(exception.result.exception).toMatchObject({
      javaClassName: 'java.lang.IllegalArgumentException',
      message: 'Unknown DWR method: NautilusViewService.unknownMethod',
    });
  });

  test('authenticated web forms are read-only: upload/save/delete POSTs are rejected', async () => {
    const client = await loginStudent();
    const path = '/webapps/assignment/uploadAssignment?action=view&course_id=course-demo-001';
    const cookie = client.cookieJar.getCookieHeader(running.url + path);
    const response = await fetch(running.url + path, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'studentSubmission.text=blocked',
    });
    expect(response.status).toBe(405);
    expect(await response.text()).toContain('read-only');

    const toolPost = await fetch(running.url + '/webapps/blackboard/execute/myEmailTool', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'subject=blocked',
    });
    expect(toolPost.status).toBe(405);
  });
});
