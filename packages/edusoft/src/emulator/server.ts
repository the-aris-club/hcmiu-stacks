import { EDUSOFT_LOGIN_ERROR_MESSAGES } from '../pages/login';
import {
  applyPersistSelection,
  buildSelectionResponse,
  deleteRegisteredCourses,
  filterCoursesByKeyword,
  renderCatalogTable,
  renderFilterListValue,
  renderNhomToHtml,
  renderRegisteredWrapper,
  str,
  toBool,
} from './registration';
import {
  EdusoftEmulatorStore,
  type EdusoftEmulatorOptions,
  type SyntheticSession,
  type SyntheticStudent,
} from './state';
import {
  renderFinalExamsPage,
  renderFeedbackPage,
  renderGradesPage,
  renderLayout,
  renderLoginPage,
  renderMidtermExamsPage,
  renderNotificationsPage,
  renderPageForSlug,
  renderProfilePage,
  renderPrerequisitesPage,
  renderSchedulePage,
  renderCurriculumPage,
  renderTuitionPage,
  fullControl,
} from './templates';

const SESSION_COOKIE = 'ASP.NET_SessionId';
const HTMUX = { 'content-type': 'text/html; charset=utf-8' };

export class EmulatorAjaxFailure extends Error {
  readonly remote: Record<string, unknown>;
  constructor(remote: Record<string, unknown>) {
    super(String(remote.Message ?? 'AjaxPro remote failure'));
    this.name = 'EmulatorAjaxFailure';
    this.remote = remote;
  }
}

export interface RunningEdusoftEmulator {
  url: string;
  store: EdusoftEmulatorStore;
  server: ReturnType<typeof Bun.serve>;
  close: () => void;
}

export interface StartEdusoftEmulatorOptions {
  port?: number;
  hostname?: string;
}

function parseCookieHeader(header: string | null): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const equals = part.indexOf('=');
    if (equals <= 0) continue;
    const name = part.slice(0, equals).trim();
    const raw = part.slice(equals + 1).trim();
    try {
      result[name] = decodeURIComponent(raw);
    } catch {
      result[name] = raw;
    }
  }
  return result;
}

function sessionCookie(id: string, maxAgeSeconds?: number): string {
  const parts = [SESSION_COOKIE + '=' + encodeURIComponent(id), 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (maxAgeSeconds !== undefined) parts.push('Max-Age=' + String(maxAgeSeconds));
  return parts.join('; ');
}

function htmlResponse(html: string, options: { status?: number; cookie?: string | null } = {}): Response {
  const headers = new Headers(HTMUX);
  if (options.cookie) headers.append('set-cookie', options.cookie);
  return new Response(html, { status: options.status ?? 200, headers });
}

function redirectResponse(location: string, cookie?: string | null): Response {
  const headers = new Headers();
  headers.set('location', location);
  if (cookie) headers.append('set-cookie', cookie);
  return new Response(null, { status: 302, headers });
}

async function readFormData(request: Request): Promise<Record<string, string>> {
  const contentType = (request.headers.get('content-type') ?? '').toLowerCase();
  const result: Record<string, string> = {};
  if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
    const form = await request.formData();
    for (const [key, value] of form.entries()) {
      if (typeof value === 'string') result[key] = value;
    }
  }
  return result;
}

function formValueBySuffix(form: Record<string, string>, suffix: string): string | undefined {
  for (const [key, value] of Object.entries(form)) {
    if (key.endsWith(suffix)) return value;
  }
  return undefined;
}

function formWasSubmitted(form: Record<string, string>, suffix: string): boolean {
  return Object.keys(form).some((key) => key.endsWith(suffix));
}

function eventTarget(form: Record<string, string>): string {
  return form.__EVENTTARGET ?? '';
}

function ajaxError(remote: Record<string, unknown>): Response {
  return new Response(JSON.stringify({ error: remote }), {
    status: 200,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-cache' },
  });
}

function ajaxValue(value: unknown): Response {
  return new Response(JSON.stringify({ value }), {
    status: 200,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-cache' },
  });
}

