import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEFAULT_REGISTRATION_CONFIG,
  DEFAULT_SYNTHETIC_COURSES,
  EdusoftEmulatorStore,
  OBSERVED_REGISTRATION_CONFIG_VALUES,
  applyPersistSelection,
  buildSelectionResponse,
  catalogCheckboxValueFromFields,
  catalogRowFromCheckboxValue,
  createRegistrationConfig,
  deleteRegisteredCourses,
  interpretDeleteResponse,
  interpretDuplicateGroupCheck,
  interpretLoadFilterList,
  interpretPersistSelection,
  interpretSaveCommit,
  interpretSaveRegistration,
  interpretSelectionResponse,
  parseCatalogHtml,
  parseCatalogRows,
  parseFilterPanelControls,
  parseRegisteredCourses,
  parseRegistrationConfig,
  parseSelectionResponse,
  registeredFromCourse,
  renderFilterListValue,
} from '../src/index';
import type { CatalogRow, SelectionResponseFields } from '../src/index';

const fixture = (name: string): string => readFileSync(join(import.meta.dir, 'fixtures', name), 'utf8');
const MA = 'CS101IU01    ';

function responseFields(overrides: Record<number, string> = {}): string[] {
  const fields = new Array<string>(39).fill('');
  const base: Record<number, string> = {
    0: '0',
    1: MA,
    2: '1',
    4: '',
    5: '0',
    6: '',
    7: '',
    8: '',
    9: '0',
    10: '',
    11: '',
    12: 'CS101IU',
    13: '3',
    14: 'Sample Programming',
    15: '01',
    16: '3',
    17: '',
    18: '',
    19: '',
    20: 'ignored-legacy-field',
    21: '0',
    22: '1',
    23: '',
    24: '',
    25: '15/01/2027',
    26: '1',
    27: '90',
    28: '1',
    29: '',
    30: '1',
    31: '1',
    32: '1',
    33: '1',
    34: '0',
    35: 'ITCS25IU11',
    36: '1',
    37: '',
    38: '',
  };
  for (const [index, value] of Object.entries(base)) fields[Number(index)] = value;
  for (const [index, value] of Object.entries(overrides)) fields[Number(index)] = value;
  return fields;
}

function makeResponse(overrides: Record<number, string> = {}): string {
  return responseFields(overrides).join('|');
}

describe('registration configuration', () => {
  test('maps all 32 observed configuration fields and keeps client-hardcoded text', () => {
    expect(DEFAULT_REGISTRATION_CONFIG.raw).toHaveLength(32);
    expect(DEFAULT_REGISTRATION_CONFIG.buttons).toEqual({
      filterByCourse: 'Lọc >>',
      filterByFacultyOrClass: 'Lọc >>',
      saveRegistration: 'Lưu Đăng Ký',
      deleteSelected: 'Xóa',
      saveWish: 'Lưu',
    });
    expect(DEFAULT_REGISTRATION_CONFIG.messages.vuotTC).toBe(
      'Thông báo: số môn đăng ký vượt số tín chỉ tối đa cho phép trong học kỳ!',
    );
    expect(DEFAULT_REGISTRATION_CONFIG.messages.errorOutOffTime).toBe('Ngoài thời gian cho phép đăng ký môn học!');
    expect(DEFAULT_REGISTRATION_CONFIG.messages.errorCaiThienDiemD).toBe('Môn học cải thiện không thỏa quy chế');
    expect(DEFAULT_REGISTRATION_CONFIG.messages.errorCaiThienHocKy).toBe(
      'Môn đăng ký học cải thiện cần có điểm tổng kết môn lớn hơn D và số chênh lệch học kỳ tính đến học kỳ hiện tại là ',
    );
    expect(DEFAULT_REGISTRATION_CONFIG.mondphoc).toBe(0);
    expect(DEFAULT_REGISTRATION_CONFIG.raw[20]).toBe('Môn đăng ký học cải thiện cần có điểm tổng kết môn lớn hơn D');
  });

  test('parses the fixture page literal and validates malformed or short configs', () => {
    const config = parseRegistrationConfig(fixture('dkmonhoc.html'));
    expect(config).not.toBeNull();
    expect(config?.raw).toHaveLength(32);
    expect(config?.buttons).toEqual({
      filterByCourse: 'Lọc môn >>',
      filterByFacultyOrClass: 'Lọc khoa >>',
      saveRegistration: 'Lưu ĐK',
      deleteSelected: 'Xóa môn',
      saveWish: 'Lưu NV',
    });
    expect(config?.messages).toMatchObject({
      vuotTC: 'Vượt TC',
      trungTKBChoPhep: 'Trùng TKB cho phép',
      trungTKBKChoPhep: 'Trùng TKB cấm',
      xoaKhongHopLe: 'Chưa chọn xóa',
      confirmXoa: 'Xác nhận xóa',
      confirmXoaTatCa: 'Xác nhận xóa hết',
      nhapDKLoc: 'Nhập điều kiện lọc',
      serverBusy: 'Server bận',
      errorOutOffTime: 'Ngoài thời gian',
      errorChuyenNganhChinh: 'Ngoài CN chính',
      errorChuyenNganhChuyenSau: 'Ngoài CN phụ',
      errorCaiThienDiemD: 'Môn học cải thiện không thỏa quy chế',
      errorCaiThienHocKy: 'Học kỳ lệch ',
      errorMucDoTrungTKB0: 'Trùng tiết ',
      errorMucDoTrungTKB1: ' tiếp tục?',
      errorTrungLichThiCam: 'Trùng thi cấm',
      errorTrungLichThiLuaChon: 'Trùng thi chọn',
      errorTrungLichThiVuot: 'Trùng thi vượt ',
      textKhongTheXoa: 'Quá hạn xóa',
      textKhongMoMH: 'Không có môn mở',
      errorGioiHanSTC: 'Thiếu tích lũy ',
      errorGioiHanSoTCThayDoi: 'Vượt phạm vi ',
    });
    expect(parseRegistrationConfig('<div>No literal here</div>')).toBeNull();
    expect(parseRegistrationConfig("<script>LoadDSKhoaLop_load('one|two|three')</script>")).toBeNull();
    expect(() => createRegistrationConfig(OBSERVED_REGISTRATION_CONFIG_VALUES.slice(0, 31))).toThrow();
  });
});

