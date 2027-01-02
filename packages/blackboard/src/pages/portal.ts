import {
  cleanText,
  elementText,
  findAll,
  findAllByTag,
  findAllByClass,
  findById,
  findByTag,
  hasClass,
  parseHtml,
  textContent,
  type HtmlDocument,
  type HtmlElement,
} from '../html';
import {
  findPageHeading,
  parseAnchorsFromRoot,
  parseUrlLike,
  queryParam,
  type PageAnchor,
} from './controls';

/**
 * Parsers for the authenticated Blackboard portal shell and its AJAX modules.
 *
 * Observed authenticated behavior (read-only live session):
 *   - A successful login lands on
 *     GET /webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1.
 *   - Top tabs in #appTabList are IU (_1_1) and Courses (_2_1); other tab
 *     groups fall back to the institution home tab.
 *   - Tabs contain div.portlet modules with ids module:_45_1, module:_54_1,
 *     among others. Some modules are lazy placeholders (for example div_22_1
 *     for the course list) and are populated with a POST:
 *       action=refreshAjaxModule&modId=<id>&tabId=<id>&tab_tab_group_id=<id>
 *     to /webapps/portal/execute/tabs/tabAction. The response is XML whose
 *     first <contents> element wraps an HTML fragment in CDATA.
 *   - The course list module renders li.portletList-img.courseListing items
 *     whose anchors point at /webapps/blackboard/execute/launcher?type=Course&id=...&url=...
 */

export interface PortalTabInfo {
  id: string;
  label: string;
  href: string;
  tabGroupId: string | null;
  active: boolean;
}

export interface PortalModuleLink extends PageAnchor {}

export interface PortalModuleInfo {
  /** Module id without the "module:" prefix, for example "_45_1". */
  id: string;
  /** Original DOM id, for example "module:_45_1". */
  elementId: string;
  title: string;
  extId: string | null;
  className: string;
  links: PortalModuleLink[];
  text: string;
  empty: boolean;
}

export interface PortalCourseListing {
  /** The launcher id query parameter (synthetic or live course id). */
  id: string;
  name: string;
  /** Membership role from the observed grouping heading "Courses where you are: Student". */
  role: string | null;
  /** Instructor display name from .courseInformation .name when .courseRole labels an instructor. */
  instructor: string | null;
  /** .courseRole label with trailing colon/semicolon removed (for example "Instructor"). */
  instructorLabel: string | null;
  href: string;
  sourceUrl: string | null;
}

export interface PortalPageInfo {
  title: string;
  heading: string | null;
  tabs: PortalTabInfo[];
  activeTabGroupId: string | null;
  modules: PortalModuleInfo[];
  links: PortalModuleLink[];
  courses: PortalCourseListing[];
  announcements: string[];
}

export interface PortalModuleFragment {
  html: string;
  links: PortalModuleLink[];
  courses: PortalCourseListing[];
  text: string;
  empty: boolean;
}

function elementAttr(element: HtmlElement, name: string): string {
  return element.attrs[name.toLowerCase()] ?? '';
}

function nearestParentTag(element: HtmlElement, tag: string): HtmlElement | null {
  const wanted = tag.toLowerCase();
  let current = element.parent;
  while (current) {
    if (current.tag === wanted) return current;
    current = current.parent;
  }
  return null;
}

function parseTabs(root: HtmlDocument | HtmlElement, html: string): PortalTabInfo[] {
  const tabList = findById(root, 'appTabList');
  const anchors = tabList
    ? findAllByTag(tabList, 'a')
    : findAllByTag(root, 'a').filter((anchor) => /tab_tab_group_id=/i.test(elementAttr(anchor, 'href')));

  const tabs: PortalTabInfo[] = [];
  const seen = new Set<string>();

  for (const anchor of anchors) {
    const href = elementAttr(anchor, 'href');
    if (!href) continue;
    const parsed = parseUrlLike(href);
    const tabGroupId = parsed?.searchParams.get('tab_tab_group_id') ?? null;
    if (!tabGroupId) continue;
    const label = elementText(anchor);
    if (!label) continue;
    // Module detach/forward links also contain tab_tab_group_id; only keep
    // anchors that look like tab headers (or live inside #appTabList).
    const isDetach = hasClass(anchor, 'moduleDetachLink') || /forwardUrl=/i.test(href);
    if (!tabList && isDetach) continue;

    const parentCell = nearestParentTag(anchor, 'td') ?? nearestParentTag(anchor, 'li');
    const id = elementAttr(parentCell ?? anchor, 'id') || label;
    const active =
      elementAttr(anchor, 'aria-current').toLowerCase() === 'true' ||
      hasClass(anchor, 'active') ||
      (parentCell ? hasClass(parentCell, 'active') : false);

    const key = id + '|' + tabGroupId;
    if (seen.has(key)) continue;
    seen.add(key);
    tabs.push({ id, label, href, tabGroupId, active });
  }

  if (tabs.length === 0) {
    // Fallback for fragments that only contain tab links.
    const all = parseAnchorsFromRoot(root).filter((anchor) => /tab_tab_group_id=/i.test(anchor.href));
    for (const anchor of all) {
      const parsed = parseUrlLike(anchor.href);
      const tabGroupId = parsed?.searchParams.get('tab_tab_group_id') ?? null;
      if (!tabGroupId || !anchor.text || /forwardUrl=/i.test(anchor.href)) continue;
      const key = anchor.text + '|' + tabGroupId;
      if (seen.has(key)) continue;
      seen.add(key);
      tabs.push({
        id: anchor.id || anchor.text,
        label: anchor.text,
        href: anchor.href,
        tabGroupId,
        active: /tabAction\?/i.test(anchor.href) && false,
      });
    }
  }

  return tabs;
}

