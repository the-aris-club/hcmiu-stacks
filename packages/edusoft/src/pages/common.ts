import {
  childElements,
  cleanText,
  elementText,
  findAll,
  findAllByTag,
  getTableRows,
  isHiddenElement,
  parseHtml,
  type HtmlElement,
  type HtmlNode,
  type HtmlDocument,
} from '../html';

export interface SelectOption {
  value: string;
  label: string;
  selected: boolean;
  disabled: boolean;
}

export function selectOptions(select: HtmlElement): SelectOption[] {
  const options = findAllByTag(select, 'option').map((option) => ({
    value: option.attrs.value ?? '',
    label: cleanText(elementText(option)),
    selected: Object.prototype.hasOwnProperty.call(option.attrs, 'selected'),
    disabled: Object.prototype.hasOwnProperty.call(option.attrs, 'disabled'),
  }));
  if (options.length > 0 && !options.some((option) => option.selected)) {
    const firstEnabled = options.find((option) => !option.disabled) ?? options[0];
    if (firstEnabled) firstEnabled.selected = true;
  }
  return options;
}

export function selectedValue(options: SelectOption[]): string {
  return options.find((option) => option.selected)?.value ?? '';
}

export function findSelectBySuffix(root: HtmlElement | ReturnType<typeof parseHtml>, suffix: string): HtmlElement | null {
  return findAllByTag(root, 'select').find((select) => (select.attrs.id ?? '').endsWith(suffix) || (select.attrs.name ?? '').endsWith(suffix)) ?? null;
}

export function findInputBySuffix(root: HtmlElement | ReturnType<typeof parseHtml>, suffix: string): HtmlElement | null {
  return findAllByTag(root, 'input').find((input) => (input.attrs.id ?? '').endsWith(suffix) || (input.attrs.name ?? '').endsWith(suffix)) ?? null;
}

export function findTextareaBySuffix(root: HtmlElement | ReturnType<typeof parseHtml>, suffix: string): HtmlElement | null {
  return findAllByTag(root, 'textarea').find((area) => (area.attrs.id ?? '').endsWith(suffix) || (area.attrs.name ?? '').endsWith(suffix)) ?? null;
}

export function labelForIdMap(root: HtmlElement | ReturnType<typeof parseHtml>): Map<string, string> {
  const map = new Map<string, string>();
  for (const label of findAllByTag(root, 'label')) {
    const target = label.attrs.for;
    if (target) map.set(target, cleanText(elementText(label)));
  }
  return map;
}

export interface RadioOption {
  id: string;
  name: string;
  value: string;
  label: string;
  checked: boolean;
  disabled: boolean;
  postBackTarget?: string;
  postBackArgument?: string;
}

export function radioOptions(root: HtmlElement | ReturnType<typeof parseHtml>, predicate: (input: HtmlElement) => boolean): RadioOption[] {
  const labels = labelForIdMap(root);
  return findAllByTag(root, 'input')
    .filter((input) => (input.attrs.type ?? '').toLowerCase() === 'radio')
    .filter(predicate)
    .map((input) => {
      const id = input.attrs.id ?? '';
      const onclick = input.attrs.onclick ?? input.attrs.onchange ?? '';
      const match = /__doPostBack\(\s*\\?['"]([^'"]*?)\\?['"]\s*,\s*\\?['"]([^'"]*?)\\?['"]\s*\)/.exec(onclick);
      return {
        id,
        name: input.attrs.name ?? '',
        value: input.attrs.value ?? '',
        label: labels.get(id) ?? '',
        checked: Object.prototype.hasOwnProperty.call(input.attrs, 'checked'),
        disabled: Object.prototype.hasOwnProperty.call(input.attrs, 'disabled'),
        postBackTarget: match?.[1],
        postBackArgument: match?.[2],
      };
    });
}

export interface ButtonInfo {
  id: string;
  name: string;
  value: string;
  idSuffix: string;
}

