import { escapeHtml } from '../html';
import {
  EdusoftEmulatorStore,
  type SyntheticCourse,
  type SyntheticRegisteredCourse,
  type UserRegistrationState,
} from './state';

function esc(value: string): string {
  return escapeHtml(value);
}

export function renderCatalogTable(courses: readonly SyntheticCourse[]): string {
  const rows: string[] = [];
  for (const course of courses) {
    const lines = course.schedule.length > 0
      ? course.schedule
      : [{ marker: '', weekday: '', startPeriod: '', periods: '', room: '', lecturer: '', dateRange: '' }];
    const columns: string[][] = [
      lines.map((item) => item.marker),
      lines.map((item) => item.weekday),
      lines.map((item) => item.startPeriod),
      lines.map((item) => item.periods),
      lines.map((item) => item.room),
      lines.map((item) => item.lecturer),
      lines.map((item) => item.dateRange),
    ];
    const scheduleCells = columns.map((column) => {
      const inner = lines.map((_item, index) => '<div class="top-fline">' + esc(column[index] || ' ') + '</div>').join('');
      return '<td>' + inner + '</td>';
    }).join('');
    const value = course.fields.join('|');
    const checkbox = '<input type="checkbox" id="chk_' + esc(course.maDK) + '" name="chk" value="' + esc(value) + '"' +
      (course.disabled ? ' disabled="disabled"' : '') +
      ' onclick="DangKySelectedChange(this)" />';
    const capacity = course.disabled
      ? '<label id="lblFull">' + esc(course.trangThai) + '</label>'
      : '<span>' + esc(String(course.capacity)) + '</span>';
    const cells = [
      '<td>' + checkbox + '</td>',
      '<td>' + esc(course.maMH) + '</td>',
      '<td>' + esc(course.maMH) + '</td>',
      '<td>&nbsp;' + esc(course.tenMH) + '</td>',
      '<td>' + esc(course.maNh) + '</td>',
      '<td>' + esc(course.maNh2) + '</td>',
      '<td>' + esc(String(course.sotc)) + '</td>',
      '<td>' + esc(String(course.strSoTCHP)) + '</td>',
      '<td>' + esc(course.maLop) + '</td>',
      '<td>' + esc(course.soLuong) + '</td>',
      '<td>' + capacity + '</td>',
    ];
    rows.push('<tr>' + cells.join('') + scheduleCells + '</tr>');
  }
  return '<table class="body-table" style="border-collapse: collapse;" rules="all" border="1" cellspacing="0" cellpadding="0" style="color:Navy">' +
    rows.join('\r\n') +
    '</table>';
}

export function filterCoursesByKeyword(courses: readonly SyntheticCourse[], keyword: string): SyntheticCourse[] {
  const query = keyword.trim().toLowerCase();
  if (!query) return [...courses];
  return courses.filter((course) => (course.maMH + ' ' + course.tenMH).toLowerCase().includes(query));
}

export function renderRegisteredInnerHtml(registered: readonly SyntheticRegisteredCourse[]): string {
  const rows = registered.map((course, index) => {
    const checkbox = '<input type="checkbox" id="chk_' + esc(course.maDK) + '" name="chk_xoa" value="' + esc(course.maDK) + '" ' +
      'onclick="CheckToDelete_CheckedChanged(this)"' + (course.locked ? ' disabled="disabled"' : '') + ' />';
    return '<tr>' +
      '<td>' + String(index + 1) + '</td>' +
      '<td style="display:none"><input type="hidden" name="maDK" value="' + esc(course.maDK) + '" /></td>' +
      '<td>' + esc(course.maMH) + '</td>' +
      '<td>' + esc(course.tenMH) + '</td>' +
      '<td>' + esc(course.maNh) + '</td>' +
      '<td>' + esc(course.maNh2) + '</td>' +
      '<td>' + esc(String(course.sotc)) + '</td>' +
      '<td>' + esc(String(course.strSoTCHP)) + '</td>' +
      '<td>' + esc(course.displayAmount1) + '</td>' +
      '<td>' + esc(course.displayAmount2) + '</td>' +
      '<td>' + esc(course.displayAmount3) + '</td>' +
      '<td><span>' + esc(course.status) + '</span>' + checkbox + '</td>' +
      '</tr>';
  });
  return '<table class="body-table" style="border-collapse: collapse; color:Navy;" rules="all" border="1" cellspacing="0" cellpadding="0">' +
    rows.join('\r\n') +
    '</table>';
}