export class EdusoftEmulator {
  readonly store: EdusoftEmulatorStore;

  constructor(options: EdusoftEmulatorOptions = {}) {
    this.store = new EdusoftEmulatorStore(options);
  }

  start(options: StartEdusoftEmulatorOptions = {}): RunningEdusoftEmulator {
    const server = Bun.serve({
      port: options.port ?? 0,
      hostname: options.hostname ?? '127.0.0.1',
      fetch: (request) => this.fetch(request),
    });
    return {
      url: server.url.origin,
      store: this.store,
      server,
      close: () => {
        void server.stop(true);
      },
    };
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname.toLowerCase();
    if (pathname.startsWith('/ajaxpro/') && pathname.endsWith(',edusoft.web.ashx')) {
      return this.handleAjaxPro(request, url);
    }
    if (pathname === '/default.aspx' || pathname === '/default.aspx/') {
      return this.handleDefaultPage(request, url);
    }
    if (pathname === '/' || pathname === '') {
      return redirectResponse('/Default.aspx?page=dangnhap');
    }
    return new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }

  private getAuthSession(request: Request): SyntheticSession | null {
    const cookies = parseCookieHeader(request.headers.get('cookie'));
    const session = this.store.getSession(cookies[SESSION_COOKIE]);
    if (!session || session.username === '') return null;
    return session;
  }

  private getStudentForSession(session: SyntheticSession): SyntheticStudent | null {
    return this.store.findStudent(session.username) ?? null;
  }

  private async handleDefaultPage(request: Request, url: URL): Promise<Response> {
    const cookies = parseCookieHeader(request.headers.get('cookie'));
    let session = this.store.getSession(cookies[SESSION_COOKIE]);
    let newCookie: string | null = null;
    if (!session) {
      session = this.store.createSession('');
      newCookie = sessionCookie(session.id);
    }

    const method = request.method.toUpperCase();
    if (method === 'GET') {
      return this.handleGetPage(url, session, newCookie);
    }
    if (method === 'POST') {
      const form = await readFormData(request);
      return this.handlePostPage(request, url, session, newCookie, form);
    }
    return new Response('Method Not Allowed', { status: 405 });
  }

  private handleGetPage(url: URL, session: SyntheticSession, newCookie: string | null): Response {
    const slug = (url.searchParams.get('page') ?? 'gioithieu').toLowerCase();
    const authSession = session.username !== '' ? session : null;

    if (slug === 'dangnhap' || slug === 'login') {
      const err = url.searchParams.get('err') ?? '';
      let error: string | undefined;
      if (err === 'serveroverload') error = EDUSOFT_LOGIN_ERROR_MESSAGES.serveroverload;
      else if (err === 'sessionreuse') error = EDUSOFT_LOGIN_ERROR_MESSAGES.sessionreuse;
      else if (err) error = 'Đăng nhập không thành công';
      return htmlResponse(renderLoginPage({ error, errorCode: err || undefined }), { cookie: newCookie });
    }

    if (!authSession) {
      return redirectResponse('/Default.aspx?page=dangnhap', newCookie);
    }
    const student = this.getStudentForSession(authSession);
    if (!student) return redirectResponse('/Default.aspx?page=dangnhap', newCookie);

    if (slug === 'sohocphi' || slug === 'xemhocphi') {
      return redirectResponse('/Default.aspx?page=xemhocphiedunet');
    }
    const page = renderPageForSlug(slug, student, this.store, {
      id: url.searchParams.get('id') ?? '',
      type: url.searchParams.get('type') ?? '',
    });
    return htmlResponse(page.html, { cookie: newCookie });
  }

