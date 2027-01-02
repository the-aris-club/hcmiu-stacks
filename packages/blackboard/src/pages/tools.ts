import {
  cleanText,
  elementText,
  findAll,
  findAllByClass,
  findAllByTag,
  findById,
  findByTag,
  hasAncestorTag,
  hasAttr,
  hasClass,
  parseHtml,
  textContent,
  type HtmlElement,
  type HtmlDocument,
  type HtmlNode,
} from '../html';
import {
  findPageHeading,
  parseAnchorsFromRoot,
  parseFormsFromRoot,
  parseUrlLike,
  type PageAnchor,
  type ParsedForm,
} from './controls';
import { parseAnnouncementsPage, type AnnouncementPage } from './course';

/**
 * Generic parser for the observed global student tools on Blackboard Learn.
 *
 * Observed entry routes from the institution (IU) portal and notification hub:
 *   Announcements          /webapps/blackboard/execute/announcement?method=search&context=...
 *   Calendar               /webapps/blackboard/execute/viewCalendar?calcontext=...&view=...&filter=...
 *   Tasks                  /webapps/blackboard/execute/taskEditList?...
 *   My Grades              /webapps/gradebook/do/student/viewCourses?...
 *   Send Email             /webapps/blackboard/execute/myEmailTool?...
 *   User Directory         /webapps/blackboard/execute/userManager?context=...&actionString=...
 *   Address Book           /webapps/blackboard/execute/addressBook/manage?action=...&nav_item=...
 *   Personal Information   /webapps/blackboard/execute/personalInfo?...
 *   Notification Settings  /webapps/blackboard/execute/nautilus/notificationSettingsCaret?action=display
 *     General settings     /webapps/blackboard/execute/nautilus/configureUserGeneralSettings?action=display
 *     Per-course settings  /webapps/blackboard/execute/nautilus/displayNotificationSettings?action=display&course_id=...
 *     Bulk settings        /webapps/blackboard/execute/nautilus/configureUserNotificationSettings?action=display&contextType=...&enrollmentType=...
 *   Goals                  /webapps/goal/execute/documentSubDocManagement?cmd=...
 *   Goal Performance       /webapps/bbgs-goal-performance-BBLEARN/app/progress/program/?...
 *   Course Catalogue       /webapps/blackboard/execute/viewCatalog?type=Course
 *   Application Auth       /webapps/api-gateway/launch-auth-management (observed HTTP 404)
 *
 * These read-only parsers capture headings, forms, links, tables and empty states
 * without submitting any form or following arbitrary target links.
 */

export type StudentToolKind =
  | 'announcements'
  | 'calendar'
  | 'tasks'
  | 'my-grades'
  | 'send-email'
  | 'user-directory'
  | 'address-book'
  | 'personal-information'
  | 'notification-settings'
  | 'notification-general'
  | 'notification-course'
  | 'notification-bulk'
  | 'goal-performance'
  | 'goals'
  | 'application-authorization'
  | 'course-catalog'
  | 'generic';

export interface DataTableInfo {
  id: string;
  className: string;
  headers: string[];
  rows: string[][];
}

export interface NotificationMatrixCell {
  applicable: boolean;
  notApplicable: boolean;
  checkboxName: string | null;
  checked: boolean;
  disabled: boolean;
  originalName: string | null;
  tempName: string | null;
  /** All input names in the cell (checkbox plus hidden ORIGINAL/TEMP fields). */
  controlNames: string[];
}

export interface NotificationMatrixRow {
  label: string;
  notification: NotificationMatrixCell;
  dashboard: NotificationMatrixCell;
  mobile: NotificationMatrixCell;
}

export interface NotificationMatrix {
  tableId: string;
  className: string;
  headers: string[];
  selectAll: {
    notification: string | null;
    dashboard: string | null;
    mobile: string | null;
  };
  rows: NotificationMatrixRow[];
}

export interface StudentToolPage {
  kind: StudentToolKind;
  url: string | null;
  title: string;
  heading: string | null;
  headings: string[];
  forms: ParsedForm[];
  links: PageAnchor[];
  contentLinks: PageAnchor[];
  tables: DataTableInfo[];
  text: string;
  empty: boolean;
  noItemsMessage: string | null;
  courseLinks: PageAnchor[];
  /** Message extracted from observed Learn error pages (for example invalid notification context enum). */
  errorMessage: string | null;
  /** Live nautilus notification settings matrix when the page contains #setting_table. */
  notificationMatrix: NotificationMatrix | null;
  announcements?: AnnouncementPage;
}