export function findSubmitButton(root: HtmlElement | ReturnType<typeof parseHtml>, suffix: string): ButtonInfo | null {
  const input = findAllByTag(root, 'input').find((candidate) => {
    if ((candidate.attrs.type ?? '').toLowerCase() !== 'submit') return false;
    return (candidate.attrs.id ?? '').endsWith(suffix) || (candidate.attrs.name ?? '').endsWith(suffix);
  });
  if (!input) return null;
  return {
    id: input.attrs.id ?? '',
    name: input.attrs.name ?? '',
    value: input.attrs.value ?? '',
    idSuffix: suffix,
  };
}

export interface MenuLink {
  slug: string;
  href: string;
  text: string;
}

export interface PageLink {
  text: string;
  href: string;
}

const INJECTED_HASH_HREF = /^\/[0-9a-f]{32}\/?$/i;

/**
 * Collects anchors that are visible to the user and safe to treat as page
 * links. Hidden injected anchors (root-relative 32-hex hashes and hidden
 * containers) plus javascript: URLs are filtered out.
 */
export function collectVisibleLinks(root: HtmlNode | HtmlDocument): PageLink[] {
  return findAllByTag(root, 'a')
    .filter((anchor) => {
      const href = anchor.attrs.href ?? '';
      if (!href || /^javascript:/i.test(href)) return false;
      if (INJECTED_HASH_HREF.test(href)) return false;
      if (isHiddenElement(anchor)) return false;
      return true;
    })
    .map((anchor) => ({ text: cleanText(elementText(anchor)), href: anchor.attrs.href ?? '' }));
}