  private async handlePostPage(
    request: Request,
    url: URL,
    session: SyntheticSession,
    newCookie: string | null,
    form: Record<string, string>,
  ): Promise<Response> {
    void request;
    const usernameField = formValueBySuffix(form, 'txtTaiKhoa');
    const passwordField = formValueBySuffix(form, 'txtMatKhau');
    const isLoginPost = Boolean(usernameField !== undefined && passwordField !== undefined) ||
      formWasSubmitted(form, 'btnDangNhap');

    if (isLoginPost) {
      const username = (usernameField ?? '').trim();
      const password = passwordField ?? '';
      const student = this.store.findStudentByCredentials(username, password);
      if (!student) {
        const error = 'Tên đăng nhập hoặc mật khẩu không đúng. Vui lòng thử lại.';
        return htmlResponse(renderLoginPage({ error }), { cookie: newCookie });
      }
      this.store.removeSession(session.id);
      const authenticated = this.store.createSession(student.username);
      return redirectResponse('/Default.aspx?page=gioithieu', sessionCookie(authenticated.id));
    }

    let authSession = session.username !== '' ? session : null;
    if (!authSession) {
      return redirectResponse('/Default.aspx?page=dangnhap', newCookie);
    }
    const student = this.getStudentForSession(authSession);
    if (!student) {
      return redirectResponse('/Default.aspx?page=dangnhap', newCookie);
    }

    const target = eventTarget(form);
    if (target.endsWith('lbtnLogOut')) {
      this.store.removeSession(authSession.id);
      return redirectResponse('/Default.aspx?page=dangnhap', sessionCookie('', 0));
    }

    const slug = (url.searchParams.get('page') ?? 'gioithieu').toLowerCase();
    const cookie = newCookie;

    if (target.endsWith('lbtnChangePass')) {
      return redirectResponse('/Default.aspx?page=thaydoittcn', cookie);
    }
    if (target.endsWith('lbtnThongBao')) {
      return redirectResponse('/Default.aspx?page=xemthongbao', cookie);
    }

    if (slug === 'thoikhoabieu') {
      const selectedSemester = formValueBySuffix(form, 'ddlChonNHHK') ?? '20262';
      const selectedType = formValueBySuffix(form, 'ddlLoai') ?? '0';
      let selectedWeek = formValueBySuffix(form, 'ddlTuan') ?? '22';
      const weekMatch = /(\d+)/.exec(selectedWeek);
      const weekNumber = weekMatch ? Number.parseInt(weekMatch[1] ?? '', 10) : 22;
      if (formWasSubmitted(form, 'btnTuanToi')) selectedWeek = String(Math.min(43, weekNumber + 1));
      if (formWasSubmitted(form, 'btnTrangTruoc')) selectedWeek = String(Math.max(22, weekNumber - 1));
      if (formWasSubmitted(form, 'btnTuanCuoi')) selectedWeek = '43';
      return htmlResponse(renderSchedulePage(student, this.store, {
        semester: selectedSemester,
        type: selectedType,
        week: selectedWeek,
      }), { cookie });
    }

    if (slug === 'xemdiemthi') {
      const semesterInput = formValueBySuffix(form, 'txtChonHK') ?? '';
      return htmlResponse(renderGradesPage(student, semesterInput), { cookie });
    }

    if (slug === 'xemlichthi') {
      const semester = formValueBySuffix(form, 'dropNHHK') ?? '20261';
      return htmlResponse(renderFinalExamsPage(student, semester), { cookie });
    }

    if (slug === 'ctdtkhoisv') {
      const program = formValueBySuffix(form, 'dropNganhSV') ?? 'ITCS25IU11';
      return htmlResponse(renderCurriculumPage(student, this.store, program), { cookie });
    }

    if (slug === 'xemmontienquyet') {
      let selectedType = formValueBySuffix(form, 'radLoaiTQ') ?? '1';
      if (target.endsWith('radLoaiTQ$1')) selectedType = '2';
      else if (target.endsWith('radLoaiTQ$2')) selectedType = '3';
      return htmlResponse(renderPrerequisitesPage(student, selectedType), { cookie });
    }

    if (slug === 'xemhocphi' || slug === 'xemhocphiedunet') {
      let mode = formValueBySuffix(form, 'DiemTB') ?? 'rdXemTongHop';
      if (target.endsWith('rdXemChiTietTatCaHK')) mode = 'rdXemChiTietTatCaHK';
      else if (target.endsWith('rdXemChiTiet1HK')) mode = 'rdXemChiTiet1HK';
      else if (target.endsWith('rdXemTongHop')) mode = 'rdXemTongHop';
      const semester = formValueBySuffix(form, 'txtNHHK') ?? '20262';
      const valid = /^\d+$/.test(semester.trim());
      const html = renderTuitionPage(student, this.store, {
        mode,
        semester,
        showTables: valid,
        error: valid ? undefined : 'Vui lòng nhập đúng định dạng học kỳ',
      });
      return htmlResponse(html, { cookie });
    }

    if (slug === 'thaydoittcn') {
      if (target.endsWith('btnTDMKhau')) {
        return htmlResponse(renderProfilePage(student, undefined, { mode: 'password' }), { cookie });
      }
      if (formWasSubmitted(form, 'btnHuyBo')) {
        return htmlResponse(renderProfilePage(student), { cookie });
      }
      const currentPassword = formValueBySuffix(form, 'txtMKHienTai');
      const newPassword = formValueBySuffix(form, 'txtMKMoi');
      const confirmPassword = formValueBySuffix(form, 'txtXacNhanMK');
      if (currentPassword !== undefined || newPassword !== undefined || confirmPassword !== undefined) {
        if (formWasSubmitted(form, 'btnLuuLai')) {
          if (currentPassword !== student.password) {
            return htmlResponse(renderProfilePage(student, 'Mật khẩu hiện tại không đúng', { mode: 'password' }), { cookie });
          }
          if (!newPassword || !confirmPassword || newPassword !== confirmPassword) {
            return htmlResponse(renderProfilePage(student, 'Xác nhận mật khẩu không khớp', { mode: 'password' }), { cookie });
          }
          student.password = newPassword;
          return htmlResponse(renderProfilePage(student, 'Đổi mật khẩu thành công'), { cookie });
        }
        return htmlResponse(renderProfilePage(student, undefined, { mode: 'password' }), { cookie });
      }
      if (formWasSubmitted(form, 'btnLuuLai')) {
        const phone1 = formValueBySuffix(form, 'txtDT1');
        const phone2 = formValueBySuffix(form, 'txtDT2');
        const email1 = formValueBySuffix(form, 'txtEmail1');
        const email2 = formValueBySuffix(form, 'txtEmail2');
        if (phone1 !== undefined) student.phone1 = phone1;
        if (phone2 !== undefined) student.phone2 = phone2;
        if (email1 !== undefined) student.email1 = email1;
        if (email2 !== undefined) student.email2 = email2;
        return htmlResponse(renderProfilePage(student, 'Lưu thông tin thành công'), { cookie });
      }
      return htmlResponse(renderProfilePage(student), { cookie });
    }

    if (slug === 'ykiensinhvien') {
      if (target.endsWith('LinkButton1')) {
        return htmlResponse(renderFeedbackPage(student, this.store, { showResponses: true }), { cookie });
      }
      if (formWasSubmitted(form, 'btnSave')) {
        const subject = formValueBySuffix(form, 'txtSubject') ?? '';
        const content = formValueBySuffix(form, 'txtContent') ?? '';
        const category = formValueBySuffix(form, 'dropPhanLoai') ?? '';
        if (subject.trim() === '' || content.trim() === '') {
          return htmlResponse(renderFeedbackPage(student, this.store, { message: 'Vui lòng nhập đầy đủ chủ đề và nội dung' }), { cookie });
        }
        this.store.addFeedback(student.username, { subject, content, category });
        return htmlResponse(renderFeedbackPage(student, this.store, { message: 'Gửi ý kiến thành công' }), { cookie });
      }
      if (formWasSubmitted(form, 'btnHuy')) {
        return htmlResponse(renderFeedbackPage(student, this.store), { cookie });
      }
      return htmlResponse(renderFeedbackPage(student, this.store), { cookie });
    }

    if (slug === 'dkmonhoc') {
      const page = renderPageForSlug('dkmonhoc', student, this.store, {});
      return htmlResponse(page.html, { cookie });
    }

    const fallback = renderPageForSlug(slug, student, this.store, {
      id: url.searchParams.get('id') ?? '',
      type: url.searchParams.get('type') ?? '',
    });
    const html = fallback.message
      ? renderLayout({ title: slug, slug, student, body: '<div id="content"><p>' + fallback.message + '</p></div>' })
      : fallback.html;
    return htmlResponse(html, { cookie });
  }

