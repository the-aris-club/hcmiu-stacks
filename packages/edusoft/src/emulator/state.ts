import type { CatalogRow, CatalogScheduleLine } from '../registration/catalog';
import { catalogCheckboxValueFromFields } from '../registration/catalog';
import type { RegisteredCourse } from '../registration/flows';
import { DEFAULT_REGISTRATION_CONFIG, createRegistrationConfig, type RegistrationConfig } from '../registration/config';

export interface EmulatorMenuItem {
  slug: string;
  label: string;
}

export const EMULATOR_MENU: readonly EmulatorMenuItem[] = [
  { slug: 'gioithieu', label: 'TRANG CHỦ' },
  { slug: 'dkmonhoc', label: 'ĐĂNG KÝ MÔN HỌC' },
  { slug: 'thoikhoabieu', label: 'XEM TKB' },
  { slug: 'xemlichthi', label: 'LỊCH THI CUỐI KỲ' },
  { slug: 'xemlichthigk', label: 'LỊCH THI GIỮA KỲ' },
  { slug: 'xemhocphi', label: 'XEM HỌC PHÍ' },
  { slug: 'xemdiemthi', label: 'XEM ĐIỂM' },
  { slug: 'ctdtkhoisv', label: 'XEM CTĐT' },
  { slug: 'xemmontienquyet', label: 'XEM MÔN TQ' },
  { slug: 'thaydoittcn', label: 'SỬA TT CÁ NHÂN' },
  { slug: 'ykiensinhvien', label: 'GÓP Ý KIẾN' },
  { slug: 'hddt', label: 'HÓA ĐƠN ĐIỆN TỬ' },
];

export interface SyntheticStudent {
  username: string;
  password: string;
  maSV: string;
  hoTen: string;
  phai: string;
  noiSinh: string;
  khoa: string;
  heDaoTao: string;
  khoaHoc: string;
  coVanHocTap: string;
  phone1: string;
  phone2: string;
  email1: string;
  email2: string;
  majorCode: string;
  cohort: string;
}

export const DEFAULT_SYNTHETIC_STUDENT: SyntheticStudent = {
  username: 'student.demo',
  password: 'demo-pass-1234',
  maSV: 'SE000001',
  hoTen: 'Nguyễn Văn Demo',
  phai: 'Nam',
  noiSinh: 'TP. Hồ Chí Minh',
  khoa: 'Công nghệ Thông tin',
  heDaoTao: 'Đại học chính quy',
  khoaHoc: '2023',
  coVanHocTap: 'TS. Nguyễn Thị Demo',
  phone1: '0900000001',
  phone2: '0900000002',
  email1: 'student.demo@example.invalid',
  email2: 'student.demo.alt@example.invalid',
  majorCode: 'ITCS25IU11',
  cohort: 'ITCS23',
};

export interface CourseRuleSet {
  onlineCourse?: boolean;
  autoMessage?: string;
  outsideWindow?: boolean;
  vuotTC?: boolean;
  vuotTCNganh2?: boolean;
  major1Invalid?: boolean;
  major2Invalid?: boolean;
  creditBoundInvalid?: boolean;
  creditChangeInvalid?: boolean;
  electiveGroupInvalid?: boolean;
  nhomTuChon?: string;
  monCaiThien?: boolean;
  caiThienErrorCode?: string;
  xetDienDK?: string;
  monDPH?: string;
  monTQ?: string;
  canhBaoCTDTKhoi?: string;
  trungTKB?: string;
  trungTKBLevel?: string;
  overlapPeriods?: string;
  overlapPercent?: string;
  warningCoSo?: string;
  khacCoSo?: string;
  trungLichThi?: string;
  monSH?: string;
  oldMaDK?: string;
  blockUncheck?: boolean;
  fullMessage?: string;
  locked?: boolean;
}

export interface SyntheticCourse extends CatalogRow {
  facultyCode: string;
  majorCodes: string[];
  cohort: string;
  capacity: number;
  required: boolean;
  rules: CourseRuleSet;
}

export interface SyntheticCourseInput {
  maMH: string;
  tenMH: string;
  maNh?: string;
  maNh2?: string;
  sotc: number;
  strSoTCHP?: number;
  ngayThi?: string;
  tietBD?: number;
  soTiet?: number;
  soTCTichLuyToiThieuMonYeuCau?: number;
  choTrung?: string;
  soTCMinMonYeuCau?: number;
  maKhoiSinhVien?: string;
  maLop: string;
  soLuong: number;
  capacity: number;
  schedule?: CatalogScheduleLine[];
  facultyCode: string;
  majorCodes?: string[];
  cohort?: string;
  required?: boolean;
  rules?: CourseRuleSet;
  disabled?: boolean;
  index?: number;
}

