import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  parseCurriculumPage,
  parseEInvoicePage,
  parseFeedbackPage,
  parseFinalExamsPage,
  parseGenericPage,
  parseGradesPage,
  parseGradeTableRows,
  parseHtml,
  parseMenuLinks,
  parseMidtermExamsPage,
  parseNotificationPage,
  parsePrerequisitesPage,
  parseProfilePage,
  parseSchedulePage,
  parseStudentInfo,
  parseTuitionPage,
} from '../src/index';

const fixture = (name: string): string => readFileSync(join(import.meta.dir, 'fixtures', name), 'utf8');

describe('home and informational pages', () => {
  test('parses home sections and news while filtering hidden injected links', () => {
    const html = fixture('home.html');
    const page = parseGenericPage(html);
    expect(page.kind).toBe('home');
    expect(page.title).toBe('');
    expect(page.sections).toHaveLength(6);
    expect(page.sections[0]).toMatchObject({ id: 'ContentPlaceHolder1_ctl00_tbViTri0', index: 0 });
    expect(page.sections[0]?.news[0]).toMatchObject({
      id: '1001',
      title: 'Thông báo đăng ký môn học',
      date: '01/01/2027',
    });
    expect(page.news.map((item) => item.id)).toEqual(['1001', '1002']);
    expect(page.links.some((link) => link.href.includes('0123456789abcdef'))).toBe(false);
    expect(page.links.some((link) => link.href === 'https://example.invalid/about')).toBe(true);
    expect(parseMenuLinks(html).map((link) => link.slug)).toContain('thongtinsp');
  });

  test('parses the about page, news list/detail and invoice grid', () => {
    const info = parseGenericPage(fixture('info.html'));
    expect(info.kind).toBe('about');
    expect(info.about).toMatchObject({
      product: 'Website thông tin quản lý đào tạo & đăng ký trực tuyến',
      version: 'Phiên Bản 2013.11B',
      updatedAt: '09/01/2024 13:51:32',
      website: { text: 'www.edusoft.net.vn', href: 'http://edusoft.net.vn' },
      copyright: 'Copyright© 2009 AQ Soft Co., Ltd.',
      vendor: 'Cty TNHH Một thành viên Phần Mềm Anh Quân',
      email: 'support@edusoft.example.invalid',
      school: 'Trường ĐH Quốc Tế - ĐHQG TP.HCM-Trường Đại học Quốc tế',
      unit: 'Đơn vị: Phòng BĐCLGD&KT',
    });
    expect(info.tables).toEqual([]);

    const detail = parseGenericPage(fixture('news-detail.html'));
    expect(detail.kind).toBe('detail');
    expect(detail.title).toBe('Chi tiết');
    expect(detail.article?.title).toBe('Thông báo đăng ký môn học');
    expect(detail.article?.body).toContain('Sinh viên đăng ký môn học theo kế hoạch');
    expect(detail.links.some((link) => link.href === 'https://example.invalid/survey')).toBe(true);
    expect(detail.links.some((link) => link.href.includes('0123456789abcdef'))).toBe(false);

    const list = parseGenericPage(fixture('news-list.html'));
    expect(list.kind).toBe('list');
    expect(list.title).toBe('XEM TẤT CẢ BẢN TIN');
    expect(list.news.map((item) => item.id)).toEqual(['1001', '1002', '1003']);
    expect(list.article).toBeNull();

    const invoice = parseEInvoicePage(fixture('invoice.html'));
    expect(invoice.title).toBe('Danh sách hóa đơn');
    expect(invoice.invoices).toHaveLength(1);
    expect(invoice.invoices[0]).toMatchObject({
      STT: '1',
      'Ký hiệu': 'AA/27E',
      'Mẫu số': '01GTKT',
      'Số hóa đơn': 'HD000001',
      'Ngày lập': '01/02/2027',
      'Số tiền': '12000000',
      'Trạng thái': 'Đã phát hành',
    });
    expect(invoice.links).toEqual([{ text: 'Xem hóa đơn', href: 'Report/Report_Invoice.aspx?ma=HD000001' }]);
  });

  test('parses the notification page shell and notification rows', () => {
    const page = parseNotificationPage(fixture('notifications.html'));
    expect(page.title).toBe('XEM THÔNG BÁO');
    expect(page.selectAll).toEqual({
      id: 'ContentPlaceHolder1_ctl00_chkAll',
      name: 'ctl00$ContentPlaceHolder1$ctl00$chkAll',
      checked: false,
    });
    expect(page.labels).toMatchObject({
      senderColumn: 'Từ',
      subjectColumn: 'Chủ đề',
      dateColumn: 'Ngày gởi',
      sender: 'Người gởi:',
      date: 'Ngày gởi:',
    });
    expect(page.actions.attach?.src).toBe('Images/attach.png');
    expect(page.actions.deleteSelected?.onclick).toContain('deleteThongBao');
    expect(page.items).toEqual([
      {
        checkboxId: 'ContentPlaceHolder1_ctl00_rptThongBao_chk_0',
        name: 'ctl00$ContentPlaceHolder1$ctl00$rptThongBao$ctl00$chk',
        value: '1001',
        sender: 'Phòng Đào Tạo',
        subject: 'Thông báo đăng ký môn học',
        date: '01/01/2027',
        raw: ['', 'Phòng Đào Tạo', 'Thông báo đăng ký môn học', '01/01/2027'],
      },
    ]);
  });
});

