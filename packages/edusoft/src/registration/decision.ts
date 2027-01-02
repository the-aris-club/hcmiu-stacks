import type { RegistrationConfig } from './config';

export interface CheckboxChange {
  maDK: string;
  checked: boolean;
}

export interface PersistSelectionArgs {
  isValidCoso: boolean;
  isValidTKB: boolean;
  maDK: string;
  maMH: string;
  sotc: string;
  tenMH: string;
  maNh: string;
  strsoTCHP: string;
  isCheck: string;
  oldMaDK: string;
  strngayThi: string;
  tietBD: string;
  soTiet: string;
  isMHDangKyCungKhoiSV: string;
}

export type AlertOutcomeReason =
  | 'short-error'
  | 'auto-registration-check'
  | 'credit-limit-change-uncheck'
  | 'outside-window'
  | 'credit-limit'
  | 'credit-limit-major2'
  | 'major1-program'
  | 'major2-program'
  | 'credit-bound-course'
  | 'credit-change-limit'
  | 'elective-group'
  | 'improvement-invalid'
  | 'admission-condition'
  | 'program-not-allowed'
  | 'prerequisite'
  | 'schedule-conflict-blocked'
  | 'exam-conflict-blocked'
  | 'exam-conflict-exceeded';

export type ConfirmReason =
  | 'online-course'
  | 'program-cohort-warning'
  | 'schedule-conflict-warning'
  | 'campus-warning'
  | 'exam-conflict-confirm';

export type PersistReason = Exclude<ConfirmReason, 'online-course'> | 'online-course' | 'success' | 'replace-group';

export interface RedirectOutcome {
  kind: 'redirect';
  location: string;
  reason: 'redirect-empty';
  checkboxChanges: [];
}

export interface AlertOutcome {
  kind: 'alert';
  message: string;
  reason: AlertOutcomeReason;
  checkboxChanges: CheckboxChange[];
}

export interface PersistOutcome {
  kind: 'persist';
  reason: PersistReason;
  persist: PersistSelectionArgs;
  checkboxChanges: CheckboxChange[];
  alerts: string[];
}

export interface NoopOutcome {
  kind: 'noop';
  reason: 'online-course' | 'warning-without-decision';
  checkboxChanges: [];
}

export interface RevertOutcome {
  kind: 'revert';
  reason: Exclude<ConfirmReason, 'online-course'>;
  checkboxChanges: CheckboxChange[];
}

export interface ConfirmOutcome {
  kind: 'confirm';
  reason: ConfirmReason;
  message: string;
  checkboxChanges: [];
  onConfirm: PersistOutcome;
  onDismiss: RevertOutcome | NoopOutcome;
}

export type SelectionOutcome = RedirectOutcome | AlertOutcome | PersistOutcome | NoopOutcome | RevertOutcome | ConfirmOutcome;

export interface SelectionResponseFields {
  rawValue: string;
  rawFields: string[];
  statusCode: string;
  maDK: string;
  isChecked: boolean;
  isCheckedRaw: string;
  oldMaDK: string;
  isVuotTC: string;
  monTQ: string;
  monSH: string;
  monDPH: string;
  trungTKB: string;
  warningCoSo: string;
  khacCoSo: string;
  maMH: string;
  sotc: string;
  tenMH: string;
  maNh: string;
  strSoTCHP: string;
  trungTKBLevel: string;
  overlapPeriods: string;
  overlapPercent: string;
  monCaiThien: string;
  hopLeCaiThien: string;
  errorCaiThien: string;
  trungLichThi: string;
  ngayThi: string;
  tietBD: string;
  soTiet: string;
  isTGDK: string;
  xetDienDK: string;
  chuyenNganh1HopLe: string;
  chuyenNganh2HopLe: string;
  monHocRangBuocSTC: string;
  hopLeSTCDuocPhepThayDoi: string;
  isVuotTCNganh2: string;
  isMHDangKyCungKhoiSV: string;
  hopLeNhomMHTuChon: string;
  nhomTuChon: string;
  canhBaoCTDTKhoi: string;
}

export function parseSelectionResponse(value: string): SelectionResponseFields {
  const rawFields = value.split('|');
  const f = (index: number): string => rawFields[index] ?? '';
  return {
    rawValue: value,
    rawFields,
    statusCode: f(0),
    maDK: f(1),
    isCheckedRaw: f(2),
    isChecked: looselyEqualInteger(f(2), 1),
    oldMaDK: f(4),
    isVuotTC: f(5),
    monTQ: f(6),
    monSH: f(7),
    monDPH: f(8),
    trungTKB: f(9),
    warningCoSo: f(10),
    khacCoSo: f(11),
    maMH: f(12),
    sotc: f(13),
    tenMH: f(14),
    maNh: f(15),
    strSoTCHP: f(16),
    trungTKBLevel: f(17),
    overlapPeriods: f(18),
    overlapPercent: f(19),
    monCaiThien: f(21),
    hopLeCaiThien: f(22),
    errorCaiThien: f(23),
    trungLichThi: f(24),
    ngayThi: f(25),
    tietBD: f(26),
    soTiet: f(27),
    isTGDK: f(28),
    xetDienDK: f(29),
    chuyenNganh1HopLe: f(30),
    chuyenNganh2HopLe: f(31),
    monHocRangBuocSTC: f(32),
    hopLeSTCDuocPhepThayDoi: f(33),
    isVuotTCNganh2: f(34),
    isMHDangKyCungKhoiSV: f(35),
    hopLeNhomMHTuChon: f(36),
    nhomTuChon: f(37),
    canhBaoCTDTKhoi: f(38),
  };
}