  private async handleAjaxPro(request: Request, url: URL): Promise<Response> {
    const method = request.headers.get('x-ajaxpro-method') ?? '';
    const rawBody = await request.text();
    let args: Record<string, unknown> = {};
    try {
      const parsed: unknown = JSON.parse(rawBody || '{}');
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) args = parsed as Record<string, unknown>;
    } catch {
      return ajaxError({ Message: 'Invalid AjaxPro JSON payload', Type: 'System.FormatException', Source: 'EduSoft.Web' });
    }

    const rawFileName = url.pathname.split('/').pop() ?? '';
    let fileName = rawFileName;
    try {
      fileName = decodeURIComponent(rawFileName);
    } catch {
      // Keep the raw file name.
    }
    const typeName = fileName.split(',')[0] ?? '';
    const simpleName = typeName.split('.').pop() ?? '';
    const session = this.getAuthSession(request);
    const needsAuthentication = simpleName === 'DangKyMonHoc' || simpleName === 'ThoiKhoaBieu';
    if (needsAuthentication && !session) {
      const bt = String.fromCharCode(96);
      return ajaxError({
        Message: 'Object reference not set to an instance of an object.',
        Type: 'System.NullReferenceException',
        Stack: '   at EduSoft.Web.UC.DangKyMonHoc.GetDanhSachMonHocHienThi(List' + bt + '1 lstToDK)\r\n   at EduSoft.Web.UC.DangKyMonHoc.LocTheoMonHoc(String dkLoc)',
        TargetSite: 'System.String GetDanhSachMonHocHienThi(System.Collections.Generic.List' + bt + '1[EduSoft.DomainModel.ToDangKy])',
        Source: 'EduSoft.Web',
      });
    }