describe('schedule parser', () => {
  test('parses selects, notes, malformed nested tooltips and rowspan fallback slots', () => {
    const page = parseSchedulePage(fixture('schedule.html'));
    expect(page.selectedSemester).toBe('20262');
    expect(page.selectedScheduleType).toBe('0');
    expect(page.selectedWeek).toBe('Tuần 22 [Từ 25/01/2027 -- Đến 31/01/2027]');
    expect(page.semesterOptions.map((option) => option.value)).toEqual(['20262', '20261']);
    expect(page.scheduleTypeOptions.map((option) => option.label)).toEqual(['TKB theo tuần', 'TKB học kỳ cá nhân']);
    expect(page.weekOptions.map((option) => option.value)).toEqual([
      'Tuần 22 [Từ 25/01/2027 -- Đến 31/01/2027]',
      'Tuần 23 [Từ 01/02/2027 -- Đến 07/02/2027]',
    ]);
    expect(page.note).toContain('tuần 22 tương ứng với tuần 1');
    expect(page.note2).toBe('lblNote2');
    expect(page.controls.semesterSelect).toEqual({
      id: 'ContentPlaceHolder1_ctl00_ddlChonNHHK',
      name: 'ctl00$ContentPlaceHolder1$ctl00$ddlChonNHHK',
    });
    expect(page.controls.typeSelect?.id).toBe('ContentPlaceHolder1_ctl00_ddlLoai');
    expect(page.controls.weekSelect?.id).toBe('ContentPlaceHolder1_ctl00_ddlTuan');
    expect(page.controls.printButton).toEqual({ id: 'InTKB', value: 'In TKB' });

    expect(page.slots).toHaveLength(2);
    const [tooltipSlot, fallbackSlot] = page.slots;
    expect(tooltipSlot).toEqual({
      weekday: 'Thứ Hai',
      periodStart: 1,
      periodCount: 3,
      courseName: 'Sample Programming',
      courseCode: 'CS101IU',
      group: 'nhóm 01',
      room: 'A1.101',
      lecturer: 'GV Sample',
      startDate: '18/01/2027',
      endDate: '15/06/2027',
      classCode: 'CS23CE01',
      creditsText: '4',
      classId: '420',
      note: 'Ghi chú mẫu',
      controlId: 'ctrl-slot-1',
      tooltip: [
        'CS23CE01',
        'Sample Programming',
        'CS101IU nhóm 01 ',
        'Thứ Hai',
        '4',
        'A1.101',
        '1',
        '3',
        'GV Sample',
        '18/01/2027',
        '15/06/2027',
        'Ghi chú mẫu',
        '420',
        'ctrl-slot-1',
      ],
    });
    expect(fallbackSlot).toMatchObject({
      weekday: 'Thứ Tư',
      periodStart: 2,
      periodCount: 2,
      courseName: 'Sample Marketing',
      courseCode: '',
      group: '',
      room: 'C3.303',
      lecturer: '',
      tooltip: ['Sample Marketing', 'Phòng: C3.303'],
    });
  });
});