describe('catalog checkbox payload parsing', () => {
  test('parses all three fixture rows, including presentation columns and multi-line schedules', () => {
    const rows = parseCatalogHtml(fixture('catalog.html'));
    expect(rows).toHaveLength(3);
    const [first, second, third] = rows;
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(third).toBeDefined();
    if (!first || !second || !third) return;

    expect(first).toMatchObject({
      index: 0,
      maDK: 'CS101IU01    ',
      maMH: 'CS101IU',
      tenMH: 'Sample Programming',
      maNh: '01',
      maNh2: '',
      sotc: 4,
      strSoTCHP: 4,
      ngayThi: '15/01/2027',
      tietBD: 1,
      soTiet: 90,
      soTCTichLuyToiThieuMonYeuCau: 0,
      choTrung: ' ',
      soTCMinMonYeuCau: 0,
      maKhoiSinhVien: 'ITCS25IU11',
      disabled: false,
      checkboxId: 'chk_CS101IU01    ',
      maLop: 'CS23CE01',
      soLuong: '12',
      trangThai: '35',
    });
    expect(first.maDK).toHaveLength(13);
    expect(first.schedule).toEqual([
      {
        marker: '*',
        weekday: 'Thứ Hai',
        startPeriod: '1',
        periods: '3',
        room: 'A1.101',
        lecturer: 'GV Sample',
        dateRange: '18/01/2027--15/06/2027',
      },
      {
        marker: '*',
        weekday: 'Thứ Tư',
        startPeriod: '4',
        periods: '2',
        room: 'B2.202',
        lecturer: 'GV Sample',
        dateRange: '18/01/2027--15/06/2027',
      },
    ]);

    expect(second).toMatchObject({
      maDK: 'BA101IU01  02',
      maMH: 'BA101IU',
      tenMH: 'Sample Marketing',
      maNh2: '02',
      disabled: false,
      trangThai: '35',
    });
    expect(second.schedule).toEqual([
      {
        marker: '*',
        weekday: 'Thứ Ba',
        startPeriod: '7',
        periods: '3',
        room: 'C3.303',
        lecturer: 'GV Sample',
        dateRange: '18/01/2027--15/06/2027',
      },
    ]);

    expect(third).toMatchObject({
      maDK: 'CS102IU02    ',
      maMH: 'CS102IU',
      disabled: true,
      soLuong: '40',
      trangThai: 'Đã đủ số lượng',
    });
    expect(parseCatalogRows(fixture('catalog.html'))).toHaveLength(3);
  });

  test('rejects malformed checkbox values and serializes the first 13 fields', () => {
    expect(() => catalogRowFromCheckboxValue('a|b|c')).toThrow();
    const fields = responseFields().slice(1, 14).map((_value, index, array) => String(array[index] ?? ''));
    void fields;
    const raw = ['CS101IU01    ', 'CS101IU', 'Sample Programming', '01', '4', '4', '15/01/2027', '1', '90', '0', ' ', '0', 'ITCS25IU11', 'EXTRA'];
    expect(catalogCheckboxValueFromFields(raw)).toBe(raw.slice(0, 13).join('|'));
    const row = catalogRowFromCheckboxValue(raw.join('|'), { index: 7, maNh2: '02', disabled: true });
    expect(row.index).toBe(7);
    expect(row.maNh2).toBe('02');
    expect(row.disabled).toBe(true);
  });
});

