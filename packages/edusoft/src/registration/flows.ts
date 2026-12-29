import {
  childElements,
  cleanText,
  elementText,
  findAllByTag,
  parseHtml,
  type HtmlElement,
} from '../html';

export interface RegisteredCourse {
  index: number;
  maDK: string;
  maMH: string;
  tenMH: string;
  maNh: string;
  maNh2: string;
  sotc: number;
  strSoTCHP: number;
  displayAmount1: string;
  displayAmount2: string;
  displayAmount3: string;
  status: string;
  checkboxId: string;
  disabled: boolean;
}

function toInt(value: string): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function closestRow(element: HtmlElement): HtmlElement | null {
  let current: HtmlElement | null = element.parent;
  while (current) {
    if (current.tag === 'tr') return current;
    current = current.parent;
  }
  return null;
}

/** Parses ShowDSDaDangKy HTML or the HTML returned by LuuVaoKetQuaDangKy. */
export function parseRegisteredCourses(html: string): RegisteredCourse[] {
  const document = parseHtml(html);
  const checkboxes = findAllByTag(document, 'input').filter((input) => {
    const type = (input.attrs.type ?? '').toLowerCase();
    return type === 'checkbox' && (input.attrs.name === 'chk_xoa' || (input.attrs.id ?? '').startsWith('chk_') && (input.attrs.value ?? '').includes('IU'));
  });
  const courses: RegisteredCourse[] = [];
  const seen = new Set<HtmlElement>();
  for (const checkbox of checkboxes) {
    const row = closestRow(checkbox);
    if (!row || seen.has(row)) continue;
    seen.add(row);
    const cells = childElements(row).filter((child) => child.tag === 'td' || child.tag === 'th');
    const text = (index: number): string => (cells[index] ? cleanText(elementText(cells[index] as HtmlElement)) : '');
    const maDK = checkbox.attrs.value ?? text(1);
    courses.push({
      index: toInt(text(0)),
      maDK,
      maMH: text(2),
      tenMH: text(3),
      maNh: text(4),
      maNh2: text(5),
      sotc: toInt(text(6)),
      strSoTCHP: toInt(text(7)),
      displayAmount1: text(8),
      displayAmount2: text(9),
      displayAmount3: text(10),
      status: text(11),
      checkboxId: checkbox.attrs.id ?? `chk_${maDK}`,
      disabled: Object.prototype.hasOwnProperty.call(checkbox.attrs, 'disabled'),
    });
  }
  return courses;
}

export type DuplicateGroupOutcome =
  | { kind: 'proceed' }
  | { kind: 'alert'; message: string };

/** KiemTraTrungNhom_callback */
export function interpretDuplicateGroupCheck(value: string): DuplicateGroupOutcome {
  return value === '' ? { kind: 'proceed' } : { kind: 'alert', message: value };
}

export type SaveRegistrationOutcome =
  | { kind: 'proceed' }
  | { kind: 'confirm'; message: string };

/** LuuDanhSachDangKy_callback: an empty warning proceeds; anything else asks for confirmation. */
export function interpretSaveRegistration(value: string): SaveRegistrationOutcome {
  return value === '' ? { kind: 'proceed' } : { kind: 'confirm', message: value };
}

export type SaveCommitOutcome =
  | { kind: 'stop'; reason: 'malformed' | 'server-busy'; message: string }
  | { kind: 'alert-and-redirect'; message: string; location: string }
  | { kind: 'redirect'; location: string };

/** LuuDanhSachDangKy_HopLe_callback. */
export function interpretSaveCommit(value: string, serverBusyMessage: string): SaveCommitOutcome {
  const parts = value.split('||');
  if (parts.length === 1) {
    return { kind: 'stop', reason: 'malformed', message: value };
  }
  const first = parts[0] ?? '';
  const location = parts[1] ?? '';
  if (first !== '') {
    if (first === 'false') {
      return { kind: 'stop', reason: 'server-busy', message: serverBusyMessage };
    }
    return { kind: 'alert-and-redirect', message: first, location };
  }
  return { kind: 'redirect', location };
}

export type DeleteOutcome =
  | { kind: 'reload'; location: string; reason: 'deleted' }
  | { kind: 'alert'; message: string; reason: 'cannot-delete' | 'nothing-selected' }
  | { kind: 'update-list'; html: string; uncheck: string[]; alerts: string[] };

