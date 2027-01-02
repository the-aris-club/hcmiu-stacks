import { afterEach, describe, expect, test } from 'bun:test';
import {
  AjaxProRemoteError,
  DEFAULT_REGISTRATION_CONFIG,
  EdusoftClient,
  EdusoftEmulator,
  EdusoftError,
  EdusoftLoginError,
  EdusoftSessionError,
  OBSERVED_REGISTRATION_CONFIG_VALUES,
  parseSchedulePage,
  type ConfirmOutcome,
  type EdusoftEmulatorOptions,
  type RunningEdusoftEmulator,
} from '../src/index';

const running: RunningEdusoftEmulator[] = [];

function startEmulator(options: EdusoftEmulatorOptions = {}): RunningEdusoftEmulator {
  const emulator = new EdusoftEmulator(options);
  const instance = emulator.start({ port: 0 });
  running.push(instance);
  return instance;
}

async function loggedInClient(options: EdusoftEmulatorOptions = {}): Promise<{
  running: RunningEdusoftEmulator;
  client: EdusoftClient;
}> {
  const instance = startEmulator(options);
  const client = new EdusoftClient({ allowWrites: true, baseUrl: instance.url });
  await client.login('student.demo', 'demo-pass-1234');
  return { running: instance, client };
}

afterEach(() => {
  while (running.length > 0) running.pop()?.close();
});

describe('emulator authentication and session lifecycle', () => {
  test('redirects unauthenticated page requests and returns the observed AjaxPro NullReferenceException envelope', async () => {
    const instance = startEmulator();
    const client = new EdusoftClient({ allowWrites: true, baseUrl: instance.url });

    await expect(client.getHome()).rejects.toBeInstanceOf(EdusoftSessionError);
    await expect(client.getSchedule()).rejects.toBeInstanceOf(EdusoftSessionError);
    await expect(client.loadCatalog('')).rejects.toBeInstanceOf(AjaxProRemoteError);
    try {
      await client.loadCatalog('');
      throw new Error('expected AjaxProRemoteError');
    } catch (error) {
      expect(error).toBeInstanceOf(AjaxProRemoteError);
      const remote = (error as AjaxProRemoteError).remote;
      expect(remote.Message).toBe('Object reference not set to an instance of an object.');
      expect(remote.Type).toBe('System.NullReferenceException');
      expect(remote.Source).toBe('EduSoft.Web');
      expect(String(remote.Stack)).toContain('GetDanhSachMonHocHienThi');
    }
  });

  test('rejects invalid credentials, preserves the login error message and leaves the client unauthenticated', async () => {
    const instance = startEmulator();
    const client = new EdusoftClient({ allowWrites: true, baseUrl: instance.url });

    await expect(client.login('student.demo', 'wrong-password')).rejects.toBeInstanceOf(EdusoftLoginError);
    try {
      await client.login('student.demo', 'wrong-password');
      throw new Error('expected EdusoftLoginError');
    } catch (error) {
      expect(error).toBeInstanceOf(EdusoftLoginError);
      const loginError = error as EdusoftLoginError;
      expect(loginError.code).toBe('INVALID_CREDENTIALS');
      expect(loginError.message).toBe('Tên đăng nhập hoặc mật khẩu không đúng. Vui lòng thử lại.');
    }
    expect([...instance.store.sessions.values()].every((session) => session.username === '')).toBe(true);
    await expect(client.getHome()).rejects.toBeInstanceOf(EdusoftSessionError);
  });

  test('maps err=serveroverload and err=sessionreuse login URLs to typed login errors', async () => {
    const instance = startEmulator();
    const baseFetch = globalThis.fetch.bind(globalThis);
    const withErr = (err: string) => (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/Default.aspx?page=dangnhap') && !url.includes('err=')) {
        return new Response(null, { status: 302, headers: { location: url + '&err=' + err } });
      }
      return baseFetch(input, init);
    }) as unknown as typeof fetch;

    const overloadClient = new EdusoftClient({ allowWrites: true, baseUrl: instance.url, fetch: withErr('serveroverload') });
    await expect(overloadClient.login('student.demo', 'demo-pass-1234')).rejects.toMatchObject({
      name: 'EdusoftLoginError',
      code: 'SERVER_OVERLOAD',
      message: 'Server quá tải, vui lòng đăng nhập lại!',
    });
    const reuseClient = new EdusoftClient({ allowWrites: true, baseUrl: instance.url, fetch: withErr('sessionreuse') });
    await expect(reuseClient.login('student.demo', 'demo-pass-1234')).rejects.toMatchObject({
      name: 'EdusoftLoginError',
      code: 'SESSION_REUSE',
      message: 'Vui lòng tắt và mở lại trình duyệt!',
    });
  });

  test('logs in, exposes the menu, logs out with a cleared cookie jar and expires server-side sessions', async () => {
    const instance = startEmulator();
    const client = new EdusoftClient({ allowWrites: true, baseUrl: instance.url });

    const login = await client.login('student.demo', 'demo-pass-1234');
    expect(login.authenticated).toBe(true);
    expect(login.menuLinks.map((link) => link.slug)).toContain('dkmonhoc');
    expect(login.menuLinks.every((link) => /^default\.aspx\?page=/i.test(link.href))).toBe(true);
    expect(client.cookieJar.snapshot().map((cookie) => cookie.name)).toContain('ASP.NET_SessionId');

    const home = await client.getHome();
    expect(home.parsed.kind).toBe('home');
    expect(home.parsed.title).toBe('');
    expect(home.parsed.sections).toHaveLength(6);
    expect(home.parsed.news[0]).toMatchObject({
      id: '1001',
      title: 'Thông báo đăng ký môn học',
      date: '01/01/2027',
    });
    expect(home.parsed.menuLinks.map((link) => link.slug)).toEqual(expect.arrayContaining([
      'dkmonhoc',
      'thoikhoabieu',
      'xemlichthigk',
      'thongtinsp',
      'chitietthongtin',
      'danhsachthongtin',
    ]));

    await client.logout();
    expect(client.cookieJar.snapshot()).toHaveLength(0);
    await expect(client.getHome()).rejects.toBeInstanceOf(EdusoftSessionError);
    expect([...instance.store.sessions.values()].every((session) => session.username === '')).toBe(true);

    await client.login('student.demo', 'demo-pass-1234');
    for (const id of [...instance.store.sessions.keys()]) instance.store.removeSession(id);
    await expect(client.getHome()).rejects.toBeInstanceOf(EdusoftSessionError);
    await expect(client.refreshRegistered()).rejects.toMatchObject({
      remote: { Type: 'System.NullReferenceException' },
    });
  });
});

