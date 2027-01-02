import { AjaxProClient } from './ajaxpro';
import { EdusoftError, EdusoftHttpError, EdusoftLoginError, EdusoftPostbackError, EdusoftSessionError } from './errors';
import { findAllByTag, parseHtml } from './html';
import { HttpSession, MemoryCookieJar, type CookieJarLike, type HttpResponse } from './http';
import {
  findInputBySuffix,
  parseCurriculumPage,
  parseEInvoicePage,
  parseFeedbackPage,
  parseFinalExamsPage,
  parseGradesPage,
  parseMenuLinks,
  parseMidtermExamsPage,
  parseNotificationPage,
  parsePrerequisitesPage,
  parseProfilePage,
  parseSchedulePage,
  parseStudentInfo,
  parseTuitionPage,
  selectOptions,
  selectedValue,
  type CurriculumPage,
  type EInvoicePage,
  type ExamPage,
  type FeedbackPage,
  type GradeRow,
  type GradesPage,
  type MenuLink,
  type NotificationPage,
  type PrerequisitesPage,
  type ProfilePage,
  type SchedulePage,
  type SelectOption,
  type StudentInfo,
  type TuitionPage,
  type ButtonInfo,
} from './pages';
import { parseGenericPage, type GenericPage } from './pages/info';
import { DEFAULT_REGISTRATION_CONFIG, parseRegistrationConfig, type RegistrationConfig } from './registration/config';
import { parseCatalogHtml, type CatalogRow } from './registration/catalog';
import {
  interpretSelectionResponse,
  type ConfirmOutcome,
  type PersistSelectionArgs,
  type SelectionOutcome,
} from './registration/decision';
import {
  interpretDeleteResponse,
  interpretDuplicateGroupCheck,
  interpretLoadFilterList,
  interpretPersistSelection,
  interpretSaveCommit,
  interpretSaveRegistration,
  parseRegisteredCourses,
  type DeleteOutcome,
  type LoadFilterListOutcome,
  type PersistSelectionOutcome,
  type RegisteredCourse,
} from './registration/flows';
import {
  buildPostData,
  extractFormState,
  getFormControlByNameSuffix,
  hasLoginPasswordField,
  detectPostbackError,
  parseAutoPostBackTarget,
  type FieldOverrides,
  type FormState,
} from './webforms';
import {
  EDUSOFT_LOGIN_ERROR_MESSAGES,
  parseLoginErrorFromUrl,
  parseLoginPage,
  requireLoginFields,
} from './pages/login';

export interface EdusoftClientOptions {
  baseUrl?: string;
  fetch?: typeof fetch;
  cookieJar?: CookieJarLike;
  timeoutMs?: number;
  userAgent?: string;
  /** Permits requests that can change server state. Off by default (ADR 0006). */
  allowWrites?: boolean;
}

export interface RawPage {
  html: string;
  url: string;
}

export interface EdusoftPage<T> extends RawPage {
  parsed: T;
}

export interface EdusoftLoginResult {
  authenticated: true;
  url: string;
  menuLinks: MenuLink[];
  home: RawPage;
}

export interface RegistrationPage extends RawPage {
  config: RegistrationConfig | null;
  registered: RegisteredCourse[];
  filterPanel: LoadFilterListOutcome | null;
  menuLinks: MenuLink[];
}

export interface SelectionActionResult {
  initialOutcome: SelectionOutcome;
  finalOutcome: SelectionOutcome;
  acceptedConfirm: boolean;
  persisted: boolean;
  html?: string;
  alert?: string;
}

export interface PersistSelectionResult {
  html: string;
  alert?: string;
}

export type SaveRegistrationResult =
  | { kind: 'completed'; location: string; message?: string }
  | { kind: 'blocked'; stage: 'duplicate-group' | 'server'; message: string }
  | { kind: 'cancelled'; stage: 'save-confirm'; message: string };

export interface HomePage extends GenericPage {
  menuLinks: MenuLink[];
  student: StudentInfo;
}

export interface PostBackOptions {
  html?: string;
  currentUrl?: string;
  eventTarget?: string;
  eventArgument?: string;
  overrides?: FieldOverrides;
  controlSuffix?: string;
  value?: string;
  submitSuffix?: string;
}

const LOGOUT_TARGET = 'ctl00$Header1$Logout1$lbtnLogOut';

