import { escapeHtml } from '../html';
import {
  DEFAULT_SYNTHETIC_NEWS,
  EMULATOR_MENU,
  type SyntheticCourse,
  type SyntheticInvoice,
  type SyntheticNewsItem,
  type SyntheticNotification,
  type SyntheticStudent,
  EdusoftEmulatorStore,
} from './state';

const esc = (value: string): string => escapeHtml(value);
const BS = String.fromCharCode(92);
let tokenSequence = 1;

export function fullControl(local: string): string {
  return 'ctl00$ContentPlaceHolder1$ctl00$' + local;
}

export function controlId(local: string): string {
  return 'ContentPlaceHolder1_ctl00_' + local;
}

function hiddenField(name: string, value: string): string {
  return '<input type="hidden" name="' + name + '" id="' + name + '" value="' + esc(value) + '" />';
}

export function hiddenFields(): string {
  const sequence = tokenSequence++;
  const viewState = Buffer.from('emulator-viewstate-' + sequence).toString('base64');
  const validation = Buffer.from('emulator-eventvalidation-' + sequence).toString('base64');
  return hiddenField('__EVENTTARGET', '') +
    hiddenField('__EVENTARGUMENT', '') +
    hiddenField('__VIEWSTATE', viewState) +
    hiddenField('__VIEWSTATEGENERATOR', 'EMULATOR') +
    hiddenField('__EVENTVALIDATION', validation);
}

export function formOpen(action: string): string {
  return '<form method="post" action="' + esc(action) + '" id="form1" enctype="multipart/form-data">' + hiddenFields();
}

export function formClose(): string {
  return '</form>';
}

export function autoPostBackAttr(target: string, event = 'onchange'): string {
  return ' ' + event + '="javascript:setTimeout(&#39;__doPostBack(' + BS + '&#39;' + esc(target) + BS + '&#39;,' + BS + '&#39;' + BS + '&#39;)&#39;, 0)"';
}

function postBackCall(target: string): string {
  const q = String.fromCharCode(39);
  return q + target + q + ',' + q + q;
}

function linkButton(target: string, label: string, id: string, text?: string): string {
  return '<a id="' + id + '" href="javascript:__doPostBack(' + postBackCall(target) + ')">' + esc(text ?? label) + '</a>';
}

export function renderLoginPage(options: { error?: string; errorCode?: string } = {}): string {
  const error = options.error
    ? '<span id="ContentPlaceHolder1_ctl00_ucDangNhap_lblError" class="error">' + esc(options.error) + '</span>'
    : '';
  return '<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8" /><title>Edusoft HCMIU - Đăng nhập</title></head><body>' +
    '<div class="login-wrapper"><h2>HỆ THỐNG QUẢN LÝ ĐÀO TẠO EDUSOFT</h2>' +
    '<form method="post" action="./Default.aspx" id="form1" enctype="multipart/form-data">' +
    hiddenFields() +
    '<div><label for="ContentPlaceHolder1_ctl00_ucDangNhap_txtTaiKhoa">Tài khoản</label>' +
    '<input type="text" name="ctl00$ContentPlaceHolder1$ctl00$ucDangNhap$txtTaiKhoa" id="ContentPlaceHolder1_ctl00_ucDangNhap_txtTaiKhoa" value="" /></div>' +
    '<div><label for="ContentPlaceHolder1_ctl00_ucDangNhap_txtMatKhau">Mật khẩu</label>' +
    '<input type="password" name="ctl00$ContentPlaceHolder1$ctl00$ucDangNhap$txtMatKhau" id="ContentPlaceHolder1_ctl00_ucDangNhap_txtMatKhau" value="" /></div>' +
    error +
    '<div><input type="submit" name="ctl00$ContentPlaceHolder1$ctl00$ucDangNhap$btnDangNhap" id="ContentPlaceHolder1_ctl00_ucDangNhap_btnDangNhap" value="Đăng nhập" /></div>' +
    '</form>' +
    '<p><a href="Default.aspx?page=gioithieu">Giới thiệu</a></p>' +
    '</div></body></html>';
}

export interface LayoutOptions {
  title: string;
  slug: string;
  body: string;
  student: SyntheticStudent;
  message?: string;
}

export function renderLayout(options: LayoutOptions): string {
  const menu = EMULATOR_MENU.map((item) =>
    '<a href="Default.aspx?page=' + encodeURIComponent(item.slug) + '">' + esc(item.label) + '</a>',
  ).join(' | ');
  const headerLinks = linkButton('ctl00$Header1$Logout1$lbtnThongBao', 'Thông báo', 'ctl00_Header1_Logout1_lbtnThongBao', 'Thông báo') +
    ' | ' + linkButton('ctl00$Header1$Logout1$lbtnChangePass', 'Đổi mật khẩu', 'ctl00_Header1_Logout1_lbtnChangePass', 'Đổi mật khẩu') +
    ' | ' + linkButton('ctl00$Header1$Logout1$lbtnLogOut', 'Đăng xuất', 'ctl00_Header1_Logout1_lbtnLogOut', 'Đăng xuất');
  const message = options.message
    ? '<div id="ContentPlaceHolder1_ctl00_lblThongBao" class="message">' + esc(options.message) + '</div>'
    : '';
  return '<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8" /><title>' + esc(options.title) + ' - Edusoft HCMIU</title></head><body>' +
    '<div id="header"><div class="user">Xin chào: ' + esc(options.student.hoTen) + ' (' + esc(options.student.maSV) + ')</div><div class="header-links">' + headerLinks + '</div></div>' +
    '<div id="menu">' + menu + '</div>' +
    message +
    options.body +
    '<div id="footer">Copyright © 2009 Edusoft (emulator synthetic page)</div>' +
    '</body></html>';
}

export function renderHomePage(student: SyntheticStudent, store?: EdusoftEmulatorStore): string {
  const news = store?.news ?? DEFAULT_SYNTHETIC_NEWS;
  const sections = Array.from({ length: 6 }, (_, index) => {
    const items = index === 1 ? [] : news.filter((_, itemIndex) => itemIndex % 4 === index % 4);
    const rows = items.map((item) =>
      '<tr><td><a href="default.aspx?page=chitietthongtin&id=' + esc(item.id) + '">' + esc(item.title) + '... (' + esc(item.date) + ')</a>' +
      '<span class="NgayTitle">(' + esc(item.date) + ')</span></td></tr>',
    ).join('');
    const allLink = index === 0
      ? '<a href="default.aspx?page=danhsachthongtin&type=0">Xem tất cả</a>'
      : index === 2
        ? '<a href="default.aspx?page=danhsachthongtin&type=1">Xem tất cả</a>'
        : '';
    const fallbackRow = rows || '<tr><td>&nbsp;</td></tr>';
    return '<table id="ContentPlaceHolder1_ctl00_tbViTri' + String(index) + '" class="classTable">' + fallbackRow +
      (allLink ? '<tr><td>' + allLink + '</td></tr>' : '') + '</table>';
  }).join('');
  const body = '<div id="content"><form method="post" action="./Default.aspx?page=gioithieu" id="form1" enctype="multipart/form-data">' +
    hiddenFields() + sections +
    '<p><a href="Default.aspx?page=thongtinsp">About</a></p></form></div>';
  return renderLayout({ title: 'Giới thiệu', slug: 'gioithieu', body, student });
}