export function makeMaDK(maMH: string, maNh: string, maNh2 = ''): string {
  return (maMH + maNh).padEnd(11, ' ') + (maNh2 || '').padEnd(2, ' ');
}

export function makeSyntheticCourse(input: SyntheticCourseInput, index = 0): SyntheticCourse {
  const maNh = input.maNh ?? '01';
  const maNh2 = input.maNh2 ?? '';
  const maDK = makeMaDK(input.maMH, maNh, maNh2);
  const sotc = input.sotc;
  const strSoTCHP = input.strSoTCHP ?? 0;
  const ngayThi = input.ngayThi ?? '01/01/0001';
  const tietBD = input.tietBD ?? 0;
  const soTiet = input.soTiet ?? 0;
  const soTCTichLuyToiThieuMonYeuCau = input.soTCTichLuyToiThieuMonYeuCau ?? 0;
  const choTrung = input.choTrung ?? ' ';
  const soTCMinMonYeuCau = input.soTCMinMonYeuCau ?? 0;
  const maKhoiSinhVien = input.maKhoiSinhVien ?? 'ITCS25IU11';
  const fields = [
    maDK,
    input.maMH,
    input.tenMH,
    maNh,
    String(sotc),
    String(strSoTCHP),
    ngayThi,
    String(tietBD),
    String(soTiet),
    String(soTCTichLuyToiThieuMonYeuCau),
    choTrung,
    String(soTCMinMonYeuCau),
    maKhoiSinhVien,
  ];
  const full = input.soLuong >= input.capacity;
  const disabled = input.disabled ?? full;
  return {
    index,
    maDK,
    maMH: input.maMH,
    tenMH: input.tenMH,
    maNh,
    maNh2,
    sotc,
    strSoTCHP,
    ngayThi,
    tietBD,
    soTiet,
    soTCTichLuyToiThieuMonYeuCau,
    choTrung,
    soTCMinMonYeuCau,
    maKhoiSinhVien,
    fields,
    disabled,
    checkboxId: 'chk_' + maDK,
    maLop: input.maLop,
    soLuong: String(input.soLuong),
    trangThai: disabled ? 'Hết chỗ' : String(input.capacity),
    schedule: input.schedule ?? [],
    facultyCode: input.facultyCode,
    majorCodes: input.majorCodes ?? [maKhoiSinhVien],
    cohort: input.cohort ?? 'ITCS23',
    capacity: input.capacity,
    required: input.required ?? false,
    rules: input.rules ?? {},
  };
}

function line(
  weekday: string,
  startPeriod: number,
  periods: number,
  room: string,
  lecturer = 'GV Demo',
  dateRange = '18/01/2027--15/06/2027',
): CatalogScheduleLine {
  return {
    marker: '*',
    weekday,
    startPeriod: String(startPeriod),
    periods: String(periods),
    room,
    lecturer,
    dateRange,
  };
}