function pagePath(slug: string): string {
  if (/^\/?Default\.aspx(?:\?|$)/i.test(slug)) return slug.startsWith('/') ? slug : '/' + slug;
  if (/^page=/i.test(slug)) return '/Default.aspx?' + slug;
  if (slug.includes('&')) {
    const [page, ...rest] = slug.split('&');
    return '/Default.aspx?page=' + encodeURIComponent(page ?? '') + '&' + rest.join('&');
  }
  return '/Default.aspx?page=' + encodeURIComponent(slug);
}

function asString(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

function findRadioByValue(html: string, value: string) {
  return findAllByTag(parseHtml(html), 'input').find((input) => {
    const type = (input.attrs.type ?? '').toLowerCase();
    return type === 'radio' && input.attrs.value === value;
  }) ?? null;
}

function findLinkButtonTarget(html: string, idSuffix: string): { target: string; argument: string } | null {
  const anchor = findAllByTag(parseHtml(html), 'a').find((candidate) => (candidate.attrs.id ?? '').endsWith(idSuffix));
  if (!anchor) return null;
  const href = anchor.attrs.href ?? '';
  const call = /__doPostBack\(\s*\\?['"]([^'"]*?)\\?['"]\s*,\s*\\?['"]([^'"]*?)\\?['"]\s*\)/.exec(href);
  if (call) return { target: call[1] ?? '', argument: call[2] ?? '' };
  const id = anchor.attrs.id ?? '';
  if (!id) return null;
  return { target: id.split('_').join('$'), argument: '' };
}

export class EdusoftClient {
  readonly http: HttpSession;
  readonly ajax: AjaxProClient;
  private registrationConfig: RegistrationConfig | null = null;

  constructor(options: EdusoftClientOptions = {}) {
    const cookieJar = options.cookieJar ?? new MemoryCookieJar();
    this.http = new HttpSession({
      baseUrl: options.baseUrl,
      fetch: options.fetch,
      cookieJar,
      timeoutMs: options.timeoutMs,
      userAgent: options.userAgent,
      allowWrites: options.allowWrites,
    });
    this.ajax = new AjaxProClient(this.http, { timeoutMs: options.timeoutMs });
  }

  get cookieJar(): CookieJarLike {
    return this.http.cookieJar;
  }

  private ensureOk(response: HttpResponse): void {
    if (response.status < 200 || response.status >= 300) {
      throw new EdusoftHttpError({
        status: response.status,
        method: 'GET',
        url: response.url,
        bodySnippet: response.body.slice(0, 300),
      });
    }
  }

  private assertNotLoginPage(html: string, url: string): void {
    if (hasLoginPasswordField(html)) {
      throw new EdusoftSessionError('Edusoft session is missing or expired', url);
    }
  }

  async fetchRaw(slug: string): Promise<RawPage> {
    const response = await this.http.get(pagePath(slug));
    this.ensureOk(response);
    return { html: response.body, url: response.url };
  }

  async fetchAuthenticated(slug: string): Promise<RawPage> {
    const page = await this.fetchRaw(slug);
    this.assertNotLoginPage(page.html, page.url);
    return page;
  }

  async getPage<T>(slug: string, parser: (html: string) => T): Promise<EdusoftPage<T>> {
    const page = await this.fetchAuthenticated(slug);
    return { ...page, parsed: parser(page.html) };
  }

  async login(username: string, password: string): Promise<EdusoftLoginResult> {
    const initial = await this.http.get(pagePath('dangnhap'));
    this.ensureOk(initial);
    const initialUrlError = parseLoginErrorFromUrl(initial.url);
    if (initialUrlError) {
      const code = initialUrlError.code === 'serveroverload' ? 'SERVER_OVERLOAD' : 'SESSION_REUSE';
      throw new EdusoftLoginError(code, initialUrlError.message, initial.url);
    }

    const page = parseLoginPage(initial.body);
    if (page.hasLoginForm) {
      const fields = requireLoginFields(page);
      const data = buildPostData(page.form, {
        [fields.usernameName]: username,
        [fields.passwordName]: password,
        [fields.submitName]: fields.submitValue,
      });
      const action = new URL(page.formAction || './Default.aspx', initial.url).toString();
      const response = await this.http.postForm(action, data);
      this.ensureOk(response);

      const urlError = parseLoginErrorFromUrl(response.url);
      if (urlError) {
        const code = urlError.code === 'serveroverload' ? 'SERVER_OVERLOAD' : 'SESSION_REUSE';
        throw new EdusoftLoginError(code, urlError.message, response.url);
      }

      if (hasLoginPasswordField(response.body)) {
        const failed = parseLoginPage(response.body);
        const message = failed.errorMessage ?? '';
        const code = message.includes(EDUSOFT_LOGIN_ERROR_MESSAGES.sessionreuse)
          ? 'SESSION_REUSE'
          : message.includes(EDUSOFT_LOGIN_ERROR_MESSAGES.serveroverload)
            ? 'SERVER_OVERLOAD'
            : 'INVALID_CREDENTIALS';
        throw new EdusoftLoginError(code, failed.errorMessage ?? 'Đăng nhập không thành công', response.url);
      }

      return {
        authenticated: true,
        url: response.url,
        menuLinks: parseMenuLinks(response.body),
        home: { html: response.body, url: response.url },
      };
    }

    const home = await this.fetchRaw('gioithieu');
    this.assertNotLoginPage(home.html, home.url);
    return {
      authenticated: true,
      url: home.url,
      menuLinks: parseMenuLinks(home.html),
      home,
    };
  }

  async logout(): Promise<void> {
    try {
      const page = await this.fetchRaw('gioithieu');
      if (hasLoginPasswordField(page.html)) return;
      const form = extractFormState(page.html, { formId: 'form1' });
      const data = buildPostData(form, {}, { eventTarget: LOGOUT_TARGET, eventArgument: '' });
      const action = new URL(form.action || './Default.aspx', page.url).toString();
      await this.http.postForm(action, data);
    } finally {
      this.http.cookieJar.clear();
    }
  }

  async getHome(): Promise<EdusoftPage<HomePage>> {
    return this.getPage('gioithieu', (html) => {
      const generic = parseGenericPage(html);
      return {
        ...generic,
        menuLinks: parseMenuLinks(html),
        student: parseStudentInfo(parseHtml(html)),
      };
    });
  }

  async postBack(slug: string, options: PostBackOptions = {}): Promise<RawPage & { form: FormState }> {
    let html = options.html;
    let currentUrl = options.currentUrl;
    if (html === undefined) {
      const page = await this.fetchAuthenticated(slug);
      html = page.html;
      currentUrl = page.url;
    }
    let form: FormState;
    try {
      form = extractFormState(html, { formId: 'form1' });
    } catch {
      form = extractFormState(html);
    }

    const overrides: FieldOverrides = { ...(options.overrides ?? {}) };
    let eventTarget = options.eventTarget;
    let eventArgument = options.eventArgument;

    if (options.controlSuffix) {
      const control = getFormControlByNameSuffix(form, options.controlSuffix);
      if (!control) throw new EdusoftError('Form control not found: ' + options.controlSuffix);
      if (options.value !== undefined) overrides[control.name] = options.value;
      if (eventTarget === undefined) {
        const target = parseAutoPostBackTarget(control.element);
        if (target) {
          eventTarget = target.target;
          eventArgument = target.argument;
        }
      }
    }

    if (options.submitSuffix) {
      const submit = getFormControlByNameSuffix(form, options.submitSuffix);
      if (!submit) throw new EdusoftError('Submit control not found: ' + options.submitSuffix);
      overrides[submit.name] = submit.value ?? '';
    }

    const postOptions = eventTarget !== undefined ? { eventTarget, eventArgument: eventArgument ?? '' } : {};
    const data = buildPostData(form, overrides, postOptions);
    const action = new URL(form.action || './Default.aspx', currentUrl ?? this.http.resolve(pagePath(slug))).toString();
    const response = await this.http.postForm(action, data);
    const rejected = detectPostbackError(response.body);
    if (rejected) throw new EdusoftPostbackError(rejected, response.url);
    this.ensureOk(response);
    this.assertNotLoginPage(response.body, response.url);
    return { html: response.body, url: response.url, form };
  }

  async getSchedule(options: { semester?: string; type?: string; week?: string; html?: string; currentUrl?: string } = {}): Promise<EdusoftPage<SchedulePage>> {
    let page: RawPage;
    if (options.html !== undefined) {
      page = { html: options.html, url: options.currentUrl ?? this.http.resolve(pagePath('thoikhoabieu')) };
    } else {
      page = await this.fetchAuthenticated('thoikhoabieu');
    }

    const applySelect = async (suffix: string, value: string): Promise<void> => {
      const root = parseHtml(page.html);
      const select = findAllByTag(root, 'select').find((item) => (item.attrs.id ?? '').endsWith(suffix) || (item.attrs.name ?? '').endsWith(suffix));
      if (!select) throw new EdusoftError('Schedule select not found: ' + suffix);
      const available = selectOptions(select);
      let resolvedValue = value;
      if (!available.some((option) => option.value === value) && suffix === 'ddlTuan') {
        const weekMatch = /(\d+)/.exec(value);
        const weekNumber = weekMatch?.[1];
        const matched = weekNumber
          ? available.find((option) => new RegExp('^Tuần\\s+' + weekNumber + '\\b').test(option.label))
          : undefined;
        if (matched) resolvedValue = matched.value;
      }
      if (!available.some((option) => option.value === resolvedValue)) {
        throw new EdusoftError('Schedule option ' + value + ' is not available for ' + suffix);
      }
      if (selectedValue(available) === resolvedValue) return;
      page = await this.postBack('thoikhoabieu', {
        html: page.html,
        currentUrl: page.url,
        controlSuffix: suffix,
        value: resolvedValue,
      });
    };

    if (options.semester !== undefined) await applySelect('ddlChonNHHK', options.semester);
    if (options.type !== undefined) await applySelect('ddlLoai', options.type);
    if (options.week !== undefined) await applySelect('ddlTuan', options.week);

    return { html: page.html, url: page.url, parsed: parseSchedulePage(page.html) };
  }

  async getGrades(semester?: string): Promise<EdusoftPage<GradesPage>> {
    const initial = await this.fetchAuthenticated('xemdiemthi');
    if (semester === undefined) {
      return { ...initial, parsed: parseGradesPage(initial.html) };
    }
    const root = parseHtml(initial.html);
    const input = findInputBySuffix(root, 'txtChonHK');
    if (!input?.attrs.name) throw new EdusoftError('Grade semester input was not found');
    const page = await this.postBack('xemdiemthi', {
      html: initial.html,
      currentUrl: initial.url,
      overrides: { [input.attrs.name]: semester },
      submitSuffix: 'btnChonHK',
    });
    return { html: page.html, url: page.url, parsed: parseGradesPage(page.html) };
  }

  async getFinalExams(semester?: string): Promise<EdusoftPage<ExamPage>> {
    const initial = await this.fetchAuthenticated('xemlichthi');
    if (semester === undefined) {
      return { ...initial, parsed: parseFinalExamsPage(initial.html) };
    }
    const page = await this.postBack('xemlichthi', {
      html: initial.html,
      currentUrl: initial.url,
      controlSuffix: 'dropNHHK',
      value: semester,
    });
    return { html: page.html, url: page.url, parsed: parseFinalExamsPage(page.html) };
  }

  async getMidtermExams(): Promise<EdusoftPage<ExamPage>> {
    const initial = await this.fetchAuthenticated('xemlichthigk');
    return { ...initial, parsed: parseMidtermExamsPage(initial.html) };
  }

  async getCurriculum(program?: string): Promise<EdusoftPage<CurriculumPage>> {
    const initial = await this.fetchAuthenticated('ctdtkhoisv');
    if (program === undefined) {
      return { ...initial, parsed: parseCurriculumPage(initial.html) };
    }
    const page = await this.postBack('ctdtkhoisv', {
      html: initial.html,
      currentUrl: initial.url,
      controlSuffix: 'dropNganhSV',
      value: program,
    });
    return { html: page.html, url: page.url, parsed: parseCurriculumPage(page.html) };
  }

  async getPrerequisites(type?: '1' | '2' | '3'): Promise<EdusoftPage<PrerequisitesPage>> {
    const initial = await this.fetchAuthenticated('xemmontienquyet');
    if (type === undefined) {
      return { ...initial, parsed: parsePrerequisitesPage(initial.html) };
    }
    const current = parsePrerequisitesPage(initial.html);
    if (current.selectedType === type) {
      return { ...initial, parsed: current };
    }
    const radio = findRadioByValue(initial.html, type);
    if (!radio) throw new EdusoftError('Prerequisite type radio not found: ' + type);
    const target = parseAutoPostBackTarget(radio);
    if (!target) {
      if (type === '1') {
        const fresh = await this.fetchAuthenticated('xemmontienquyet');
        return { ...fresh, parsed: parsePrerequisitesPage(fresh.html) };
      }
      throw new EdusoftError('Prerequisite radio ' + type + ' has no postback target');
    }
    const name = radio.attrs.name ?? '';
    const page = await this.postBack('xemmontienquyet', {
      html: initial.html,
      currentUrl: initial.url,
      overrides: { [name]: type },
      eventTarget: target.target,
      eventArgument: target.argument,
    });
    return { html: page.html, url: page.url, parsed: parsePrerequisitesPage(page.html) };
  }

  async getTuition(options: {
    mode?: 'rdXemTongHop' | 'rdXemChiTietTatCaHK' | 'rdXemChiTiet1HK';
    semester?: string;
    submit?: boolean;
    html?: string;
    currentUrl?: string;
  } = {}): Promise<EdusoftPage<TuitionPage>> {
    let page: RawPage;
    if (options.html !== undefined) {
      page = { html: options.html, url: options.currentUrl ?? this.http.resolve(pagePath('xemhocphiedunet')) };
    } else {
      page = await this.fetchAuthenticated('xemhocphiedunet');
    }
    let parsed = parseTuitionPage(page.html);

    if (options.mode && options.mode !== parsed.selectedMode) {
      const radio = findRadioByValue(page.html, options.mode);
      if (!radio) throw new EdusoftError('Tuition mode radio not found: ' + options.mode);
      const target = parseAutoPostBackTarget(radio);
      if (target) {
        const radioName = radio.attrs.name ?? '';
        page = await this.postBack('xemhocphiedunet', {
          html: page.html,
          currentUrl: page.url,
          overrides: { [radioName]: options.mode },
          eventTarget: target.target,
          eventArgument: target.argument,
        });
      } else if (options.mode === 'rdXemTongHop') {
        page = await this.fetchAuthenticated('xemhocphiedunet');
      } else {
        throw new EdusoftError('Tuition mode ' + options.mode + ' has no postback target');
      }
      parsed = parseTuitionPage(page.html);
    }

    if (options.submit || options.semester !== undefined) {
      const root = parseHtml(page.html);
      const overrides: FieldOverrides = {};
      if (options.semester !== undefined) {
        const input = findInputBySuffix(root, 'txtNHHK');
        if (!input?.attrs.name) throw new EdusoftError('Tuition semester input was not found');
        overrides[input.attrs.name] = options.semester;
      }
      page = await this.postBack('xemhocphiedunet', {
        html: page.html,
        currentUrl: page.url,
        overrides,
        submitSuffix: 'btnTim',
      });
      parsed = parseTuitionPage(page.html);
    }

    return { html: page.html, url: page.url, parsed };
  }

  async getProfile(): Promise<EdusoftPage<ProfilePage>> {
    const page = await this.fetchAuthenticated('thaydoittcn');
    return { ...page, parsed: parseProfilePage(page.html) };
  }

  async getPasswordChangePage(): Promise<EdusoftPage<ProfilePage>> {
    const initial = await this.fetchAuthenticated('thaydoittcn');
    const parsedInitial = parseProfilePage(initial.html);
    if (parsedInitial.mode === 'password') {
      return { ...initial, parsed: parsedInitial };
    }
    const link = parsedInitial.links.changePassword;
    if (!link || !link.target) throw new EdusoftError('Password change link was not found');
    const page = await this.postBack('thaydoittcn', {
      html: initial.html,
      currentUrl: initial.url,
      eventTarget: link.target,
      eventArgument: link.argument,
    });
    return { html: page.html, url: page.url, parsed: parseProfilePage(page.html) };
  }

  async changePassword(input: { current: string; next: string; confirm?: string }): Promise<EdusoftPage<ProfilePage>> {
    const initial = await this.getPasswordChangePage();
    const root = parseHtml(initial.html);
    const currentInput = findInputBySuffix(root, 'txtMKHienTai');
    const newInput = findInputBySuffix(root, 'txtMKMoi');
    const confirmInput = findInputBySuffix(root, 'txtXacNhanMK');
    if (!currentInput?.attrs.name || !newInput?.attrs.name || !confirmInput?.attrs.name) {
      throw new EdusoftError('Password change fields were not found');
    }
    const page = await this.postBack('thaydoittcn', {
      html: initial.html,
      currentUrl: initial.url,
      overrides: {
        [currentInput.attrs.name]: input.current,
        [newInput.attrs.name]: input.next,
        [confirmInput.attrs.name]: input.confirm ?? input.next,
      },
      submitSuffix: 'btnLuuLai',
    });
    return { html: page.html, url: page.url, parsed: parseProfilePage(page.html) };
  }

  async updateProfile(patch: { phone1?: string; phone2?: string; email1?: string; email2?: string }): Promise<EdusoftPage<ProfilePage>> {
    const initial = await this.fetchAuthenticated('thaydoittcn');
    const overrides: FieldOverrides = {};
    const bind = (suffix: string, value: string | undefined): void => {
      if (value === undefined) return;
      const input = findInputBySuffix(parseHtml(initial.html), suffix);
      if (!input?.attrs.name) throw new EdusoftError('Profile field not found: ' + suffix);
      overrides[input.attrs.name] = value;
    };
    bind('txtDT1', patch.phone1);
    bind('txtDT2', patch.phone2);
    bind('txtEmail1', patch.email1);
    bind('txtEmail2', patch.email2);
    const page = await this.postBack('thaydoittcn', {
      html: initial.html,
      currentUrl: initial.url,
      overrides,
      submitSuffix: 'btnLuuLai',
    });
    return { html: page.html, url: page.url, parsed: parseProfilePage(page.html) };
  }

  async getFeedback(options: { showResponses?: boolean } = {}): Promise<EdusoftPage<FeedbackPage>> {
    let page = await this.fetchAuthenticated('ykiensinhvien');
    if (options.showResponses) {
      const target = findLinkButtonTarget(page.html, 'LinkButton1');
      if (!target) throw new EdusoftError('Feedback responses link was not found');
      page = await this.postBack('ykiensinhvien', {
        html: page.html,
        currentUrl: page.url,
        eventTarget: target.target,
        eventArgument: target.argument,
      });
    }
    return { ...page, parsed: parseFeedbackPage(page.html) };
  }

  async submitFeedback(input: { subject: string; content: string; category?: string }): Promise<EdusoftPage<FeedbackPage>> {
    const initial = await this.fetchAuthenticated('ykiensinhvien');
    const root = parseHtml(initial.html);
    const overrides: FieldOverrides = {};
    const subject = findInputBySuffix(root, 'txtSubject');
    const content = findAllByTag(root, 'textarea').find((area) => (area.attrs.id ?? '').endsWith('txtContent') || (area.attrs.name ?? '').endsWith('txtContent'));
    if (!subject?.attrs.name || !content?.attrs.name) throw new EdusoftError('Feedback form fields were not found');
    overrides[subject.attrs.name] = input.subject;
    overrides[content.attrs.name] = input.content;
    if (input.category !== undefined) {
      const select = findAllByTag(root, 'select').find((item) => (item.attrs.id ?? '').endsWith('dropPhanLoai') || (item.attrs.name ?? '').endsWith('dropPhanLoai'));
      if (select?.attrs.name) overrides[select.attrs.name] = input.category;
    }
    const page = await this.postBack('ykiensinhvien', {
      html: initial.html,
      currentUrl: initial.url,
      overrides,
      submitSuffix: 'btnSave',
    });
    return { html: page.html, url: page.url, parsed: parseFeedbackPage(page.html) };
  }

  async getEInvoice(): Promise<EdusoftPage<EInvoicePage>> {
    const page = await this.fetchAuthenticated('hddt');
    return { ...page, parsed: parseEInvoicePage(page.html) };
  }

  async getInformationPage(slug = 'danhsachthongtin'): Promise<EdusoftPage<GenericPage>> {
    const page = await this.fetchAuthenticated(slug);
    return { ...page, parsed: parseGenericPage(page.html) };
  }

  async getNewsList(type: '0' | '1' = '0'): Promise<EdusoftPage<GenericPage>> {
    return this.getInformationPage('danhsachthongtin&type=' + type);
  }

  async getNewsDetail(id: string): Promise<EdusoftPage<GenericPage>> {
    return this.getInformationPage('chitietthongtin&id=' + encodeURIComponent(id));
  }

  async getAboutPage(): Promise<EdusoftPage<GenericPage>> {
    return this.getInformationPage('thongtinsp');
  }

  async getNotifications(): Promise<EdusoftPage<NotificationPage>> {
    const page = await this.fetchAuthenticated('xemthongbao');
    return { ...page, parsed: parseNotificationPage(page.html) };
  }

  async getRegistration(): Promise<RegistrationPage> {
    const page = await this.fetchAuthenticated('dkmonhoc');
    const config = parseRegistrationConfig(page.html);
    this.registrationConfig = config;
    const registered = parseRegisteredCourses(page.html);
    const filterRaw = await this.ajax.call<unknown>('DangKyMonHoc', 'LoadDanhSachKhoaLop', {});
    const filterPanel = interpretLoadFilterList(asString(filterRaw), config?.mondphoc ?? 0);
    return {
      html: page.html,
      url: page.url,
      config,
      registered,
      filterPanel,
      menuLinks: parseMenuLinks(page.html),
    };
  }

  async loadCatalog(dkLoc = ''): Promise<CatalogRow[]> {
    const raw = await this.ajax.call<unknown>('DangKyMonHoc', 'LocTheoMonHoc', { dkLoc });
    return parseCatalogHtml(asString(raw));
  }

  async filterCatalogByFaculty(input: { isKhoa: boolean; maKhoaLop: string; dk?: string }): Promise<CatalogRow[]> {
    const raw = await this.ajax.call<unknown>('DangKyMonHoc', 'LocTheoMaKhoa', {
      isKhoa: input.isKhoa,
      maKhoaLop: input.maKhoaLop,
      dk: input.dk ?? '',
    });
    return parseCatalogHtml(asString(raw));
  }

  async filterCatalogByMajor(maHDT: string, maNganh: string): Promise<CatalogRow[]> {
    const raw = await this.ajax.call<unknown>('DangKyMonHoc', 'LocTheoCTDTHeNganh', { maHDT, MaNganh: maNganh });
    return parseCatalogHtml(asString(raw));
  }

  async filterCatalogByCohort(maKhoi: string): Promise<CatalogRow[]> {
    const raw = await this.ajax.call<unknown>('DangKyMonHoc', 'LocTheoCTDTKhoiLop', { maKhoi });
    return parseCatalogHtml(asString(raw));
  }

  async filterCatalogByElective(): Promise<CatalogRow[]> {
    const raw = await this.ajax.call<unknown>('DangKyMonHoc', 'LocTheoMHTuChon', {});
    return parseCatalogHtml(asString(raw));
  }

  async refreshRegistered(): Promise<RegisteredCourse[]> {
    const raw = await this.ajax.call<unknown>('DangKyMonHoc', 'ShowDSDaDangKy', {});
    return parseRegisteredCourses(asString(raw));
  }

  async loadFilterPanel(mondphoc?: number): Promise<LoadFilterListOutcome> {
    const raw = await this.ajax.call<unknown>('DangKyMonHoc', 'LoadDanhSachKhoaLop', {});
    return interpretLoadFilterList(asString(raw), mondphoc ?? this.registrationConfig?.mondphoc ?? 0);
  }

  async loadProgramByMajor(): Promise<LoadFilterListOutcome> {
    const raw = await this.ajax.call<unknown>('DangKyMonHoc', 'LoadChuongTrinhDaoTaoHeNganh', {});
    return interpretLoadFilterList(asString(raw), 1);
  }

  async loadProgramByCohort(): Promise<LoadFilterListOutcome> {
    const raw = await this.ajax.call<unknown>('DangKyMonHoc', 'LoadChuongTrinhDaoTaoKhoiLop', {});
    return interpretLoadFilterList(asString(raw), 2);
  }

  async loadGroups(maMH: string): Promise<string> {
    const raw = await this.ajax.call<unknown>('DangKyMonHoc', 'LoadNhomTo', { maMH });
    return asString(raw);
  }

  async changeRegistrationType(maDK: string, loai: string | number): Promise<boolean> {
    const raw = await this.ajax.call<unknown>('DangKyMonHoc', 'ThayDoiLoaiDK', { madk: maDK, loai });
    return raw === true || raw === 1 || raw === 'true' || raw === '1';
  }

  async saveWish(maMonHoc: string, maNhom: string, maTo: string, buoi: string): Promise<string> {
    const raw = await this.ajax.call<unknown>('DangKyMonHoc', 'LuuNguyenVong', { maMonHoc, maNhom, maTo, buoi });
    return asString(raw);
  }

  async persistSelection(input: PersistSelectionArgs): Promise<PersistSelectionResult> {
    const raw = await this.ajax.call<unknown>('DangKyMonHoc', 'LuuVaoKetQuaDangKy', { ...input });
    const result: PersistSelectionOutcome = interpretPersistSelection(asString(raw));
    return result.alert === undefined ? { html: result.html } : { html: result.html, alert: result.alert };
  }

  async selectCourse(row: CatalogRow, options: {
    checked?: boolean;
    confirm?: (outcome: ConfirmOutcome) => boolean | Promise<boolean>;
  } = {}): Promise<SelectionActionResult> {
    const checked = options.checked ?? true;
    const args = {
      check: checked,
      maDK: row.maDK,
      maMH: row.maMH,
      tenMH: row.tenMH,
      maNh: row.maNh,
      sotc: String(row.sotc),
      strSoTCHP: String(row.strSoTCHP),
      ngaythistr: row.ngayThi,
      tietbd: String(row.tietBD),
      sotiet: String(row.soTiet),
      soTCTichLuyToiThieuMonYeuCau: String(row.soTCTichLuyToiThieuMonYeuCau),
      choTrung: row.choTrung,
      soTCMinMonYeuCau: String(row.soTCMinMonYeuCau),
      maKhoiSinhVien: row.maKhoiSinhVien,
    };
    const raw = await this.ajax.call<unknown>('DangKyMonHoc', 'DangKySelectedChange', args);
    const config = this.registrationConfig ?? DEFAULT_REGISTRATION_CONFIG;
    const initialOutcome = interpretSelectionResponse(asString(raw), config);

    if (initialOutcome.kind === 'persist') {
      const persisted = await this.persistSelection(initialOutcome.persist);
      return {
        initialOutcome,
        finalOutcome: initialOutcome,
        acceptedConfirm: false,
        persisted: true,
        html: persisted.html,
        ...(persisted.alert !== undefined ? { alert: persisted.alert } : {}),
      };
    }

    if (initialOutcome.kind === 'confirm') {
      const accepted = options.confirm ? await options.confirm(initialOutcome) : false;
      if (accepted) {
        const persisted = await this.persistSelection(initialOutcome.onConfirm.persist);
        return {
          initialOutcome,
          finalOutcome: initialOutcome.onConfirm,
          acceptedConfirm: true,
          persisted: true,
          html: persisted.html,
          ...(persisted.alert !== undefined ? { alert: persisted.alert } : {}),
        };
      }
      return {
        initialOutcome,
        finalOutcome: initialOutcome.onDismiss,
        acceptedConfirm: false,
        persisted: false,
      };
    }

    return {
      initialOutcome,
      finalOutcome: initialOutcome,
      acceptedConfirm: false,
      persisted: false,
    };
  }

  async saveRegistration(options: { confirmSave?: (message: string) => boolean | Promise<boolean> } = {}): Promise<SaveRegistrationResult> {
    const config = this.registrationConfig ?? DEFAULT_REGISTRATION_CONFIG;
    const duplicateRaw = await this.ajax.call<unknown>('DangKyMonHoc', 'KiemTraTrungNhom', {});
    const duplicate = interpretDuplicateGroupCheck(asString(duplicateRaw));
    if (duplicate.kind === 'alert') {
      return { kind: 'blocked', stage: 'duplicate-group', message: duplicate.message };
    }

    const warningRaw = await this.ajax.call<unknown>('DangKyMonHoc', 'LuuDanhSachDangKy', {});
    const warning = interpretSaveRegistration(asString(warningRaw));
    let checkParallel = false;
    if (warning.kind === 'confirm') {
      const accepted = options.confirmSave ? await options.confirmSave(warning.message) : false;
      if (!accepted) {
        return { kind: 'cancelled', stage: 'save-confirm', message: warning.message };
      }
      checkParallel = true;
    }

    const commitRaw = await this.ajax.call<unknown>('DangKyMonHoc', 'LuuDanhSachDangKy_HopLe', {
      isCheckSongHanh: checkParallel,
      ChiaHP: false,
    });
    const commit = interpretSaveCommit(asString(commitRaw), config.messages.serverBusy);
    if (commit.kind === 'stop') {
      return { kind: 'blocked', stage: 'server', message: commit.message };
    }
    if (commit.kind === 'alert-and-redirect') {
      return { kind: 'completed', location: commit.location, message: commit.message };
    }
    return { kind: 'completed', location: commit.location };
  }

  async deleteCourses(maDKs: string[]): Promise<DeleteOutcome> {
    const config = this.registrationConfig ?? DEFAULT_REGISTRATION_CONFIG;
    if (maDKs.length === 0) {
      return { kind: 'alert', reason: 'nothing-selected', message: config.messages.xoaKhongHopLe };
    }
    const raw = await this.ajax.call<unknown>('DangKyMonHoc', 'XoaKQDKTheoMaDK', {
      danhSachMaDangKy: ',' + maDKs.join(','),
    });
    return interpretDeleteResponse(asString(raw), {
      textKhongTheXoa: config.messages.textKhongTheXoa,
      errorGioiHanSoTCThayDoi: config.messages.errorGioiHanSoTCThayDoi,
    });
  }
}

export type { ConfirmOutcome, GradeRow, SelectOption, ButtonInfo };