function renderOptions(options: Array<{ value: string; label: string }>, selected: string): string {
  return options.map((option) =>
    '<option value="' + esc(option.value) + '"' + (option.value === selected ? ' selected="selected"' : '') + '>' + esc(option.label) + '</option>',
  ).join('');
}

export interface SchedulePageOptions {
  semester?: string;
  type?: string;
  week?: string;
}

const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
const WEEKDAY_HEADERS = ['THỨ HAI', 'THỨ BA', 'THỨ TƯ', 'THỨ NĂM', 'THỨ SÁU', 'THỨ BẢY', 'CHỦ NHẬT'];

function ddriveTip(course: SyntheticCourse, line: SyntheticCourse['schedule'][number]): string {
  const args = [
    course.maLop,
    course.tenMH,
    course.maMH + ' nhóm ' + course.maNh + ' ',
    line.weekday,
    String(course.sotc),
    line.room,
    line.startPeriod,
    line.periods,
    line.lecturer,
    line.dateRange.split('--')[0] ?? '',
    line.dateRange.split('--')[1] ?? '',
    '',
    '420',
    'ctl00_rptTKB_' + course.maMH,
  ];
  return 'ddrivetip(' + args.map((value) => "'" + value.replace(/'/g, "\\'") + "'").join(',') + ')';
}

function renderScheduleGrid(courses: readonly SyntheticCourse[]): string {
  const rows = 12;
  const grid: Array<Array<{ rowspan: number; html: string; tip: string } | 'skip' | null>> = [];
  for (let r = 0; r < rows; r += 1) grid.push([null, null, null, null, null, null, null]);

  for (const course of courses) {
    for (const line of course.schedule) {
      const dayIndex = WEEKDAYS.indexOf(line.weekday);
      const start = Number.parseInt(line.startPeriod, 10);
      const span = Number.parseInt(line.periods, 10) || 1;
      if (dayIndex < 0 || !Number.isFinite(start) || start < 1 || start > rows) continue;
      const cellHtml = '<table class="nested-schedule"><tr><td>' + esc(course.tenMH) + '</td></tr>' +
        '<tr><td>lblp: ' + esc(line.room) + '</td></tr></table>';
      const targetRow = grid[start - 1];
      if (!targetRow) continue;
      targetRow[dayIndex] = { rowspan: span, html: cellHtml, tip: ddriveTip(course, line) };
      for (let extra = 1; extra < span && start - 1 + extra < rows; extra += 1) {
        const row = grid[start - 1 + extra];
        if (row) row[dayIndex] = 'skip';
      }
    }
  }

  const header = '<tr><td>&nbsp;</td>' + WEEKDAY_HEADERS.map((day) => '<td>' + day + '</td>').join('') + '</tr>';
  const bodyRows: string[] = [];
  for (let r = 0; r < rows; r += 1) {
    const cells: string[] = ['<td>Tiết ' + String(r + 1) + '</td>'];
    const gridRow = grid[r];
    if (!gridRow) continue;
    for (let day = 0; day < 7; day += 1) {
      const slot = gridRow[day];
      if (slot === 'skip') continue;
      if (!slot) {
        cells.push('<td>&nbsp;</td>');
      } else {
        cells.push('<td rowspan="' + String(slot.rowspan) + '" style="vertical-align:top" onmouseover="' + esc(slot.tip) + '">' + slot.html + '</td>');
      }
    }
    bodyRows.push('<tr>' + cells.join('') + '</tr>');
  }
  return '<table id="tblTKB" class="body-table" border="1" cellspacing="0" cellpadding="2">' + header + bodyRows.join('') + '</table>';
}

export function scheduleWeekOptions(): Array<{ value: string; label: string; number: number }> {
  const options: Array<{ value: string; label: string; number: number }> = [];
  const startMs = Date.UTC(2027, 0, 25);
  for (let offset = 0; offset < 22; offset += 1) {
    const number = 22 + offset;
    const start = new Date(startMs + offset * 7 * 86_400_000);
    const end = new Date(startMs + (offset * 7 + 6) * 86_400_000);
    const fmt = (date: Date): string => {
      const dd = String(date.getUTCDate()).padStart(2, '0');
      const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
      return dd + '/' + mm + '/' + date.getUTCFullYear();
    };
    const label = 'Tuần ' + String(number) + ' [Từ ' + fmt(start) + ' -- Đến ' + fmt(end) + ']';
    options.push({ value: label, label, number });
  }
  return options;
}

export function weekNumberFromValue(value: string): number | null {
  const match = /(\d+)/.exec(value);
  return match ? Number.parseInt(match[1] ?? '', 10) : null;
}

export function renderSchedulePage(student: SyntheticStudent, store: EdusoftEmulatorStore, options: SchedulePageOptions = {}): string {
  const semester = options.semester ?? '20262';
  const type = options.type ?? '0';
  const rawWeek = options.week ?? '22';
  const requestedWeek = weekNumberFromValue(rawWeek) ?? 22;
  const numericWeekOptions = scheduleWeekOptions();
  const selectedWeekOption = numericWeekOptions.find((item) => item.number === requestedWeek) ?? numericWeekOptions[0];
  const weekOptions = numericWeekOptions.map((item) => ({ value: item.value, label: item.label }));
  const selectedWeek = selectedWeekOption?.value ?? '';
  const weekNumber = selectedWeekOption?.number ?? 22;
  const semesterOptions = [
    { value: '20262', label: 'Học kỳ 2 - Năm học 2026-2027' },
    { value: '20261', label: 'Học kỳ 1 - Năm học 2026-2027' },
    { value: '20253', label: 'Học kỳ 3 - Năm học 2025-2026' },
    { value: '20252', label: 'Học kỳ 2 - Năm học 2025-2026' },
  ];
  const typeOptions = [{ value: '0', label: 'TKB theo tuần' }, { value: '1', label: 'TKB học kỳ cá nhân' }];
  const registeredMaDK = new Set(store.getUserRegistration(student.username).registered.map((course) => course.maDK));
  const scheduledCourses = store.courses.filter((course) => registeredMaDK.has(course.maDK));
  const body = '<div id="content"><h2>THỜI KHÓA BIỂU</h2>' +
    '<form method="post" action="./Default.aspx?page=thoikhoabieu" id="form1" enctype="multipart/form-data">' + hiddenFields() +
    '<label for="' + controlId('ddlChonNHHK') + '">Học kỳ:</label>' +
    '<select name="' + fullControl('ddlChonNHHK') + '" id="' + controlId('ddlChonNHHK') + '"' + autoPostBackAttr(fullControl('ddlChonNHHK')) + '>' + renderOptions(semesterOptions, semester) + '</select> ' +
    '<label for="' + controlId('ddlLoai') + '">Loại:</label>' +
    '<select name="' + fullControl('ddlLoai') + '" id="' + controlId('ddlLoai') + '"' + autoPostBackAttr(fullControl('ddlLoai')) + '>' + renderOptions(typeOptions, type) + '</select> ' +
    '<label for="' + controlId('ddlTuan') + '">Tuần:</label>' +
    '<select name="' + fullControl('ddlTuan') + '" id="' + controlId('ddlTuan') + '"' + autoPostBackAttr(fullControl('ddlTuan')) + '>' + renderOptions(weekOptions, selectedWeek) + '</select> ' +
    '<input type="submit" name="' + fullControl('btnDt') + '" id="' + controlId('btnDt') + '" value="btnDt" />' +
    '<input type="submit" name="' + fullControl('btnTrangTruoc') + '" id="' + controlId('btnTrangTruoc') + '" value="btnTrangTruoc" />' +
    '<input type="submit" name="' + fullControl('btnTuanToi') + '" id="' + controlId('btnTuanToi') + '" value="btnTuanToi" />' +
    '<input type="submit" name="' + fullControl('btnTuanCuoi') + '" id="' + controlId('btnTuanCuoi') + '" value="btnTuanCuoi" />' +
    '<input type="button" name="InTKB" id="InTKB" value="In TKB" onclick="LoadDatatablePrint();" />' +
    '<input type="hidden" name="' + fullControl('hdSelectedSemester') + '" id="' + controlId('hdSelectedSemester') + '" value="' + esc(semester) + '" />' +
    '<div class="schedule-note"><span id="ContentPlaceHolder1_ctl00_lblNote">( Lưu ý: tuần ' + esc(String(weekNumber)) + ' tương ứng với tuần 1 của học kỳ, bắt đầu từ ngày 25/01/2027)</span></div>' +
    '<div class="schedule-note2"><span id="ContentPlaceHolder1_ctl00_lblNote2">lblNote2</span></div>' +
    renderScheduleGrid(scheduledCourses) +
    '</form></div>';
  return renderLayout({ title: 'Thời khóa biểu', slug: 'thoikhoabieu', body, student });
}

export interface GradeRowInput {
  maMH: string;
  tenMH: string;
  tc: number;
  qt: number;
  kt: number;
  thi: number;
  exercise: number;
  test: number;
  exam: number;
  overall10: number;
  letter: string;
}

function gradeRow(index: number, row: GradeRowInput): string {
  return '<tr class="row-diem"><td>' + String(index) + '</td><td>' + esc(row.maMH) + '</td><td>' + esc(row.tenMH) + '</td><td>' + String(row.tc) + '</td>' +
    '<td>' + String(row.qt) + '</td><td>' + String(row.kt) + '</td><td>' + String(row.thi) + '</td>' +
    '<td>' + row.exercise.toFixed(1) + '</td><td>' + row.test.toFixed(1) + '</td><td>' + row.exam.toFixed(1) + '</td>' +
    '<td>' + row.overall10.toFixed(1) + '</td><td>' + row.overall10.toFixed(1) + '</td><td>' + esc(row.letter) + '</td><td>' + esc(row.letter) + '</td></tr>';
}

function summaryRow(label: string, value: string): string {
  return '<tr class="row-diemTK"><td colspan="14">' + esc(label) + ': ' + esc(value) + '</td></tr>';
}

export function renderGradesPage(student: SyntheticStudent, semesterInput = ''): string {
  const rows: GradeRowInput[] = [
    { maMH: 'IT001IU', tenMH: 'Introduction to Programming', tc: 4, qt: 10, kt: 20, thi: 70, exercise: 8.5, test: 7.5, exam: 8.0, overall10: 8.0, letter: 'B' },
    { maMH: 'MA001IU', tenMH: 'Calculus 1', tc: 4, qt: 10, kt: 20, thi: 70, exercise: 7.0, test: 6.5, exam: 7.0, overall10: 6.9, letter: 'C' },
    { maMH: 'EN001IU', tenMH: 'Academic Writing', tc: 2, qt: 10, kt: 30, thi: 60, exercise: 8.0, test: 8.0, exam: 7.5, overall10: 7.7, letter: 'B' },
  ];
  const table = '<table id="tblDiem" class="body-table" border="1" cellspacing="0" cellpadding="2">' +
    '<tr><th>STT</th><th>Mã Môn</th><th>Tên Môn</th><th>TC</th><th>% QT</th><th>% KT</th><th>% Thi</th><th>Bài tập</th><th>Kiểm tra</th><th>Thi L1</th><th>TK1(10)</th><th>TK(10)</th><th>TK1(CH)</th><th>TK(CH)</th></tr>' +
    '<tr><td colspan="14">Học kỳ 1 - Năm học 2025-2026</td></tr>' +
    rows.map((row, index) => gradeRow(index + 1, row)).join('') +
    summaryRow('Điểm trung bình học kỳ hệ 10/100', '7.68') +
    summaryRow('Điểm trung bình học kỳ hệ 4', '3.3') +
    summaryRow('Điểm trung bình tích lũy', '7.52') +
    summaryRow('Điểm trung bình tích lũy (hệ 4)', '3.2') +
    summaryRow('Số tín chỉ đạt', '10') +
    summaryRow('Số tín chỉ tích lũy', '10') +
    summaryRow('Phân loại điểm trung bình HK', 'Khá') +
    '</table>';
  const body = '<div id="content"><h2>XEM ĐIỂM THI</h2>' +
    '<form method="post" action="./Default.aspx?page=xemdiemthi" id="form1" enctype="multipart/form-data">' + hiddenFields() +
    '<label for="' + controlId('txtChonHK') + '">Nhập học kỳ:</label>' +
    '<input type="text" name="' + fullControl('txtChonHK') + '" id="' + controlId('txtChonHK') + '" value="' + esc(semesterInput) + '" />' +
    '<input type="submit" name="' + fullControl('btnChonHK') + '" id="' + controlId('btnChonHK') + '" value="Xem" />' +
    '<a id="' + controlId('lnkChangeview') + '" href="javascript:__doPostBack(' + postBackCall(fullControl('lnkChangeview')) + ')">Xem theo học kỳ</a> ' +
    '<a id="' + controlId('lnkChangeview2') + '" href="javascript:__doPostBack(' + postBackCall(fullControl('lnkChangeview2')) + ')">Xem tất cả</a> ' +
    '<a href="Report/Report_xemDiemThi.aspx">In bảng điểm</a>' +
    '<input type="submit" name="' + fullControl('btnExport') + '" id="' + controlId('btnExport') + '" value="XUẤT FILE EXCEL" />' +
    table + '</form></div>';
  return renderLayout({ title: 'Xem điểm thi', slug: 'xemdiemthi', body, student });
}

function renderStudentInfoTable(student: SyntheticStudent): string {
  const rows: Array<[string, string]> = [
    ['Mã sinh viên', student.maSV],
    ['Tên sinh viên', student.hoTen],
    ['Phái', student.phai],
    ['Nơi sinh', student.noiSinh],
    ['Khoa', student.khoa],
    ['Hệ đào tạo', student.heDaoTao],
    ['Khóa học', student.khoaHoc],
    ['Cố vấn học tập', student.coVanHocTap],
    ['Lớp', student.cohort],
    ['Bậc đào tạo', 'Đại học'],
  ];
  return '<table class="student-info" border="1" cellspacing="0" cellpadding="2">' +
    rows.map(([label, value]) => '<tr><td>' + esc(label) + '</td><td>' + esc(value) + '</td></tr>').join('') +
    '</table>';
}

export function renderFinalExamsPage(student: SyntheticStudent, semester = '20261'): string {
  const semesterOptions = [{ value: '20261', label: '20261' }, { value: '20253', label: '20253' }, { value: '20252', label: '20252' }];
  const exams = [
    ['1', 'IT001IU', 'Introduction to Programming', '', '1', '25/01/2027', '07:30', '90', 'A1.409', 'Thi tập trung', 'Đợt 1'],
    ['2', 'IT004IU', 'Database Systems', '', '1', '25/01/2027', '07:30', '120', 'A3.301', 'Thi tập trung', 'Đợt 1'],
    ['3', 'MA001IU', 'Calculus 1', '', '1', '28/01/2027', '13:30', '90', 'D1.101', 'Thi tập trung', 'Đợt 1'],
  ];
  const htmlRows = exams.map((values) => '<tr>' + values.map((value) => '<td>' + esc(value) + '</td>').join('') + '</tr>').join('');
  const body = '<div id="content"><h2>LỊCH THI KẾT THÚC HỌC KỲ</h2>' +
    '<h4>In Lịch Thi</h4><a id="' + controlId('lkIN') + '" href="Report/ViewLichThi.aspx">In Lịch Thi</a>' +
    '<form method="post" action="./Default.aspx?page=xemlichthi" id="form1" enctype="multipart/form-data">' + hiddenFields() +
    renderStudentInfoTable(student) +
    '<label for="' + controlId('dropNHHK') + '">Học kỳ:</label>' +
    '<select name="' + fullControl('dropNHHK') + '" id="' + controlId('dropNHHK') + '"' + autoPostBackAttr(fullControl('dropNHHK')) + '>' + renderOptions(semesterOptions, semester) + '</select>' +
    '<table class="body-table" border="1" cellspacing="0" cellpadding="2">' +
    '<tr><th>STT</th><th>Mã Môn Học</th><th>Tên Môn Học</th><th>Ghép thi</th><th>Số Lượng</th><th>Ngày Thi</th><th>Giờ BĐ</th><th>Số phút</th><th>Phòng</th><th>Ghi chú</th><th>Đợt thi</th></tr>' +
    htmlRows + '</table></form></div>';
  return renderLayout({ title: 'Lịch thi', slug: 'xemlichthi', body, student });
}

export function renderMidtermExamsPage(student: SyntheticStudent): string {
  const exams = [
    ['1', 'IT001IU', 'Introduction to Programming', '', 'Tổ 01', '1', '16/03/2027', '09:30', '60', 'A1.409', 'Trắc nghiệm', 'Giữa kỳ'],
    ['2', 'IT002IU', 'Web Application Development', '', 'Tổ 02', '1', '18/03/2027', '13:30', '90', 'A2.205', 'Thực hành', 'Giữa kỳ'],
  ];
  const htmlRows = exams.map((values) => '<tr>' + values.map((value) => '<td>' + esc(value) + '</td>').join('') + '</tr>').join('');
  const body = '<div id="content"><h2>LỊCH THI GIỮA KỲ</h2>' +
    '<span id="' + controlId('lblTitle') + '">Học kỳ 1 - Năm học 2026-2027</span>' +
    '<h4>In Lịch Thi</h4><a id="' + controlId('lkIN') + '" href="Report/ViewLichThi.aspx">In Lịch Thi</a>' +
    '<form method="post" action="./Default.aspx?page=xemlichthigk" id="form1" enctype="multipart/form-data">' + hiddenFields() +
    renderStudentInfoTable(student) +
    '<table class="body-table" border="1" cellspacing="0" cellpadding="2">' +
    '<tr><th>STT</th><th>Mã Môn Học</th><th>Tên Môn Học</th><th>Ghép thi</th><th>Tổ Thi</th><th>Số Lượng</th><th>Ngày Thi</th><th>Giờ BĐ</th><th>Số phút</th><th>Tên Phòng</th><th>Hình thức thi</th><th>Đợt thi</th></tr>' +
    htmlRows + '</table></form></div>';
  return renderLayout({ title: 'Lịch thi giữa kỳ', slug: 'xemlichthigk', body, student });
}

export function renderCurriculumPage(student: SyntheticStudent, store: EdusoftEmulatorStore, selectedProgram = 'ITCS25IU11'): string {
  const programOptions = [
    { value: 'ITCS25IU11', label: 'Computer Science=ITCS25IU11' },
    { value: 'BABA25IU11', label: 'Business Administration=BABA25IU11' },
  ];
  const rows = store.courses.map((course, index) =>
    '<tr><td>' + String(index + 1) + '</td><td>' + esc(course.maMH) + '</td><td>' + esc(course.tenMH) + '</td>' +
    '<td>' + String(course.sotc) + '</td><td>' + String(course.strSoTCHP) + '</td><td>2025</td><td>1</td><td>Không</td><td>Chưa học</td></tr>',
  ).join('');
  const body = '<div id="content"><h2>CHƯƠNG TRÌNH ĐÀO TẠO THEO KHÓA - NGÀNH</h2>' +
    '<form method="post" action="./Default.aspx?page=ctdtkhoisv" id="form1" enctype="multipart/form-data">' + hiddenFields() +
    '<label for="' + controlId('dropNganhSV') + '">Ngành:</label>' +
    '<select name="' + fullControl('dropNganhSV') + '" id="' + controlId('dropNganhSV') + '"' + autoPostBackAttr(fullControl('dropNganhSV')) + '>' + renderOptions(programOptions, selectedProgram) + '</select>' +
    '<input type="submit" name="' + fullControl('btnExport') + '" id="' + controlId('btnExport') + '" value="Xuất ra Excel" />' +
    '<table class="body-table" border="1" cellspacing="0" cellpadding="2">' +
    '<tr><th>STT</th><th>Mã môn học</th><th>Tên môn học</th><th>Số TC</th><th>Số TCHP</th><th>Năm</th><th>Học kỳ</th><th>BB tự chọn</th><th>Đã học</th></tr>' +
    rows + '</table></form></div>';
  return renderLayout({ title: 'Chương trình đào tạo', slug: 'ctdtkhoisv', body, student });
}

export function renderPrerequisitesPage(student: SyntheticStudent, selectedType = '1'): string {
  const labels: Array<{ value: string; label: string; idSuffix: string; target?: string }> = [
    { value: '1', label: 'Môn yêu cầu tiên quyết', idSuffix: '_0' },
    { value: '2', label: 'Môn yêu cầu học trước', idSuffix: '_1', target: fullControl('radLoaiTQ') + '$1' },
    { value: '3', label: 'Môn yêu cầu song hành', idSuffix: '_2', target: fullControl('radLoaiTQ') + '$2' },
  ];
  const radios = labels.map((item) =>
    '<input type="radio" id="' + controlId('radLoaiTQ') + item.idSuffix + '" name="' + fullControl('radLoaiTQ') + '" value="' + item.value + '"' +
    (item.value === selectedType ? ' checked="checked"' : '') +
    (item.target ? autoPostBackAttr(item.target, 'onclick') : '') + ' />' +
    '<label for="' + controlId('radLoaiTQ') + item.idSuffix + '">' + esc(item.label) + '</label> ',
  ).join('');
  const rowsByType: Record<string, string[][]> = {
    '1': [['1', 'IT002IU', 'Web Application Development', 'IT001IU', 'Introduction to Programming', 'Đại học chính quy', 'Công nghệ Thông tin', 'ITCS23']],
    '2': [['1', 'IT003IU', 'Data Structures and Algorithms', 'IT001IU', 'Introduction to Programming', 'Đại học chính quy', 'Công nghệ Thông tin', 'ITCS23']],
    '3': [['1', 'IT004IU', 'Database Systems', 'IT003IU', 'Data Structures and Algorithms', 'Đại học chính quy', 'Công nghệ Thông tin', 'ITCS23']],
  };
  const rows = (rowsByType[selectedType] ?? rowsByType['1'] ?? []).map((values) => '<tr>' + values.map((value) => '<td>' + esc(value) + '</td>').join('') + '</tr>').join('');
  const body = '<div id="content"><h2>MÔN YÊU CẦU TIÊN QUYẾT - HỌC TRƯỚC - SONG HÀNH</h2>' +
    '<form method="post" action="./Default.aspx?page=xemmontienquyet" id="form1" enctype="multipart/form-data">' + hiddenFields() +
    radios + '<input type="submit" name="' + fullControl('btnExport') + '" id="' + controlId('btnExport') + '" value="Xuất ra Excel" />' +
    '<table class="body-table" border="1" cellspacing="0" cellpadding="2">' +
    '<tr><th>STT</th><th>Mã môn đăng ký</th><th>Tên môn đăng ký</th><th>Mã môn yêu cầu</th><th>Tên môn yêu cầu</th><th>Hệ đào tạo</th><th>Ngành</th><th>Khối</th></tr>' +
    rows + '</table></form></div>';
  return renderLayout({ title: 'Môn tiên quyết', slug: 'xemmontienquyet', body, student });
}

export interface TuitionPageOptions {
  mode?: string;
  semester?: string;
  showTables?: boolean;
  error?: string;
}

export function renderTuitionPage(student: SyntheticStudent, store: EdusoftEmulatorStore, options: TuitionPageOptions = {}): string {
  const mode = options.mode ?? 'rdXemTongHop';
  const semester = options.semester ?? '20262';
  const radios: Array<{ value: string; label: string; target?: string }> = [
    { value: 'rdXemTongHop', label: 'Xem tổng hợp' },
    { value: 'rdXemChiTietTatCaHK', label: 'Xem chi tiết tất cả học kỳ', target: fullControl('rdXemChiTietTatCaHK') },
    { value: 'rdXemChiTiet1HK', label: 'Xem chi tiết một học kỳ', target: fullControl('rdXemChiTiet1HK') },
  ];
  const radioHtml = radios.map((item) =>
    '<input type="radio" id="' + controlId(item.value) + '" name="' + fullControl('DiemTB') + '" value="' + item.value + '"' +
    (item.value === mode ? ' checked="checked"' : '') +
    (item.target ? autoPostBackAttr(item.target, 'onclick') : '') + ' />' +
    '<label for="' + controlId(item.value) + '">' + esc(item.label) + '</label> ',
  ).join('');
  const errorHtml = options.error
    ? '<span id="ContentPlaceHolder1_ctl00_lblThongBao" class="error">' + esc(options.error) + '</span>'
    : '';
  let tables = '';
  if (options.showTables && !options.error) {
    if (mode === 'rdXemTongHop') {
      tables = '<table class="body-table"><tr><th>STT</th><th>Học kỳ</th><th>Năm học</th><th>Số tín chỉ</th><th>Học phí</th><th>Miễn giảm</th><th>Phải đóng</th></tr>' +
        '<tr><td>1</td><td>HK2</td><td>2025-2026</td><td>16</td><td>24000000</td><td>0</td><td>24000000</td></tr></table>';
    } else {
      const registration = store.getUserRegistration(student.username);
      const source = registration.registered.length > 0 ? registration.registered : [];
      const rows = source.length > 0
        ? source.map((course, index) => '<tr><td>' + String(index + 1) + '</td><td>' + esc(course.maMH) + '</td><td>' + esc(course.tenMH) + '</td><td>' + String(course.sotc) + '</td><td>1500000</td><td>' + String(course.sotc * 1500000) + '</td></tr>').join('')
        : '<tr><td>1</td><td>IT001IU</td><td>Introduction to Programming</td><td>4</td><td>1500000</td><td>6000000</td></tr>';
      tables = '<table class="body-table"><tr><th>STT</th><th>Mã môn học</th><th>Tên môn học</th><th>Số tín chỉ</th><th>Đơn giá</th><th>Thành tiền</th></tr>' + rows + '</table>';
    }
  }
  const body = '<div id="content"><h2>XEM HỌC PHÍ</h2>' +
    '<form method="post" action="./Default.aspx?page=xemhocphiedunet" id="form1" enctype="multipart/form-data">' + hiddenFields() +
    radioHtml + errorHtml +
    '<label for="' + controlId('txtNHHK') + '">Học kỳ:</label>' +
    '<input type="text" name="' + fullControl('txtNHHK') + '" id="' + controlId('txtNHHK') + '" value="' + esc(semester) + '" />' +
    '<span class="validator">Vui lòng nhập đúng định dạng học kỳ</span>' +
    '<input type="submit" name="' + fullControl('btnTim') + '" id="' + controlId('btnTim') + '" value="IN" />' +
    tables + '</form></div>';
  return renderLayout({ title: 'Học phí', slug: 'xemhocphiedunet', body, student });
}

export interface ProfilePageOptions {
  mode?: 'info' | 'password';
}

export function renderProfilePage(student: SyntheticStudent, message?: string, options: ProfilePageOptions = {}): string {
  const mode = options.mode ?? 'info';
  const row = (label: string, valueHtml: string): string => '<tr><td>' + esc(label) + '</td><td>' + valueHtml + '</td></tr>';
  const input = (local: string, value: string, type = 'text'): string =>
    '<input type="' + type + '" name="' + fullControl(local) + '" id="' + controlId(local) + '" value="' + esc(value) + '" />';
  const changePasswordLink = linkButton(fullControl('btnTDMKhau'), 'Thay đổi mật khẩu', controlId('btnTDMKhau'));
  const editPhoneLink = linkButton(fullControl('btnEditPhone'), 'Sửa đổi', controlId('btnEditPhone'));
  const editEmailLink = linkButton(fullControl('btnEditEmail'), 'Sửa đổi', controlId('btnEditEmail'));
  const infoRows =
    row('Tài khoản:', esc(student.username)) +
    row('Họ tên:', esc(student.hoTen)) +
    row('Mật khẩu:', changePasswordLink) +
    row('Điện thoại (1):', input('txtDT1', student.phone1) + ' ' + editPhoneLink) +
    row('Điện thoại (2):', input('txtDT2', student.phone2)) +
    row('Địa chỉ Email (1):', input('txtEmail1', student.email1) + ' ' + editEmailLink) +
    row('Địa chỉ Email (2):', input('txtEmail2', student.email2));
  const passwordRows =
    row('Nhập mật khẩu hiện tại:', input('txtMKHienTai', '', 'password')) +
    row('Nhập mật khẩu mới:', input('txtMKMoi', '', 'password')) +
    row('Xác nhận mật khẩu mới:', input('txtXacNhanMK', '', 'password'));
  const body = '<div id="content"><span id="' + controlId('lblTieuDe') + '">THAY ĐỔI THÔNG TIN CÁ NHÂN</span>' +
    '<form method="post" action="./Default.aspx?page=thaydoittcn" id="form1" enctype="multipart/form-data">' + hiddenFields() +
    (message ? '<span id="' + controlId('lblMessage') + '">' + esc(message) + '</span>' : '') +
    '<table class="body-table">' +
    (mode === 'password' ? passwordRows : infoRows) +
    '</table>' +
    '<input type="submit" name="' + fullControl('btnLuuLai') + '" id="' + controlId('btnLuuLai') + '" value="Lưu lại" />' +
    '<input type="submit" name="' + fullControl('btnHuyBo') + '" id="' + controlId('btnHuyBo') + '" value="Hủy bỏ" />' +
    '</form></div>';
  return renderLayout({ title: 'Thay đổi thông tin cá nhân', slug: 'thaydoittcn', body, student });
}

export function renderFeedbackPage(student: SyntheticStudent, store: EdusoftEmulatorStore, options: { showResponses?: boolean; message?: string } = {}): string {
  const items = store.getUserFeedback(student.username);
  const responseTable = options.showResponses
    ? '<table class="body-table"><tr><th>STT</th><th>Ngày gửi</th><th>Chủ đề</th><th>Nội dung</th><th>Trả lời</th></tr>' +
      (items.length > 0
        ? items.map((item) => '<tr><td>' + String(item.id) + '</td><td>' + esc(item.createdAt) + '</td><td>' + esc(item.subject) + '</td><td>' + esc(item.content) + '</td><td>' + esc(item.answer) + '</td></tr>').join('')
        : '<tr><td colspan="5">Chưa có ý kiến nào.</td></tr>') +
      '</table>'
    : '';
  const body = '<div id="content"><h2>NGƯỜI DÙNG ĐÓNG GÓP Ý KIẾN ĐẾN BAN QUẢN LÝ NHÀ TRƯỜNG</h2>' +
    '<form method="post" action="./Default.aspx?page=ykiensinhvien" id="form1" enctype="multipart/form-data">' + hiddenFields() +
    '<div>' + linkButton(fullControl('LinkButton1'), 'Xem trả lời các ý kiến đã từng gửi', controlId('LinkButton1')) + '</div>' +
    (options.message ? '<span id="ContentPlaceHolder1_ctl00_lblMessage">' + esc(options.message) + '</span>' : '') +
    '<div><label for="' + controlId('txtSubject') + '">Chủ đề:</label>' +
    '<input type="text" name="' + fullControl('txtSubject') + '" id="' + controlId('txtSubject') + '" value="" /></div>' +
    '<div><label for="' + controlId('dropPhanLoai') + '">Phân loại:</label>' +
    '<select name="' + fullControl('dropPhanLoai') + '" id="' + controlId('dropPhanLoai') + '"></select></div>' +
    '<div><label for="' + controlId('txtContent') + '">Nội dung:</label>' +
    '<textarea name="' + fullControl('txtContent') + '" id="' + controlId('txtContent') + '" rows="5" cols="60"></textarea></div>' +
    '<input type="submit" name="' + fullControl('btnSave') + '" id="' + controlId('btnSave') + '" value="Gửi" />' +
    '<input type="submit" name="' + fullControl('btnHuy') + '" id="' + controlId('btnHuy') + '" value="Hủy bỏ" />' +
    responseTable + '</form></div>';
  return renderLayout({ title: 'Ý kiến sinh viên', slug: 'ykiensinhvien', body, student });
}

function invoiceTable(invoices: readonly SyntheticInvoice[]): string {
  const rows = invoices.map((invoice) => '<tr><td>' + esc(invoice.stt) + '</td><td>' + esc(invoice.kyHieu) + '</td><td>' + esc(invoice.mauSo) + '</td><td>' + esc(invoice.soHoaDon) + '</td><td>' + esc(invoice.ngayLap) + '</td><td>' + esc(invoice.noiDung) + '</td><td>' + esc(invoice.soTien) + '</td><td>' + esc(invoice.trangThai) + '</td></tr>').join('');
  return '<table class="body-table"><tr><th>STT</th><th>Ký hiệu</th><th>Mẫu số</th><th>Số hóa đơn</th><th>Ngày lập</th><th>Nội dung</th><th>Số tiền</th><th>Trạng thái</th></tr>' + rows + '</table>';
}

export function renderInvoicePage(student: SyntheticStudent, invoices: readonly SyntheticInvoice[]): string {
  const body = '<div id="content"><span id="' + controlId('lblDanhSach') + '">Danh sách hóa đơn</span>' +
    '<form method="post" action="./Default.aspx?page=hddt" id="form1" enctype="multipart/form-data">' + hiddenFields() +
    (invoices.length > 0 ? invoiceTable(invoices) : '') +
    '</form></div>';
  return renderLayout({ title: 'Hóa đơn điện tử', slug: 'hddt', body, student });
}

export function renderNotificationsPage(student: SyntheticStudent, notifications: readonly SyntheticNotification[] = []): string {
  const rows = notifications.map((item, index) => {
    const checkboxId = controlId('rptThongBao_chk_' + String(index));
    const checkboxName = fullControl('rptThongBao$ctl' + String(index).padStart(2, '0') + '$chk');
    return '<tr><td><input type="checkbox" id="' + checkboxId + '" name="' + checkboxName + '" value="' + esc(item.id) + '" /></td>' +
      '<td>' + esc(item.sender) + '</td><td>' + esc(item.subject) + '</td><td>' + esc(item.date) + '</td></tr>';
  }).join('');
  const body = '<div id="content"><span id="' + controlId('lblTieuDe') + '">XEM THÔNG BÁO</span>' +
    '<form method="post" action="./Default.aspx?page=xemthongbao" id="form1" enctype="multipart/form-data">' + hiddenFields() +
    '<table class="bg">' +
    '<tr><td><input type="checkbox" id="' + controlId('chkAll') + '" name="' + fullControl('chkAll') + '" onclick="CheckAll(this.checked);" /></td>' +
    '<td><span id="' + controlId('lblTitleNguoiGoi') + '">Từ</span></td>' +
    '<td><span id="' + controlId('lblTitleChuDe') + '">Chủ đề</span></td>' +
    '<td><span id="' + controlId('lblTitleNgayGoi') + '">Ngày gởi</span></td>' +
    '<td><img id="' + controlId('imgTitleAttach') + '" src="Images/attach.png" alt="" />' +
    '<img id="' + controlId('imgTitleXoaChon') + '" src="Images/delete.gif" alt="" onclick="deleteThongBao(&apos;Bạn có muốn xoá những thông báo đã chọn không?&apos;,&apos;Vui lòng chọn thông báo cần xoá.&apos;);" /></td></tr>' +
    rows +
    '</table>' +
    '<div><span id="' + controlId('lblNguoiGoi') + '">Người gởi:</span><span id="' + controlId('lblVarNguoiGoi') + '"></span></div>' +
    '<div><span id="' + controlId('lblNgayGoi') + '">Ngày gởi:</span><span id="' + controlId('lblVarNgayGoi') + '"></span></div>' +
    '</form></div>';
  return renderLayout({ title: 'Xem thông báo', slug: 'xemthongbao', body, student });
}

export function renderInfoPage(
  slug: string,
  student: SyntheticStudent,
  store?: EdusoftEmulatorStore,
  options: { id?: string; type?: string } = {},
): string {
  const news = store?.news ?? DEFAULT_SYNTHETIC_NEWS;
  if (slug === 'thongtinsp') {
    const body = '<div id="content"><div id="' + controlId('Panel_main') + '">' +
      '<form method="post" action="./Default.aspx?page=thongtinsp" id="form1" enctype="multipart/form-data">' + hiddenFields() +
      '<span id="' + controlId('Label1') + '">Website thông tin quản lý đào tạo &amp; đăng ký trực tuyến</span>' +
      '<span id="' + controlId('Label2') + '">Phiên Bản 2013.11B</span>' +
      '<span id="' + controlId('lblNgayNangCap') + '">Ngày nâng cấp: 09/01/2024 13:51:32</span>' +
      '<span id="' + controlId('Label3') + '">Website :</span>' +
      '<a id="' + controlId('HyperLink1') + '" href="http://edusoft.net.vn">www.edusoft.net.vn</a>' +
      '<span id="' + controlId('Label4') + '">Copyright© 2009 AQ Soft Co., Ltd.</span>' +
      '<span id="' + controlId('Label5') + '">Cty TNHH Một thành viên Phần Mềm Anh Quân</span>' +
      '<span id="' + controlId('Label7') + '">Tel : (08) 381 13579 Fax : (08) 6296 7016</span>' +
      '<span id="' + controlId('Label8') + '">support@edusoft.example.invalid</span>' +
      '<span id="' + controlId('Lab_truong') + '">Trường ĐH Quốc Tế - ĐHQG TP.HCM-Trường Đại học Quốc tế</span>' +
      '<span id="' + controlId('Lab_Phong') + '">Đơn vị: Phòng BĐCLGD&amp;KT</span>' +
      '</form></div></div>';
    return renderLayout({ title: 'Thông tin hệ thống', slug, body, student });
  }

  if (slug === 'chitietthongtin') {
    const item = news.find((candidate) => candidate.id === options.id);
    const titleRow = item ? '<tr><td>' + esc(item.title) + '</td></tr>' : '<tr><td></td></tr>';
    const bodyRow = item ? '<tr><td>' + esc(item.body) + '</td></tr>' : '<tr><td></td></tr>';
    const body = '<div id="content"><span id="' + controlId('lbThongTin') + '">Chi tiết</span>' +
      '<form method="post" action="./Default.aspx?page=chitietthongtin" id="form1" enctype="multipart/form-data">' + hiddenFields() +
      '<table id="' + controlId('tbThongTin') + '" class="classTable">' + titleRow + bodyRow + '</table>' +
      '<a href="default.aspx?page=thongtinsp">About</a></form></div>';
    return renderLayout({ title: 'Chi tiết thông tin', slug, body, student });
  }

  const type = options.type ?? '';
  const rows = type === '0' || type === '1'
    ? news.map((item) =>
        '<tr><td><a href="default.aspx?page=chitietthongtin&id=' + esc(item.id) + '">' + esc(item.title) + '... (' + esc(item.date) + ')</a></td></tr>',
      ).join('')
    : '<tr><td>&nbsp;</td></tr>';
  const body = '<div id="content"><span id="' + controlId('lbThongTin') + '">XEM TẤT CẢ BẢN TIN</span>' +
    '<form method="post" action="./Default.aspx?page=danhsachthongtin" id="form1" enctype="multipart/form-data">' + hiddenFields() +
    '<table id="' + controlId('tbThongTin') + '" class="classTable">' + rows + '</table>' +
    '<a href="default.aspx?page=thongtinsp">About</a></form></div>';
  return renderLayout({ title: 'Danh sách thông tin', slug, body, student });
}

export function renderRegistrationPage(student: SyntheticStudent, store: EdusoftEmulatorStore): string {
  const registration = store.getUserRegistration(student.username);
  const config = store.registrationConfig;
  const literalValues = [...config.raw];
  if (literalValues.length >= 32) literalValues[31] = String(config.mondphoc);
  const configLiteral = literalValues.join('|').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const inner = renderRegisteredTable(registration);
  const body = '<div id="content"><h2>ĐĂNG KÝ MÔN HỌC</h2>' +
    '<div id="divKhoa"></div><div id="divLop"></div><div id="divNganh"></div>' +
    '<div id="divMonHoc"><table id="tblMonHoc" class="body-table"></table></div>' +
    '<div id="divKQ">' + inner + '</div>' +
    '<div id="divToNhomNguyenVong"></div>' +
    '<input type="button" id="btnLuu" value="Lưu Đăng Ký" onclick="LuuDanhSachDangKy()" />' +
    '<input type="button" id="bntXoaChon" value="Xóa" onclick="xoaTuDanhSach(this.form.chk_xoa, false)" />' +
    '<script type="text/javascript">function LoadDSKhoaLop_load(value) { return value; } LoadDSKhoaLop_load(\'' + configLiteral + '\');</script>' +
    '</div>';
  return renderLayout({ title: 'Đăng ký môn học', slug: 'dkmonhoc', body, student });
}

function renderRegisteredTable(registration: { registered: readonly { maDK: string; maMH: string; tenMH: string; maNh: string; maNh2: string; sotc: number; strSoTCHP: number; displayAmount1: string; displayAmount2: string; displayAmount3: string; status: string; locked?: boolean; }[] }): string {
  const rows = registration.registered.map((course, index) =>
    '<tr><td>' + String(index + 1) + '</td>' +
    '<td style="display:none"><input type="hidden" name="maDK" value="' + esc(course.maDK) + '" /></td>' +
    '<td>' + esc(course.maMH) + '</td><td>' + esc(course.tenMH) + '</td><td>' + esc(course.maNh) + '</td><td>' + esc(course.maNh2) + '</td>' +
    '<td>' + String(course.sotc) + '</td><td>' + String(course.strSoTCHP) + '</td><td>' + esc(course.displayAmount1) + '</td><td>' + esc(course.displayAmount2) + '</td><td>' + esc(course.displayAmount3) + '</td>' +
    '<td><span>' + esc(course.status) + '</span><input type="checkbox" id="chk_' + esc(course.maDK) + '" name="chk_xoa" value="' + esc(course.maDK) + '" onclick="CheckToDelete_CheckedChanged(this)"' + (course.locked ? ' disabled="disabled"' : '') + ' /></td></tr>',
  ).join('');
  return '<table class="body-table" style="border-collapse: collapse; color:Navy;" rules="all" border="1" cellspacing="0" cellpadding="0">' + rows + '</table>';
}

export function renderPageForSlug(slug: string, student: SyntheticStudent, store: EdusoftEmulatorStore, options: Record<string, string> = {}): { html: string; redirect?: string; message?: string } {
  switch (slug) {
    case 'gioithieu':
      return { html: renderHomePage(student, store) };
    case 'dkmonhoc':
      return { html: renderRegistrationPage(student, store) };
    case 'thoikhoabieu':
      return { html: renderSchedulePage(student, store, { semester: options.semester, type: options.type, week: options.week }) };
    case 'xemdiemthi':
      return { html: renderGradesPage(student, options.semester ?? '') };
    case 'xemlichthi':
      return { html: renderFinalExamsPage(student, options.semester ?? '20261') };
    case 'xemlichthigk':
      return { html: renderMidtermExamsPage(student) };
    case 'ctdtkhoisv':
      return { html: renderCurriculumPage(student, store, options.program ?? 'ITCS25IU11') };
    case 'xemmontienquyet':
      return { html: renderPrerequisitesPage(student, options.type ?? '1') };
    case 'xemhocphi':
    case 'xemhocphiedunet':
      return { html: renderTuitionPage(student, store, { mode: options.mode, semester: options.semester, showTables: options.showTables === '1', error: options.error }) };
    case 'thaydoittcn':
      return { html: renderProfilePage(student, options.message, { mode: options.mode === 'password' ? 'password' : 'info' }) };
    case 'ykiensinhvien':
      return { html: renderFeedbackPage(student, store, { showResponses: options.showResponses === '1', message: options.message }) };
    case 'hddt':
      return { html: renderInvoicePage(student, store.invoices) };
    case 'xemthongbao':
      return { html: renderNotificationsPage(student, store.notifications) };
    case 'thongtinsp':
    case 'danhsachthongtin':
    case 'chitietthongtin':
      return { html: renderInfoPage(slug, student, store, { id: options.id, type: options.type }) };
    default:
      return { html: renderHomePage(student, store), message: 'Trang ' + slug + ' không có trong emulator, hiển thị trang giới thiệu.' };
  }
}