export const DEFAULT_SYNTHETIC_COURSES: readonly SyntheticCourse[] = [
  makeSyntheticCourse({
    maMH: 'IT001IU',
    tenMH: 'Introduction to Programming',
    maNh: '01',
    sotc: 4,
    ngayThi: '25/01/2027',
    tietBD: 1,
    soTiet: 90,
    maLop: 'ITIT23CE01',
    soLuong: 12,
    capacity: 35,
    schedule: [line('Thứ Hai', 1, 3, 'A1.409')],
    facultyCode: 'IT',
    majorCodes: ['ITCS25IU11', 'ITCS23IU11'],
    cohort: 'ITCS23',
  }),
  makeSyntheticCourse({
    maMH: 'IT002IU',
    tenMH: 'Web Application Development',
    maNh: '01',
    sotc: 4,
    ngayThi: '27/01/2027',
    tietBD: 4,
    soTiet: 90,
    maLop: 'ITIT23CE01',
    soLuong: 8,
    capacity: 30,
    schedule: [line('Thứ Ba', 4, 3, 'A2.205')],
    facultyCode: 'IT',
    majorCodes: ['ITCS25IU11', 'ITCS23IU11'],
    cohort: 'ITCS23',
    rules: { onlineCourse: true },
  }),
  makeSyntheticCourse({
    maMH: 'IT003IU',
    tenMH: 'Data Structures and Algorithms',
    maNh: '01',
    maNh2: '01',
    sotc: 4,
    ngayThi: '29/01/2027',
    tietBD: 1,
    soTiet: 90,
    maLop: 'ITIT23CE01',
    soLuong: 20,
    capacity: 35,
    schedule: [line('Thứ Tư', 1, 3, 'A1.101')],
    facultyCode: 'IT',
    majorCodes: ['ITCS25IU11', 'ITCS23IU11'],
    cohort: 'ITCS23',
    rules: { trungTKB: '1', trungTKBLevel: '1', overlapPeriods: '1-3', overlapPercent: '35' },
  }),
  makeSyntheticCourse({
    maMH: 'IT004IU',
    tenMH: 'Database Systems',
    maNh: '02',
    sotc: 4,
    ngayThi: '25/01/2027',
    tietBD: 1,
    soTiet: 120,
    maLop: 'ITIT23CE01',
    soLuong: 15,
    capacity: 35,
    schedule: [line('Thứ Năm', 4, 3, 'A3.301')],
    facultyCode: 'IT',
    majorCodes: ['ITCS25IU11', 'ITCS23IU11'],
    cohort: 'ITCS23',
    rules: { trungLichThi: 'choluachon' },
  }),
  makeSyntheticCourse({
    maMH: 'IT005IU',
    tenMH: 'Software Engineering Project',
    maNh: '01',
    sotc: 4,
    ngayThi: '02/02/2027',
    tietBD: 7,
    soTiet: 120,
    maLop: 'ITIT23CE02',
    soLuong: 30,
    capacity: 30,
    schedule: [line('Thứ Sáu', 7, 3, 'A4.201')],
    facultyCode: 'IT',
    majorCodes: ['ITCS25IU11', 'ITCS23IU11'],
    cohort: 'ITCS23',
    rules: { fullMessage: 'Môn học đã đầy, không thể đăng ký!' },
  }),
  makeSyntheticCourse({
    maMH: 'IT006IU',
    tenMH: 'Object-Oriented Programming',
    maNh: '01',
    sotc: 4,
    ngayThi: '03/02/2027',
    tietBD: 4,
    soTiet: 90,
    maLop: 'ITIT23CE01',
    soLuong: 18,
    capacity: 35,
    schedule: [line('Thứ Hai', 4, 3, 'A1.410')],
    facultyCode: 'IT',
    majorCodes: ['ITCS25IU11', 'ITCS23IU11'],
    cohort: 'ITCS23',
    rules: { monCaiThien: true, caiThienErrorCode: '0' },
  }),
  makeSyntheticCourse({
    maMH: 'IT007IU',
    tenMH: 'Operating Systems',
    maNh: '01',
    sotc: 4,
    ngayThi: '04/02/2027',
    tietBD: 1,
    soTiet: 90,
    maLop: 'ITIT23CE01',
    soLuong: 14,
    capacity: 35,
    schedule: [line('Thứ Ba', 1, 3, 'A2.210')],
    facultyCode: 'IT',
    majorCodes: ['ITCS25IU11', 'ITCS23IU11'],
    cohort: 'ITCS23',
    rules: { monTQ: 'Môn học yêu cầu tiên quyết IT001IU' },
  }),
  makeSyntheticCourse({
    maMH: 'IT008IU',
    tenMH: 'IT Project Management',
    maNh: '01',
    sotc: 3,
    ngayThi: '05/02/2027',
    tietBD: 7,
    soTiet: 90,
    maLop: 'ITIT23CE02',
    soLuong: 22,
    capacity: 35,
    schedule: [line('Thứ Sáu', 1, 2, 'A4.210')],
    facultyCode: 'IT',
    majorCodes: ['ITCS25IU11', 'ITCS23IU11'],
    cohort: 'ITCS23',
  }),
  makeSyntheticCourse({
    maMH: 'IT009IU',
    tenMH: 'Computer Networks',
    maNh: '01',
    sotc: 3,
    ngayThi: '06/02/2027',
    tietBD: 4,
    soTiet: 90,
    maLop: 'ITIT23CE02',
    soLuong: 19,
    capacity: 35,
    schedule: [line('Thứ Năm', 1, 2, 'A3.105')],
    facultyCode: 'IT',
    majorCodes: ['ITCS25IU11', 'ITCS23IU11'],
    cohort: 'ITCS23',
    rules: { trungTKB: '1', trungTKBLevel: '2' },
  }),
  makeSyntheticCourse({
    maMH: 'BA001IU',
    tenMH: 'Principles of Marketing',
    maNh: '02',
    sotc: 3,
    ngayThi: '08/02/2027',
    tietBD: 1,
    soTiet: 90,
    maLop: 'BABA23CE01',
    soLuong: 10,
    capacity: 40,
    schedule: [line('Thứ Ba', 7, 3, 'B1.201')],
    facultyCode: 'BA',
    majorCodes: ['BABA25IU11'],
    cohort: 'BABA23',
  }),
  makeSyntheticCourse({
    maMH: 'EN001IU',
    tenMH: 'Academic Writing',
    maNh: '01',
    sotc: 2,
    ngayThi: '09/02/2027',
    tietBD: 4,
    soTiet: 60,
    maLop: 'ENEN23CE01',
    soLuong: 15,
    capacity: 30,
    schedule: [line('Thứ Tư', 7, 2, 'C1.101')],
    facultyCode: 'EN',
    majorCodes: ['ITCS25IU11', 'BABA25IU11'],
    cohort: 'ITCS23',
  }),
  makeSyntheticCourse({
    maMH: 'MA001IU',
    tenMH: 'Calculus 1',
    maNh: '01',
    maNh2: '01',
    sotc: 4,
    ngayThi: '10/02/2027',
    tietBD: 7,
    soTiet: 90,
    maLop: 'MAMA23CE01',
    soLuong: 30,
    capacity: 40,
    schedule: [line('Thứ Năm', 7, 3, 'D1.101')],
    facultyCode: 'MA',
    majorCodes: ['ITCS25IU11', 'BABA25IU11'],
    cohort: 'ITCS23',
  }),
];