function extractExtIds(html: string): Map<string, string> {
  const result = new Map<string, string>();
  const pattern = /id=["']module:_?([^"']+)["'][^>]*>\s*<!--\s*extid:([^\s>]+?)\s*-->/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html)) !== null) {
    const id = '_' + (match[1] ?? '');
    const extId = (match[2] ?? '').replace(/:$/, '');
    if (id !== '_' && extId) result.set(id, extId);
  }
  return result;
}

function isAnchorVisible(anchor: { href: string; text: string }): boolean {
  // Live Learn module shells include empty-text detach/edit anchors
  // (for example a.moduleDetachLink); those are controls, not visible links.
  return Boolean(anchor.text.trim());
}

function parseModuleLink(anchor: HtmlElement): PortalModuleLink {
  return {
    href: elementAttr(anchor, 'href'),
    text: elementText(anchor),
    id: elementAttr(anchor, 'id'),
    className: elementAttr(anchor, 'class'),
    title: elementAttr(anchor, 'title'),
    ariaLabel: elementAttr(anchor, 'aria-label'),
    onclick: elementAttr(anchor, 'onclick'),
  };
}

function parseModuleElement(element: HtmlElement, extId: string | null): PortalModuleInfo {
  const elementId = elementAttr(element, 'id');
  const id = elementId.replace(/^module:/, '');
  const titleElement =
    findAllByClass(element, 'moduleTitle')[0] ??
    findAll(element, (candidate) => candidate.tag === 'h2')[0] ??
    null;
  const title = titleElement ? elementText(titleElement) : '';
  const links = findAllByTag(element, 'a')
    .map(parseModuleLink)
    .filter(isAnchorVisible);
  const noItems = findAllByClass(element, 'noItems').length > 0;
  const text = elementText(element);

  return {
    id,
    elementId,
    title,
    extId,
    className: elementAttr(element, 'class'),
    links,
    text,
    empty: noItems || (links.length === 0 && text.trim().length === 0),
  };
}

function roleFromGroupHeading(text: string): string | null {
  const match = /^courses?\s+where\s+you\s+are\s*:\s*(.+)$/i.exec(cleanText(text));
  if (!match?.[1]) return null;
  const role = match[1].replace(/[:;]+$/g, '').trim();
  return role || null;
}

function findPrecedingCourseRole(element: HtmlElement): string | null {
  let current: HtmlElement | null = element;
  while (current) {
    const parent: HtmlElement | null = current.parent;
    if (!parent) break;
    const index = parent.children.indexOf(current);
    for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
      const sibling = parent.children[cursor];
      if (!sibling || sibling.type !== 'element') continue;
      if (/^h[1-6]$/.test(sibling.tag)) {
        const role = roleFromGroupHeading(elementText(sibling));
        if (role) return role;
        continue;
      }
      const headings = findAll(sibling, (candidate) => /^h[1-6]$/.test(candidate.tag));
      for (let headingIndex = headings.length - 1; headingIndex >= 0; headingIndex -= 1) {
        const heading = headings[headingIndex];
        if (!heading) continue;
        const role = roleFromGroupHeading(elementText(heading));
        if (role) return role;
      }
    }
    current = parent;
  }
  return null;
}

