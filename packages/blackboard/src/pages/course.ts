import {
  childElements,
  cleanText,
  elementText,
  findAll,
  findAllByClass,
  findAllByTag,
  findById,
  findByTag,
  hasAncestorTag,
  hasClass,
  parseHtml,
  type HtmlDocument,
  type HtmlElement,
  type HtmlNode,
} from '../html';
import {
  findPageHeading,
  parseAnchorsFromRoot,
  parseFormsFromRoot,
  parseUrlLike,
  queryParam,
  queryParams,
  type FormControl,
  type PageAnchor,
  type ParsedForm,
  type ParsedOption,
} from './controls';

/**
 * Parsers for authenticated student-facing course pages.
 *
 * Routes and structural markers are based on the read-only authenticated live
 * session:
 *   - Course launcher: /webapps/blackboard/execute/launcher?type=Course&id=...
 *   - Course home/menu: /webapps/blackboard/execute/modulepage/view?course_id=...
 *   - Course menu anchors: /webapps/blackboard/content/launchLink.jsp and
 *     /webapps/blackboard/content/listContent.jsp
 *   - Content folders/items: listContent.jsp + ul#content_listContainer
 *     (li#contentListItem:<id>, img.item_icon, h3 title anchor, div.details)
 *   - Announcements: announcement page with #announcementList, h3.item,
 *     .details, .announcementInfo and filters calling
 *     Announcement.searchAnnouncements('1'|'2'|'3')
 *   - Staff Contacts: /webapps/blackboard/execute/staffinfo/manageStaffInfo with
 *     ul#content_listContainer.staffInfoList and strong-labelled fields
 *   - Discussions: /webapps/discussionboard/do/conference with #searchForm and
 *     #conferenceFormId
 *   - Assignments: /webapps/assignment/uploadAssignment?mode=view or
 *     action=showHistory; #uploadAssignmentFormId/uploadAssignmentForm,
 *     #assignmentInfo, #currentAttempt, #currentAttempt_attemptFile_<id>,
 *     /webapps/assignment/download?...
 *   - My Grades: /webapps/bb-mygrades-BBLEARN/myGrades with #gradeTableNew,
 *     .sortable_item_row rows and mygrades.filter(...) controls
 *   - Course Tools: /webapps/blackboard/execute/course/tools/settings with
 *     tool anchors (Achievements, ... Wikis)
 *   - Groups: /webapps/blackboard/execute/modulepage/viewGroup?course_id=...
 *     &group_id=...
 */

function attr(element: HtmlElement, name: string): string {
  return element.attrs[name.toLowerCase()] ?? '';
}

function pageTitle(root: HtmlDocument | HtmlElement): string {
  const title = findByTag(root, 'title');
  return title ? elementText(title) : '';
}

function hiddenInputValue(root: HtmlDocument | HtmlElement, name: string): string | null {
  const input = findAll(
    root,
    (element) =>
      element.tag === 'input' &&
      (attr(element, 'name') === name || attr(element, 'id') === name),
  )[0];
  if (!input) return null;
  const value = attr(input, 'value');
  return value || null;
}

function courseIdFrom(root: HtmlDocument | HtmlElement, url?: string | null): string | null {
  return (
    (url ? queryParam(url, 'course_id') : null) ??
    hiddenInputValue(root, 'course_id') ??
    null
  );
}

function hasAncestorClass(element: HtmlElement, className: string): boolean {
  let current = element.parent;
  while (current) {
    if (hasClass(current, className)) return true;
    current = current.parent;
  }
  return false;
}

function hasMatchingAncestor(element: HtmlElement, predicate: (candidate: HtmlElement) => boolean): boolean {
  let current = element.parent;
  while (current) {
    if (predicate(current)) return true;
    current = current.parent;
  }
  return false;
}

function isIgnorableAnchor(anchor: HtmlElement): boolean {
  const href = attr(anchor, 'href').trim();
  if (!href || href === '#' || href === '#' || href === '/') return true;
  if (/^javascript:/i.test(href)) return true;
  if (
    hasClass(anchor, 'cmimg') ||
    hasClass(anchor, 'close-menu') ||
    hasAncestorClass(anchor, 'contextMenuContainer') ||
    hasAncestorClass(anchor, 'cmdiv') ||
    hasAncestorClass(anchor, 'edit_controls')
  ) {
    return true;
  }
  return false;
}

function isNavAnchor(anchor: HtmlElement): boolean {
  const href = attr(anchor, 'href');
  return (
    /\/webapps\/blackboard\/content\/launchLink\.jsp/i.test(href) ||
    /\/webapps\/blackboard\/execute\/courseMain/i.test(href) ||
    /\/webapps\/portal\/execute\/tabs\/tabAction/i.test(href) ||
    /\/webapps\/blackboard\/execute\/nautilus\/notificationSettingsCaret/i.test(href) ||
    /\/webapps\/login\//i.test(href)
  );
}

function anchorInfo(anchor: HtmlElement): PageAnchor {
  return {
    href: attr(anchor, 'href'),
    text: elementText(anchor),
    id: attr(anchor, 'id'),
    className: attr(anchor, 'class'),
    title: attr(anchor, 'title'),
    ariaLabel: attr(anchor, 'aria-label'),
    onclick: attr(anchor, 'onclick'),
  };
}