describe('grades parser', () => {
  test('separates semesters and computes the latest summary', () => {
    const page = parseGradesPage(fixture('grades.html'));
    expect(page.semesters.map((semester) => semester.label)).toEqual([
      'Học kỳ 1 - Năm học 2025-2026',
      'Học kỳ 2 - Năm học 2025-2026',
    ]);
    expect(page.semesters[0]?.courses).toHaveLength(2);
    expect(page.semesters[1]?.courses).toHaveLength(1);
    expect(page.semesters[0]?.courses[0]).toEqual({
      stt: '1',
      maMH: 'CS101IU',
      tenMH: 'Sample Programming',
      tc: 4,
      percentQT: 20,
      percentKT: 30,
      percentThi: 50,
      exerciseScore: 85,
      testScore: 75,
      examScore1: 72,
      firstOverallScore10: 77,
      overallScore10: 77,
      firstOverallLetter: 'B+',
      overallLetter: 'B+',
      raw: ['1', 'CS101IU', 'Sample Programming', '4', '20', '30', '50', '85', '75', '72', '77', '77', 'B+', 'B+'],
    });
    expect(page.semesters[0]?.summary).toEqual({
      gpa10: 71.5,
      gpa4: 2.57,
      cumulativeGpa10: 71.5,
      cumulativeGpa4: 2.57,
      passedCredits: 7,
      accumulatedCredits: 7,
      classification: 'Khá',
    });
    expect(page.summary).toEqual({
      gpa10: 76.8,
      gpa4: 3.25,
      cumulativeGpa10: 74.2,
      cumulativeGpa4: 2.91,
      passedCredits: 11,
      accumulatedCredits: 11,
      classification: 'Giỏi',
    });
    expect(page.warnings).toEqual(['Môn học tự chọn chưa đạt (fixture).']);
    expect(page.controls.semesterInput).toEqual({
      id: 'ContentPlaceHolder1_ctl00_txtChonHK',
      name: 'ctl00$ContentPlaceHolder1$ctl00$txtChonHK',
      value: '20262',
    });
    expect(page.controls.submitButton).toMatchObject({ id: 'ContentPlaceHolder1_ctl00_btnChonHK', value: 'Xem' });
    expect(page.controls.exportButton).toMatchObject({ id: 'ContentPlaceHolder1_ctl00_btnExport', value: 'XUẤT FILE EXCEL' });
    expect(page.controls.toggleLinks.map((link) => link.id)).toEqual([
      'ContentPlaceHolder1_ctl00_lnkChangeview',
      'ContentPlaceHolder1_ctl00_lnkChangeview2',
    ]);
    expect(page.controls.reportHref).toBe('Report/Report_xemDiemThi.aspx');
    expect(parseGradeTableRows(fixture('grades.html'))).toHaveLength(3);
  });
});