describe('emulator registration catalog and filters', () => {
  test('exposes the observed configuration, filter panel, catalog keyword filtering and Ajax filter variants', async () => {
    const { client, running: instance } = await loggedInClient();

    const registration = await client.getRegistration();
    expect(registration.config).not.toBeNull();
    expect(registration.config?.buttons).toEqual(DEFAULT_REGISTRATION_CONFIG.buttons);
    expect(registration.config?.messages.serverBusy).toBe(
      'Server đang bận, vui lòng đợi chọn lưu lại lần nữa!',
    );
    expect(registration.registered).toEqual([]);
    expect(registration.filterPanel?.kind).toBe('filter-panel');
    if (registration.filterPanel?.kind === 'filter-panel') {
      expect(registration.filterPanel.controls.filterByCourse).toBe('Lọc >>');
      expect(registration.filterPanel.fragments.faculty).toContain('selectKhoa');
      expect(registration.filterPanel.fragments.classFilter).toContain('selectLop');
      expect(registration.filterPanel.fragments.majorFilter).toContain('selectNganh');
      expect(registration.filterPanel.fragments.conditions).toContain('divDieuKienLoc');
    }

    const all = await client.loadCatalog('');
    expect(all).toHaveLength(12);
    expect(all[0]).toMatchObject({
      maMH: 'IT001IU',
      tenMH: 'Introduction to Programming',
      maNh: '01',
      sotc: 4,
      maKhoiSinhVien: 'ITCS25IU11',
      disabled: false,
    });
    expect(all[0]?.schedule[0]).toMatchObject({ weekday: 'Thứ Hai', startPeriod: '1', periods: '3', room: 'A1.409' });
    expect(all.find((row) => row.maMH === 'IT005IU')?.disabled).toBe(true);
    expect(all.find((row) => row.maMH === 'IT003IU')?.maNh2).toBe('01');

    const it = await client.loadCatalog('IT00');
    expect(it.map((row) => row.maMH)).toEqual([
      'IT001IU', 'IT002IU', 'IT003IU', 'IT004IU', 'IT005IU', 'IT006IU', 'IT007IU', 'IT008IU', 'IT009IU',
    ]);
    expect((await client.loadCatalog('Web')).map((row) => row.maMH)).toEqual(['IT002IU']);
    expect(await client.loadCatalog('no-such-course')).toEqual([]);

    expect((await client.filterCatalogByFaculty({ isKhoa: true, maKhoaLop: 'BA' })).map((row) => row.maMH)).toEqual([
      'BA001IU',
    ]);
    expect((await client.filterCatalogByFaculty({ isKhoa: false, maKhoaLop: 'ITIT23CE02' })).map((row) => row.maMH)).toEqual([
      'IT005IU', 'IT008IU', 'IT009IU',
    ]);
    expect(await client.filterCatalogByFaculty({ isKhoa: false, maKhoaLop: 'MISSING' })).toEqual([]);
    expect((await client.filterCatalogByFaculty({ isKhoa: true, maKhoaLop: 'IT', dk: 'Operating' })).map((row) => row.maMH)).toEqual([
      'IT007IU',
    ]);
    expect((await client.filterCatalogByMajor('', 'BABA25IU11')).map((row) => row.maMH)).toEqual([
      'BA001IU', 'EN001IU', 'MA001IU',
    ]);
    expect((await client.filterCatalogByCohort('BABA23')).map((row) => row.maMH)).toEqual(['BA001IU']);
    expect((await client.filterCatalogByElective()).map((row) => row.maMH)).toEqual(['IT003IU', 'MA001IU']);

    expect((await client.loadProgramByMajor()).kind).toBe('program-by-major');
    expect((await client.loadProgramByCohort()).kind).toBe('program-by-cohort');
    expect(await client.loadGroups('IT001IU')).toContain('dropToNhom');
    const row = all.find((item) => item.maMH === 'IT001IU');
    expect(row).toBeDefined();
    if (!row) return;
    expect(await client.changeRegistrationType(row.maDK, 1)).toBe(true);
    expect(instance.store.getUserRegistration('student.demo').registrationType).toBe('1');
    expect(await client.saveWish(row.maMH, row.maNh, '01', 'Sáng')).toBe('Đã lưu nguyện vọng đăng ký');
    expect(instance.store.getUserRegistration('student.demo').wishes).toHaveLength(1);
  });

  test('switches registration configuration values and mondphoc modes end-to-end', async () => {
    const customValues = OBSERVED_REGISTRATION_CONFIG_VALUES.map((value, index) => {
      if (index === 0) return 'Lọc môn >>';
      if (index === 1) return 'Lọc khoa >>';
      if (index === 2) return 'Lưu ĐK';
      if (index === 3) return 'Xóa môn';
      if (index === 12) return 'Server bận rộn';
      if (index === 17) return 'Ngoài thời gian';
      if (index === 27) return 'Đã qua thời gian';
      return value;
    });
    const { client, running: instance } = await loggedInClient({
      registrationConfigValues: customValues,
      mondphoc: 0,
    });
    const registration = await client.getRegistration();
    expect(registration.config?.buttons).toEqual({
      filterByCourse: 'Lọc môn >>',
      filterByFacultyOrClass: 'Lọc khoa >>',
      saveRegistration: 'Lưu ĐK',
      deleteSelected: 'Xóa môn',
      saveWish: 'Lưu',
    });
    expect(registration.config?.messages.errorOutOffTime).toBe('Ngoài thời gian');
    expect(registration.config?.messages.textKhongTheXoa).toBe('Đã qua thời gian');
    expect(registration.config?.messages.serverBusy).toBe('Server bận rộn');
    expect(registration.filterPanel?.kind).toBe('filter-panel');
    if (registration.filterPanel?.kind === 'filter-panel') {
      expect(registration.filterPanel.controls).toEqual({
        filterByCourse: 'Lọc môn >>',
        filterByFaculty: 'Lọc khoa >>',
        saveRegistration: 'Lưu ĐK',
        deleteSelected: 'Xóa môn',
        saveWish: 'Lưu',
      });
    }
    expect((await client.loadFilterPanel()).kind).toBe('filter-panel');

    const course = instance.store.courses.find((item) => item.maMH === 'IT001IU');
    expect(course).toBeDefined();
    if (!course) return;
    course.rules.outsideWindow = true;
    const selection = await client.selectCourse(course);
    expect(selection.initialOutcome).toMatchObject({
      kind: 'alert',
      reason: 'outside-window',
      message: 'Ngoài thời gian',
    });
    delete course.rules.outsideWindow;

    course.rules.autoMessage = 'Tự động kiểm tra';
    const auto = await client.selectCourse(course);
    expect(auto.initialOutcome).toMatchObject({
      kind: 'alert',
      reason: 'auto-registration-check',
      message: 'Tự động kiểm tra',
    });
    delete course.rules.autoMessage;

    await client.loadCatalog('');
    await client.selectCourse(course);
    const deletion = await client.deleteCourses(['NO-SUCH-COURSE']);
    expect(deletion).toEqual({ kind: 'alert', reason: 'cannot-delete', message: 'Đã qua thời gian' });

    const mode1 = await loggedInClient({ registrationConfigValues: customValues, mondphoc: 1 });
    const mode1Registration = await mode1.client.getRegistration();
    expect(mode1Registration.filterPanel?.kind).toBe('program-by-major');
    if (mode1Registration.filterPanel?.kind === 'program-by-major') {
      expect(mode1Registration.filterPanel.first).toContain('divHeNganh');
      expect(mode1Registration.filterPanel.second).toContain('divCTDTNganh');
    }
    expect((await mode1.client.loadFilterPanel()).kind).toBe('program-by-major');

    const mode2 = await loggedInClient({ registrationConfigValues: customValues, mondphoc: 2 });
    const mode2Registration = await mode2.client.getRegistration();
    expect(mode2Registration.filterPanel?.kind).toBe('program-by-cohort');
    if (mode2Registration.filterPanel?.kind === 'program-by-cohort') {
      expect(mode2Registration.filterPanel.html).toContain('divLTCTKhoi');
    }

    const mode4 = await loggedInClient({ registrationConfigValues: customValues, mondphoc: 4 });
    const mode4Registration = await mode4.client.getRegistration();
    expect(mode4Registration.filterPanel?.kind).toBe('raw');
    if (mode4Registration.filterPanel?.kind === 'raw') {
      expect(mode4Registration.filterPanel.value).toContain('selectKhoa');
    }
  });

});