function parseCourseListingFromAnchor(anchor: HtmlElement): PortalCourseListing | null {
  const rawHref = elementAttr(anchor, 'href').trim();
  if (!rawHref) return null;
  const parsed = parseUrlLike(rawHref);
  if (!parsed) return null;
  if (!/launcher$/i.test(parsed.pathname)) return null;
  const type = parsed.searchParams.get('type');
  const id = parsed.searchParams.get('id');
  if (!id || (type !== null && type.toLowerCase() !== 'course')) return null;
  // Only treat launcher links as courses when they have a course id. The
  // observed link shape is launcher?type=Course&id=<courseId>&url=<path>.
  if (type === null && !/course/i.test(parsed.searchParams.get('url') ?? '')) return null;

  const listItem = nearestParentTag(anchor, 'li') ?? anchor;
  const roleElement = findAllByClass(listItem, 'courseRole')[0];
  const rawRoleLabel = roleElement ? cleanText(elementText(roleElement)) : '';
  const instructorLabel = rawRoleLabel
    ? rawRoleLabel.replace(/[:：;]+$/g, '').trim() || null
    : null;
  const labelLooksInstructor = instructorLabel
    ? /instructor|teacher|faculty|lecturer|gi[aả]ng/i.test(instructorLabel)
    : false;
  const nameElement = findAllByClass(listItem, 'name')[0];
  const instructor =
    labelLooksInstructor && nameElement
      ? cleanText(elementText(nameElement)).replace(/[;]+$/g, '').trim() || null
      : null;
  const role =
    findPrecedingCourseRole(anchor) ??
    findPrecedingCourseRole(listItem) ??
    (!labelLooksInstructor && instructorLabel ? instructorLabel : null);
  const anchorName = cleanText(elementText(anchor));
  const name =
    anchorName ||
    (!labelLooksInstructor && nameElement ? cleanText(elementText(nameElement)) : '');

  return {
    id,
    name,
    role,
    instructor,
    instructorLabel,
    href: rawHref,
    sourceUrl: parsed.searchParams.get('url'),
  };
}

export function parseCourseListings(root: HtmlDocument | HtmlElement): PortalCourseListing[] {
  const listings: PortalCourseListing[] = [];
  const seen = new Set<string>();
  for (const anchor of findAllByTag(root, 'a')) {
    const listing = parseCourseListingFromAnchor(anchor);
    if (!listing) continue;
    const key = listing.id + '|' + listing.href;
    if (seen.has(key)) continue;
    seen.add(key);
    listings.push(listing);
  }
  return listings;
}

function parsePortalModules(root: HtmlDocument | HtmlElement, extIds: Map<string, string>): PortalModuleInfo[] {
  const modules: PortalModuleInfo[] = [];
  for (const element of findAll(root, (candidate) => /^module:/.test(elementAttr(candidate, 'id')))) {
    const id = elementAttr(element, 'id').replace(/^module:/, '');
    modules.push(parseModuleElement(element, extIds.get(id) ?? null));
  }
  return modules;
}

export function parsePortalPage(html: string, url?: string | null): PortalPageInfo {
  const root = parseHtml(html);
  const titleElement = findByTag(root, 'title');
  const title = titleElement ? elementText(titleElement) : '';
  const heading = findPageHeading(root);

  const requestedTabGroupId = url ? queryParam(url, 'tab_tab_group_id') : null;
  const rawTabs = parseTabs(root, html);
  const requestedTabExists =
    requestedTabGroupId !== null && rawTabs.some((tab) => tab.tabGroupId === requestedTabGroupId);
  const activeGroupId = requestedTabExists
    ? requestedTabGroupId
    : rawTabs.find((tab) => tab.active)?.tabGroupId ?? rawTabs[0]?.tabGroupId ?? null;
  const tabs = rawTabs.map((tab) => ({
    ...tab,
    active: activeGroupId !== null ? tab.tabGroupId === activeGroupId : tab.active,
  }));
  const active = tabs.find((tab) => tab.active) ?? null;
  const modules = parsePortalModules(root, extractExtIds(html));
  const links = findAllByTag(root, 'a')
    .map(parseModuleLink)
    .filter(isAnchorVisible);
  const courses = parseCourseListings(root);

  const announcements: string[] = [];
  for (const module of modules) {
    if (module.id === '_1_1' || /announcement/i.test(module.title)) {
      for (const link of module.links) {
        if (link.text && !announcements.includes(link.text)) announcements.push(link.text);
      }
    }
  }

  return {
    title,
    heading,
    tabs,
    activeTabGroupId: active?.tabGroupId ?? null,
    modules,
    links,
    courses,
    announcements,
  };
}

export function unwrapPortalModuleResponse(responseText: string): string {
  const contentsPattern = /<contents(?:\s[^>]*)?>([\s\S]*?)<\/contents>/i;
  const match = contentsPattern.exec(responseText);
  const wrapped = match ? (match[1] ?? '') : responseText;
  return wrapped.replace(/<!\[CDATA\[/g, '').replace(/\]\]>/g, '').trim();
}

export function parsePortalModuleFragment(html: string): PortalModuleFragment {
  const root = parseHtml(html);
  const links = findAllByTag(root, 'a')
    .map(parseModuleLink)
    .filter(isAnchorVisible);
  const courses = parseCourseListings(root);
  const text = cleanText(textContent(root));
  // Live course-list fragments include a hidden .noItems notice
  // ("All of your courses are hidden.") even when courses are rendered.
  // Only treat the fragment as empty when it has no courses and no content.
  const hasNoItems = findAllByClass(root, 'noItems').length > 0;
  const empty =
    courses.length === 0 &&
    ((hasNoItems && links.length === 0) || (links.length === 0 && text.trim().length === 0));

  return { html, links, courses, text, empty };
}

export { queryParam };