describe('exam parsers', () => {
  test('parses final-exam page and keeps student extras isolated from exam rows', () => {
    const page = parseFinalExamsPage(fixture('exams-final.html'));
    expect(page.kind).toBe('final');
    expect(page.student).toEqual({
      maSV: 'SE000001',
      hoTen: 'Nguyễn Văn Demo',
      phai: 'Nam',
      noiSinh: 'TP. Hồ Chí Minh',
      khoa: 'Computer Science & Engineering',
      heDaoTao: 'Đại học',
      khoaHoc: '2023-2027',
      coVanHocTap: 'TS. Nguyễn Thị Demo',
      extra: { 'Lớp': 'ITCS23IU11', 'Ngành': 'Computer Science' },
    });
    expect(page.semesterOptions.map((option) => option.value)).toEqual(['20261', '20253']);
    expect(page.selectedSemester).toBe('20261');
    expect(page.controls.semesterSelect).toMatchObject({
      id: 'ContentPlaceHolder1_ctl00_dropNHHK',
      name: 'ctl00$ContentPlaceHolder1$ctl00$dropNHHK',
    });
    expect(page.exams).toHaveLength(2);
    expect(page.exams[0]).toMatchObject({
      stt: '1',
      maMH: 'CS101IU',
      tenMH: 'Sample Programming',
      mergeGroup: '01',
      examGroup: '',
      quantity: '24',
      date: '05/01/2027',
      startTime: '08:00',
      durationMinutes: '90',
      room: 'A1.205',
      note: 'Thi tập trung',
      examForm: '',
      examRound: '1',
    });
    expect(page.exams[1]).toMatchObject({
      maMH: 'MA101IU',
      date: '07/01/2027',
      startTime: '09:30',
      durationMinutes: '120',
      room: 'B2.301',
    });
  });

  test('parses midterm-exam page columns and absent semester selector', () => {
    const page = parseMidtermExamsPage(fixture('exams-midterm.html'));
    expect(page.kind).toBe('midterm');
    expect(page.title).toBe('Học kỳ 1 - Năm học 2026-2027');
    expect(page.printLink).toEqual({
      id: 'ContentPlaceHolder1_ctl00_lkIN',
      text: 'In Lịch Thi',
      href: 'Report/ViewLichThi.aspx',
    });
    expect(page.student.maSV).toBe('SE000001');
    expect(page.student.extra).toEqual({ 'Lớp': 'ITCS23IU11', 'Ngành': 'Computer Science' });
    expect(page.semesterOptions).toEqual([]);
    expect(page.selectedSemester).toBe('');
    expect(page.controls.semesterSelect).toBeNull();
    expect(page.exams).toHaveLength(1);
    expect(page.exams[0]).toMatchObject({
      stt: '1',
      maMH: 'CS101IU',
      tenMH: 'Sample Programming',
      mergeGroup: '02',
      examGroup: '001',
      quantity: '20',
      date: '03/11/2026',
      startTime: '10:15',
      durationMinutes: '60',
      room: 'A1.401',
      note: '',
      examForm: 'Thi tập trung',
      examRound: '1',
    });
    expect(page.exams[0]?.raw['tổ thi']).toBe('001');
  });
});