describe('emulator course-selection and persistence flows', () => {
  test('handles normal selection, deselection, online-course confirmation and save states', async () => {
    const { client, running: instance } = await loggedInClient();
    const all = await client.loadCatalog('');
    const programming = all.find((row) => row.maMH === 'IT001IU');
    const online = all.find((row) => row.maMH === 'IT002IU');
    expect(programming).toBeDefined();
    expect(online).toBeDefined();
    if (!programming || !online) return;

    const first = await client.selectCourse(programming);
    expect(first.persisted).toBe(true);
    expect(first.initialOutcome.kind).toBe('persist');
    expect(first.finalOutcome).toMatchObject({ kind: 'persist', reason: 'success' });
    expect(first.finalOutcome.checkboxChanges).toEqual([{ maDK: programming.maDK, checked: true }]);
    expect(first.html).toContain(programming.maDK);
    expect(instance.store.getUserRegistration('student.demo').saved).toBe(false);

    let confirmOutcome: ConfirmOutcome | undefined;
    const dismissed = await client.selectCourse(online, {
      confirm: (outcome) => {
        confirmOutcome = outcome;
        return false;
      },
    });
    expect(dismissed.initialOutcome).toMatchObject({
      kind: 'confirm',
      reason: 'online-course',
      message: 'Môn học học trực tuyến, tiếp tục đăng ký?',
    });
    expect(dismissed.acceptedConfirm).toBe(false);
    expect(dismissed.persisted).toBe(false);
    expect(dismissed.finalOutcome).toMatchObject({ kind: 'noop', reason: 'online-course' });
    expect(confirmOutcome?.kind).toBe('confirm');
    expect((await client.refreshRegistered()).map((row) => row.maMH)).toEqual(['IT001IU']);

    const accepted = await client.selectCourse(online, { confirm: () => true });
    expect(accepted.acceptedConfirm).toBe(true);
    expect(accepted.persisted).toBe(true);
    expect(accepted.finalOutcome).toMatchObject({ kind: 'persist', reason: 'online-course' });
    expect(accepted.finalOutcome.checkboxChanges).toEqual([{ maDK: online.maDK, checked: true }]);
    expect((await client.refreshRegistered()).map((row) => row.maMH)).toEqual(['IT001IU', 'IT002IU']);

    const removed = await client.selectCourse(online, { checked: false });
    expect(removed.persisted).toBe(true);
    expect((await client.refreshRegistered()).map((row) => row.maMH)).toEqual(['IT001IU']);

    const saved = await client.saveRegistration();
    expect(saved).toEqual({ kind: 'completed', location: 'default.aspx?page=xemhocphi' });
    expect(instance.store.getUserRegistration('student.demo').saved).toBe(true);

    const state = instance.store.getUserRegistration('student.demo');
    state.saveWarningMessage = 'Bạn còn môn chưa chọn tổ';
    const cancelled = await client.saveRegistration();
    expect(cancelled).toEqual({
      kind: 'cancelled',
      stage: 'save-confirm',
      message: 'Bạn còn môn chưa chọn tổ',
    });
    let confirmMessage = '';
    const confirmed = await client.saveRegistration({
      confirmSave: (message) => {
        confirmMessage = message;
        return true;
      },
    });
    expect(confirmMessage).toBe('Bạn còn môn chưa chọn tổ');
    expect(confirmed).toEqual({ kind: 'completed', location: 'default.aspx?page=xemhocphi' });

    state.saveWarningMessage = '';
    state.duplicateGroupMessage = 'Trùng nhóm tự chọn';
    expect(await client.saveRegistration()).toEqual({
      kind: 'blocked',
      stage: 'duplicate-group',
      message: 'Trùng nhóm tự chọn',
    });

    state.duplicateGroupMessage = '';
    state.serverBusy = true;
    expect(await client.saveRegistration()).toEqual({
      kind: 'blocked',
      stage: 'server',
      message: DEFAULT_REGISTRATION_CONFIG.messages.serverBusy,
    });
    state.serverBusy = false;
    state.commitWarningMessage = 'Cảnh báo lưu đăng ký';
    expect(await client.saveRegistration()).toEqual({
      kind: 'completed',
      location: 'default.aspx?page=xemhocphi',
      message: 'Cảnh báo lưu đăng ký',
    });
    expect(state.saved).toBe(true);
  });

  test('returns every emulated rule-branch response through selectCourse', async () => {
    const { client, running: instance } = await loggedInClient();
    const all = await client.loadCatalog('');
    const byCode = new Map(all.map((row) => [row.maMH, row] as const));
    const it001 = byCode.get('IT001IU');
    const it003 = byCode.get('IT003IU');
    const it004 = byCode.get('IT004IU');
    const it005 = byCode.get('IT005IU');
    const it006 = byCode.get('IT006IU');
    const it007 = byCode.get('IT007IU');
    const it008 = byCode.get('IT008IU');
    const it009 = byCode.get('IT009IU');
    expect([it001, it003, it004, it005, it006, it007, it008, it009].every(Boolean)).toBe(true);
    if (!it001 || !it003 || !it004 || !it005 || !it006 || !it007 || !it008 || !it009) return;

    const full = await client.selectCourse(it005);
    expect(full).toMatchObject({
      persisted: false,
      initialOutcome: {
        kind: 'alert',
        reason: 'short-error',
        message: 'Môn học đã đầy, không thể đăng ký!',
        checkboxChanges: [{ maDK: it005.maDK, checked: false }],
      },
    });

    const improvement = await client.selectCourse(it006);
    expect(improvement).toMatchObject({
      persisted: false,
      initialOutcome: {
        kind: 'alert',
        reason: 'improvement-invalid',
        message: 'Môn học cải thiện không thỏa quy chế',
      },
    });

    const prerequisite = await client.selectCourse(it007);
    expect(prerequisite).toMatchObject({
      persisted: false,
      initialOutcome: {
        kind: 'alert',
        reason: 'prerequisite',
        message: 'Môn học yêu cầu tiên quyết IT001IU',
      },
    });

    const blockedCapture = await client.selectCourse(it009);
    expect(blockedCapture).toMatchObject({
      persisted: false,
      initialOutcome: {
        kind: 'alert',
        reason: 'schedule-conflict-blocked',
        message: DEFAULT_REGISTRATION_CONFIG.messages.trungTKBKChoPhep,
      },
    });

    const scheduleConfirm = await client.selectCourse(it003, { confirm: () => false });
    expect(scheduleConfirm).toMatchObject({
      persisted: false,
      acceptedConfirm: false,
      initialOutcome: {
        kind: 'confirm',
        reason: 'schedule-conflict-warning',
        message: DEFAULT_REGISTRATION_CONFIG.messages.trungTKBChoPhep,
      },
      finalOutcome: {
        kind: 'revert',
        reason: 'schedule-conflict-warning',
        checkboxChanges: [{ maDK: it003.maDK, checked: false }],
      },
    });
    const scheduleAccepted = await client.selectCourse(it003, { confirm: () => true });
    expect(scheduleAccepted.persisted).toBe(true);
    expect(scheduleAccepted.finalOutcome).toMatchObject({ kind: 'persist', reason: 'schedule-conflict-warning' });
    expect((await client.refreshRegistered()).map((row) => row.maMH)).toContain('IT003IU');

    const examConfirm = await client.selectCourse(it004, { confirm: () => false });
    expect(examConfirm).toMatchObject({
      persisted: false,
      initialOutcome: {
        kind: 'confirm',
        reason: 'exam-conflict-confirm',
        message: DEFAULT_REGISTRATION_CONFIG.messages.errorTrungLichThiLuaChon,
      },
      finalOutcome: { kind: 'revert', reason: 'exam-conflict-confirm' },
    });
    const examAccepted = await client.selectCourse(it004, { confirm: () => true });
    expect(examAccepted.persisted).toBe(true);
    expect((await client.refreshRegistered()).map((row) => row.maMH)).toContain('IT004IU');

    const it004Rule = instance.store.courses.find((course) => course.maMH === 'IT004IU');
    expect(it004Rule).toBeDefined();
    if (it004Rule) {
      it004Rule.rules.trungLichThi = 'khongchotrung';
      const examBlocked = await client.selectCourse(it004);
      expect(examBlocked).toMatchObject({
        persisted: false,
        initialOutcome: {
          kind: 'alert',
          reason: 'exam-conflict-blocked',
          message: DEFAULT_REGISTRATION_CONFIG.messages.errorTrungLichThiCam,
        },
      });
      it004Rule.rules.trungLichThi = 'choluachon';
    }

    const it008Rule = instance.store.courses.find((course) => course.maMH === 'IT008IU');
    expect(it008Rule).toBeDefined();
    if (it008Rule) {
      it008Rule.rules.warningCoSo = 'Cơ sở khác';
      it008Rule.rules.khacCoSo = '';
      const campusNoop = await client.selectCourse(it008);
      expect(campusNoop).toEqual({
        persisted: false,
        acceptedConfirm: false,
        initialOutcome: { kind: 'noop', reason: 'warning-without-decision', checkboxChanges: [] },
        finalOutcome: { kind: 'noop', reason: 'warning-without-decision', checkboxChanges: [] },
      });
      it008Rule.rules.khacCoSo = '1';
      const campusConfirm = await client.selectCourse(it008, { confirm: () => false });
      expect(campusConfirm).toMatchObject({
        persisted: false,
        initialOutcome: { kind: 'confirm', reason: 'campus-warning', message: 'Cơ sở khác' },
        finalOutcome: { kind: 'revert', reason: 'campus-warning' },
      });
      const campusAccepted = await client.selectCourse(it008, { confirm: () => true });
      expect(campusAccepted.persisted).toBe(true);
      expect(campusAccepted.finalOutcome).toMatchObject({ kind: 'persist', reason: 'campus-warning' });
      if (campusAccepted.finalOutcome.kind === 'persist') {
        expect(campusAccepted.finalOutcome.persist.isValidCoso).toBe(true);
      }
      delete it008Rule.rules.warningCoSo;
      delete it008Rule.rules.khacCoSo;
    }

    const it003Rule = instance.store.courses.find((course) => course.maMH === 'IT003IU');
    expect(it003Rule).toBeDefined();
    if (it003Rule) {
      it003Rule.rules.canhBaoCTDTKhoi = 'Cảnh báo chương trình khối';
      const cohortDismissed = await client.selectCourse(it003, { confirm: () => false });
      expect(cohortDismissed).toMatchObject({
        persisted: false,
        initialOutcome: {
          kind: 'confirm',
          reason: 'program-cohort-warning',
          message: 'Cảnh báo chương trình khối',
        },
        finalOutcome: {
          kind: 'revert',
          reason: 'program-cohort-warning',
          checkboxChanges: [{ maDK: it003.maDK, checked: false }],
        },
      });
      const cohortAccepted = await client.selectCourse(it003, { confirm: () => true });
      expect(cohortAccepted.persisted).toBe(true);
      expect(cohortAccepted.finalOutcome).toMatchObject({ kind: 'persist', reason: 'program-cohort-warning' });
    }

    // Replacement selection removes oldMaDK from the persisted list.
    if (it008Rule) {
      await client.selectCourse(it001);
      it008Rule.rules.oldMaDK = it001.maDK;
      const replacement = await client.selectCourse(it008);
      expect(replacement.persisted).toBe(true);
      expect(replacement.finalOutcome).toMatchObject({ kind: 'persist', reason: 'replace-group' });
      expect(replacement.finalOutcome.checkboxChanges).toEqual([
        { maDK: it008.maDK, checked: true },
        { maDK: it001.maDK, checked: false },
      ]);
      expect((await client.refreshRegistered()).map((row) => row.maMH)).not.toContain('IT001IU');
      expect((await client.refreshRegistered()).map((row) => row.maMH)).toContain('IT008IU');
      delete it008Rule.rules.oldMaDK;
    }
  });

  test('enforces credit limits configured by the synthetic store', async () => {
    const { client } = await loggedInClient({ maxCredits: 2 });
    const all = await client.loadCatalog('');
    const it001 = all.find((row) => row.maMH === 'IT008IU');
    expect(it001).toBeDefined();
    if (!it001) return;
    const result = await client.selectCourse(it001);
    expect(result).toMatchObject({
      persisted: false,
      initialOutcome: {
        kind: 'alert',
        reason: 'credit-limit',
        message: DEFAULT_REGISTRATION_CONFIG.messages.vuotTC,
      },
    });
  });

  test('deletes courses with reload, alert and partial locked-list outcomes', async () => {
    const { client, running: instance } = await loggedInClient();
    const all = await client.loadCatalog('');
    const it001 = all.find((row) => row.maMH === 'IT001IU');
    const it008 = all.find((row) => row.maMH === 'IT008IU');
    expect(it001).toBeDefined();
    expect(it008).toBeDefined();
    if (!it001 || !it008) return;

    expect(await client.deleteCourses([])).toEqual({
      kind: 'alert',
      reason: 'nothing-selected',
      message: DEFAULT_REGISTRATION_CONFIG.messages.xoaKhongHopLe,
    });
    expect(await client.deleteCourses(['NO-SUCH'])).toEqual({
      kind: 'alert',
      reason: 'cannot-delete',
      message: DEFAULT_REGISTRATION_CONFIG.messages.textKhongTheXoa,
    });

    await client.selectCourse(it001);
    await client.selectCourse(it008);
    expect((await client.refreshRegistered()).map((row) => row.maMH)).toEqual(['IT001IU', 'IT008IU']);

    const removed = await client.deleteCourses([it001.maDK]);
    expect(removed.kind).toBe('update-list');
    if (removed.kind === 'update-list') {
      expect(removed.html).toContain(it008.maDK);
      expect(removed.html).not.toContain(it001.maDK);
      expect(removed.uncheck).toEqual([]);
      expect(removed.alerts).toEqual([]);
    }
    expect((await client.refreshRegistered()).map((row) => row.maMH)).toEqual(['IT008IU']);
    expect(instance.store.getUserRegistration('student.demo').saved).toBe(false);

    const removedLast = await client.deleteCourses([it008.maDK]);
    expect(removedLast).toEqual({
      kind: 'reload',
      location: 'default.aspx?page=dkmonhoc',
      reason: 'deleted',
    });
    expect(await client.refreshRegistered()).toEqual([]);

    await client.selectCourse(it001);
    await client.selectCourse(it008);
    const state = instance.store.getUserRegistration('student.demo');
    const locked = state.registered.find((row) => row.maMH === 'IT001IU');
    expect(locked).toBeDefined();
    if (!locked) return;
    locked.locked = true;
    locked.disabled = true;
    const partial = await client.deleteCourses([locked.maDK, it008.maDK]);
    expect(partial.kind).toBe('update-list');
    if (partial.kind === 'update-list') {
      expect(partial.html).toContain(locked.maDK);
      expect(partial.html).not.toContain(it008.maDK);
      expect(partial.alerts).toEqual([]);
    }
    expect((await client.refreshRegistered()).map((row) => row.maMH)).toEqual(['IT001IU']);
  });

});