function attr(element: HtmlElement, name: string): string {
  return element.attrs[name.toLowerCase()] ?? '';
}

function parseErrorMessage(
  root: HtmlDocument,
  contentRoot: HtmlElement | HtmlDocument,
  heading: string | null,
  title: string,
): string | null {
  const contentPanel = findById(root, 'contentPanel');
  const looksLikeError =
    (heading !== null && /^error$/i.test(heading.trim())) ||
    /^error\b/i.test(title.trim()) ||
    (contentPanel !== null && hasClass(contentPanel, 'error'));
  if (!looksLikeError) return null;
  const receipt =
    findById(root, 'bbNG.receiptTag.content') ??
    findAll(root, (element) => /receipttag/i.test(attr(element, 'id')))[0] ??
    null;
  const receiptText = receipt ? elementText(receipt) : '';
  if (receiptText) return receiptText;
  const fallback = cleanText(textContent(contentRoot))
    .replace(/^Error\b\s*/i, '')
    .replace(/^Content\b\s*/i, '')
    .trim();
  return fallback || null;
}

function parseDataTables(root: HtmlNode | HtmlDocument): DataTableInfo[] {
  const tables: DataTableInfo[] = [];
  for (const table of findAllByTag(root, 'table')) {
    const id = attr(table, 'id');
    const className = attr(table, 'class');
    const label = (id + ' ' + className).toLowerCase();
    const role = attr(table, 'role').toLowerCase();
    if (role === 'presentation' || /bouncer|apptabs|layout/.test(label)) continue;
    const rows: string[][] = [];
    for (const row of findAllByTag(table, 'tr')) {
      const cells = row.children
        .filter((child): child is HtmlElement => child.type === 'element' && (child.tag === 'td' || child.tag === 'th'));
      if (cells.length === 0) continue;
      rows.push(cells.map((cell) => elementText(cell)));
    }
    if (rows.length === 0) continue;
    const firstRow = findAllByTag(table, 'tr')[0];
    const firstCells = firstRow
      ? firstRow.children.filter((child): child is HtmlElement => child.type === 'element' && (child.tag === 'td' || child.tag === 'th'))
      : [];
    const hasHeader = firstCells.length > 0 && firstCells.every((cell) => cell.tag === 'th');
    const headers = hasHeader ? (rows.shift() ?? []) : [];
    tables.push({ id, className, headers, rows });
  }
  return tables;
}

function findCheckboxName(cell: HtmlElement | undefined): string | null {
  if (!cell) return null;
  for (const input of findAllByTag(cell, 'input')) {
    if (attr(input, 'type').toLowerCase() !== 'checkbox') continue;
    const name = attr(input, 'name');
    if (name && name !== 'notApplicable') return name;
  }
  return null;
}

function parseNotificationMatrixCell(cell: HtmlElement | undefined): NotificationMatrixCell {
  const inputs = cell
    ? findAllByTag(cell, 'input').map((input) => ({
        name: attr(input, 'name'),
        type: attr(input, 'type').toLowerCase() || 'text',
        checked: hasAttr(input, 'checked'),
        disabled: hasAttr(input, 'disabled'),
      }))
    : [];
  const checkboxes = inputs.filter((input) => input.type === 'checkbox');
  const checkbox = checkboxes.find((input) => input.name && input.name !== 'notApplicable') ?? null;
  const notApplicable = checkboxes.some((input) => input.name === 'notApplicable');
  const hidden = inputs.filter((input) => input.type === 'hidden');
  const original = hidden.find((input) => /ORIGINAL/i.test(input.name)) ?? null;
  const temp = hidden.find((input) => /^TEMP::/i.test(input.name)) ?? null;
  return {
    applicable: checkbox !== null,
    notApplicable,
    checkboxName: checkbox?.name || null,
    checked: checkbox?.checked ?? false,
    disabled: checkbox?.disabled ?? false,
    originalName: original?.name || null,
    tempName: temp?.name || null,
    controlNames: inputs.map((input) => input.name).filter(Boolean),
  };
}