function visibleLinks(
  root: HtmlNode | HtmlDocument,
  options: { includeNav?: boolean; excludeContextMenus?: boolean } = {},
): HtmlElement[] {
  const result: HtmlElement[] = [];
  for (const anchor of findAllByTag(root, 'a')) {
    if (isIgnorableAnchor(anchor)) continue;
    if (!options.includeNav && isNavAnchor(anchor)) continue;
    if (options.excludeContextMenus && hasAncestorClass(anchor, 'contextMenuContainer')) continue;
    result.push(anchor);
  }
  return result;
}

function textExcludingClasses(node: HtmlNode | HtmlDocument, excluded: Set<string>): string {
  const visit = (current: HtmlNode | HtmlDocument): string => {
    if (current.type === 'text') return current.text;
    if (current.type === 'element') {
      if (current.tag === 'script' || current.tag === 'style') return '';
      for (const className of excluded) {
        if (hasClass(current, className)) return '';
      }
    }
    return current.children.map(visit).join(' ');
  };
  return cleanText(visit(node));
}

function descendantById(root: HtmlElement, id: string): HtmlElement | null {
  if (attr(root, 'id') === id) return root;
  return findAll(root, (element) => attr(element, 'id') === id)[0] ?? null;
}

function isFileLink(href: string): boolean {
  return /\/bbcswebdav\/|\/webapps\/blackboard\/execute\/content\/file|contentWrapper\.jsp/i.test(href);
}

function extractUrlFromOnclick(onclick: string): string | null {
  const match = /['"]((?:\\.|[^'"])+)['"]/.exec(onclick);
  if (match?.[1]) return match[1].replace(/\\\//g, '/');
  return null;
}

function findAnchorHrefInElement(element: HtmlElement, pattern: RegExp): string | null {
  for (const anchor of findAllByTag(element, 'a')) {
    const href = attr(anchor, 'href');
    if (pattern.test(href)) return href;
    const onclick = attr(anchor, 'onclick');
    if (pattern.test(onclick)) {
      const extracted = extractUrlFromOnclick(onclick);
      if (extracted && pattern.test(extracted)) return extracted;
    }
  }
  return null;
}

export type CourseMenuItemKind = 'home' | 'tool' | 'content' | 'assignment' | 'group' | 'other';

export interface CourseMenuItem {
  label: string;
  href: string;
  kind: CourseMenuItemKind;
  courseId: string | null;
  tocId: string | null;
  toolId: string | null;
  toolType: string | null;
  contentId: string | null;
  groupId: string | null;
}

function classifyCourseMenuItem(href: string, label: string): CourseMenuItemKind {
  if (/uploadAssignment/i.test(href)) return 'assignment';
  if (/listContent\.jsp/i.test(href)) return 'content';
  if (/viewGroup|group_id=|groupId=/i.test(href)) return 'group';
  if (/launchLink\.jsp/i.test(href)) {
    if (queryParam(href, 'toc_id')) return 'home';
    if (queryParam(href, 'tool_id')) return 'tool';
    if (/content/i.test(label)) return 'content';
  }
  if (/\/webapps\/blackboard\/execute\/modulepage\/viewGroup/i.test(href)) return 'group';
  return 'other';
}

export function parseCourseMenuFromRoot(root: HtmlDocument | HtmlElement): CourseMenuItem[] {
  const container =
    findById(root, 'courseMenuPalette_contents') ??
    findById(root, 'courseMenu') ??
    findById(root, 'courseMenu_link')?.parent ??
    root;

  const items: CourseMenuItem[] = [];
  const seen = new Set<string>();
  for (const anchor of findAllByTag(container, 'a')) {
    const href = attr(anchor, 'href');
    if (!href) continue;
    const isMenuLink =
      /\/webapps\/blackboard\/content\/(?:launchLink|listContent)\.jsp/i.test(href) ||
      /\/webapps\/blackboard\/execute\/modulepage\/viewGroup/i.test(href) ||
      (/group_id=|groupId=/i.test(href) && /course_id=/i.test(href));
    if (!isMenuLink) continue;
    if (isIgnorableAnchor(anchor)) continue;
    const label = elementText(anchor);
    if (!label) continue;
    const key = label + '|' + href;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      label,
      href,
      kind: classifyCourseMenuItem(href, label),
      courseId: queryParam(href, 'course_id'),
      tocId: queryParam(href, 'toc_id'),
      toolId: queryParam(href, 'tool_id'),
      toolType: queryParam(href, 'tool_type'),
      contentId: queryParam(href, 'content_id'),
      groupId: queryParam(href, 'group_id') ?? queryParam(href, 'groupId'),
    });
  }
  return items;
}

export function parseCourseMenu(html: string): CourseMenuItem[] {
  return parseCourseMenuFromRoot(parseHtml(html));
}

export interface CourseHomePage {
  title: string;
  heading: string | null;
  courseId: string | null;
  menu: CourseMenuItem[];
  links: PageAnchor[];
  groups: PageAnchor[];
}

export function parseCourseHomePage(html: string, url?: string | null): CourseHomePage {
  const root = parseHtml(html);
  const links = parseAnchorsFromRoot(root);
  const groups = links.filter(
    (link) => /viewGroup/i.test(link.href) || /[?&](?:group_id|groupId)=/i.test(link.href),
  );
  return {
    title: pageTitle(root),
    heading: findPageHeading(root),
    courseId: courseIdFrom(root, url),
    menu: parseCourseMenuFromRoot(root),
    links,
    groups,
  };
}

export type ContentItemKind = 'folder' | 'assignment' | 'file' | 'link' | 'item';