describe('curriculum and prerequisite parsers', () => {
  test('parses curriculum program options and rows', () => {
    const page = parseCurriculumPage(fixture('curriculum.html'));
    expect(page.selectedNganh).toBe('ITCS25IU11');
    expect(page.selectedProgram).toEqual({
      value: 'ITCS25IU11',
      label: 'Computer Science',
      selected: true,
      disabled: false,
    });
    expect(page.programOptions.map((option) => option.value)).toEqual(['ITCS25IU11', 'BABA25IU11']);
    expect(page.controls.programSelect).toEqual({
      id: 'ContentPlaceHolder1_ctl00_dropNganhSV',
      name: 'ctl00$ContentPlaceHolder1$ctl00$dropNganhSV',
    });
    expect(page.controls.exportButton?.value).toBe('Xuất ra Excel');
    expect(page.rows).toEqual([
      {
        stt: '1',
        maMH: 'MA101IU',
        tenMH: 'Sample Mathematics',
        soTC: '4',
        soTCHP: '0',
        nam: '2025',
        hocKy: '1',
        bbTuChon: '',
        daHoc: 'X',
        raw: {
          stt: '1',
          'mã môn học': 'MA101IU',
          'tên môn học': 'Sample Mathematics',
          'số tc': '4',
          'số tchp': '0',
          'năm': '2025',
          'học kỳ': '1',
          'bb tự chọn': '',
          'đã học': 'X',
        },
      },
      {
        stt: '2',
        maMH: 'CS101IU',
        tenMH: 'Sample Programming',
        soTC: '4',
        soTCHP: '0',
        nam: '2025',
        hocKy: '1',
        bbTuChon: 'Có',
        daHoc: '',
        raw: {
          stt: '2',
          'mã môn học': 'CS101IU',
          'tên môn học': 'Sample Programming',
          'số tc': '4',
          'số tchp': '0',
          'năm': '2025',
          'học kỳ': '1',
          'bb tự chọn': 'Có',
          'đã học': '',
        },
      },
    ]);
  });

  test('parses prerequisite radios with postback metadata and table rows', () => {
    const page = parsePrerequisitesPage(fixture('prerequisites.html'));
    expect(page.selectedType).toBe('1');
    expect(page.selectedTypeLabel).toBe('Môn yêu cầu tiên quyết');
    expect(page.typeOptions).toHaveLength(3);
    expect(page.typeOptions[1]).toMatchObject({
      id: 'ContentPlaceHolder1_ctl00_radLoaiTQ_1',
      name: 'ctl00$ContentPlaceHolder1$ctl00$radLoaiTQ',
      value: '2',
      label: 'Môn yêu cầu học trước',
      checked: false,
      postBackTarget: 'ctl00$ContentPlaceHolder1$ctl00$radLoaiTQ$1',
      postBackArgument: '',
    });
    expect(page.typeOptions[2]?.postBackTarget).toBe('ctl00$ContentPlaceHolder1$ctl00$radLoaiTQ$2');
    expect(page.rows).toHaveLength(1);
    expect(page.rows[0]).toMatchObject({
      stt: '1',
      maDangKy: 'CS102IU',
      tenDangKy: 'Sample Data Structures',
      maYeuCau: 'CS101IU',
      tenYeuCau: 'Sample Programming',
      heDaoTao: 'Đại học chính quy',
      nganh: 'Công nghệ Thông tin',
      khoi: 'ITCS23',
    });
    expect(page.controls.exportButton?.value).toBe('Xuất ra Excel');
  });
});