export interface SyntheticRegisteredCourse extends RegisteredCourse {
  locked: boolean;
}

export interface SyntheticWish {
  maMonHoc: string;
  maNhom: string;
  maTo: string;
  buoi: string;
  createdAt: number;
}

export interface SyntheticFeedback {
  id: number;
  subject: string;
  category: string;
  content: string;
  answer: string;
  createdAt: string;
}

export interface UserRegistrationState {
  registered: SyntheticRegisteredCourse[];
  wishes: SyntheticWish[];
  saved: boolean;
  duplicateGroupMessage: string;
  saveWarningMessage: string;
  serverBusy: boolean;
  commitWarningMessage: string;
  registrationType: string;
}

export interface SyntheticInvoice {
  stt: string;
  kyHieu: string;
  mauSo: string;
  soHoaDon: string;
  ngayLap: string;
  noiDung: string;
  soTien: string;
  trangThai: string;
}

export interface SyntheticSession {
  id: string;
  username: string;
  createdAt: number;
}

export interface SyntheticNewsItem {
  id: string;
  title: string;
  date: string;
  body: string;
}

export interface SyntheticNotification {
  id: string;
  sender: string;
  subject: string;
  date: string;
}

export const DEFAULT_SYNTHETIC_NEWS: readonly SyntheticNewsItem[] = [
  {
    id: '1001',
    title: 'Thông báo đăng ký môn học',
    date: '01/01/2027',
    body: 'Sinh viên đăng ký môn học theo kế hoạch của nhà trường.',
  },
  {
    id: '1002',
    title: 'Thông báo lịch thi',
    date: '02/01/2027',
    body: 'Lịch thi được cập nhật trên trang lịch thi.',
  },
];

export interface EdusoftEmulatorOptions {
  students?: SyntheticStudent[];
  courses?: SyntheticCourse[];
  maxCredits?: number;
  mondphoc?: number;
  registrationConfigValues?: readonly string[];
  invoices?: SyntheticInvoice[];
  initialFeedback?: SyntheticFeedback[];
  news?: SyntheticNewsItem[];
  notifications?: SyntheticNotification[];
  now?: () => number;
  sessionId?: () => string;
}

export function registeredFromCourse(course: SyntheticCourse, overrides: Partial<SyntheticRegisteredCourse> = {}): SyntheticRegisteredCourse {
  return {
    index: 1,
    maDK: course.maDK,
    maMH: course.maMH,
    tenMH: course.tenMH,
    maNh: course.maNh,
    maNh2: course.maNh2,
    sotc: course.sotc,
    strSoTCHP: course.strSoTCHP,
    displayAmount1: '00',
    displayAmount2: '',
    displayAmount3: '00',
    status: course.required ? ' Bắt buộc phải học' : ' Đã đăng ký',
    checkboxId: 'chk_' + course.maDK,
    disabled: course.required || course.rules.locked === true,
    locked: course.required || course.rules.locked === true,
    ...overrides,
  };
}