/** JavaScript loose == for an integer literal: '' and whitespace equal 0. */
function looselyEqualInteger(value: string, expected: number): boolean {
  if (value.trim() === '') return expected === 0;
  return Number(value) === expected;
}

function truthy(value: string): boolean {
  return value.length > 0;
}

function persistArgs(response: SelectionResponseFields, overrides: Partial<PersistSelectionArgs>): PersistSelectionArgs {
  return {
    isValidCoso: false,
    isValidTKB: false,
    maDK: response.maDK,
    maMH: response.maMH,
    sotc: response.sotc,
    tenMH: response.tenMH,
    maNh: response.maNh,
    strsoTCHP: response.strSoTCHP,
    isCheck: String(response.isChecked),
    oldMaDK: response.oldMaDK,
    strngayThi: response.ngayThi,
    tietBD: response.tietBD,
    soTiet: response.soTiet,
    isMHDangKyCungKhoiSV: response.isMHDangKyCungKhoiSV,
    ...overrides,
  };
}

function persistOutcome(
  reason: PersistOutcome['reason'],
  response: SelectionResponseFields,
  flags: { isValidCoso?: boolean; isValidTKB?: boolean },
  checkboxChanges: CheckboxChange[],
  alerts: string[] = [],
): PersistOutcome {
  return {
    kind: 'persist',
    reason,
    persist: persistArgs(response, {
      isValidCoso: flags.isValidCoso ?? false,
      isValidTKB: flags.isValidTKB ?? false,
    }),
    checkboxChanges,
    alerts,
  };
}

function alert(
  reason: AlertOutcomeReason,
  message: string,
  response: SelectionResponseFields,
  checked: boolean,
): AlertOutcome {
  return {
    kind: 'alert',
    reason,
    message,
    checkboxChanges: [{ maDK: response.maDK, checked }],
  };
}

/**
 * Faithfully ports toDKSelectedChange_callback from /Default.aspx?page=dkmonhoc.
 * The response remains the same pipe-separated 39-field payload the server sends.
 */