describe('registered-course list parsing', () => {
  test('parses ShowDSDaDangKy rows and disabled checkboxes', () => {
    const rows = parseRegisteredCourses(fixture('registered.html'));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      index: 1,
      maDK: 'CS101IU01    ',
      maMH: 'CS101IU',
      tenMH: 'Sample Programming',
      maNh: '01',
      maNh2: '',
      sotc: 4,
      strSoTCHP: 4,
      displayAmount1: '00',
      displayAmount2: '',
      displayAmount3: '00',
      status: 'Đã đăng ký',
      checkboxId: 'chk_CS101IU01    ',
      disabled: false,
    });
    expect(rows[1]).toMatchObject({
      index: 2,
      maDK: 'MA101IU01  02',
      maMH: 'MA101IU',
      maNh2: '02',
      sotc: 4,
      strSoTCHP: 0,
      status: 'Bắt buộc phải học',
      disabled: true,
    });
  });
});

describe('selection decision tree', () => {
  const config = DEFAULT_REGISTRATION_CONFIG;

  test('parses the 39-field response without exposing ignored field 20', () => {
    const fields = responseFields();
    expect(fields).toHaveLength(39);
    const parsed: SelectionResponseFields = parseSelectionResponse(fields.join('|'));
    expect(parsed).toMatchObject({
      statusCode: '0',
      maDK: MA,
      isChecked: true,
      isCheckedRaw: '1',
      maMH: 'CS101IU',
      sotc: '3',
      tenMH: 'Sample Programming',
      maNh: '01',
      strSoTCHP: '3',
      ngayThi: '15/01/2027',
      tietBD: '1',
      soTiet: '90',
      isTGDK: '1',
      isMHDangKyCungKhoiSV: 'ITCS25IU11',
      canhBaoCTDTKhoi: '',
    });
    expect(parsed.rawFields[20]).toBe('ignored-legacy-field');
    expect('ignored' in parsed).toBe(false);
    expect(parseSelectionResponse('0|m|2').isCheckedRaw).toBe('2');
    expect(parseSelectionResponse('0|m|2').isChecked).toBe(false);
    expect(parseSelectionResponse('0|m| 1 ').isChecked).toBe(true);
  });

  test('handles empty and short error responses', () => {
    expect(interpretSelectionResponse('', config)).toEqual({
      kind: 'redirect',
      location: 'Default.aspx?page=gioithieu',
      reason: 'redirect-empty',
      checkboxChanges: [],
    });
    expect(interpretSelectionResponse('Thông báo ngắn|' + MA, config)).toEqual({
      kind: 'alert',
      reason: 'short-error',
      message: 'Thông báo ngắn',
      checkboxChanges: [{ maDK: MA, checked: false }],
    });
  });

  test('handles auto-registration, online course and credit-limit paths', () => {
    const auto = interpretSelectionResponse(makeResponse({ 0: 'IsCheckDangKyTuDong', 2: 'Tự động kiểm tra' }), config);
    expect(auto).toMatchObject({ kind: 'alert', reason: 'auto-registration-check', message: 'Tự động kiểm tra' });
    expect(auto.checkboxChanges).toEqual([{ maDK: MA, checked: false }]);

    const online = interpretSelectionResponse(makeResponse({ 0: 'dhmxhetx', 4: 'OLD01', 2: '1' }), config);
    expect(online.kind).toBe('confirm');
    if (online.kind !== 'confirm') return;
    expect(online.reason).toBe('online-course');
    expect(online.message).toBe('Môn học học trực tuyến, tiếp tục đăng ký?');
    expect(online.onDismiss).toEqual({ kind: 'noop', reason: 'online-course', checkboxChanges: [] });
    expect(online.onConfirm.kind).toBe('persist');
    expect(online.onConfirm.persist.isValidTKB).toBe(true);
    expect(online.onConfirm.checkboxChanges).toEqual([
      { maDK: MA, checked: true },
      { maDK: 'OLD01', checked: false },
    ]);

    const uncheckBlocked = interpretSelectionResponse(makeResponse({ 2: '0', 33: '0' }), config);
    expect(uncheckBlocked).toMatchObject({
      kind: 'alert',
      reason: 'credit-limit-change-uncheck',
      message: config.messages.errorGioiHanSoTCThayDoi,
      checkboxChanges: [{ maDK: MA, checked: true }],
    });

    const outside = interpretSelectionResponse(makeResponse({ 28: '0' }), config);
    expect(outside).toMatchObject({ kind: 'alert', reason: 'outside-window', message: config.messages.errorOutOffTime });

    expect(interpretSelectionResponse(makeResponse({ 5: '1' }), config)).toMatchObject({
      kind: 'alert',
      reason: 'credit-limit',
      message: config.messages.vuotTC,
    });
    expect(interpretSelectionResponse(makeResponse({ 34: '1' }), config)).toMatchObject({
      kind: 'alert',
      reason: 'credit-limit-major2',
      message: 'Vượt số tín chỉ tối đa ngoài ngành cho phép!',
    });
  });

  test('handles program, credit-bound, elective and improvement checks', () => {
    expect(interpretSelectionResponse(makeResponse({ 30: '0' }), config)).toMatchObject({
      kind: 'alert',
      reason: 'major1-program',
      message: config.messages.errorChuyenNganhChinh,
    });
    expect(interpretSelectionResponse(makeResponse({ 31: '0' }), config)).toMatchObject({
      kind: 'alert',
      reason: 'major2-program',
      message: config.messages.errorChuyenNganhChuyenSau,
    });
    expect(interpretSelectionResponse(makeResponse({ 32: '0' }), config)).toMatchObject({
      kind: 'alert',
      reason: 'credit-bound-course',
      message: config.messages.errorGioiHanSTC + MA,
    });
    expect(interpretSelectionResponse(makeResponse({ 33: '0' }), config)).toMatchObject({
      kind: 'alert',
      reason: 'credit-change-limit',
      message: config.messages.errorGioiHanSoTCThayDoi,
    });
    expect(interpretSelectionResponse(makeResponse({ 36: '0', 37: '02' }), config)).toMatchObject({
      kind: 'alert',
      reason: 'elective-group',
      message: 'Không được đăng ký môn học thuộc nhóm tự chọn khác nhóm 02',
    });
    expect(interpretSelectionResponse(makeResponse({ 21: '1', 22: '0', 23: '0' }), config)).toMatchObject({
      kind: 'alert',
      reason: 'improvement-invalid',
      message: 'Môn học cải thiện không thỏa quy chế',
    });
    expect(interpretSelectionResponse(makeResponse({ 21: '1', 22: '0', 23: '2' }), config)).toMatchObject({
      kind: 'alert',
      reason: 'improvement-invalid',
      message: config.messages.errorCaiThienHocKy + '2',
    });
  });

  test('handles admission, program-not-allowed and prerequisite alerts', () => {
    expect(interpretSelectionResponse(makeResponse({ 29: 'Điều kiện xét tuyển' }), config)).toMatchObject({
      kind: 'alert',
      reason: 'admission-condition',
      message: 'Điều kiện xét tuyển',
    });
    expect(interpretSelectionResponse(makeResponse({ 8: 'Không thuộc chương trình' }), config)).toMatchObject({
      kind: 'alert',
      reason: 'program-not-allowed',
      message: 'Không thuộc chương trình',
    });
    expect(interpretSelectionResponse(makeResponse({ 6: 'Cần học CS100IU' }), config)).toMatchObject({
      kind: 'alert',
      reason: 'prerequisite',
      message: 'Cần học CS100IU',
    });
  });

  test('handles cohort, schedule, campus and exam confirmations/reverts', () => {
    const cohort = interpretSelectionResponse(makeResponse({ 38: 'Cảnh báo khối' }), config);
    expect(cohort.kind).toBe('confirm');
    if (cohort.kind !== 'confirm') return;
    expect(cohort).toMatchObject({ reason: 'program-cohort-warning', message: 'Cảnh báo khối' });
    expect(cohort.onConfirm).toMatchObject({ kind: 'persist', reason: 'program-cohort-warning' });
    expect(cohort.onDismiss).toEqual({
      kind: 'revert',
      reason: 'program-cohort-warning',
      checkboxChanges: [{ maDK: MA, checked: false }],
    });

    const scheduleWarning = interpretSelectionResponse(makeResponse({ 4: 'OLD01', 9: '1', 17: '1' }), config);
    expect(scheduleWarning.kind).toBe('confirm');
    if (scheduleWarning.kind === 'confirm') {
      expect(scheduleWarning.reason).toBe('schedule-conflict-warning');
      expect(scheduleWarning.message).toBe(config.messages.trungTKBChoPhep);
      expect(scheduleWarning.onConfirm.persist.isValidTKB).toBe(true);
      expect(scheduleWarning.onConfirm.checkboxChanges).toEqual([
        { maDK: MA, checked: true },
        { maDK: 'OLD01', checked: false },
      ]);
      expect(scheduleWarning.onDismiss).toEqual({
        kind: 'revert',
        reason: 'schedule-conflict-warning',
        checkboxChanges: [{ maDK: MA, checked: false }],
      });
    }

    const scheduleLevel3 = interpretSelectionResponse(makeResponse({ 9: '1', 17: '3', 18: '1-3', 19: '35' }), config);
    expect(scheduleLevel3.kind).toBe('confirm');
    if (scheduleLevel3.kind === 'confirm') {
      expect(scheduleLevel3.message).toContain('1-3, 35%');
      expect(scheduleLevel3.message.startsWith(config.messages.errorMucDoTrungTKB0)).toBe(true);
    }

    expect(interpretSelectionResponse(makeResponse({ 9: '1', 17: '2' }), config)).toMatchObject({
      kind: 'alert',
      reason: 'schedule-conflict-blocked',
      message: config.messages.trungTKBKChoPhep,
    });

    // Mirrors the unreachable else-if in the site callback: warningCoSo without khacCoSo does nothing.
    expect(interpretSelectionResponse(makeResponse({ 10: 'Cơ sở khác', 11: '' }), config)).toEqual({
      kind: 'noop',
      reason: 'warning-without-decision',
      checkboxChanges: [],
    });

    const campus = interpretSelectionResponse(makeResponse({ 10: 'Cơ sở khác', 11: '1' }), config);
    expect(campus.kind).toBe('confirm');
    if (campus.kind === 'confirm') {
      expect(campus.reason).toBe('campus-warning');
      expect(campus.onConfirm.persist.isValidCoso).toBe(true);
      expect(campus.onDismiss.kind).toBe('revert');
    }

    expect(interpretSelectionResponse(makeResponse({ 24: 'khongchotrung' }), config)).toMatchObject({
      kind: 'alert',
      reason: 'exam-conflict-blocked',
      message: config.messages.errorTrungLichThiCam,
    });

    const examConfirm = interpretSelectionResponse(makeResponse({ 24: 'choluachon', 4: 'OLD01' }), config);
    expect(examConfirm.kind).toBe('confirm');
    if (examConfirm.kind === 'confirm') {
      expect(examConfirm.reason).toBe('exam-conflict-confirm');
      expect(examConfirm.message).toBe(config.messages.errorTrungLichThiLuaChon);
      expect(examConfirm.onConfirm.checkboxChanges).toEqual([
        { maDK: MA, checked: true },
        { maDK: 'OLD01', checked: false },
      ]);
      expect(examConfirm.onDismiss.kind).toBe('revert');
    }

    expect(interpretSelectionResponse(makeResponse({ 24: '2' }), config)).toMatchObject({
      kind: 'alert',
      reason: 'exam-conflict-exceeded',
      message: config.messages.errorTrungLichThiVuot + '2',
    });
  });

  test('produces success, replace-group and alert-carrying persist outcomes', () => {
    const success = interpretSelectionResponse(makeResponse(), config);
    expect(success.kind).toBe('persist');
    if (success.kind === 'persist') {
      expect(success.reason).toBe('success');
      expect(success.persist).toEqual({
        isValidCoso: false,
        isValidTKB: false,
        maDK: MA,
        maMH: 'CS101IU',
        sotc: '3',
        tenMH: 'Sample Programming',
        maNh: '01',
        strsoTCHP: '3',
        isCheck: 'true',
        oldMaDK: '',
        strngayThi: '15/01/2027',
        tietBD: '1',
        soTiet: '90',
        isMHDangKyCungKhoiSV: 'ITCS25IU11',
      });
      expect(success.checkboxChanges).toEqual([{ maDK: MA, checked: true }]);
      expect(success.alerts).toEqual([]);
    }

    const withMonSH = interpretSelectionResponse(makeResponse({ 7: 'Ghi chú song hành' }), config);
    expect(withMonSH.kind).toBe('persist');
    if (withMonSH.kind === 'persist') expect(withMonSH.alerts).toEqual(['Ghi chú song hành']);

    const replace = interpretSelectionResponse(makeResponse({ 0: '1', 4: 'OLD01' }), config);
    expect(replace.kind).toBe('persist');
    if (replace.kind === 'persist') {
      expect(replace.reason).toBe('replace-group');
      expect(replace.persist.isValidCoso).toBe(false);
      expect(replace.persist.isValidTKB).toBe(false);
      expect(replace.checkboxChanges).toEqual([
        { maDK: MA, checked: true },
        { maDK: 'OLD01', checked: false },
      ]);
    }
  });

  test('uses messages from the actively parsed configuration', () => {
    const custom = parseRegistrationConfig(fixture('dkmonhoc.html'));
    expect(custom).not.toBeNull();
    if (!custom) return;
    expect(interpretSelectionResponse(makeResponse({ 28: '0' }), custom)).toMatchObject({
      kind: 'alert',
      reason: 'outside-window',
      message: 'Ngoài thời gian',
    });
    expect(createRegistrationConfig(custom.raw).raw).toEqual(custom.raw);
  });
});