describe('tuition, profile and feedback parsers', () => {
  test('parses tuition radios, table, and validation message page', () => {
    const page = parseTuitionPage(fixture('tuition.html'));
    expect(page.formAction).toBe('./Default.aspx?page=xemhocphiedunet');
    expect(page.selectedMode).toBe('rdXemTongHop');
    expect(page.selectedModeLabel).toBe('Tổng hợp học phí tất cả học kỳ');
    expect(page.modes.map((mode) => mode.value)).toEqual([
      'rdXemTongHop',
      'rdXemChiTietTatCaHK',
      'rdXemChiTiet1HK',
    ]);
    expect(page.modes[1]?.postBackTarget).toBe('ctl00$ContentPlaceHolder1$ctl00$rdXemChiTietTatCaHK');
    expect(page.semesterInput).toEqual({
      id: 'ContentPlaceHolder1_ctl00_txtNHHK',
      name: 'ctl00$ContentPlaceHolder1$ctl00$txtNHHK',
      value: '20262',
    });
    expect(page.submitButton).toMatchObject({ id: 'ContentPlaceHolder1_ctl00_btnTim', value: 'IN' });
    expect(page.message).toBeUndefined();
    expect(page.tables).toHaveLength(1);
    expect(page.tables[0]).toMatchObject({
      headers: ['STT', 'Học kỳ', 'Năm học', 'Số tín chỉ', 'Học phí', 'Miễn giảm', 'Phải đóng'],
      rows: [
        {
          STT: '1',
          'Học kỳ': 'HK2',
          'Năm học': '2025-2026',
          'Số tín chỉ': '16',
          'Học phí': '24000000',
          'Miễn giảm': '0',
          'Phải đóng': '24000000',
        },
      ],
    });

    const invalid = parseTuitionPage(fixture('tuition-invalid.html'));
    expect(invalid.message).toBe('Vui lòng nhập đúng định dạng học kỳ');
    expect(invalid.tables).toEqual([]);
  });

  test('parses profile fields, message and buttons', () => {
    const page = parseProfilePage(fixture('profile.html'));
    expect(page.mode).toBe('info');
    expect(page.title).toBe('THAY ĐỔI THÔNG TIN CÁ NHÂN');
    expect(page.links.changePassword).toMatchObject({
      id: 'ContentPlaceHolder1_ctl00_btnTDMKhau',
      text: 'Thay đổi mật khẩu',
      target: 'ctl00$ContentPlaceHolder1$ctl00$btnTDMKhau',
      argument: '',
    });
    expect(page.links.editPhone?.id).toBe('ContentPlaceHolder1_ctl00_btnEditPhone');
    expect(page.links.editEmail?.id).toBe('ContentPlaceHolder1_ctl00_btnEditEmail');
    expect(page.account).toBe('student.demo');
    expect(page.fullName).toBe('Nguyễn Văn Demo');
    expect(page.passwordLabel).toBe('Thay đổi mật khẩu');
    expect(page.phone1).toBe('0900000001');
    expect(page.phone2).toBe('0900000002');
    expect(page.email1).toBe('student.demo@example.invalid');
    expect(page.email2).toBe('student.demo.alt@example.invalid');
    expect(page.fields.phone1).toEqual({
      name: 'ctl00$ContentPlaceHolder1$ctl00$txtDT1',
      id: 'ContentPlaceHolder1_ctl00_txtDT1',
      value: '0900000001',
    });
    expect(page.buttons.save).toMatchObject({ id: 'ContentPlaceHolder1_ctl00_btnLuuLai', value: 'Lưu lại' });
    expect(page.buttons.cancel).toMatchObject({ id: 'ContentPlaceHolder1_ctl00_btnHuyBo', value: 'Hủy bỏ' });
    expect(page.message).toBe('Lưu thông tin thành công');

    const password = parseProfilePage(fixture('profile-password.html'));
    expect(password.mode).toBe('password');
    expect(password.passwordFields.current).toEqual({
      name: 'ctl00$ContentPlaceHolder1$ctl00$txtMKHienTai',
      id: 'ContentPlaceHolder1_ctl00_txtMKHienTai',
      value: '',
    });
    expect(password.passwordFields.newPassword?.id).toBe('ContentPlaceHolder1_ctl00_txtMKMoi');
    expect(password.passwordFields.confirm?.id).toBe('ContentPlaceHolder1_ctl00_txtXacNhanMK');
    expect(password.buttons.save?.value).toBe('Lưu lại');
  });

  test('parses feedback controls, link button, message, and response table', () => {
    const page = parseFeedbackPage(fixture('feedback.html'));
    expect(page.subjectInput).toEqual({
      id: 'ContentPlaceHolder1_ctl00_txtSubject',
      name: 'ctl00$ContentPlaceHolder1$ctl00$txtSubject',
      value: '',
    });
    expect(page.categoryOptions.map((option) => option.value)).toEqual(['1', '2']);
    expect(page.contentInput?.value).toBe('Nội dung đã gửi');
    expect(page.buttons.save?.value).toBe('Gửi');
    expect(page.buttons.cancel?.value).toBe('Hủy bỏ');
    expect(page.viewResponsesLink).toEqual({
      id: 'ContentPlaceHolder1_ctl00_LinkButton1',
      text: 'Xem trả lời các ý kiến đã từng gửi',
      href: "javascript:__doPostBack('ctl00$ContentPlaceHolder1$ctl00$LinkButton1','')",
    });
    expect(page.message).toBe('Gửi ý kiến thành công');
    expect(page.items).toEqual([
      {
        STT: '1',
        'Ngày gửi': '01/01/2027 08:00',
        'Chủ đề': 'Đề nghị hỗ trợ',
        'Nội dung': 'Nội dung mẫu',
        'Trả lời': 'Đã tiếp nhận',
      },
    ]);
  });
});
