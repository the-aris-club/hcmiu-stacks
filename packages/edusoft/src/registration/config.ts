import { EdusoftError } from '../errors';

export interface RegistrationControls {
  filterByCourse: string;
  filterByFacultyOrClass: string;
  saveRegistration: string;
  deleteSelected: string;
  saveWish: string;
}

export interface RegistrationMessages {
  vuotTC: string;
  trungTKBChoPhep: string;
  trungTKBKChoPhep: string;
  xoaKhongHopLe: string;
  confirmXoa: string;
  confirmXoaTatCa: string;
  nhapDKLoc: string;
  serverBusy: string;
  hinhThucDongHP: string;
  hoiDongHP: string;
  trungMonNC: string;
  waitingCheck: string;
  errorOutOffTime: string;
  errorChuyenNganhChinh: string;
  errorChuyenNganhChuyenSau: string;
  errorCaiThienDiemD: string;
  errorCaiThienHocKy: string;
  errorMucDoTrungTKB0: string;
  errorMucDoTrungTKB1: string;
  errorTrungLichThiCam: string;
  errorTrungLichThiLuaChon: string;
  errorTrungLichThiVuot: string;
  textKhongTheXoa: string;
  textKhongMoMH: string;
  errorGioiHanSTC: string;
  errorGioiHanSoTCThayDoi: string;
}

export interface RegistrationConfig {
  buttons: RegistrationControls;
  messages: RegistrationMessages;
  mondphoc: number;
  raw: string[];
}

/** Literal 32-field configuration observed in LoadDSKhoaLop_load('...') on /Default.aspx?page=dkmonhoc. */
export const OBSERVED_REGISTRATION_CONFIG_VALUES: readonly string[] = [
  'Lọc >>',
  'Lọc >>',
  'Lưu Đăng Ký',
  'Xóa',
  'Lưu',
  'Thông báo: số môn đăng ký vượt số tín chỉ tối đa cho phép trong học kỳ!',
  'Thông báo: Môn học vừa chọn bị trùng thời khóa biểu. Vẫn tiếp tục chọn?',
  'Thông báo: Môn học vừa chọn bị trùng TKB, không được phép chọn!',
  'Thông báo: Không có môn học nào được chọn để xóa!',
  'Xác nhận xóa các môn đã chọn?',
  'Xác nhận xóa tất cả các môn đã đăng ký?',
  'Vui lòng nhập vào điều kiện cần lọc!',
  'Server đang bận, vui lòng đợi chọn lưu lại lần nữa!',
  '0',
  'Bạn có muốn đóng 0% học phí cho lần đầu, nếu đóng 100% chọn Cancle   ',
  'Không được phép đăng ký môn học trùng với môn niên chế (môn bắt buộc học)',
  'Vui lòng đợi trong khi môn trước được kiểm tra',
  'Ngoài thời gian cho phép đăng ký môn học!',
  'Môn học vừa chọn nằm ngoài chuyên ngành chuyên sâu chuyên ngành chính của sinh viên',
  'Môn học vừa chọn nằm ngoài chuyên ngành chuyên sâu chuyên ngành 2 của sinh viên',
  'Môn đăng ký học cải thiện cần có điểm tổng kết môn lớn hơn D',
  'Môn đăng ký học cải thiện cần có điểm tổng kết môn lớn hơn D và số chênh lệch học kỳ tính đến học kỳ hiện tại là ',
  'Môn học vừa chọn bị trùng tổng số tiết với TKB cũ là ',
  ' tổng số tiết.Vẫn tiếp tục chọn',
  'Môn vừa đăng ký bị trùng lịch thi với môn đã chọn trước đó, không thể chọn!',
  'Môn vừa chọn trùng lịch thi với môn chọn trước đó, vẫn tiếp tục lưu ?',
  'Môn vừa đăng ký bị trùng lịch thi với môn đã chọn trước đó, vượt quá số cho phép trùng tối đa ',
  'Đã qua thời gian đăng ký, không thể xóa',
  '(Không có môn học được mở)',
  'Không đủ số tín chỉ đăng ký tích lũy (hoặc đạt tích lũy) để đăng ký môn ',
  'Không thể thay đổi kqdk vượt quá phạm vi số tín chỉ max quy định trong đợt đăng ký 0',
  '0',
];

function valueAt(values: readonly string[], index: number): string {
  return values[index] ?? '';
}

export function createRegistrationConfig(values: readonly string[]): RegistrationConfig {
  if (values.length < 32) {
    throw new EdusoftError(`Registration configuration needs 32 fields, received ${values.length}`);
  }
  return {
    buttons: {
      filterByCourse: valueAt(values, 0),
      filterByFacultyOrClass: valueAt(values, 1),
      saveRegistration: valueAt(values, 2),
      deleteSelected: valueAt(values, 3),
      saveWish: valueAt(values, 4),
    },
    messages: {
      vuotTC: valueAt(values, 5),
      trungTKBChoPhep: valueAt(values, 6),
      trungTKBKChoPhep: valueAt(values, 7),
      xoaKhongHopLe: valueAt(values, 8),
      confirmXoa: valueAt(values, 9),
      confirmXoaTatCa: valueAt(values, 10),
      nhapDKLoc: valueAt(values, 11),
      serverBusy: valueAt(values, 12),
      hinhThucDongHP: valueAt(values, 13),
      hoiDongHP: valueAt(values, 14),
      trungMonNC: valueAt(values, 15),
      waitingCheck: valueAt(values, 16),
      errorOutOffTime: valueAt(values, 17),
      errorChuyenNganhChinh: valueAt(values, 18),
      errorChuyenNganhChuyenSau: valueAt(values, 19),
      // The client hard-codes this text; resArr[20] is ignored.
      errorCaiThienDiemD: 'Môn học cải thiện không thỏa quy chế',
      errorCaiThienHocKy: valueAt(values, 21),
      errorMucDoTrungTKB0: valueAt(values, 22),
      errorMucDoTrungTKB1: valueAt(values, 23),
      errorTrungLichThiCam: valueAt(values, 24),
      errorTrungLichThiLuaChon: valueAt(values, 25),
      errorTrungLichThiVuot: valueAt(values, 26),
      textKhongTheXoa: valueAt(values, 27),
      textKhongMoMH: valueAt(values, 28),
      errorGioiHanSTC: valueAt(values, 29),
      errorGioiHanSoTCThayDoi: valueAt(values, 30),
    },
    mondphoc: Number.parseInt(valueAt(values, 31), 10) || 0,
    raw: [...values],
  };
}

export const DEFAULT_REGISTRATION_CONFIG: RegistrationConfig = createRegistrationConfig(OBSERVED_REGISTRATION_CONFIG_VALUES);

function decodeJsSingleQuoted(literal: string): string {
  return literal.replace(/\\(.)/g, (_match, character: string) => {
    if (character === 'n') return '\n';
    if (character === 'r') return '\r';
    if (character === 't') return '\t';
    return character;
  });
}

export function parseRegistrationConfig(html: string): RegistrationConfig | null {
  const match = /LoadDSKhoaLop_load\(\s*'((?:\\'|[^'])*)'\s*\)/.exec(html);
  if (!match) return null;
  const decoded = decodeJsSingleQuoted(match[1] ?? '');
  const values = decoded.split('|');
  if (values.length < 32) return null;
  return createRegistrationConfig(values);
}
