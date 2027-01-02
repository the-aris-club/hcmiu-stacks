import {
  childElements,
  cleanText,
  elementText,
  findAll,
  findAllByClass,
  findAllByTag,
  findByTag,
  findById,
  parseHtml,
  type HtmlElement,
} from '../html';
import {
  findPageHeading,
  parseAnchorsFromRoot,
  parseFormsFromRoot,
  type PageAnchor,
  type ParsedForm,
} from './controls';
import { parseLoginPage, type LoginPage } from './login';

export interface CatalogCourseListing {
  courseId: string | null;
  title: string;
  description: string | null;
  instructors: string | null;
  href: string | null;
  row: Record<string, string>;
}

/**
 * Parsed catalog or guest-login page.
 *
 * Observed (unauthenticated root/login/guest captures): unauthenticated visits
 * to /webapps/blackboard/execute/viewCatalog?type=Course redirect to
 * /webapps/login/?action=guest_login&new_loc=... and the guest-login GET returns
 * the login page with a maintenance announcement and no guest session.
 *
 * Observed authenticated catalog markup: form#searchForm[name=myForm] is a GET
 * form (hidden type/command=SavedSearch/moduleId/date fields, selects
 * searchField/searchOperator/dateSearchOperator, text searchText). Results use
 * table#listContainer_datatable.inventory.sortable with header cells Course ID /
 * Course Name / Instructor / Description; data rows begin with a th course id and
 * label the remaining cells through .mobile-table-label and
 * .table-data-cell-value. Sort/paging links stay under viewCatalog.
 */
export interface CatalogPage {
  title: string;
  heading: string | null;
  requiresLogin: boolean;
  loginPage: LoginPage;
  maintenanceNotice: string | null;
  catalogType: string | null;
  searchForm: ParsedForm | null;
  courses: CatalogCourseListing[];
  sortLinks: PageAnchor[];
  paginationLinks: PageAnchor[];
}

export interface GuestLoginPage {
  title: string;
  hasLoginForm: boolean;
  /** True only when the response is not a login page and has no maintenance notice. */
  granted: boolean;
  maintenanceNotice: string | null;
  announcements: string[];
  errorMessage: string | null;
  loginPage: LoginPage;
}

function tableLooksLikeCatalog(table: HtmlElement): boolean {
  const firstRow = findAllByTag(table, 'tr')[0];
  if (!firstRow) return false;
  const cells = childElements(firstRow).filter((cell) => cell.tag === 'td' || cell.tag === 'th');
  if (cells.length < 2 || !cells.every((cell) => cell.tag === 'th')) return false;
  const headers = cells.map((cell) => cleanText(elementText(cell)).toLowerCase());
  return (
    headers.some((header) => /course\s*id|course\s*code/.test(header)) &&
    headers.some((header) => /course\s*name|title|^name$/.test(header))
  );
}

function findCatalogTable(root: ReturnType<typeof parseHtml>): HtmlElement | null {
  const live = findById(root, 'listContainer_datatable');
  if (live) return live;
  const legacy = findById(root, 'catalogTable');
  if (legacy) return legacy;
  return findAll(root, (element) => element.tag === 'table' && tableLooksLikeCatalog(element))[0] ?? null;
}

function cleanCatalogCell(cell: HtmlElement, rawText: string): string {
  const valueElement = findAllByClass(cell, 'table-data-cell-value')[0];
  if (valueElement) return cleanText(elementText(valueElement));
  return cleanText(rawText)
    .replace(/^(?:Course\s+ID|Course\s+Code|Course\s+Name|Instructor|Description)\s*:\s*/i, '')
    .trim();
}