describe('registration flow callbacks', () => {
  test('interprets duplicate, save-confirm and save-commit responses', () => {
    expect(interpretDuplicateGroupCheck('')).toEqual({ kind: 'proceed' });
    expect(interpretDuplicateGroupCheck('Trùng nhóm tự chọn')).toEqual({
      kind: 'alert',
      message: 'Trùng nhóm tự chọn',
    });
    expect(interpretSaveRegistration('')).toEqual({ kind: 'proceed' });
    expect(interpretSaveRegistration('Bạn còn môn chưa chọn tổ')).toEqual({
      kind: 'confirm',
      message: 'Bạn còn môn chưa chọn tổ',
    });
    expect(interpretSaveCommit('||default.aspx?page=xemhocphi', 'busy')).toEqual({
      kind: 'redirect',
      location: 'default.aspx?page=xemhocphi',
    });
    expect(interpretSaveCommit('false||', 'Server đang bận')).toEqual({
      kind: 'stop',
      reason: 'server-busy',
      message: 'Server đang bận',
    });
    expect(interpretSaveCommit('Cảnh báo lưu||default.aspx?page=xemhocphi', 'busy')).toEqual({
      kind: 'alert-and-redirect',
      message: 'Cảnh báo lưu',
      location: 'default.aspx?page=xemhocphi',
    });
    expect(interpretSaveCommit('malformed', 'busy')).toEqual({
      kind: 'stop',
      reason: 'malformed',
      message: 'malformed',
    });
  });

  test('interprets persist-selection and filter-panel payloads', () => {
    expect(interpretPersistSelection('<table>row</table>|Cảnh báo')).toEqual({
      html: '<table>row</table>',
      alert: 'Cảnh báo',
    });
    expect(interpretPersistSelection('<table>row</table>')).toEqual({ html: '<table>row</table>' });
    expect(interpretPersistSelection('<table>row</table>|')).toEqual({ html: '<table>row</table>' });

    const rawFilter = [
      '<select id="khoa"></select>',
      '<select id="lop"></select>',
      'Lọc môn|Lọc khoa|Lưu ĐK|Xóa|Lưu NV',
      '<div id="divDieuKienLoc"></div>',
      '<select id="nganh"></select>',
    ].join('|||||');
    for (const mondphoc of [0, 3, 5, 6]) {
      const outcome = interpretLoadFilterList(rawFilter, mondphoc);
      expect(outcome.kind).toBe('filter-panel');
      if (outcome.kind !== 'filter-panel') continue;
      expect(outcome.fragments).toEqual({
        faculty: '<select id="khoa"></select>',
        classFilter: '<select id="lop"></select>',
        buttonsRaw: 'Lọc môn|Lọc khoa|Lưu ĐK|Xóa|Lưu NV',
        conditions: '<div id="divDieuKienLoc"></div>',
        majorFilter: '<select id="nganh"></select>',
      });
      expect(outcome.controls).toEqual({
        filterByCourse: 'Lọc môn',
        filterByFaculty: 'Lọc khoa',
        saveRegistration: 'Lưu ĐK',
        deleteSelected: 'Xóa',
        saveWish: 'Lưu NV',
      });
    }
    expect(parseFilterPanelControls('a|b|c|d|e|f')).toEqual({
      filterByCourse: 'a',
      filterByFaculty: 'b',
      saveRegistration: 'c',
      deleteSelected: 'd',
      saveWish: 'e',
    });
    expect(interpretLoadFilterList('BCVTVTHN<table id="catalog"></table>', 0)).toEqual({
      kind: 'catalog',
      html: '<table id="catalog"></table>',
    });
    expect(interpretLoadFilterList('<div>he</div>|||||<div>nganh</div>', 1)).toEqual({
      kind: 'program-by-major',
      first: '<div>he</div>',
      second: '<div>nganh</div>',
    });
    expect(interpretLoadFilterList('<div>khoi</div>', 2)).toEqual({ kind: 'program-by-cohort', html: '<div>khoi</div>' });
    expect(interpretLoadFilterList('anything', 4)).toEqual({ kind: 'raw', value: 'anything' });
  });

  test('interprets delete responses with the original substring quirk', () => {
    const options = { textKhongTheXoa: 'Không thể xóa', errorGioiHanSoTCThayDoi: 'Vượt phạm vi' };
    expect(interpretDeleteResponse('1', options)).toEqual({
      kind: 'reload',
      location: 'default.aspx?page=dkmonhoc',
      reason: 'deleted',
    });
    expect(interpretDeleteResponse('0', options)).toEqual({
      kind: 'alert',
      reason: 'cannot-delete',
      message: 'Không thể xóa',
    });

    const prefix = "<div id='divKQ' >\r\n";
    const inner = '<table><tr><td>remaining course row</td></tr></table>';
    const selected = prefix + inner + '</div>';
    const partial = interpretDeleteResponse(selected + 'MonXoaKemFOO|BAR', options);
    expect(partial).toEqual({
      kind: 'update-list',
      html: inner + '</div>',
      uncheck: ['FOO', 'BAR'],
      alerts: [],
    });
    const limited = interpretDeleteResponse(selected + 'MonXoaKem1', options);
    expect(limited).toMatchObject({ kind: 'update-list', alerts: ['Vượt phạm vi'], uncheck: [] });
    expect(limited.kind === 'update-list' ? limited.html : '').toBe(inner + '</div>');
    expect(interpretDeleteResponse('xMonXoaKemFOO', options)).toEqual({
      kind: 'update-list',
      html: '',
      uncheck: ['FOO'],
      alerts: [],
    });
  });
});

