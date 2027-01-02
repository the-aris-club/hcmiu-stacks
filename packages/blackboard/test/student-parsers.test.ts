import { describe, expect, test } from 'bun:test';
import { readFixture } from './helpers';
import { parseForms } from '../src/pages/controls';
import { buildDwrPlainCallBody, parseDwrResponse } from '../src/pages/dwr';
import {
  parsePortalModuleFragment,
  parsePortalPage,
  unwrapPortalModuleResponse,
} from '../src/pages/portal';

const portalHtml = await readFixture('portal-iu.html');
const portalCoursesHtml = await readFixture('portal-courses.html');
const portalXml = await readFixture('portal-refresh.xml');
const dwrUnread = await readFixture('dwr-unread.js');
const dwrException = await readFixture('dwr-exception.js');

const LIVE_TOOL_LABELS = [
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
];

describe('authenticated portal parsers', () => {
  test('parses IU portal tabs, active tab, module extids and 11 observed tool links', () => {
    const portal = parsePortalPage(
      portalHtml,
      'http://blackboard.local/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1',
    );

    expect(portal.title).toBe('Blackboard Learn - My Institution');
    expect(portal.heading).toBeNull();
    expect(portal.activeTabGroupId).toBe('_1_1');
    expect(portal.tabs.map((tab) => ({ id: tab.id, label: tab.label, group: tab.tabGroupId }))).toEqual([
      { id: 'IU', label: 'IU', group: '_1_1' },
      { id: 'Courses.label', label: 'Courses', group: '_2_1' },
    ]);
    expect(portal.tabs[0]?.active).toBe(true);
    expect(portal.tabs[1]?.active).toBe(false);

    expect(portal.modules.map((module) => module.id)).toEqual([
      '_45_1',
      '_59_1',
      '_56_1',
      '_1_1',
      '_6_1',
      '_3_1',
      '_71_1',
    ]);
    expect(
      portal.modules.map((module) => ({ id: module.id, title: module.title, extId: module.extId })),
    ).toEqual([
      { id: '_45_1', title: 'Tools', extId: 'portal/tools/my_institution' },
      { id: '_59_1', title: 'Alerts', extId: 'platform/nautilus-alerts' },
      { id: '_56_1', title: "What's New", extId: 'platform/nautilus-whats-new' },
      { id: '_1_1', title: 'My Announcements', extId: 'platform/my-announcements' },
      { id: '_6_1', title: 'My Tasks', extId: 'platform/my-tasks' },
      { id: '_3_1', title: 'My Courses', extId: 'learning/advancedcourses' },
      { id: '_71_1', title: 'Reports', extId: 'bbgs/settingsRptFrmwrk.module.reportlist.title' },
    ]);
    expect(portal.modules[0]?.links.map((link) => link.text)).toEqual(LIVE_TOOL_LABELS);
    expect(portal.modules[0]?.links[10]?.href).toContain('/webapps/api-gateway/launch-auth-management');
    expect(portal.modules[1]?.links.map((link) => link.text)).toEqual([
      'Edit Notification Settings',
      'Actions',
    ]);
    expect(portal.modules[1]?.empty).toBe(false);
    expect(portal.announcements).toContain('Synthetic Institution Notice');
  });

  test('parses Courses tab modules, live search form and ignores empty detach anchors', () => {
    const portal = parsePortalPage(
      portalCoursesHtml,
      'http://blackboard.local/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_2_1',
    );
    expect(portal.title).toBe('Welcome, Demo Student – Blackboard Learn');
    expect(portal.heading).toBeNull();
    expect(portal.activeTabGroupId).toBe('_2_1');
    expect(portal.tabs.find((tab) => tab.tabGroupId === '_2_1')?.active).toBe(true);
    expect(
      portal.modules.map((module) => ({ id: module.id, title: module.title, extId: module.extId })),
    ).toEqual([
      { id: '_54_1', title: 'Course Search', extId: 'portal/coursesearch' },
      { id: '_3_1', title: 'My Courses', extId: 'learning/advancedcourses' },
      { id: '_22_1', title: 'Course List', extId: 'learning/coursetab-courses' },
      { id: '_23_1', title: 'Course Catalog', extId: 'learning/course-catalog' },
    ]);
    for (const module of portal.modules) {
      expect(module.links).toEqual([]);
    }
    expect(
      portal.modules.some((module) =>
        module.links.some((link) => link.text.includes('Browse Course Catalog')),
      ),
    ).toBe(false);

    const searchForm = parseForms(portalCoursesHtml).find((form) =>
      /viewCatalog/i.test(form.action),
    );
    expect(searchForm).toMatchObject({
      method: 'POST',
      action: '/webapps/blackboard/execute/viewCatalog',
    });
    expect(searchForm?.hidden.type).toBe('Course');
    expect(searchForm?.hidden.command).toBe('NewSearch');
    expect(searchForm?.controls.find((control) => control.name === 'searchText')).toMatchObject({
      type: 'text',
      id: 'orgSearchText',
      value: '',
    });
  });

  test('selects active tab from requested tab group and falls back to IU', () => {
    const courses = parsePortalPage(
      portalHtml,
      'http://blackboard.local/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_2_1',
    );
    expect(courses.activeTabGroupId).toBe('_2_1');
    expect(courses.tabs.find((tab) => tab.tabGroupId === '_2_1')?.active).toBe(true);

    const fallback = parsePortalPage(
      portalHtml,
      'http://blackboard.local/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_9_9',
    );
    expect(fallback.activeTabGroupId).toBe('_1_1');
  });

  test('unwraps refreshAjaxModule XML CDATA and parses course listings with role/instructor', () => {
    const unwrapped = unwrapPortalModuleResponse(portalXml);
    expect(unwrapped).toContain('courseListing');
    expect(unwrapped).not.toContain('<contents>');
    expect(unwrapped).not.toContain('CDATA');

    const fragment = parsePortalModuleFragment(unwrapped);
    expect(fragment.empty).toBe(false);
    expect(fragment.courses.length).toBe(2);
    expect(fragment.courses[0]).toEqual({
      id: 'course-demo-001',
      name: 'DEMO101 Demo Course: Foundations of Testing',
      role: 'Student',
      instructor: 'Demo Instructor',
      instructorLabel: 'Instructor',
      href: '/webapps/blackboard/execute/launcher?type=Course&id=course-demo-001&url=',
      sourceUrl: '',
    });
    expect(fragment.courses[1]?.id).toBe('course-demo-002');
  });
});