export function interpretSelectionResponse(value: string, config: RegistrationConfig): SelectionOutcome {
  if (value === '') {
    return { kind: 'redirect', location: 'Default.aspx?page=gioithieu', reason: 'redirect-empty', checkboxChanges: [] };
  }

  const rawFields = value.split('|');
  if (rawFields.length === 2) {
    const parsed = parseSelectionResponse(value);
    return {
      kind: 'alert',
      reason: 'short-error',
      message: rawFields[0] ?? '',
      checkboxChanges: [{ maDK: parsed.maDK, checked: false }],
    };
  }

  const response = parseSelectionResponse(value);
  const messages = config.messages;
  const { maDK, isChecked, oldMaDK } = response;

  if (response.statusCode === 'IsCheckDangKyTuDong') {
    return {
      kind: 'alert',
      reason: 'auto-registration-check',
      message: response.rawFields[2] ?? '',
      checkboxChanges: [{ maDK, checked: false }],
    };
  }

  if (response.statusCode === 'dhmxhetx') {
    return {
      kind: 'confirm',
      reason: 'online-course',
      message: 'Môn học học trực tuyến, tiếp tục đăng ký?',
      checkboxChanges: [],
      onConfirm: persistOutcome(
        'online-course',
        response,
        { isValidTKB: true },
        [
          { maDK, checked: isChecked },
          ...(oldMaDK ? [{ maDK: oldMaDK, checked: false }] : []),
        ],
      ),
      onDismiss: { kind: 'noop', reason: 'online-course', checkboxChanges: [] },
    };
  }

  // A checked course cannot be unchecked when the remaining credit range is locked.
  if (!isChecked && looselyEqualInteger(response.hopLeSTCDuocPhepThayDoi, 0)) {
    return alert('credit-limit-change-uncheck', messages.errorGioiHanSoTCThayDoi, response, true);
  }
  if (looselyEqualInteger(response.isTGDK, 0)) {
    return alert('outside-window', messages.errorOutOffTime, response, false);
  }
  if (looselyEqualInteger(response.isVuotTC, 1)) {
    return alert('credit-limit', messages.vuotTC, response, false);
  }
  if (looselyEqualInteger(response.isVuotTCNganh2, 1)) {
    return alert('credit-limit-major2', 'Vượt số tín chỉ tối đa ngoài ngành cho phép!', response, false);
  }
  if (looselyEqualInteger(response.chuyenNganh1HopLe, 0)) {
    return alert('major1-program', messages.errorChuyenNganhChinh, response, false);
  }
  if (looselyEqualInteger(response.chuyenNganh2HopLe, 0)) {
    return alert('major2-program', messages.errorChuyenNganhChuyenSau, response, false);
  }
  if (looselyEqualInteger(response.monHocRangBuocSTC, 0)) {
    return alert('credit-bound-course', messages.errorGioiHanSTC + maDK, response, false);
  }
  if (looselyEqualInteger(response.hopLeSTCDuocPhepThayDoi, 0)) {
    return alert('credit-change-limit', messages.errorGioiHanSoTCThayDoi, response, false);
  }
  if (looselyEqualInteger(response.hopLeNhomMHTuChon, 0)) {
    return alert(
      'elective-group',
      `Không được đăng ký môn học thuộc nhóm tự chọn khác nhóm ${response.nhomTuChon}`,
      response,
      false,
    );
  }
  if (response.monCaiThien === '1' && response.hopLeCaiThien === '0') {
    const message = response.errorCaiThien === '0'
      ? messages.errorCaiThienDiemD
      : messages.errorCaiThienHocKy + response.errorCaiThien;
    return alert('improvement-invalid', message, response, false);
  }
  if (truthy(response.xetDienDK)) {
    return alert('admission-condition', response.xetDienDK, response, false);
  }
  if (truthy(response.monDPH)) {
    return alert('program-not-allowed', response.monDPH, response, false);
  }
  if (truthy(response.monTQ)) {
    return alert('prerequisite', response.monTQ, response, false);
  }
  if (response.canhBaoCTDTKhoi !== '') {
    return {
      kind: 'confirm',
      reason: 'program-cohort-warning',
      message: response.canhBaoCTDTKhoi,
      checkboxChanges: [],
      onConfirm: persistOutcome('program-cohort-warning', response, {}, [{ maDK, checked: true }]),
      onDismiss: { kind: 'revert', reason: 'program-cohort-warning', checkboxChanges: [{ maDK, checked: false }] },
    };
  }
  if (response.trungTKB === '1') {
    if (response.trungTKBLevel === '1' || response.trungTKBLevel === '3') {
      const message = response.trungTKBLevel === '3'
        ? `${messages.errorMucDoTrungTKB0}${response.overlapPeriods}, ${response.overlapPercent}% ${messages.errorMucDoTrungTKB1}`
        : messages.trungTKBChoPhep;
      return {
        kind: 'confirm',
        reason: 'schedule-conflict-warning',
        message,
        checkboxChanges: [],
        onConfirm: persistOutcome(
          'schedule-conflict-warning',
          response,
          { isValidTKB: true },
          [
            { maDK, checked: true },
            ...(oldMaDK ? [{ maDK: oldMaDK, checked: false }] : []),
          ],
        ),
        onDismiss: { kind: 'revert', reason: 'schedule-conflict-warning', checkboxChanges: [{ maDK, checked: false }] },
      };
    }
    return alert('schedule-conflict-blocked', messages.trungTKBKChoPhep, response, false);
  }
  if (truthy(response.warningCoSo)) {
    if (truthy(response.khacCoSo)) {
      return {
        kind: 'confirm',
        reason: 'campus-warning',
        message: response.warningCoSo,
        checkboxChanges: [],
        onConfirm: persistOutcome('campus-warning', response, { isValidCoso: true }, [{ maDK, checked: true }]),
        onDismiss: { kind: 'revert', reason: 'campus-warning', checkboxChanges: [{ maDK, checked: false }] },
      };
    }
    // Mirrors the unreachable else-if (resArr[11] == "1") in the observed callback.
    return { kind: 'noop', reason: 'warning-without-decision', checkboxChanges: [] };
  }
  if (response.trungLichThi !== '') {
    if (response.trungLichThi === 'khongchotrung') {
      return alert('exam-conflict-blocked', messages.errorTrungLichThiCam, response, false);
    }
    if (response.trungLichThi === 'choluachon') {
      return {
        kind: 'confirm',
        reason: 'exam-conflict-confirm',
        message: messages.errorTrungLichThiLuaChon,
        checkboxChanges: [],
        onConfirm: persistOutcome(
          'exam-conflict-confirm',
          response,
          {},
          [
            { maDK, checked: true },
            ...(oldMaDK ? [{ maDK: oldMaDK, checked: false }] : []),
          ],
        ),
        onDismiss: { kind: 'revert', reason: 'exam-conflict-confirm', checkboxChanges: [{ maDK, checked: false }] },
      };
    }
    return alert('exam-conflict-exceeded', messages.errorTrungLichThiVuot + response.trungLichThi, response, false);
  }

  if (looselyEqualInteger(response.statusCode, 0)) {
    const alerts = response.monSH ? [response.monSH] : [];
    return persistOutcome('success', response, {}, [{ maDK, checked: isChecked }], alerts);
  }
  return persistOutcome(
    'replace-group',
    response,
    {},
    [
      { maDK, checked: true },
      ...(oldMaDK ? [{ maDK: oldMaDK, checked: false }] : []),
    ],
  );
}