export class EdusoftEmulatorStore {
  readonly students: SyntheticStudent[];
  readonly courses: SyntheticCourse[];
  readonly sessions = new Map<string, SyntheticSession>();
  readonly registrations = new Map<string, UserRegistrationState>();
  readonly feedbacks = new Map<string, SyntheticFeedback[]>();
  readonly invoices: SyntheticInvoice[];
  readonly news: SyntheticNewsItem[];
  readonly notifications: SyntheticNotification[];
  readonly maxCredits: number;
  readonly mondphoc: number;
  readonly registrationConfig: RegistrationConfig;
  readonly configValues: readonly string[];
  readonly now: () => number;
  private readonly generateSessionId: () => string;
  private feedbackSequence = 1;

  constructor(options: EdusoftEmulatorOptions = {}) {
    this.students = (options.students ?? [DEFAULT_SYNTHETIC_STUDENT]).map((student) => ({ ...student }));
    this.courses = (options.courses ?? DEFAULT_SYNTHETIC_COURSES).map((course, index) => ({
      ...course,
      fields: [...course.fields],
      index,
      checkboxId: 'chk_' + course.maDK,
    }));
    this.maxCredits = options.maxCredits ?? 24;
    this.mondphoc = options.mondphoc ?? 0;
    this.configValues = options.registrationConfigValues ?? DEFAULT_REGISTRATION_CONFIG.raw;
    const parsedConfig = createRegistrationConfig(this.configValues);
    this.registrationConfig = {
      ...parsedConfig,
      raw: [...this.configValues],
      mondphoc: this.mondphoc,
    };
    this.invoices = [...(options.invoices ?? [])];
    this.news = [...(options.news ?? DEFAULT_SYNTHETIC_NEWS)];
    this.notifications = [...(options.notifications ?? [])];
    this.now = options.now ?? (() => Date.now());
    this.generateSessionId = options.sessionId ?? (() => Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2));
    for (const student of this.students) {
      this.feedbacks.set(student.username, (options.initialFeedback ?? []).map((item) => ({ ...item })));
    }
  }

  get student(): SyntheticStudent {
    return this.students[0] as SyntheticStudent;
  }

  findStudentByCredentials(username: string, password: string): SyntheticStudent | null {
    return this.students.find((student) => student.username === username && student.password === password) ?? null;
  }

  createSession(username: string): SyntheticSession {
    let id = this.generateSessionId();
    while (this.sessions.has(id)) id = this.generateSessionId() + 'x';
    const session: SyntheticSession = { id, username, createdAt: this.now() };
    this.sessions.set(id, session);
    return session;
  }

  getSession(id: string | null | undefined): SyntheticSession | null {
    if (!id) return null;
    return this.sessions.get(id) ?? null;
  }

  removeSession(id: string): void {
    this.sessions.delete(id);
  }

  findStudent(username: string): SyntheticStudent | undefined {
    return this.students.find((student) => student.username === username);
  }

  getUserRegistration(username: string): UserRegistrationState {
    let state = this.registrations.get(username);
    if (!state) {
      state = {
        registered: [],
        wishes: [],
        saved: false,
        duplicateGroupMessage: '',
        saveWarningMessage: '',
        serverBusy: false,
        commitWarningMessage: '',
        registrationType: '0',
      };
      this.registrations.set(username, state);
    }
    return state;
  }

  getUserFeedback(username: string): SyntheticFeedback[] {
    let list = this.feedbacks.get(username);
    if (!list) {
      list = [];
      this.feedbacks.set(username, list);
    }
    return list;
  }

  addFeedback(username: string, input: { subject: string; category: string; content: string }): SyntheticFeedback {
    const now = new Date(this.now());
    const pad = (value: number): string => String(value).padStart(2, '0');
    const createdAt = pad(now.getDate()) + '/' + pad(now.getMonth() + 1) + '/' + now.getFullYear() + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes());
    const feedback: SyntheticFeedback = {
      id: this.feedbackSequence++,
      subject: input.subject,
      category: input.category,
      content: input.content,
      answer: '',
      createdAt,
    };
    this.getUserFeedback(username).push(feedback);
    return feedback;
  }

  findCourse(maDK: string): SyntheticCourse | undefined {
    return this.courses.find((course) => course.maDK === maDK) ?? undefined;
  }

  courseToRegistered(course: SyntheticCourse): SyntheticRegisteredCourse {
    return registeredFromCourse(course);
  }
}