/** XoaKQDKTheoMaDK_CallBack. The HTML slice matches the observed client code exactly. */
export function interpretDeleteResponse(
  value: string,
  options: { textKhongTheXoa: string; errorGioiHanSoTCThayDoi: string },
): DeleteOutcome {
  if (value === '1') return { kind: 'reload', location: 'default.aspx?page=dkmonhoc', reason: 'deleted' };
  if (value === '0') return { kind: 'alert', message: options.textKhongTheXoa, reason: 'cannot-delete' };

  const markerParts = value.split('MonXoaKem');
  const selectedPart = markerParts[0] ?? '';
  const extraPart = markerParts[1];
  const alerts: string[] = [];
  const uncheck: string[] = [];

  if (extraPart === '1') {
    alerts.push(options.errorGioiHanSoTCThayDoi);
  } else if (extraPart) {
    for (const maDK of extraPart.split('|')) {
      if (maDK !== '') uncheck.push(maDK);
    }
  }

  // Mirrors the observed callback exactly: dsDaChon.substring(19, x.length - 6). When a
  // MonXoaKem tail is present, JavaScript clamps the end to dsDaChon.length, so the
  // trailing </div> stays in the assigned innerHTML (a quirk of the original site).
  const html = selectedPart.length > 23 ? selectedPart.substring(19, value.length - 6) : '';
  return { kind: 'update-list', html, uncheck, alerts };
}

export interface FilterPanelFragments {
  faculty: string;
  classFilter: string;
  buttonsRaw: string;
  conditions: string;
  majorFilter: string;
}

export interface FilterPanelControls {
  filterByCourse: string;
  filterByFaculty: string;
  saveRegistration: string;
  deleteSelected: string;
  saveWish: string;
}

export type LoadFilterListOutcome =
  | { kind: 'catalog'; html: string }
  | { kind: 'filter-panel'; fragments: FilterPanelFragments; controls: FilterPanelControls; parts: string[] }
  | { kind: 'program-by-major'; first: string; second: string }
  | { kind: 'program-by-cohort'; html: string }
  | { kind: 'raw'; value: string };

export function parseFilterPanelControls(raw: string): FilterPanelControls {
  const values = raw.split('|');
  return {
    filterByCourse: values[0] ?? '',
    filterByFaculty: values[1] ?? '',
    saveRegistration: values[2] ?? '',
    deleteSelected: values[3] ?? '',
    saveWish: values[4] ?? '',
  };
}

/** LoadDanhSachKhoaLop_callback */
export function interpretLoadFilterList(value: string, mondphoc: number): LoadFilterListOutcome {
  if (value.length > 8 && value.substring(0, 8) === 'BCVTVTHN') {
    return { kind: 'catalog', html: value.replace('BCVTVTHN', '') };
  }
  const parts = value.split('|||||');
  if (mondphoc === 0 || mondphoc === 3 || mondphoc === 5 || mondphoc === 6) {
    const fragments: FilterPanelFragments = {
      faculty: parts[0] ?? '',
      classFilter: parts[1] ?? '',
      buttonsRaw: parts[2] ?? '',
      conditions: parts[3] ?? '',
      majorFilter: parts[4] ?? '',
    };
    return {
      kind: 'filter-panel',
      fragments,
      controls: parseFilterPanelControls(fragments.buttonsRaw),
      parts,
    };
  }
  if (mondphoc === 1) {
    return { kind: 'program-by-major', first: parts[0] ?? '', second: parts[1] ?? '' };
  }
  if (mondphoc === 2) {
    return { kind: 'program-by-cohort', html: value };
  }
  return { kind: 'raw', value };
}

export interface PersistSelectionOutcome {
  html: string;
  alert?: string;
}

/** toDKSelectedChange_callback2 */
export function interpretPersistSelection(value: string): PersistSelectionOutcome {
  const parts = value.split('|');
  const alert = parts[1] ? parts[1] : undefined;
  return alert === undefined ? { html: parts[0] ?? '' } : { html: parts[0] ?? '', alert };
}

export function interpretChangeTypeDk(value: unknown): { reload: boolean } {
  return { reload: value === true || value === 1 || value === 'true' || value === '1' };
}

export function interpretWishResponse(value: unknown): { message: string } {
  return { message: value === null || value === undefined ? '' : String(value) };
}

export function interpretLoadNhomTo(value: unknown): { html: string } {
  return { html: value === null || value === undefined ? '' : String(value) };
}