describe('DWR plaincall parser', () => {
  test('builds the newline-delimited plaincall request body', () => {
    const body = buildDwrPlainCallBody({
      scriptName: 'NautilusViewService',
      methodName: 'getViewInfo',
      params: ['course-demo-001'],
      page: '/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1',
      httpSessionId: 'portal-session-demo',
      scriptSessionId: '1123456',
      batchId: 1,
      callId: 0,
    });
    const lines = body.split('\n');
    expect(lines).toContain('callCount=1');
    expect(lines).toContain('c0-scriptName=NautilusViewService');
    expect(lines).toContain('c0-methodName=getViewInfo');
    expect(lines).toContain('c0-id=0');
    expect(lines).toContain('c0-param0=string:course-demo-001');
    expect(lines).toContain('batchId=1');
    expect(lines).toContain('httpSessionId=portal-session-demo');
    expect(lines).toContain('scriptSessionId=1123456');
  });

  test('parses DWR callback object trees without evaluating script', () => {
    const result = parseDwrResponse<{
      blogUnreadInfo: { blogTotalUnreadCount: number; blogUnreadCount: number };
      discussionBoardUnreadInfo: { forumTotalUnreadCount: number };
      journalUnreadInfo: { journalTotalUnreadCount: number };
      resources: unknown[];
    }>(dwrUnread);

    expect(result.callbackFound).toBe(true);
    expect(result.parseError).toBeNull();
    expect(result.exception).toBeNull();
    expect(result.batchId).toBe('1');
    expect(result.callId).toBe('0');
    expect(result.value?.blogUnreadInfo.blogTotalUnreadCount).toBe(2);
    expect(result.value?.blogUnreadInfo.blogUnreadCount).toBe(1);
    expect(result.value?.discussionBoardUnreadInfo.forumTotalUnreadCount).toBe(3);
    expect(result.value?.journalUnreadInfo.journalTotalUnreadCount).toBe(0);
    expect(result.value?.resources).toEqual([]);
  });

  test('parses DWR exceptions', () => {
    const result = parseDwrResponse(dwrException);
    expect(result.callbackFound).toBe(true);
    expect(result.parseError).toBeNull();
    expect(result.value).toBeNull();
    expect(result.exception?.javaClassName).toBe('java.lang.IllegalArgumentException');
    expect(result.exception?.message).toBe('Invalid arguments');
  });
});