export function renderRegisteredWrapper(registered: readonly SyntheticRegisteredCourse[]): string {
  return "\r\n<div id='divKQ' >" + renderRegisteredInnerHtml(registered) + '</div>';
}

export const DELETE_WRAPPER_PREFIX = "<div id='divKQ' >\r\n";
export const DELETE_WRAPPER_SUFFIX = '</div>';

export function renderRegisteredDeleteWrapper(registered: readonly SyntheticRegisteredCourse[]): string {
  return DELETE_WRAPPER_PREFIX + renderRegisteredInnerHtml(registered) + DELETE_WRAPPER_SUFFIX;
}

export interface FilterListParts {
  faculty: string;
  classFilter: string;
  buttons: string;
  conditions: string;
  major: string;
}

export function renderFilterListParts(store: EdusoftEmulatorStore): FilterListParts {
  const faculties = [...new Set(store.courses.map((course) => course.facultyCode))].sort();
  const classes = [...new Set(store.courses.map((course) => course.maLop))].sort();
  const majors = [...new Set(store.courses.flatMap((course) => course.majorCodes))].sort();
  const facultyOptions = ['<option value="">------------------- [Chọn Khoa] -------------------</option>']
    .concat(faculties.map((code) => '<option value="' + esc(code) + '">' + esc(code) + '</option>'))
    .join('');
  const classOptions = ['<option value="">------------------- [Chọn Lớp] -------------------</option>']
    .concat(classes.map((code) => '<option value="' + esc(code) + '">' + esc(code) + '</option>'))
    .join('');
  const majorOptions = ['<option value="">------------------- [Chọn Ngành] -------------------</option>']
    .concat(majors.map((code) => '<option value="' + esc(code) + '">' + esc(code) + '</option>'))
    .join('');
  const config = store.registrationConfig;
  return {
    faculty: '<select id="selectKhoa" onchange="selectKhoa_changed()" style="width:400px">' + facultyOptions + '</select>',
    classFilter: '<select id="selectLop" onchange="selectLop_changed()" style="width:400px">' + classOptions + '</select>',
    buttons: [config.buttons.filterByCourse, config.buttons.filterByFacultyOrClass, config.buttons.saveRegistration, config.buttons.deleteSelected, config.buttons.saveWish].join('|'),
    conditions: '<div id="divDieuKienLoc"><span>Vui lòng nhập vào điều kiện cần lọc!</span></div>',
    major: '<select id="selectNganh" onchange="selectNganh_changed()" style="width:400px">' + majorOptions + '</select>',
  };
}

export function renderFilterListValue(store: EdusoftEmulatorStore, mondphoc = store.mondphoc): string {
  if (mondphoc === 1) {
    return '<div id="divHeNganh">Chương trình đào tạo theo hệ/ngành (emulator)</div>|||||<div id="divCTDTNganh">Chọn hệ đào tạo và ngành để xem chương trình.</div>';
  }
  if (mondphoc === 2) {
    return '<div id="divLTCTKhoi">Chương trình đào tạo theo khối lớp (emulator)</div>';
  }
  const parts = renderFilterListParts(store);
  return [parts.faculty, parts.classFilter, parts.buttons, parts.conditions, parts.major].join('|||||');
}

function toBool(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return value === 'true' || value === '1' || value.toLowerCase() === 'true';
  return false;
}