    try {
      const value = this.dispatchAjax(simpleName, method, args, session);
      return ajaxValue(value);
    } catch (error) {
      if (error instanceof EmulatorAjaxFailure) return ajaxError(error.remote);
      return ajaxError({
        Message: error instanceof Error ? error.message : String(error),
        Type: 'System.Exception',
        Source: 'EduSoft.Web',
      });
    }
  }

  private dispatchAjax(simpleName: string, method: string, args: Record<string, unknown>, session: SyntheticSession | null): unknown {
    if (simpleName === 'DangKyMonHoc') {
      if (!session) throw new EmulatorAjaxFailure({ Message: 'Not authenticated', Type: 'System.NullReferenceException', Source: 'EduSoft.Web' });
      const username = session.username;
      const registration = this.store.getUserRegistration(username);
      switch (method) {
        case 'LocTheoMonHoc':
          return renderCatalogTable(filterCoursesByKeyword(this.store.courses, str(args.dkLoc)));
        case 'LoadDanhSachKhoaLop':
          return renderFilterListValue(this.store);
        case 'LoadChuongTrinhDaoTaoHeNganh':
          return '<div id="divHeNganh">Chương trình đào tạo theo hệ/ngành (emulator)</div>|||||<div id="divCTDTNganh">Chọn hệ đào tạo và ngành để xem chương trình.</div>';
        case 'LoadChuongTrinhDaoTaoKhoiLop':
          return '<div id="divLTCTKhoi">Chương trình đào tạo theo khối lớp (emulator)</div>';
        case 'LocTheoMaKhoa': {
          const isKhoa = toBool(args.isKhoa);
          const maKhoa = str(args.maKhoaLop);
          const dk = str(args.dk);
          let courses = [...this.store.courses];
          if (maKhoa) {
            courses = courses.filter((course) => isKhoa
              ? course.facultyCode === maKhoa || course.cohort === maKhoa
              : course.maLop === maKhoa);
          }
          return renderCatalogTable(filterCoursesByKeyword(courses, dk));
        }
        case 'LocTheoCTDTHeNganh': {
          const maNganh = str(args.MaNganh);
          const courses = maNganh
            ? this.store.courses.filter((course) => course.majorCodes.includes(maNganh) || course.majorCodes.some((code) => code.includes(maNganh)))
            : [...this.store.courses];
          return renderCatalogTable(courses);
        }
        case 'LocTheoCTDTKhoiLop': {
          const maKhoi = str(args.maKhoi);
          const courses = maKhoi
            ? this.store.courses.filter((course) => course.cohort === maKhoi || course.maKhoiSinhVien === maKhoi || course.majorCodes.includes(maKhoi))
            : [...this.store.courses];
          return renderCatalogTable(courses);
        }
        case 'LocTheoMHTuChon':
          return renderCatalogTable(this.store.courses.filter((course) => course.maNh2 !== ''));
        case 'DangKySelectedChange':
          return buildSelectionResponse(this.store, username, args);
        case 'LuuVaoKetQuaDangKy':
          return applyPersistSelection(this.store, username, args);
        case 'XoaKQDKTheoMaDK':
          return deleteRegisteredCourses(this.store, username, str(args.danhSachMaDangKy));
        case 'ShowDSDaDangKy':
          return renderRegisteredWrapper(registration.registered);
        case 'KiemTraTrungNhom':
          return registration.duplicateGroupMessage;
        case 'LuuDanhSachDangKy':
          return registration.saveWarningMessage;
        case 'LuuDanhSachDangKy_HopLe': {
          if (registration.serverBusy) return 'false||';
          registration.saved = true;
          const prefix = registration.commitWarningMessage ? registration.commitWarningMessage : '';
          return prefix + '||default.aspx?page=xemhocphi';
        }
        case 'ThayDoiLoaiDK':
          registration.registrationType = str(args.loai);
          return true;
        case 'LuuNguyenVong':
          registration.wishes.push({
            maMonHoc: str(args.maMonHoc),
            maNhom: str(args.maNhom),
            maTo: str(args.maTo),
            buoi: str(args.buoi),
            createdAt: this.store.now(),
          });
          return 'Đã lưu nguyện vọng đăng ký';
        case 'LoadNhomTo':
          return renderNhomToHtml();
        default:
          throw new EmulatorAjaxFailure({ Message: 'Method ' + method + ' not found', Type: 'System.MissingMethodException', Source: 'EduSoft.Web' });
      }
    }

    if (simpleName === 'DefaultMaster' && method === 'CheckGoogle') return false;
    if (simpleName === 'DangNhap') {
      if (method === 'CheckGoogle') return false;
      if (method === 'CheckLogin365') return false;
    }
    if (simpleName === 'Logout') {
      if (method === 'ChangeLanguage' || method === 'ChangeFont') return true;
    }
    if (simpleName === 'Footer') return '';
    if (simpleName === 'GioiThieu' && method === 'GetHitCounter') return 12345;
    if (simpleName === 'ThoiKhoaBieu' && method === 'LoadDatatablePrint') return renderScheduleGridForPrint(this.store);
    throw new EmulatorAjaxFailure({ Message: 'Method ' + simpleName + '.' + method + ' not found', Type: 'System.MissingMethodException', Source: 'EduSoft.Web' });
  }
}

function renderScheduleGridForPrint(store: EdusoftEmulatorStore): string {
  void store;
  return '<div id="divInTKB">Lịch in thời khóa biểu (emulator)</div>';
}

export { EdusoftEmulatorStore, fullControl };
export { renderMidtermExamsPage, renderNotificationsPage, renderPrerequisitesPage, renderFeedbackPage, renderFinalExamsPage, renderGradesPage, renderSchedulePage, renderCurriculumPage, renderTuitionPage, renderProfilePage };