export function parseMenuLinks(html: string): MenuLink[] {
  const root = parseHtml(html);
  const links: MenuLink[] = [];
  const seen = new Set<string>();
  for (const anchor of findAllByTag(root, 'a')) {
    if (isHiddenElement(anchor)) continue;
    const href = anchor.attrs.href ?? '';
    const match = /default\.aspx\?([^#]*)/i.exec(href);
    if (!match) continue;
    const query = match[1] ?? '';
    const pageMatch = /(?:^|&)page=([^&]+)/i.exec(query);
    if (!pageMatch) continue;
    let slug = pageMatch[1] ?? '';
    try {
      slug = decodeURIComponent(slug);
    } catch {
      // Keep the raw value when the target page link has malformed escaping.
    }
    slug = slug.toLowerCase();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    links.push({ slug, href, text: cleanText(elementText(anchor)) });
  }
  return links;
}

export interface StudentInfo {
  maSV: string;
  hoTen: string;
  phai: string;
  noiSinh?: string;
  khoa?: string;
  heDaoTao?: string;
  khoaHoc?: string;
  coVanHocTap?: string;
  extra: Record<string, string>;
}

const STUDENT_LABELS: Record<string, keyof Omit<StudentInfo, 'extra'>> = {
  'mã sinh viên': 'maSV',
  'mã số sinh viên': 'maSV',
  'tên sinh viên': 'hoTen',
  'họ tên': 'hoTen',
  'họ và tên': 'hoTen',
  'phái': 'phai',
  'nơi sinh': 'noiSinh',
  'khoa': 'khoa',
  'hệ đào tạo': 'heDaoTao',
  'khóa học': 'khoaHoc',
  'cố vấn học tập': 'coVanHocTap',
};

export function parseStudentInfo(root: HtmlElement | ReturnType<typeof parseHtml>): StudentInfo {
  const values: Record<string, string> = {};
  const extra: Record<string, string> = {};
  // Student details live in the first table that carries a student label. Other
  // grids (exam tables, layout tables, footer) must not leak rows into `extra`.
  let studentTable: HtmlElement | null = null;
  for (const table of findAllByTag(root, 'table')) {
    for (const row of getTableRows(table)) {
      if (row.cells.length < 2) continue;
      const label = cleanText(row.cells[0]?.text ?? '').replace(/:$/, '').trim().toLowerCase();
      if (STUDENT_LABELS[label]) {
        studentTable = table;
        break;
      }
    }
    if (studentTable) break;
  }
  if (studentTable) {
    for (const row of getTableRows(studentTable)) {
      if (row.cells.length < 2) continue;
      if (row.cells[0]?.header) continue;
      const label = cleanText(row.cells[0]?.text ?? '').replace(/:$/, '').trim();
      const value = cleanText(row.cells[1]?.text ?? '');
      if (!label) continue;
      const key = STUDENT_LABELS[label.toLowerCase()];
      if (key) values[key] = value;
      else extra[label] = value;
    }
  }
  return {
    maSV: values.maSV ?? '',
    hoTen: values.hoTen ?? '',
    phai: values.phai ?? '',
    noiSinh: values.noiSinh,
    khoa: values.khoa,
    heDaoTao: values.heDaoTao,
    khoaHoc: values.khoaHoc,
    coVanHocTap: values.coVanHocTap,
    extra,
  };
}

export interface GenericTable {
  headers: string[];
  rows: Array<Record<string, string>>;
  rawRows: string[][];
}

export interface GenericTableOptions {
  skipWithControls?: boolean;
  skipTable?: (table: HtmlElement) => boolean;
}

export function parseGenericTables(
  root: HtmlElement | ReturnType<typeof parseHtml>,
  options: GenericTableOptions = {},
): GenericTable[] {
  const tables: GenericTable[] = [];
  for (const table of findAllByTag(root, 'table')) {
    if (options.skipTable?.(table)) continue;
    if (isHiddenElement(table)) continue;
    const directRows = getTableRows(table);
    if (directRows.length < 2) continue;
    if (findAllByTag(table, 'table').length > 0) continue;
    const allText = cleanText(elementText(table));
    if (/Copyright\s*©?\s*2009/i.test(allText)) continue;
    if (options.skipWithControls) {
      const hasFormControl = findAll(table, (element) => element.tag === 'input' || element.tag === 'select' || element.tag === 'textarea').length > 0;
      if (hasFormControl) continue;
    }
    const rawRows = directRows.map((row) => row.cells.map((cell) => cleanText(cell.text)));
    const headerRow = rawRows.find((row) => row.filter(Boolean).length >= 2);
    if (!headerRow) continue;
    const headers = headerRow.map((value, index) => value || `Column${index + 1}`);
    const headerIndex = rawRows.indexOf(headerRow);
    const rows: Array<Record<string, string>> = [];
    for (const raw of rawRows.slice(headerIndex + 1)) {
      if (raw.every((value) => value === '')) continue;
      const record: Record<string, string> = {};
      for (let i = 0; i < headers.length; i += 1) {
        record[headers[i] as string] = raw[i] ?? '';
      }
      rows.push(record);
    }
    if (rows.length === 0) continue;
    tables.push({ headers, rows, rawRows: rawRows.slice(headerIndex) });
  }
  return tables;
}

export function findMessageText(root: HtmlElement | ReturnType<typeof parseHtml>): string | undefined {
  const messageElement = findAll(root, (element) => {
    const id = (element.attrs.id ?? '').toLowerCase();
    return /lbl(message|thongbao|thongbaomonchua|error|loi)/.test(id.replace(/[^a-z]/g, ''));
  }).find((element) => cleanText(elementText(element)) !== '');
  return messageElement ? cleanText(elementText(messageElement)) : undefined;
}

export function parseNumberOrNull(value: string | undefined): number | null {
  const normalized = (value ?? '').trim().replace(/,/g, '.');
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function directCellTexts(row: HtmlElement): string[] {
  return childElements(row)
    .filter((cell) => cell.tag === 'td' || cell.tag === 'th')
    .map((cell) => cleanText(elementText(cell)));
}
