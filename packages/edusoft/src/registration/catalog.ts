import {
  childElements,
  cleanText,
  elementText,
  findAllByClass,
  findAllByTag,
  parseHtml,
  type HtmlElement,
} from '../html';

export interface CatalogScheduleLine {
  marker: string;
  weekday: string;
  startPeriod: string;
  periods: string;
  room: string;
  lecturer: string;
  dateRange: string;
}

export interface CatalogRow {
  index: number;
  maDK: string;
  maMH: string;
  tenMH: string;
  maNh: string;
  maNh2: string;
  sotc: number;
  strSoTCHP: number;
  ngayThi: string;
  tietBD: number;
  soTiet: number;
  soTCTichLuyToiThieuMonYeuCau: number;
  /** Raw field 10. Observed value is a single space when the flag is absent. */
  choTrung: string;
  soTCMinMonYeuCau: number;
  maKhoiSinhVien: string;
  fields: string[];
  disabled: boolean;
  checkboxId: string;
  /** Optional presentation columns from the AJAX catalog table. */
  maLop: string;
  soLuong: string;
  trangThai: string;
  schedule: CatalogScheduleLine[];
}

function toInt(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseFields(raw: string): string[] {
  return raw.split('|');
}

export function catalogRowFromCheckboxValue(
  rawValue: string,
  extras: {
    index?: number;
    disabled?: boolean;
    checkboxId?: string;
    maNh2?: string;
    maLop?: string;
    soLuong?: string;
    trangThai?: string;
    schedule?: CatalogScheduleLine[];
  } = {},
): CatalogRow {
  const fields = parseFields(rawValue);
  if (fields.length < 13) {
    throw new Error(`Catalog checkbox value needs 13 pipe-separated fields, received ${fields.length}`);
  }
  return {
    index: extras.index ?? 0,
    maDK: fields[0] ?? '',
    maMH: fields[1] ?? '',
    tenMH: fields[2] ?? '',
    maNh: fields[3] ?? '',
    maNh2: extras.maNh2 ?? '',
    sotc: toInt(fields[4]),
    strSoTCHP: toInt(fields[5]),
    ngayThi: fields[6] ?? '',
    tietBD: toInt(fields[7]),
    soTiet: toInt(fields[8]),
    soTCTichLuyToiThieuMonYeuCau: toInt(fields[9]),
    choTrung: fields[10] ?? '',
    soTCMinMonYeuCau: toInt(fields[11]),
    maKhoiSinhVien: fields[12] ?? '',
    fields: fields.slice(0, 13),
    disabled: extras.disabled ?? false,
    checkboxId: extras.checkboxId ?? `chk_${fields[0] ?? ''}`,
    maLop: extras.maLop ?? '',
    soLuong: extras.soLuong ?? '',
    trangThai: extras.trangThai ?? '',
    schedule: extras.schedule ?? [],
  };
}

export function catalogCheckboxValueFromFields(fields: readonly string[]): string {
  return fields.slice(0, 13).join('|');
}

function isCheckbox(element: HtmlElement): boolean {
  return element.tag === 'input' && (element.attrs.type ?? '').toLowerCase() === 'checkbox';
}

function closestRow(element: HtmlElement): HtmlElement | null {
  let current: HtmlElement | null = element.parent;
  while (current) {
    if (current.tag === 'tr') return current;
    current = current.parent;
  }
  return null;
}

function topLineTexts(cell: HtmlElement): string[] {
  const lines = findAllByClass(cell, 'top-fline');
  if (lines.length > 0) return lines.map((line) => cleanText(elementText(line)));
  const text = elementText(cell);
  return text ? [text] : [];
}

function parseScheduleFromRow(row: HtmlElement): CatalogScheduleLine[] {
  const cells = childElements(row).filter((child) => child.tag === 'td' || child.tag === 'th');
  if (cells.length < 18) return [];
  const columns = cells.slice(11, 18).map((cell) => topLineTexts(cell));
  const lineCount = Math.max(...columns.map((column) => column.length));
  const schedule: CatalogScheduleLine[] = [];
  for (let line = 0; line < lineCount; line += 1) {
    const value = (column: number): string => columns[column]?.[line] ?? '';
    const marker = value(0).trim();
    const weekday = value(1);
    const startPeriod = value(2);
    const periods = value(3);
    const room = value(4);
    const lecturer = value(5);
    const dateRange = value(6);
    if (!marker && !weekday && !startPeriod && !periods && !room && !lecturer && !dateRange) continue;
    schedule.push({ marker, weekday, startPeriod, periods, room, lecturer, dateRange });
  }
  return schedule;
}

function rowFromCheckbox(checkbox: HtmlElement, index: number): CatalogRow | null {
  const value = checkbox.attrs.value ?? '';
  if (value.split('|').length < 13) return null;
  const row = closestRow(checkbox);
  const cells = row ? childElements(row).filter((child) => child.tag === 'td' || child.tag === 'th') : [];
  return catalogRowFromCheckboxValue(value, {
    index,
    disabled: Object.prototype.hasOwnProperty.call(checkbox.attrs, 'disabled'),
    checkboxId: checkbox.attrs.id ?? '',
    maNh2: cells[5] ? cleanText(elementText(cells[5])) : '',
    maLop: cells[8] ? cleanText(elementText(cells[8])) : '',
    soLuong: cells[9] ? cleanText(elementText(cells[9])) : '',
    trangThai: cells[10] ? cleanText(elementText(cells[10])) : '',
    schedule: row ? parseScheduleFromRow(row) : [],
  });
}

/** Parses the HTML fragment returned by LocTheoMonHoc / LocTheoMaKhoa / LocTheoCTDT* methods. */
export function parseCatalogHtml(html: string): CatalogRow[] {
  const document = parseHtml(html);
  const checkboxes = findAllByTag(document, 'input').filter(isCheckbox);
  const rows: CatalogRow[] = [];
  for (const checkbox of checkboxes) {
    const row = rowFromCheckbox(checkbox, rows.length);
    if (row) rows.push(row);
  }
  return rows;
}

export function parseCatalogRows(html: string): CatalogRow[] {
  return parseCatalogHtml(html);
}