export interface ContentLink extends PageAnchor {}

export interface ContentItem {
  id: string;
  title: string;
  kind: ContentItemKind;
  iconAlt: string | null;
  href: string | null;
  contentId: string | null;
  description: string;
  links: ContentLink[];
  attachments: ContentLink[];
  hasPreviewModule: boolean;
}

export interface ContentListPage {
  title: string;
  heading: string | null;
  courseId: string | null;
  contentId: string | null;
  breadcrumbs: PageAnchor[];
  items: ContentItem[];
  links: PageAnchor[];
  forms: ParsedForm[];
}

function parseContentItem(element: HtmlElement): ContentItem {
  const rawId = attr(element, 'id');
  const itemId = rawId.startsWith('contentListItem:') ? rawId.slice('contentListItem:'.length) : rawId;
  const itemContainer = findAllByClass(element, 'item')[0] ?? element;
  const headingElement = findAll(itemContainer, (candidate) => candidate.tag === 'h3')[0] ?? null;
  const headingAnchor = headingElement ? findAllByTag(headingElement, 'a')[0] : null;
  const primaryHref = headingAnchor ? attr(headingAnchor, 'href') || null : null;
  const title =
    elementText(headingAnchor ?? headingElement ?? itemContainer) ||
    elementText(itemContainer);
  const icon = findAll(
    element,
    (candidate) => candidate.tag === 'img' && hasClass(candidate, 'item_icon'),
  )[0] ?? findAllByTag(element, 'img')[0] ?? null;
  const iconAlt = icon ? attr(icon, 'alt') || null : null;
  const details = findAllByClass(element, 'details')[0] ?? null;

  const linkElements: HtmlElement[] = [];
  if (headingAnchor && !isIgnorableAnchor(headingAnchor)) linkElements.push(headingAnchor);
  if (details) {
    for (const anchor of visibleLinks(details, { excludeContextMenus: true })) {
      linkElements.push(anchor);
    }
  }
  const links: ContentLink[] = [];
  const seenLinks = new Set<string>();
  for (const anchor of linkElements) {
    const href = attr(anchor, 'href');
    const key = href + '|' + elementText(anchor);
    if (seenLinks.has(key)) continue;
    seenLinks.add(key);
    links.push(anchorInfo(anchor));
  }
  const attachments = links
    .filter((link) => isFileLink(link.href))
    .filter((link, index, all) => all.findIndex((candidate) => candidate.href === link.href) === index);
  const description = details
    ? textExcludingClasses(details, new Set(['contextMenuContainer', 'cmdiv', 'attachments']))
    : '';

  let kind: ContentItemKind = 'item';
  if (primaryHref) {
    if (/uploadAssignment/i.test(primaryHref)) kind = 'assignment';
    else if (/listContent\.jsp/i.test(primaryHref) || /folder/i.test(iconAlt ?? '')) kind = 'folder';
    else if (isFileLink(primaryHref)) kind = 'file';
    else kind = 'link';
  } else if (attachments.length > 0) {
    kind = 'file';
  } else if (/folder/i.test(iconAlt ?? '')) {
    kind = 'folder';
  }

  const querySource = primaryHref ?? attachments[0]?.href ?? '';
  const contentId = queryParam(querySource, 'content_id') ?? (itemId || null);

  return {
    id: itemId,
    title,
    kind,
    iconAlt,
    href: primaryHref,
    contentId,
    description,
    links,
    attachments,
    hasPreviewModule: findAll(element, (candidate) =>
      /previewModule$/i.test(attr(candidate, 'id')),
    ).length > 0,
  };
}

function parseBreadcrumbs(root: HtmlDocument | HtmlElement): PageAnchor[] {
  const container =
    findById(root, 'breadcrumbs') ??
    findAllByClass(root, 'breadcrumbs')[0] ??
    findAll(root, (element) => hasClass(element, 'breadcrumb'))[0] ??
    null;
  if (!container) return [];
  return parseAnchorsFromRoot(container).filter((link) => Boolean(link.href || link.text));
}

export function parseContentListPage(html: string, url?: string | null): ContentListPage {
  const root = parseHtml(html);
  const list = findById(root, 'content_listContainer') ?? findAllByClass(root, 'contentList')[0] ?? root;
  const itemElements = list.children
    .filter((node): node is HtmlElement => node.type === 'element' && node.tag === 'li')
    .filter((element) => /^contentListItem:/.test(attr(element, 'id')));
  const items = itemElements.map(parseContentItem);

  return {
    title: pageTitle(root),
    heading: findPageHeading(root),
    courseId: courseIdFrom(root, url),
    contentId: (url ? queryParam(url, 'content_id') : null) ?? hiddenInputValue(root, 'content_id'),
    breadcrumbs: parseBreadcrumbs(root),
    items,
    links: visibleLinks(root, { excludeContextMenus: true }).map(anchorInfo),
    forms: parseFormsFromRoot(root),
  };
}

export interface AnnouncementAttachment extends PageAnchor {}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  metadataText: string;
  attachments: AnnouncementAttachment[];
  links: PageAnchor[];
}

export interface AnnouncementFilter {
  label: string;
  value: string | null;
  onclick: string;
  href: string;
}

export interface AnnouncementPage {
  title: string;
  heading: string | null;
  courseId: string | null;
  context: string | null;
  items: AnnouncementItem[];
  filters: AnnouncementFilter[];
  forms: ParsedForm[];
  links: PageAnchor[];
  empty: boolean;
}