function str(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

export interface SelectionArgs {
  check?: unknown;
  maDK?: unknown;
  maMH?: unknown;
  tenMH?: unknown;
  maNh?: unknown;
  sotc?: unknown;
  strSoTCHP?: unknown;
  ngaythistr?: unknown;
  tietbd?: unknown;
  sotiet?: unknown;
  soTCTichLuyToiThieuMonYeuCau?: unknown;
  choTrung?: unknown;
  soTCMinMonYeuCau?: unknown;
  maKhoiSinhVien?: unknown;
  [key: string]: unknown;
}

export function buildSelectionResponse(
  store: EdusoftEmulatorStore,
  username: string,
  rawArgs: Record<string, unknown>,
): string {
  const args = rawArgs as SelectionArgs;
  const registration = store.getUserRegistration(username);
  const maDK = str(args.maDK);
  const course = store.findCourse(maDK);
  const check = 'check' in args ? toBool(args.check) : true;

  if (!course) {
    return 'Không tìm thấy môn học|' + maDK;
  }
  if (course.disabled && check) {
    return (course.rules.fullMessage ?? 'Môn học đã đầy, không thể đăng ký!') + '|' + maDK;
  }
  if (!check && course.rules.blockUncheck) {
    return store.registrationConfig.messages.textKhongTheXoa + '|' + maDK;
  }
  if (check && course.rules.autoMessage) {
    return 'IsCheckDangKyTuDong|' + maDK + '|' + course.rules.autoMessage;
  }

  const rules = course.rules;
  const maMH = str(args.maMH) || course.maMH;
  const tenMH = str(args.tenMH) || course.tenMH;
  const maNh = str(args.maNh) || course.maNh;
  const sotc = str(args.sotc) || String(course.sotc);
  const strSoTCHP = str(args.strSoTCHP) || String(course.strSoTCHP);
  const ngayThi = str(args.ngaythistr) || course.ngayThi;
  const tietBD = str(args.tietbd) || String(course.tietBD);
  const soTiet = str(args.sotiet) || String(course.soTiet);
  const maKhoiSinhVien = str(args.maKhoiSinhVien) || course.maKhoiSinhVien;
  const oldMaDK = rules.oldMaDK ?? '';
  const currentCredits = registration.registered
    .filter((item) => item.maDK !== maDK && item.maDK !== oldMaDK)
    .reduce((sum, item) => sum + item.sotc, 0);
  const exceedsCredits = check && currentCredits + course.sotc > store.maxCredits;
  const isVuotTC = rules.vuotTC === true || exceedsCredits;
  const statusCode = check ? (rules.onlineCourse ? 'dhmxhetx' : (oldMaDK ? '1' : '0')) : '0';
  const isChecked = check ? '1' : '0';
  const monCaiThien = rules.monCaiThien === true;
  const hasImprovementError = monCaiThien && rules.caiThienErrorCode !== undefined;

  const fields: string[] = [
    statusCode,
    maDK,
    isChecked,
    '',
    check ? oldMaDK : '',
    isVuotTC ? '1' : '0',
    rules.monTQ ?? '',
    rules.monSH ?? '',
    rules.monDPH ?? '',
    rules.trungTKB ?? '0',
    rules.warningCoSo ?? '',
    rules.khacCoSo ?? '',
    maMH,
    sotc,
    tenMH,
    maNh,
    strSoTCHP,
    rules.trungTKBLevel ?? '',
    rules.overlapPeriods ?? '',
    rules.overlapPercent ?? '',
    '',
    monCaiThien ? '1' : '0',
    monCaiThien && hasImprovementError ? '0' : '1',
    rules.caiThienErrorCode ?? '',
    rules.trungLichThi ?? '',
    ngayThi,
    tietBD,
    soTiet,
    rules.outsideWindow ? '0' : '1',
    rules.xetDienDK ?? '',
    rules.major1Invalid ? '0' : '1',
    rules.major2Invalid ? '0' : '1',
    rules.creditBoundInvalid ? '0' : '1',
    rules.creditChangeInvalid ? '0' : '1',
    rules.vuotTCNganh2 ? '1' : '0',
    maKhoiSinhVien,
    rules.electiveGroupInvalid ? '0' : '1',
    rules.nhomTuChon ?? '',
    rules.canhBaoCTDTKhoi ?? '',
  ];
  return fields.join('|');
}

export interface PersistArgs {
  isValidCoso?: unknown;
  isValidTKB?: unknown;
  maDK?: unknown;
  maMH?: unknown;
  sotc?: unknown;
  tenMH?: unknown;
  maNh?: unknown;
  strsoTCHP?: unknown;
  isCheck?: unknown;
  oldMaDK?: unknown;
  strngayThi?: unknown;
  tietBD?: unknown;
  soTiet?: unknown;
  isMHDangKyCungKhoiSV?: unknown;
  [key: string]: unknown;
}

export function persistedCourseFromArgs(args: Record<string, unknown>): SyntheticCourse | null {
  const maDK = str(args.maDK);
  if (!maDK) return null;
  const maMH = str(args.maMH) || maDK.slice(0, 7);
  const tenMH = str(args.tenMH) || maMH;
  const maNh = str(args.maNh) || '01';
  const maNh2 = maDK.length >= 13 ? maDK.slice(11, 13).trim() : '';
  const sotc = Number.parseInt(str(args.sotc), 10) || 0;
  const strSoTCHP = Number.parseInt(str(args.strsoTCHP), 10) || 0;
  const ngayThi = str(args.strngayThi) || '01/01/0001';
  const tietBD = Number.parseInt(str(args.tietBD), 10) || 0;
  const soTiet = Number.parseInt(str(args.soTiet), 10) || 0;
  const maKhoi = str(args.isMHDangKyCungKhoiSV) || 'ITCS25IU11';
  const fields = [maDK, maMH, tenMH, maNh, String(sotc), String(strSoTCHP), ngayThi, String(tietBD), String(soTiet), '0', ' ', '0', maKhoi];
  return {
    index: 0,
    maDK,
    maMH,
    tenMH,
    maNh,
    maNh2,
    sotc,
    strSoTCHP,
    ngayThi,
    tietBD,
    soTiet,
    soTCTichLuyToiThieuMonYeuCau: 0,
    choTrung: ' ',
    soTCMinMonYeuCau: 0,
    maKhoiSinhVien: maKhoi,
    fields,
    disabled: false,
    checkboxId: 'chk_' + maDK,
    maLop: '',
    soLuong: '0',
    trangThai: '',
    schedule: [],
    facultyCode: '',
    majorCodes: [],
    cohort: '',
    capacity: 0,
    required: false,
    rules: {},
  };
}

export function applyPersistSelection(
  store: EdusoftEmulatorStore,
  username: string,
  rawArgs: Record<string, unknown>,
): string {
  const args = rawArgs as PersistArgs;
  const registration = store.getUserRegistration(username);
  const maDK = str(args.maDK);
  const oldMaDK = str(args.oldMaDK);
  const selected = toBool(args.isCheck);
  const course = store.findCourse(maDK) ?? persistedCourseFromArgs(rawArgs);

  if (selected) {
    const target = course;
    if (!target) return renderRegisteredInnerHtml(registration.registered);
    if (oldMaDK) {
      registration.registered = registration.registered.filter((item) => item.maDK !== oldMaDK);
    }
    registration.registered = registration.registered.filter((item) => item.maDK !== maDK);
    registration.registered.push(store.courseToRegistered(target));
  } else {
    registration.registered = registration.registered.filter((item) => item.maDK !== maDK);
  }

  registration.registered = registration.registered.map((item, index) => ({
    ...item,
    index: index + 1,
    checkboxId: 'chk_' + item.maDK,
  }));
  registration.saved = false;
  return renderRegisteredInnerHtml(registration.registered);
}

export function deleteRegisteredCourses(
  store: EdusoftEmulatorStore,
  username: string,
  rawList: string,
): string {
  const registration = store.getUserRegistration(username);
  const tokens = rawList.split(',').filter((token) => token.length > 0);
  if (tokens.length === 0) return '0';
  const requested = new Set(tokens);
  let removed = 0;
  const remaining: SyntheticRegisteredCourse[] = [];
  for (const item of registration.registered) {
    if (requested.has(item.maDK) && !item.locked) {
      removed += 1;
      continue;
    }
    remaining.push(item);
  }
  if (removed === 0) return '0';
  registration.registered = remaining.map((item, index) => ({
    ...item,
    index: index + 1,
    checkboxId: 'chk_' + item.maDK,
  }));
  registration.saved = false;
  if (registration.registered.length === 0) return '1';
  return renderRegisteredDeleteWrapper(registration.registered);
}

export function renderNhomToHtml(): string {
  return '<select id="dropToNhom" name="dropToNhom"><option value="">-- Chọn tổ --</option><option value="01">Tổ 01</option><option value="02">Tổ 02</option></select>';
}

export { toBool, str };