function parseCatalogCourses(table: HtmlElement | null): CatalogCourseListing[] {
  if (!table) return [];
  const courses: CatalogCourseListing[] = [];
  let headers: string[] | null = null;

  for (const row of findAllByTag(table, 'tr')) {
    const cells = childElements(row).filter((cell) => cell.tag === 'td' || cell.tag === 'th');
    if (cells.length === 0) continue;
    const values = cells.map((cell) => elementText(cell));
    const cleanedValues = cells.map((cell, index) => cleanCatalogCell(cell, values[index] ?? ''));

    if (headers === null) {
      const allHeaderCells = cells.every((cell) => cell.tag === 'th');
      const looksLikeHeader =
        allHeaderCells || values.some((value) => /course\s*id|course\s*code/i.test(value));
      if (looksLikeHeader) {
        headers = values.map((value) => cleanText(value).toLowerCase());
        continue;
      }
      headers = values.map((_, index) => `column${index}`);
    }

    const headerNames = headers;
    const record: Record<string, string> = {};
    headerNames.forEach((headerName, index) => {
      record[headerName] = cleanedValues[index] ?? '';
    });

    const indexFor = (pattern: RegExp): number =>
      headerNames.findIndex((headerName) => pattern.test(headerName));
    const cellFor = (pattern: RegExp): string => {
      const index = indexFor(pattern);
      return index >= 0 ? (cleanedValues[index] ?? '') : '';
    };

    const dataCourseId = row.attrs['data-course-id'] ?? '';
    const courseId =
      dataCourseId ||
      cellFor(/course\s*id|course\s*code|^id$|identifier/) ||
      null;
    const title =
      cellFor(/course\s*name|title|^name$/) ||
      cleanedValues.find((value) => value && value !== courseId) ||
      '';
    const description = cellFor(/description|summary/) || null;
    const instructors = cellFor(/instructor|teacher|faculty/) || null;
    const anchor = findAllByTag(row, 'a')[0];
    const href = anchor?.attrs.href ?? null;

    courses.push({ courseId, title, description, instructors, href, row: record });
  }

  return courses;
}

export function parseCatalogPage(html: string): CatalogPage {
  const root = parseHtml(html);
  const loginPage = parseLoginPage(html);

  const titleElement = findByTag(root, 'title');
  const title = titleElement ? elementText(titleElement) : '';
  const heading = findPageHeading(root);
  const forms = parseFormsFromRoot(root);
  const searchForm =
    forms.find(
      (form) =>
        form.id === 'searchForm' ||
        form.name === 'myForm' ||
        /viewCatalog/i.test(form.action) ||
        form.controls.some((control) => control.name === 'searchText'),
    ) ?? null;
  const links = parseAnchorsFromRoot(root);
  const sortLinks = links.filter((link) => /[?&]sortCol=/i.test(link.href));
  const seenPagination = new Set<string>();
  const paginationLinks = links
    .filter((link) => /[?&](?:startIndex|showAll|editPaging)=/i.test(link.href))
    .filter((link) => {
      const key = link.href + '|' + link.text;
      if (seenPagination.has(key)) return false;
      seenPagination.add(key);
      return true;
    });

  const courses = parseCatalogCourses(findCatalogTable(root));

  let catalogType: string | null = searchForm?.hidden.type?.trim() || null;
  const newLocation = loginPage.newLocation;
  if (!catalogType && newLocation) {
    const match = /[?&]type=([^&#]+)/i.exec(newLocation);
    if (match?.[1]) {
      try {
        catalogType = decodeURIComponent(match[1]);
      } catch {
        catalogType = match[1];
      }
    }
  }
  if (!catalogType && heading && /catalog|course/i.test(heading)) catalogType = 'Course';

  return {
    title,
    heading,
    requiresLogin: loginPage.hasLoginForm,
    loginPage,
    maintenanceNotice: loginPage.maintenanceNotice,
    catalogType,
    searchForm,
    courses,
    sortLinks,
    paginationLinks,
  };
}

/**
 * Interprets a GET /webapps/login/?action=guest_login response.
 * Observed behavior: HTTP 200 login page with maintenance notice and no guest session.
 */
export function parseGuestLoginPage(html: string): GuestLoginPage {
  const loginPage = parseLoginPage(html);
  const granted = !loginPage.hasLoginForm && loginPage.maintenanceNotice === null && loginPage.errorMessage === null;
  return {
    title: loginPage.title,
    hasLoginForm: loginPage.hasLoginForm,
    granted,
    maintenanceNotice: loginPage.maintenanceNotice,
    announcements: loginPage.announcements,
    errorMessage: loginPage.errorMessage,
    loginPage,
  };
}