function parseAnnouncementFilters(root: HtmlDocument | HtmlElement): AnnouncementFilter[] {
  const filters: AnnouncementFilter[] = [];
  for (const anchor of findAllByTag(root, 'a')) {
    const onclick = attr(anchor, 'onclick');
    const href = attr(anchor, 'href');
    const searchSource = onclick + ' ' + href;
    const isSearchFilter =
      /searchAnnouncements\s*\(/i.test(searchSource) ||
      (/viewChoice=/i.test(href) && !/[?&]announcementId=/i.test(href));
    if (!isSearchFilter) continue;
    const label = elementText(anchor);
    if (!label) continue;
    const match = /searchAnnouncements\(\s*['"]([^'"]+)['"]/.exec(searchSource);
    filters.push({
      label,
      value: match?.[1] ?? queryParam(href, 'viewChoice'),
      onclick,
      href,
    });
  }
  return filters;
}

export function parseAnnouncementsPage(html: string, url?: string | null): AnnouncementPage {
  const root = parseHtml(html);
  const list =
    findById(root, 'announcementList') ??
    findAllByClass(root, 'announcementList')[0] ??
    null;
  const itemElements = list
    ? childElements(list, 'li')
    : [];
  const items: AnnouncementItem[] = [];

  for (const element of itemElements) {
    const id = attr(element, 'id');
    const titleElement = findAll(element, (candidate) => candidate.tag === 'h3')[0] ?? null;
    const title = titleElement ? elementText(titleElement) : '';
    const details = findAllByClass(element, 'details')[0] ?? null;
    const body = details
      ? textExcludingClasses(details, new Set(['contextMenuContainer', 'cmdiv', 'announcementInfo']))
      : '';
    const metadataElement = findAllByClass(element, 'announcementInfo')[0] ?? null;
    const metadataText = metadataElement ? elementText(metadataElement) : '';

    const linkElements = visibleLinks(element, { excludeContextMenus: true });
    const links = linkElements.map(anchorInfo);
    const attachments = links.filter((link) => isFileLink(link.href));
    if (!title && !body && links.length === 0) continue;
    items.push({ id, title, body, metadataText, attachments, links });
  }

  return {
    title: pageTitle(root),
    heading: findPageHeading(root),
    courseId: courseIdFrom(root, url),
    context: hiddenInputValue(root, 'context'),
    items,
    filters: parseAnnouncementFilters(root),
    forms: parseFormsFromRoot(root),
    links: parseAnchorsFromRoot(root),
    empty: items.length === 0,
  };
}

export interface ContactField {
  label: string;
  value: string;
  links: PageAnchor[];
}

export interface StaffContact {
  id: string;
  name: string;
  fields: ContactField[];
  email: string | null;
  officeLocation: string | null;
  officeHours: string | null;
  profileLinks: PageAnchor[];
  links: PageAnchor[];
  text: string;
}

export interface StaffContactsPage {
  title: string;
  heading: string | null;
  courseId: string | null;
  contacts: StaffContact[];
  empty: boolean;
  forms: ParsedForm[];
  links: PageAnchor[];
}

type ContactToken =
  | { kind: 'label'; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'link'; text: string; anchor: PageAnchor };

function collectContactTokens(node: HtmlDocument | HtmlElement): ContactToken[] {
  const tokens: ContactToken[] = [];
  for (const child of node.children) {
    if (child.type === 'text') {
      const text = cleanText(child.text);
      if (text) tokens.push({ kind: 'text', text });
      continue;
    }
    if (child.tag === 'br') continue;
    if (child.tag === 'script' || child.tag === 'style') continue;
    if (child.tag === 'strong' || child.tag === 'b') {
      const text = elementText(child);
      if (text) tokens.push({ kind: 'label', text });
      continue;
    }
    if (child.tag === 'a') {
      const href = attr(child, 'href');
      if (!isIgnorableAnchor(child)) {
        tokens.push({ kind: 'link', text: elementText(child), anchor: anchorInfo(child) });
      }
      continue;
    }
    tokens.push(...collectContactTokens(child));
  }
  return tokens;
}

function parseContact(element: HtmlElement): StaffContact {
  const id = attr(element, 'id').replace(/^contentListItem:/, '');
  const nameElement = findAll(element, (candidate) => candidate.tag === 'h3')[0] ?? null;
  const name = nameElement ? elementText(nameElement) : '';
  const details = findAllByClass(element, 'details')[0] ?? null;
  const fields: ContactField[] = [];

  if (details) {
    let current: ContactField | null = null;
    const flush = (): void => {
      if (!current) return;
      current.value = cleanText(current.value);
      fields.push(current);
      current = null;
    };
    for (const token of collectContactTokens(details)) {
      if (token.kind === 'label') {
        flush();
        current = { label: token.text.replace(/[:：]\s*$/, ''), value: '', links: [] };
        continue;
      }
      if (!current) current = { label: 'Details', value: '', links: [] };
      if (token.kind === 'text') {
        current.value += (current.value ? ' ' : '') + token.text;
      } else {
        current.links.push(token.anchor);
        if (token.text) current.value += (current.value ? ' ' : '') + token.text;
      }
    }
    flush();
    if (fields.length === 0) {
      fields.push({
        label: 'Details',
        value: textExcludingClasses(details, new Set(['contextMenuContainer', 'cmdiv'])),
        links: visibleLinks(details, { excludeContextMenus: true }).map(anchorInfo),
      });
    }
  }

  const links = visibleLinks(element, { excludeContextMenus: true }).map(anchorInfo);
  const emailPattern = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
  const fieldText = fields
    .map((field) => field.label + ' ' + field.value + ' ' + field.links.map((link) => link.href + ' ' + link.text).join(' '))
    .join(' ');
  const email = emailPattern.exec(fieldText)?.[0] ?? emailPattern.exec(elementText(element))?.[0] ?? null;
  const officeField = fields.find((field) => /office|location|địa chỉ|phòng/i.test(field.label));
  const hoursField = fields.find((field) => /hour|giờ|office\s*hours/i.test(field.label));
  const profileLinks = links.filter(
    (link) => link.href && !/^mailto:/i.test(link.href) && !emailPattern.test(link.href),
  );

  return {
    id,
    name,
    fields,
    email,
    officeLocation: officeField?.value || null,
    officeHours: hoursField?.value || null,
    profileLinks,
    links,
    text: elementText(element),
  };
}

export function parseStaffContactsPage(html: string, url?: string | null): StaffContactsPage {
  const root = parseHtml(html);
  const list =
    findAll(root, (element) => hasClass(element, 'staffInfoList'))[0] ??
    findById(root, 'content_listContainer') ??
    null;
  const contacts = list
    ? childElements(list, 'li')
        .filter((element) => /^contentListItem:/.test(attr(element, 'id')))
        .map(parseContact)
    : [];

  return {
    title: pageTitle(root),
    heading: findPageHeading(root),
    courseId: courseIdFrom(root, url),
    contacts,
    empty: contacts.length === 0,
    forms: parseFormsFromRoot(root),
    links: parseAnchorsFromRoot(root),
  };
}

export interface DiscussionForum {
  id: string | null;
  title: string;
  href: string;
  description: string | null;
}

export interface DiscussionFilter {
  value: string;
  label: string;
}

export interface DiscussionsPage {
  title: string;
  heading: string | null;
  courseId: string | null;
  searchForm: ParsedForm | null;
  forms: ParsedForm[];
  filters: DiscussionFilter[];
  forums: DiscussionForum[];
  empty: boolean;
  noItemsMessage: string | null;
  links: PageAnchor[];
}

export function parseDiscussionsPage(html: string, url?: string | null): DiscussionsPage {
  const root = parseHtml(html);
  const forms = parseFormsFromRoot(root);
  const searchForm =
    forms.find((form) => form.name === 'searchForm' || form.id === 'searchForm') ??
    forms.find((form) => form.controls.some((control) => control.name === 'searchKey')) ??
    null;
  const filterSelect = searchForm?.selects.find((select) => select.name === 'filterSearch') ??
    forms.flatMap((form) => form.selects).find((select) => select.name === 'filterSearch');
  const filters: DiscussionFilter[] = (filterSelect?.options ?? []).map((option) => ({
    value: option.value,
    label: option.text,
  }));

  const contentRoot = findById(root, 'content') ?? findById(root, 'contentPanel') ?? root;
  const forums: DiscussionForum[] = [];
  const seen = new Set<string>();
  for (const anchor of visibleLinks(contentRoot, { excludeContextMenus: true })) {
    const href = attr(anchor, 'href');
    if (!/\/webapps\/discussionboard\/|forum_id=|conf_id=/i.test(href)) continue;
    if (/toggle_mode=|action=list_forums/i.test(href) && !/conf_id=/i.test(href)) {
      // Keep the conference listing route as a link but do not treat it as a forum
      // unless it has a specific forum/conf id.
    }
    const id = queryParam(href, 'conf_id') ?? queryParam(href, 'forum_id');
    const title = elementText(anchor);
    if (!title) continue;
    const key = href + '|' + title;
    if (seen.has(key)) continue;
    seen.add(key);
    forums.push({ id, title, href, description: null });
  }

  const noItems = findAllByClass(root, 'noItems')[0] ?? null;
  return {
    title: pageTitle(root),
    heading: findPageHeading(root),
    courseId: courseIdFrom(root, url),
    searchForm,
    forms,
    filters,
    forums,
    empty: forums.length === 0,
    noItemsMessage: noItems ? elementText(noItems) : null,
    links: parseAnchorsFromRoot(root),
  };
}

export interface AssignmentAttemptFile extends PageAnchor {
  courseId: string | null;
  attemptId: string | null;
  fileId: string | null;
  fileName: string | null;
}

export interface AssignmentAttempt {
  id: string | null;
  label: string;
  headerText: string;
  grade: string | null;
  pointsPossible: string | null;
  submissionText: string;
  feedback: string | null;
  files: AssignmentAttemptFile[];
}

export interface AssignmentInfo {
  contentId: string | null;
  courseId: string | null;
  groupId: string | null;
  title: string;
  instructions: string;
}

export interface AssignmentPage {
  title: string;
  heading: string | null;
  courseId: string | null;
  contentId: string | null;
  groupId: string | null;
  mode: string | null;
  assignment: AssignmentInfo;
  hasSubmissionForm: boolean;
  submissionForm: ParsedForm | null;
  forms: ParsedForm[];
  attempts: AssignmentAttempt[];
  attemptFiles: AssignmentAttemptFile[];
  grade: string | null;
  pointsPossible: string | null;
  history: boolean;
  links: PageAnchor[];
  attachments: PageAnchor[];
  downloadLinks: AssignmentAttemptFile[];
}

function parseAssignmentDownloadLink(anchor: HtmlElement): AssignmentAttemptFile | null {
  const href = attr(anchor, 'href');
  if (!/\/webapps\/assignment\/download/i.test(href)) return null;
  return {
    ...anchorInfo(anchor),
    courseId: queryParam(href, 'course_id'),
    attemptId: queryParam(href, 'attempt_id'),
    fileId: queryParam(href, 'file_id'),
    fileName: queryParam(href, 'fileName') ?? queryParam(href, 'filename'),
  };
}

function parseAssignmentAttempts(root: HtmlDocument | HtmlElement): {
  attempts: AssignmentAttempt[];
  downloadLinks: AssignmentAttemptFile[];
} {
  const downloadLinks: AssignmentAttemptFile[] = [];
  for (const anchor of findAllByTag(root, 'a')) {
    const link = parseAssignmentDownloadLink(anchor);
    if (link) downloadLinks.push(link);
  }

  const containers = findAll(root, (element) => {
    const id = attr(element, 'id');
    return id === 'currentAttempt' || /^currentAttempt_\d+$/.test(id) || /^attempt_\d+$/.test(id);
  }).filter(
    (element) =>
      !hasMatchingAncestor(element, (ancestor) => {
        const id = attr(ancestor, 'id');
        return id === 'currentAttempt' || /^currentAttempt_\d+$/.test(id) || /^attempt_\d+$/.test(id);
      }),
  );

  const attempts: AssignmentAttempt[] = [];
  for (const container of containers) {
    const containerFiles: AssignmentAttemptFile[] = [];
    for (const anchor of findAllByTag(container, 'a')) {
      const link = parseAssignmentDownloadLink(anchor);
      if (link) containerFiles.push(link);
    }
    const header = descendantById(container, 'currentAttempt_header');
    const gradeElement = descendantById(container, 'currentAttempt_grade');
    const pointsElement = descendantById(container, 'currentAttempt_pointsPossible');
    const submission = descendantById(container, 'currentAttempt_submission');
    const feedbackElement =
      findAll(container, (element) =>
        /feedback/i.test(attr(element, 'id') + ' ' + attr(element, 'class')),
      )[0] ?? null;
    const label = header ? elementText(header) : attr(container, 'id');
    attempts.push({
      id: attr(container, 'id') || null,
      label,
      headerText: header ? elementText(header) : '',
      grade: gradeElement ? elementText(gradeElement) || null : null,
      pointsPossible: pointsElement ? elementText(pointsElement) || null : null,
      submissionText: submission
        ? textExcludingClasses(submission, new Set(['contextMenuContainer', 'cmdiv', 'downloadPanel']))
        : '',
      feedback: feedbackElement ? elementText(feedbackElement) || null : null,
      files: containerFiles,
    });
  }

  if (attempts.length === 0 && downloadLinks.length > 0) {
    attempts.push({
      id: downloadLinks[0]?.attemptId ?? null,
      label: 'Attempt',
      headerText: '',
      grade: null,
      pointsPossible: null,
      submissionText: '',
      feedback: null,
      files: downloadLinks,
    });
  }

  return { attempts, downloadLinks };
}

export function parseAssignmentPage(html: string, url?: string | null): AssignmentPage {
  const root = parseHtml(html);
  const forms = parseFormsFromRoot(root);
  const submissionForm =
    forms.find(
      (form) =>
        form.name === 'uploadAssignmentForm' ||
        /uploadAssignmentForm/i.test(form.id) ||
        form.controls.some((control) => control.name === 'studentSubmission.text'),
    ) ?? null;

  const assignmentInfoElement =
    findById(root, 'assignmentInfo') ??
    findById(root, 'contentDetails') ??
    findById(root, 'contentAreaBlock0') ??
    null;
  const contentRoot = findById(root, 'content') ?? findById(root, 'contentPanel') ?? root;
  const links = visibleLinks(contentRoot, { excludeContextMenus: true }).map(anchorInfo);
  const attachments = links.filter((link) => isFileLink(link.href));
  const { attempts, downloadLinks } = parseAssignmentAttempts(root);
  const gradeElement = findById(root, 'currentAttempt_grade') ?? findById(root, 'aggregateGrade');
  const pointsElement =
    findById(root, 'currentAttempt_pointsPossible') ?? findById(root, 'aggregateGrade_pointsPossible');
  const heading = findPageHeading(root);
  const title = heading ?? pageTitle(root);
  const contentId =
    (url ? queryParam(url, 'content_id') : null) ?? hiddenInputValue(root, 'content_id');
  const courseId = (url ? queryParam(url, 'course_id') : null) ?? hiddenInputValue(root, 'course_id');
  const groupId =
    (url ? queryParam(url, 'group_id') : null) ??
    hiddenInputValue(root, 'group_id') ??
    hiddenInputValue(root, 'groupId');
  const mode = (url ? queryParam(url, 'mode') : null) ?? hiddenInputValue(root, 'mode');

  return {
    title,
    heading,
    courseId,
    contentId,
    groupId,
    mode,
    assignment: {
      contentId,
      courseId,
      groupId,
      title,
      instructions: assignmentInfoElement ? elementText(assignmentInfoElement) : '',
    },
    hasSubmissionForm: Boolean(submissionForm),
    submissionForm,
    forms,
    attempts,
    attemptFiles: downloadLinks,
    grade: gradeElement ? elementText(gradeElement) || null : attempts[0]?.grade ?? null,
    pointsPossible:
      pointsElement ? elementText(pointsElement) || null : attempts[0]?.pointsPossible ?? null,
    history:
      attempts.length > 0 ||
      downloadLinks.length > 0 ||
      Boolean(findById(root, 'currentAttempt')) ||
      /showHistory/i.test(url ?? ''),
    links,
    attachments,
    downloadLinks,
  };
}

export interface GradeFilter {
  label: string;
  value: string | null;
  onclick: string;
}

export interface GradeItem {
  id: string;
  title: string;
  category: string;
  activityDate: string;
  activityType: string;
  grade: string;
  pointsPossible: string;
  status: string;
  isSubmitted: boolean;
  isUpcoming: boolean;
  historyUrl: string | null;
  evaluationLinks: PageAnchor[];
  rowClassName: string;
}

export interface MyGradesPage {
  title: string;
  heading: string | null;
  courseId: string | null;
  rows: GradeItem[];
  filters: GradeFilter[];
  sortOptions: ParsedOption[];
  receiptsLinks: PageAnchor[];
  links: PageAnchor[];
  forms: ParsedForm[];
  empty: boolean;
}

function findCellByClass(row: HtmlElement, className: string): HtmlElement | null {
  if (hasClass(row, className)) return row;
  return findAll(row, (element) => hasClass(element, className))[0] ?? null;
}

function parseGradeRow(row: HtmlElement): GradeItem {
  const gradable = findCellByClass(row, 'gradable');
  const activity = findCellByClass(row, 'activity');
  const gradeCell = findCellByClass(row, 'grade');
  const statusCell = findCellByClass(row, 'gradeStatus');
  const titleAnchor = gradable ? findAllByTag(gradable, 'a')[0] : undefined;
  const title = gradable
    ? textExcludingClasses(gradable, new Set(['itemCat', 'eval-links']))
    : '';
  const categoryElement = gradable ? findAllByClass(gradable, 'itemCat')[0] : undefined;
  const category = categoryElement ? elementText(categoryElement) : '';
  const activityDateElement = activity ? findAllByClass(activity, 'lastActivityDate')[0] : undefined;
  const activityTypeElement = activity ? findAllByClass(activity, 'activityType')[0] : undefined;
  const gradeElement = gradeCell ? findAllByClass(gradeCell, 'grade')[0] : undefined;
  const pointsElement = gradeCell ? findAllByClass(gradeCell, 'pointsPossible')[0] : undefined;
  const statusText = statusCell ? elementText(statusCell) : '';
  const statusImage = statusCell ? findAllByTag(statusCell, 'img')[0] : undefined;
  const status = statusText || (statusImage ? attr(statusImage, 'alt') : '');
  const historyUrl =
    (row ? findAnchorHrefInElement(row, /uploadAssignment\?.*(?:action=showHistory|action=view)|\/webapps\/assignment\/uploadAssignment/i) : null) ??
    null;
  const evalLinks = gradable ? findAllByClass(gradable, 'eval-links')[0] : undefined;
  const evaluationLinks = evalLinks
    ? visibleLinks(evalLinks, { includeNav: true, excludeContextMenus: true }).map(anchorInfo)
    : [];
  const rowClasses = attr(row, 'class');
  return {
    id: attr(row, 'id'),
    title: title || (titleAnchor ? elementText(titleAnchor) : ''),
    category,
    activityDate: activityDateElement ? elementText(activityDateElement) : '',
    activityType: activityTypeElement ? elementText(activityTypeElement) : '',
    grade: gradeElement ? elementText(gradeElement) : '',
    pointsPossible: pointsElement ? elementText(pointsElement).replace(/^\/\s*/, '') : '',
    status,
    isSubmitted: /\bsubmitted_item_row\b/.test(rowClasses),
    isUpcoming: /\bupcoming_item_row\b/.test(rowClasses),
    historyUrl,
    evaluationLinks,
    rowClassName: rowClasses,
  };
}

export function parseMyGradesPage(html: string, url?: string | null): MyGradesPage {
  const root = parseHtml(html);
  const contentRoot = findById(root, 'content') ?? findById(root, 'contentPanel') ?? root;
  const rows = findAllByClass(contentRoot, 'sortable_item_row').map(parseGradeRow);

  const filters: GradeFilter[] = [];
  for (const anchor of findAllByTag(root, 'a')) {
    const onclick = attr(anchor, 'onclick');
    if (!/mygrades\.filter/i.test(onclick)) continue;
    const label = elementText(anchor);
    const match = /mygrades\.filter\(\s*['"]([^'"]+)['"]/.exec(onclick);
    if (!label && !match) continue;
    filters.push({ label, value: match?.[1] ?? null, onclick });
  }

  const sortSelect =
    findAll(root, (element) => element.tag === 'select' && (attr(element, 'id') === 'sortby' || attr(element, 'name') === 'sortby'))[0] ??
    null;
  const sortOptions: ParsedOption[] = sortSelect
    ? findAllByTag(sortSelect, 'option').map((option) => ({
        value: attributeOptionValue(option),
        text: elementText(option),
        selected: Object.prototype.hasOwnProperty.call(option.attrs, 'selected'),
        disabled: Object.prototype.hasOwnProperty.call(option.attrs, 'disabled'),
      }))
    : [];

  const links = parseAnchorsFromRoot(root);
  const receiptsLinks = links.filter((link) => /viewAttemptReceipts|receipt/i.test(link.href));

  return {
    title: pageTitle(root),
    heading: findPageHeading(root),
    courseId: courseIdFrom(root, url),
    rows,
    filters,
    sortOptions,
    receiptsLinks,
    links,
    forms: parseFormsFromRoot(root),
    empty: rows.length === 0,
  };
}

function attributeOptionValue(option: HtmlElement): string {
  if (Object.prototype.hasOwnProperty.call(option.attrs, 'value')) return attr(option, 'value');
  return elementText(option);
}

export interface CourseToolLink {
  name: string;
  href: string;
  path: string;
  description: string | null;
}

export interface CourseToolsPage {
  title: string;
  heading: string | null;
  courseId: string | null;
  tools: CourseToolLink[];
  links: PageAnchor[];
  forms: ParsedForm[];
}

function isCourseToolAnchor(anchor: HtmlElement): boolean {
  if (isIgnorableAnchor(anchor)) return false;
  const href = attr(anchor, 'href');
  const path = parseUrlLike(href)?.pathname ?? '';
  if (!path || path === '/') return false;
  if (isNavAnchor(anchor)) return false;
  if (/\/webapps\/blackboard\/execute\/viewExtendedHelp/i.test(path)) return true;
  if (/\/webapps\/blackboard\/execute\/announcement/i.test(path)) return true;
  if (!/^\/webapps\//i.test(path)) return false;
  return true;
}

export function parseCourseToolsPage(html: string, url?: string | null): CourseToolsPage {
  const root = parseHtml(html);
  const contentRoot = findById(root, 'content') ?? findById(root, 'contentPanel') ?? root;
  const tools: CourseToolLink[] = [];
  const seen = new Set<string>();
  for (const anchor of findAllByTag(contentRoot, 'a')) {
    if (!isCourseToolAnchor(anchor)) continue;
    const href = attr(anchor, 'href');
    const name = elementText(anchor) || attr(anchor, 'title');
    if (!name) continue;
    const key = name + '|' + href;
    if (seen.has(key)) continue;
    seen.add(key);
    tools.push({
      name,
      href,
      path: parseUrlLike(href)?.pathname ?? '',
      description: null,
    });
  }
  return {
    title: pageTitle(root),
    heading: findPageHeading(root),
    courseId: courseIdFrom(root, url),
    tools,
    links: parseAnchorsFromRoot(root),
    forms: parseFormsFromRoot(root),
  };
}

export interface GroupModuleInfo {
  id: string;
  title: string;
  text: string;
  links: PageAnchor[];
}

export interface GroupPage {
  title: string;
  heading: string | null;
  courseId: string | null;
  groupId: string | null;
  modules: GroupModuleInfo[];
  properties: string;
  tools: PageAnchor[];
  assignments: PageAnchor[];
  links: PageAnchor[];
  forms: ParsedForm[];
}

export function parseGroupLinks(html: string, url?: string | null): {
  courseId: string | null;
  groups: PageAnchor[];
} {
  const root = parseHtml(html);
  const links = parseAnchorsFromRoot(root);
  return {
    courseId: courseIdFrom(root, url),
    groups: links.filter(
      (link) => /viewGroup/i.test(link.href) || /[?&](?:group_id|groupId)=/i.test(link.href),
    ),
  };
}

export function parseGroupPage(html: string, url?: string | null): GroupPage {
  const root = parseHtml(html);
  const contentRoot = findById(root, 'content') ?? findById(root, 'contentPanel') ?? root;
  const moduleElements = findAll(contentRoot, (element) => {
    const id = attr(element, 'id');
    return hasClass(element, 'portlet') || /^module:/.test(id);
  }).filter(
    (element) =>
      !hasMatchingAncestor(
        element,
        (ancestor) => hasClass(ancestor, 'portlet') || /^module:/.test(attr(ancestor, 'id')),
      ),
  );

  const modules: GroupModuleInfo[] = moduleElements.map((element) => {
    const id = attr(element, 'id').replace(/^module:/, '');
    const titleElement =
      findAllByClass(element, 'moduleTitle')[0] ??
      findAll(element, (candidate) => /^h[2-4]$/.test(candidate.tag))[0] ??
      null;
    const title = titleElement ? elementText(titleElement) : '';
    const links = visibleLinks(element, { includeNav: true, excludeContextMenus: true }).map(anchorInfo);
    return { id, title, text: elementText(element), links };
  });

  const allLinks = parseAnchorsFromRoot(root);
  const toolsModule = modules.find((module) => /group tools/i.test(module.title));
  const assignmentsModule = modules.find((module) => /group assignments|assignments/i.test(module.title));
  const tools = toolsModule
    ? toolsModule.links
    : allLinks.filter((link) =>
        /file exchange|group blog|group discussion|group journal|group tasks|group wiki|send email/i.test(link.text),
      );
  const assignments = assignmentsModule
    ? assignmentsModule.links.filter((link) => /uploadAssignment|assignment/i.test(link.href + ' ' + link.text))
    : allLinks.filter((link) => /uploadAssignment/i.test(link.href));

  return {
    title: pageTitle(root),
    heading: findPageHeading(root),
    courseId: (url ? queryParam(url, 'course_id') : null) ?? hiddenInputValue(root, 'course_id'),
    groupId:
      (url ? queryParam(url, 'group_id') ?? queryParam(url, 'groupId') : null) ??
      hiddenInputValue(root, 'group_id'),
    modules,
    properties: modules.find((module) => /properties/i.test(module.title))?.text ?? '',
    tools,
    assignments,
    links: allLinks,
    forms: parseFormsFromRoot(root),
  };
}