describe('emulator academic and profile pages', () => {
  test('serves schedule for registered courses, resolves numeric weeks and handles week navigation buttons', async () => {
    const { client } = await loggedInClient();
    const all = await client.loadCatalog('');
    const it001 = all.find((row) => row.maMH === 'IT001IU');
    const it002 = all.find((row) => row.maMH === 'IT002IU');
    expect(it001 && it002).toBeTruthy();
    if (!it001 || !it002) return;
    await client.selectCourse(it001);
    await client.selectCourse(it002, { confirm: () => true });

    const initial = await client.getSchedule();
    expect(initial.parsed.selectedSemester).toBe('20262');
    expect(initial.parsed.selectedScheduleType).toBe('0');
    expect(initial.parsed.selectedWeek).toBe('Tuần 22 [Từ 25/01/2027 -- Đến 31/01/2027]');
    expect(initial.parsed.note2).toBe('lblNote2');
    expect(initial.parsed.slots.map((slot) => slot.courseName)).toEqual([
      'Introduction to Programming',
      'Web Application Development',
    ]);
    expect(initial.parsed.slots[0]).toMatchObject({
      weekday: 'Thứ Hai',
      periodStart: 1,
      periodCount: 3,
      courseCode: 'IT001IU',
      group: 'nhóm 01',
      room: 'A1.409',
    });
    expect(initial.parsed.slots[1]).toMatchObject({ weekday: 'Thứ Ba', room: 'A2.205' });

    const moved = await client.getSchedule({ semester: '20261', type: '1', week: '25' });
    expect(moved.parsed.selectedSemester).toBe('20261');
    expect(moved.parsed.selectedScheduleType).toBe('1');
    expect(moved.parsed.selectedWeek).toBe('Tuần 25 [Từ 15/02/2027 -- Đến 21/02/2027]');

    const buttonPage = await client.postBack('thoikhoabieu', { submitSuffix: 'btnTuanToi' });
    expect(parseSchedulePage(buttonPage.html).selectedWeek).toBe(
      'Tuần 23 [Từ 01/02/2027 -- Đến 07/02/2027]',
    );
    const lastPage = await client.postBack('thoikhoabieu', { submitSuffix: 'btnTuanCuoi' });
    expect(parseSchedulePage(lastPage.html).selectedWeek).toBe(
      'Tuần 43 [Từ 21/06/2027 -- Đến 27/06/2027]',
    );

    await expect(client.getSchedule({ week: '99' })).rejects.toBeInstanceOf(EdusoftError);
    await expect(client.getSchedule({ week: 'not-a-week' })).rejects.toBeInstanceOf(EdusoftError);
    await expect(client.getSchedule({ semester: '19999' })).rejects.toBeInstanceOf(EdusoftError);
  });

  test('serves grades, final exams, midterm exams, curriculum and prerequisites with observed controls', async () => {
    const { client } = await loggedInClient();

    const grades = await client.getGrades();
    expect(grades.parsed.semesters).toHaveLength(1);
    expect(grades.parsed.semesters[0]?.label).toBe('Học kỳ 1 - Năm học 2025-2026');
    expect(grades.parsed.semesters[0]?.courses.map((course) => course.maMH)).toEqual([
      'IT001IU', 'MA001IU', 'EN001IU',
    ]);
    expect(grades.parsed.summary).toEqual({
      gpa10: 7.68,
      gpa4: 3.3,
      cumulativeGpa10: 7.52,
      cumulativeGpa4: 3.2,
      passedCredits: 10,
      accumulatedCredits: 10,
      classification: 'Khá',
    });
    const gradesByInput = await client.getGrades('20262');
    expect(gradesByInput.parsed.controls.semesterInput?.value).toBe('20262');

    const finals = await client.getFinalExams();
    expect(finals.parsed.kind).toBe('final');
    expect(finals.parsed.selectedSemester).toBe('20261');
    expect(finals.parsed.semesterOptions.map((option) => option.value)).toEqual(['20261', '20253', '20252']);
    expect(finals.parsed.student).toMatchObject({
      maSV: 'SE000001',
      hoTen: 'Nguyễn Văn Demo',
      phai: 'Nam',
      noiSinh: 'TP. Hồ Chí Minh',
      khoa: 'Công nghệ Thông tin',
      heDaoTao: 'Đại học chính quy',
      khoaHoc: '2023',
      coVanHocTap: 'TS. Nguyễn Thị Demo',
      extra: { 'Lớp': 'ITCS23', 'Bậc đào tạo': 'Đại học' },
    });
    expect(finals.parsed.exams).toHaveLength(3);
    expect(finals.parsed.exams[0]).toMatchObject({
      stt: '1',
      maMH: 'IT001IU',
      tenMH: 'Introduction to Programming',
      date: '25/01/2027',
      startTime: '07:30',
      durationMinutes: '90',
      room: 'A1.409',
      note: 'Thi tập trung',
      examRound: 'Đợt 1',
    });
    expect((await client.getFinalExams('20253')).parsed.selectedSemester).toBe('20253');

    const mids = await client.getMidtermExams();
    expect(mids.parsed.kind).toBe('midterm');
    expect(mids.parsed.semesterOptions).toEqual([]);
    expect(mids.parsed.exams).toHaveLength(2);
    expect(mids.parsed.exams[0]).toMatchObject({
      maMH: 'IT001IU',
      tenMH: 'Introduction to Programming',
      examGroup: 'Tổ 01',
      date: '16/03/2027',
      startTime: '09:30',
      durationMinutes: '60',
      room: 'A1.409',
      examForm: 'Trắc nghiệm',
      examRound: 'Giữa kỳ',
    });
    expect(mids.parsed.student.extra).toEqual({ 'Lớp': 'ITCS23', 'Bậc đào tạo': 'Đại học' });

    const curriculum = await client.getCurriculum();
    expect(curriculum.parsed.selectedNganh).toBe('ITCS25IU11');
    expect(curriculum.parsed.programOptions).toHaveLength(2);
    expect(curriculum.parsed.rows).toHaveLength(12);
    expect(curriculum.parsed.rows[0]).toMatchObject({
      stt: '1',
      maMH: 'IT001IU',
      tenMH: 'Introduction to Programming',
      soTC: '4',
      nam: '2025',
      hocKy: '1',
    });
    const business = await client.getCurriculum('BABA25IU11');
    expect(business.parsed.selectedNganh).toBe('BABA25IU11');
    expect(business.parsed.selectedProgram?.label).toContain('Business Administration');

    const prereq = await client.getPrerequisites();
    expect(prereq.parsed.selectedType).toBe('1');
    expect(prereq.parsed.typeOptions.map((option) => option.value)).toEqual(['1', '2', '3']);
    expect(prereq.parsed.rows).toHaveLength(1);
    expect(prereq.parsed.rows[0]).toMatchObject({
      maDangKy: 'IT002IU',
      maYeuCau: 'IT001IU',
      tenYeuCau: 'Introduction to Programming',
    });
    const prereq2 = await client.getPrerequisites('2');
    expect(prereq2.parsed.selectedType).toBe('2');
    expect(prereq2.parsed.selectedTypeLabel).toBe('Môn yêu cầu học trước');
    expect(prereq2.parsed.rows[0]).toMatchObject({ maDangKy: 'IT003IU', maYeuCau: 'IT001IU' });
    const prereq3 = await client.getPrerequisites('3');
    expect(prereq3.parsed.selectedType).toBe('3');
    expect(prereq3.parsed.selectedTypeLabel).toBe('Môn yêu cầu song hành');
    expect(prereq3.parsed.rows[0]).toMatchObject({ maDangKy: 'IT004IU', maYeuCau: 'IT003IU' });
    expect((await client.getPrerequisites('1')).parsed.selectedType).toBe('1');
  });

  test('serves tuition modes, validation errors, profile edits, feedback lifecycle, invoices and info pages', async () => {
    const { client, running: instance } = await loggedInClient({
      invoices: [
        {
          stt: '1',
          kyHieu: 'AA/27E',
          mauSo: '01GTKT',
          soHoaDon: 'HD000001',
          ngayLap: '01/02/2027',
          noiDung: 'Học phí học kỳ mẫu',
          soTien: '12000000',
          trangThai: 'Đã phát hành',
        },
      ],
      notifications: [
        { id: '1001', sender: 'Phòng Đào Tạo', subject: 'Thông báo mẫu', date: '01/01/2027' },
      ],
    });

    const tuitionDefault = await client.getTuition();
    expect(tuitionDefault.parsed.selectedMode).toBe('rdXemTongHop');
    expect(tuitionDefault.parsed.tables).toEqual([]);
    const detailAll = await client.getTuition({ mode: 'rdXemChiTietTatCaHK', submit: true });
    expect(detailAll.parsed.selectedMode).toBe('rdXemChiTietTatCaHK');
    expect(detailAll.parsed.tables).toHaveLength(1);
    expect(detailAll.parsed.tables[0]?.headers).toEqual([
      'STT', 'Mã môn học', 'Tên môn học', 'Số tín chỉ', 'Đơn giá', 'Thành tiền',
    ]);
    const total = await client.getTuition({ mode: 'rdXemTongHop', semester: '20262', submit: true });
    expect(total.parsed.tables[0]?.headers).toEqual([
      'STT', 'Học kỳ', 'Năm học', 'Số tín chỉ', 'Học phí', 'Miễn giảm', 'Phải đóng',
    ]);
    expect(total.parsed.tables[0]?.rows[0]).toEqual({
      STT: '1',
      'Học kỳ': 'HK2',
      'Năm học': '2025-2026',
      'Số tín chỉ': '16',
      'Học phí': '24000000',
      'Miễn giảm': '0',
      'Phải đóng': '24000000',
    });
    const badTuition = await client.getTuition({ semester: 'abc', submit: true });
    expect(badTuition.parsed.message).toBe('Vui lòng nhập đúng định dạng học kỳ');
    expect(badTuition.parsed.tables).toEqual([]);

    const profile = await client.getProfile();
    expect(profile.parsed).toMatchObject({
      mode: 'info',
      title: 'THAY ĐỔI THÔNG TIN CÁ NHÂN',
      account: 'student.demo',
      fullName: 'Nguyễn Văn Demo',
      phone1: '0900000001',
      phone2: '0900000002',
      email1: 'student.demo@example.invalid',
      email2: 'student.demo.alt@example.invalid',
    });
    expect(profile.parsed.links.changePassword?.target).toBe('ctl00$ContentPlaceHolder1$ctl00$btnTDMKhau');
    expect(profile.parsed.links.editPhone?.id).toBe('ContentPlaceHolder1_ctl00_btnEditPhone');
    expect(profile.parsed.links.editEmail?.id).toBe('ContentPlaceHolder1_ctl00_btnEditEmail');
    const passwordPage = await client.getPasswordChangePage();
    expect(passwordPage.parsed.mode).toBe('password');
    expect(passwordPage.parsed.passwordFields.current?.id).toBe('ContentPlaceHolder1_ctl00_txtMKHienTai');
    const wrongPassword = await client.changePassword({ current: 'wrong-pass', next: 'new-pass-5678' });
    expect(wrongPassword.parsed.message).toBe('Mật khẩu hiện tại không đúng');
    const changedPassword = await client.changePassword({ current: 'demo-pass-1234', next: 'new-pass-5678' });
    expect(changedPassword.parsed.mode).toBe('info');
    expect(changedPassword.parsed.message).toBe('Đổi mật khẩu thành công');
    expect(instance.store.student.password).toBe('new-pass-5678');
    const updated = await client.updateProfile({
      phone1: '0911111111',
      phone2: '0911111112',
      email1: 'new.student@example.invalid',
    });
    expect(updated.parsed).toMatchObject({
      phone1: '0911111111',
      phone2: '0911111112',
      email1: 'new.student@example.invalid',
      email2: 'student.demo.alt@example.invalid',
      message: 'Lưu thông tin thành công',
    });
    expect(instance.store.student.phone1).toBe('0911111111');
    expect((await client.getProfile()).parsed.phone1).toBe('0911111111');

    const feedbackInitial = await client.getFeedback();
    expect(feedbackInitial.parsed.items).toEqual([]);
    expect(feedbackInitial.parsed.subjectInput?.value).toBe('');
    expect(feedbackInitial.parsed.categoryOptions).toEqual([]);
    const invalidFeedback = await client.submitFeedback({ subject: '', content: '' });
    expect(invalidFeedback.parsed.message).toBe('Vui lòng nhập đầy đủ chủ đề và nội dung');
    expect(instance.store.getUserFeedback('student.demo')).toHaveLength(0);
    const submitted = await client.submitFeedback({
      subject: 'Đề nghị hỗ trợ',
      content: 'Nội dung ý kiến mẫu',
      category: '1',
    });
    expect(submitted.parsed.message).toBe('Gửi ý kiến thành công');
    expect(instance.store.getUserFeedback('student.demo')).toHaveLength(1);
    const responses = await client.getFeedback({ showResponses: true });
    expect(responses.parsed.items).toHaveLength(1);
    expect(responses.parsed.items[0]).toMatchObject({
      STT: '1',
      'Chủ đề': 'Đề nghị hỗ trợ',
      'Nội dung': 'Nội dung ý kiến mẫu',
      'Trả lời': '',
    });

    const invoice = await client.getEInvoice();
    expect(invoice.parsed.title).toBe('Danh sách hóa đơn');
    expect(invoice.parsed.invoices).toHaveLength(1);
    expect(invoice.parsed.invoices[0]).toMatchObject({
      STT: '1',
      'Ký hiệu': 'AA/27E',
      'Mẫu số': '01GTKT',
      'Số hóa đơn': 'HD000001',
      'Số tiền': '12000000',
    });
    expect(invoice.parsed.links).toEqual([]);

    const info = await client.getInformationPage();
    expect(info.parsed.kind).toBe('list');
    expect(info.parsed.title).toBe('XEM TẤT CẢ BẢN TIN');
    expect(info.parsed.news).toEqual([]);
    const newsList = await client.getNewsList('0');
    expect(newsList.parsed.kind).toBe('list');
    expect(newsList.parsed.news.map((item) => item.id)).toEqual(['1001', '1002']);
    const newsDetail = await client.getNewsDetail('1001');
    expect(newsDetail.parsed.kind).toBe('detail');
    expect(newsDetail.parsed.article?.title).toBe('Thông báo đăng ký môn học');
    expect(newsDetail.parsed.article?.body).toContain('Sinh viên đăng ký môn học');
    const about = await client.getAboutPage();
    expect(about.parsed.kind).toBe('about');
    expect(about.parsed.about).toMatchObject({
      version: 'Phiên Bản 2013.11B',
      website: { text: 'www.edusoft.net.vn', href: 'http://edusoft.net.vn' },
      school: 'Trường ĐH Quốc Tế - ĐHQG TP.HCM-Trường Đại học Quốc tế',
      unit: 'Đơn vị: Phòng BĐCLGD&KT',
    });
    const notices = await client.getNotifications();
    expect(notices.parsed.title).toBe('XEM THÔNG BÁO');
    expect(notices.parsed.selectAll?.id).toBe('ContentPlaceHolder1_ctl00_chkAll');
    expect(notices.parsed.items).toEqual([
      {
        checkboxId: 'ContentPlaceHolder1_ctl00_rptThongBao_chk_0',
        name: 'ctl00$ContentPlaceHolder1$ctl00$rptThongBao$ctl00$chk',
        value: '1001',
        sender: 'Phòng Đào Tạo',
        subject: 'Thông báo mẫu',
        date: '01/01/2027',
        raw: ['', 'Phòng Đào Tạo', 'Thông báo mẫu', '01/01/2027'],
      },
    ]);
  });
});