function parseNotificationMatrix(root: HtmlNode | HtmlDocument): NotificationMatrix | null {
  const table =
    findById(root, 'setting_table') ??
    findAllByTag(root, 'table').find((candidate) => /notificationMatrix/.test(attr(candidate, 'class'))) ??
    null;
  if (!table) return null;

  const rows = findAllByTag(table, 'tr');
  const cellElements = (row: HtmlElement): HtmlElement[] =>
    row.children.filter(
      (child): child is HtmlElement =>
        child.type === 'element' && (child.tag === 'td' || child.tag === 'th'),
    );

  let headerRow: HtmlElement | null = null;
  let headers: string[] = [];
  if (rows[0]) {
    const firstCells = cellElements(rows[0]);
    if (firstCells.length > 0 && firstCells.every((cell) => cell.tag === 'th')) {
      headerRow = rows[0];
      headers = firstCells.map((cell) => elementText(cell));
    }
  }

  const headerCells = headerRow ? cellElements(headerRow) : [];
  const selectAll = {
    notification: findCheckboxName(headerCells[0]),
    dashboard: findCheckboxName(headerCells[2] ?? headerCells[1]),
    mobile: findCheckboxName(headerCells[3] ?? headerCells[2]),
  };

  const matrixRows: NotificationMatrixRow[] = [];
  for (const row of rows.slice(headerRow ? 1 : 0)) {
    const cells = cellElements(row);
    if (cells.length < 2) continue;
    const labelIndex = cells.findIndex((cell) => cell.tag === 'th');
    const resolvedLabelIndex =
      labelIndex >= 0
        ? labelIndex
        : headerRow && /^notification$/i.test(cleanText(headers[1] ?? ''))
          ? 1
          : 0;
    const label = cleanText(elementText(cells[resolvedLabelIndex] ?? row));
    if (!label) continue;
    const notificationCell =
      resolvedLabelIndex > 0 ? cells[resolvedLabelIndex - 1] : cells[0];
    const dashboardCell = cells[resolvedLabelIndex + 1];
    const mobileCell = cells[resolvedLabelIndex + 2];
    matrixRows.push({
      label,
      notification: parseNotificationMatrixCell(notificationCell),
      dashboard: parseNotificationMatrixCell(dashboardCell),
      mobile: parseNotificationMatrixCell(mobileCell),
    });
  }

  return {
    tableId: attr(table, 'id'),
    className: attr(table, 'class'),
    headers,
    selectAll,
    rows: matrixRows,
  };
}

function isNavHref(href: string): boolean {
  return (
    /\/webapps\/portal\/execute\/tabs\/tabAction/i.test(href) ||
    /\/webapps\/blackboard\/content\/launchLink\.jsp/i.test(href) ||
    /\/webapps\/blackboard\/execute\/nautilus\/notificationSettingsCaret/i.test(href) ||
    /\/webapps\/login\//i.test(href) ||
    href === '/' ||
    href === '#'
  );
}

export function parseStudentToolPage(
  html: string,
  url: string | null,
  kind: StudentToolKind = 'generic',
): StudentToolPage {
  const root = parseHtml(html);
  const contentRoot = findById(root, 'content') ?? findById(root, 'contentPanel') ?? root;
  const titleElement = findByTag(root, 'title');
  const title = titleElement ? elementText(titleElement) : '';
  const headings = findAll(contentRoot, (element) => /^h[1-4]$/.test(element.tag))
    .map((element) => elementText(element))
    .filter(Boolean);
  const forms = parseFormsFromRoot(root);
  const links = parseAnchorsFromRoot(root);
  const contentLinks = parseAnchorsFromRoot(contentRoot);
  const tables = parseDataTables(contentRoot);
  const noItems = findAllByClass(contentRoot, 'noItems')[0] ?? null;
  const noItemsMessage = noItems ? elementText(noItems) : null;
  const text = cleanText(textContent(contentRoot));
  const heading = findPageHeading(root);
  const errorMessage = parseErrorMessage(root, contentRoot, heading, title);
  const notificationMatrix = parseNotificationMatrix(contentRoot);

  const courseLinks = links.filter(
    (link) =>
      /\/webapps\/gradebook\/do\/student\/viewGrades/i.test(link.href) ||
      (/viewGrades/i.test(link.href) && /[?&]course_id=/i.test(link.href)),
  );

  const empty =
    Boolean(noItems) && tables.length === 0 && forms.length === 0 && contentLinks.filter((link) => !isNavHref(link.href) && link.text).length === 0;

  const result: StudentToolPage = {
    kind,
    url,
    title,
    heading,
    headings,
    forms,
    links,
    contentLinks: contentLinks.filter((link) => link.href || link.text),
    tables,
    text,
    empty,
    noItemsMessage,
    courseLinks,
    errorMessage,
    notificationMatrix,
  };

  if (kind === 'announcements') result.announcements = parseAnnouncementsPage(html, url);
  return result;
}