describe('emulator registration helpers', () => {
  test('serializes selection rule branches into the 39-field payload', () => {
    const store = new EdusoftEmulatorStore();
    const course = store.courses.find((item) => item.maMH === 'IT001IU');
    const online = store.courses.find((item) => item.maMH === 'IT002IU');
    expect(course).toBeDefined();
    expect(online).toBeDefined();
    if (!course || !online) return;
    const baseArgs = {
      check: true,
      maDK: course.maDK,
      maMH: course.maMH,
      tenMH: course.tenMH,
      maNh: course.maNh,
      sotc: String(course.sotc),
      strSoTCHP: String(course.strSoTCHP),
      ngaythistr: course.ngayThi,
      tietbd: String(course.tietBD),
      sotiet: String(course.soTiet),
      soTCTichLuyToiThieuMonYeuCau: String(course.soTCTichLuyToiThieuMonYeuCau),
      choTrung: course.choTrung,
      soTCMinMonYeuCau: String(course.soTCMinMonYeuCau),
      maKhoiSinhVien: course.maKhoiSinhVien,
    };
    const normal = parseSelectionResponse(buildSelectionResponse(store, 'student.demo', baseArgs));
    expect(normal.rawFields).toHaveLength(39);
    expect(normal).toMatchObject({
      statusCode: '0',
      maDK: course.maDK,
      isChecked: true,
      maMH: 'IT001IU',
      sotc: '4',
      tenMH: 'Introduction to Programming',
      maNh: '01',
      isTGDK: '1',
      chuyenNganh1HopLe: '1',
      chuyenNganh2HopLe: '1',
      monHocRangBuocSTC: '1',
      hopLeSTCDuocPhepThayDoi: '1',
      isVuotTCNganh2: '0',
      hopLeNhomMHTuChon: '1',
    });

    const onlineResult = parseSelectionResponse(
      buildSelectionResponse(store, 'student.demo', { ...baseArgs, maDK: online.maDK, maMH: online.maMH }),
    );
    expect(onlineResult.statusCode).toBe('dhmxhetx');

    const full = store.courses.find((item) => item.maMH === 'IT005IU');
    if (full) {
      expect(buildSelectionResponse(store, 'student.demo', { ...baseArgs, maDK: full.maDK })).toBe(
        'Môn học đã đầy, không thể đăng ký!|' + full.maDK,
      );
    }

    course.rules.autoMessage = 'Tự động kiểm tra';
    expect(buildSelectionResponse(store, 'student.demo', baseArgs)).toBe(
      'IsCheckDangKyTuDong|' + course.maDK + '|Tự động kiểm tra',
    );
    delete course.rules.autoMessage;
    course.rules.blockUncheck = true;
    expect(buildSelectionResponse(store, 'student.demo', { ...baseArgs, check: false })).toBe(
      store.registrationConfig.messages.textKhongTheXoa + '|' + course.maDK,
    );
    delete course.rules.blockUncheck;

    const tightStore = new EdusoftEmulatorStore({ maxCredits: 2 });
    const tightCourse = tightStore.courses.find((item) => item.maMH === 'IT001IU');
    if (tightCourse) {
      const over = parseSelectionResponse(
        buildSelectionResponse(tightStore, 'student.demo', { ...baseArgs, maDK: tightCourse.maDK }),
      );
      expect(over.isVuotTC).toBe('1');
    }
  });

  test('persists selections, replaces old rows, and protects locked rows from deletion', () => {
    const store = new EdusoftEmulatorStore();
    const first = store.courses.find((item) => item.maMH === 'IT001IU');
    const second = store.courses.find((item) => item.maMH === 'IT008IU');
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    if (!first || !second) return;

    const html = applyPersistSelection(store, 'student.demo', {
      isCheck: 'true',
      maDK: first.maDK,
      maMH: first.maMH,
      tenMH: first.tenMH,
      maNh: first.maNh,
      sotc: String(first.sotc),
      strsoTCHP: String(first.strSoTCHP),
      strngayThi: first.ngayThi,
      tietBD: String(first.tietBD),
      soTiet: String(first.soTiet),
      isMHDangKyCungKhoiSV: first.maKhoiSinhVien,
    });
    expect(parseRegisteredCourses(html)).toHaveLength(1);
    expect(store.getUserRegistration('student.demo')).toMatchObject({ saved: false });

    applyPersistSelection(store, 'student.demo', {
      isCheck: 'true',
      oldMaDK: first.maDK,
      maDK: second.maDK,
      maMH: second.maMH,
      tenMH: second.tenMH,
      maNh: second.maNh,
      sotc: String(second.sotc),
      strsoTCHP: String(second.strSoTCHP),
      strngayThi: second.ngayThi,
      tietBD: String(second.tietBD),
      soTiet: String(second.soTiet),
      isMHDangKyCungKhoiSV: second.maKhoiSinhVien,
    });
    expect(store.getUserRegistration('student.demo').registered.map((item) => item.maMH)).toEqual(['IT008IU']);

    const state = store.getUserRegistration('student.demo');
    const locked = registeredFromCourse(first, { status: 'Bắt buộc phải học', disabled: true, locked: true });
    state.registered.push(locked);
    expect(deleteRegisteredCourses(store, 'student.demo', '')).toBe('0');
    expect(deleteRegisteredCourses(store, 'student.demo', ', ' + locked.maDK)).toBe('0');
    const partial = deleteRegisteredCourses(store, 'student.demo', ',' + locked.maDK + ',' + second.maDK);
    expect(partial).toContain("<div id='divKQ' >");
    expect(partial).toContain(locked.maDK);
    expect(partial).not.toContain(second.maDK);
    expect(state.registered.map((item) => item.maMH)).toEqual(['IT001IU']);
  });

  test('renders custom configuration, mondphoc modes and synthetic schedules', () => {
    const customValues = DEFAULT_REGISTRATION_CONFIG.raw.map((value, index) => {
      if (index === 0) return 'Lọc môn >>';
      if (index === 2) return 'Lưu ĐK';
      if (index === 17) return 'Ngoài thời gian';
      return value;
    });
    const store = new EdusoftEmulatorStore({ registrationConfigValues: customValues, mondphoc: 1 });
    const filterValue = renderFilterListValue(store);
    expect(filterValue.split('|||||')).toHaveLength(2);
    expect(store.registrationConfig.buttons.filterByCourse).toBe('Lọc môn >>');
    expect(store.registrationConfig.buttons.saveRegistration).toBe('Lưu ĐK');
    expect(store.registrationConfig.messages.errorOutOffTime).toBe('Ngoài thời gian');

    const panelStore = new EdusoftEmulatorStore({ registrationConfigValues: customValues, mondphoc: 0 });
    const panelParts = renderFilterListValue(panelStore).split('|||||');
    expect(panelParts).toHaveLength(5);
    expect(panelParts[2]).toBe('Lọc môn >>|Lọc >>|Lưu ĐK|Xóa|Lưu');
    expect(panelParts[0]).toContain('selectKhoa');
    expect(panelParts[4]).toContain('selectNganh');
  });
});
