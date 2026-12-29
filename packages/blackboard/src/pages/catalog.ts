import {
  childElements,
  elementText,
  findAll,
  findAllByTag,
  findByTag,
  findById,
  parseHtml,
  type HtmlElement,
} from '../html';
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
 * Observed (root/login/guest captures): unauthenticated visits to
 * /webapps/blackboard/execute/viewCatalog?type=Course redirect to
 * /webapps/login/?action=guest_login&new_loc=... and the guest-login GET returns
 * the login page with a maintenance announcement and no guest session.
 *
 * Inference (not captured live): the authenticated catalog table markup. The
 * table parsing below is intentionally tolerant and works with any table whose
 * header cells identify Course ID / Title / Description / Instructors columns.
 */
export interface CatalogPage {
  title: string;
  heading: string | null;
  requiresLogin: boolean;
  loginPage: LoginPage;
  maintenanceNotice: string | null;
  catalogType: string | null;
  courses: CatalogCourseListing[];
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

function findCatalogTable(root: ReturnType<typeof parseHtml>): HtmlElement | null {
  const byId = findById(root, 'catalogTable');
  if (byId) return byId;
  return (
    findAll(root, (el) => {
      if (el.tag !== 'table') return false;
      const label = `${el.attrs.id ?? ''} ${el.attrs.class ?? ''}`;
      return /catalog|course/i.test(label);
    })[0] ?? null
  );
}

function parseCatalogCourses(table: HtmlElement | null): CatalogCourseListing[] {
  if (!table) return [];
  const courses: CatalogCourseListing[] = [];
  let headers: string[] | null = null;

  for (const row of findAllByTag(table, 'tr')) {
    const cells = childElements(row).filter((cell) => cell.tag === 'td' || cell.tag === 'th');
    if (cells.length === 0) continue;
    const values = cells.map((cell) => elementText(cell));

    if (headers === null) {
      const allHeaderCells = cells.every((cell) => cell.tag === 'th');
      const looksLikeHeader = allHeaderCells || values.some((value) => /course\s*id|course\s*code/i.test(value));
      if (looksLikeHeader) {
        headers = values.map((value) => value.toLowerCase());
        continue;
      }
      headers = values.map((_, index) => `column${index}`);
    }

    const headerNames = headers;
    const record: Record<string, string> = {};
    headerNames.forEach((headerName, index) => {
      record[headerName] = values[index] ?? '';
    });

    const indexFor = (pattern: RegExp): number => headerNames.findIndex((headerName) => pattern.test(headerName));
    const cellFor = (pattern: RegExp): string => {
      const index = indexFor(pattern);
      return index >= 0 ? (values[index] ?? '') : '';
    };

    const dataCourseId = row.attrs['data-course-id'] ?? '';
    const courseId = dataCourseId || cellFor(/course\s*id|course\s*code/) || null;
    const title = cellFor(/title|name/) || values.find((value) => value && value !== courseId) || '';
    const description = cellFor(/description/) || null;
    const instructors = cellFor(/instructor/) || null;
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
  const headingElement = findAllByTag(root, 'h1')[0] ?? findAllByTag(root, 'h2')[0] ?? null;
  const heading = headingElement ? elementText(headingElement) : null;

  const courses = parseCatalogCourses(findCatalogTable(root));

  let catalogType: string | null = null;
  const newLocation = loginPage.newLocation;
  if (newLocation) {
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
    courses,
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
