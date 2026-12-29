import { BlackboardLoginError } from '../errors';
import {
  cleanText,
  elementText,
  findAll,
  findAllByTag,
  findByTag,
  findById,
  hasAncestorTag,
  hasClass,
  parseHtml,
  type HtmlElement,
} from '../html';

/**
 * Observed on the HCMIU root page and /webapps/login/ (3900.13.0-rel.31+9040981).
 * REA Evidence IDs:
 *   root:        ev_e41ca96c83d4869b60a8c88769de0b43af98827d11c18c7bb7f441a671b42f6e
 *   /webapps/login/: ev_f37c3fb443b6091572b5493d6c0ac6ca8789265581587fcce6f41132d95291e6
 *   guest login: ev_645414195eb1352d4b03699849b3531db68ffbed1eabb0759b6729b8a528b531
 */
export const BLACKBOARD_NONCE_FIELD = 'blackboard.platform.security.NonceUtil.nonce';

/** Exact text observed inside #loginErrorMessage after a failed login attempt (HTTP 200). */
export const BLACKBOARD_INVALID_LOGIN_MESSAGE =
  "The username or password you typed is incorrect. Please try again. If you still can't log in, contact your system administrator.";

export const BLACKBOARD_LOGIN_ERROR_ID = 'loginErrorMessage';

export interface LoginFieldInfo {
  name: string;
  id: string;
  type: string;
  value: string;
}

export interface LoginFormInfo {
  action: string;
  method: string;
  name: string;
  onsubmit: string | null;
  usernameField: LoginFieldInfo | null;
  passwordField: LoginFieldInfo | null;
  submitField: LoginFieldInfo | null;
  /** Hidden inputs keyed by their exact field name (case preserved). */
  hidden: Record<string, string>;
  nonceFieldName: string | null;
  nonce: string | null;
}

export interface PageLink {
  text: string;
  href: string;
}

export interface LoginPageLinks {
  courseCatalog: string | null;
  guestAccess: string | null;
  forgotPassword: string | null;
  all: PageLink[];
}

export interface LoginPage {
  title: string;
  /** Site branding ("BLACKBOARD International University") when present, else first heading. */
  heading: string | null;
  headings: string[];
  form: LoginFormInfo | null;
  formAction: string | null;
  method: string | null;
  hasLoginForm: boolean;
  usernameField: LoginFieldInfo | null;
  passwordField: LoginFieldInfo | null;
  submitField: LoginFieldInfo | null;
  nonce: string | null;
  nonceFieldName: string | null;
  hidden: Record<string, string>;
  newLocation: string | null;
  /** Text of #loginErrorMessage (or a similar non-noscript error element); null when absent. */
  errorMessage: string | null;
  hasErrorMessage: boolean;
  links: LoginPageLinks;
  announcements: string[];
  /** First announcement containing "maintenance" (observed: guest login / standard login page). */
  maintenanceNotice: string | null;
}

function fieldInfo(element: HtmlElement, fallbackType?: string): LoginFieldInfo {
  return {
    name: element.attrs.name ?? '',
    id: element.attrs.id ?? '',
    type: (element.attrs.type ?? fallbackType ?? '').toLowerCase(),
    value: element.attrs.value ?? (element.tag === 'button' ? elementText(element) : ''),
  };
}

function isDisabled(element: HtmlElement): boolean {
  return Object.prototype.hasOwnProperty.call(element.attrs, 'disabled');
}

function insideNoscript(element: HtmlElement): boolean {
  return element.tag === 'noscript' || hasAncestorTag(element, 'noscript');
}

function hasPasswordInput(form: HtmlElement): boolean {
  return findAll(form, (el) => el.tag === 'input' && (el.attrs.type ?? '').toLowerCase() === 'password').length > 0;
}

function findLoginForm(root: ReturnType<typeof parseHtml>): HtmlElement | null {
  const forms = findAllByTag(root, 'form');
  if (forms.length === 0) return null;

  const byName = forms.find((form) => (form.attrs.name ?? '').toLowerCase() === 'login');
  if (byName) return byName;

  const byAction = forms.find((form) => /\/webapps\/login\/?/i.test(form.attrs.action ?? ''));
  if (byAction) return byAction;

  return forms.find((form) => hasPasswordInput(form)) ?? forms[0] ?? null;
}

function parseErrorElement(root: ReturnType<typeof parseHtml>): string | null {
  const primary = findById(root, BLACKBOARD_LOGIN_ERROR_ID);
  if (primary) {
    const text = elementText(primary);
    if (text) return text;
  }

  const candidates = findAll(root, (element) => {
    if (insideNoscript(element)) return false;
    if (element.tag === 'script' || element.tag === 'style' || element.tag === 'title') return false;
    const id = (element.attrs.id ?? '').toLowerCase();
    const className = (element.attrs.class ?? '').toLowerCase();
    const role = (element.attrs.role ?? '').toLowerCase();
    return (
      /(loginerror|error-?message|login-error)/.test(id) ||
      /(login-error|error-?message|loginerror)/.test(className) ||
      role === 'alert'
    );
  });

  for (const candidate of candidates) {
    const text = elementText(candidate);
    if (text) return text;
  }
  return null;
}

function parseLinks(root: ReturnType<typeof parseHtml>): LoginPageLinks {
  const all: PageLink[] = [];
  for (const anchor of findAllByTag(root, 'a')) {
    const href = anchor.attrs.href ?? '';
    const text = elementText(anchor);
    if (!href && !text) continue;
    all.push({ text, href });
  }

  const courseCatalog =
    all.find((link) => /viewCatalog/i.test(link.href))?.href ??
    all.find((link) => /course\s+catalog(ue)?/i.test(link.text))?.href ??
    null;
  const guestAccess =
    all.find((link) => /guest_login/i.test(link.href))?.href ??
    all.find((link) => /guest\s+access/i.test(link.text))?.href ??
    null;
  const forgotPassword =
    all.find((link) => /\/webapps\/blackboard\/password/i.test(link.href))?.href ??
    all.find((link) => /forgot/i.test(link.text))?.href ??
    null;

  return { courseCatalog, guestAccess, forgotPassword, all };
}

function parseAnnouncements(root: ReturnType<typeof parseHtml>): { announcements: string[]; maintenanceNotice: string | null } {
  const container =
    findById(root, 'loginAnnouncements') ??
    findById(root, 'systemAnnouncements') ??
    findAll(root, (el) => hasClass(el, 'announcements') || hasClass(el, 'loginAnnouncements'))[0] ??
    null;

  if (!container) return { announcements: [], maintenanceNotice: null };

  const items = findAllByTag(container, 'li');
  const announcements = (items.length > 0 ? items : [container])
    .map((item) => elementText(item))
    .filter((text) => text.length > 0);

  if (announcements.length === 0) {
    const whole = elementText(container);
    if (whole) announcements.push(whole);
  }

  const maintenanceNotice = announcements.find((text) => /maintenance/i.test(text)) ?? null;
  return { announcements, maintenanceNotice };
}

function siteHeading(root: ReturnType<typeof parseHtml>, headings: string[]): string | null {
  const branding = findAll(root, (el) => (el.attrs.id ?? '') === 'site-name' || hasClass(el, 'site-name'))[0];
  if (branding) {
    const parts = branding.children
      .filter((child): child is HtmlElement => child.type === 'element')
      .filter((child) => ['h1', 'h2', 'h3', 'h4', 'p', 'span', 'div'].includes(child.tag))
      .map((child) => elementText(child))
      .filter(Boolean);
    const combined = cleanText(parts.join(' '));
    if (combined) return combined;
    const fallback = elementText(branding);
    if (fallback) return fallback;
  }
  return headings[0] ?? null;
}

/**
 * Parses the HCMIU root page, /webapps/login/, and login error pages.
 * All three share the same form shape (observed):
 *   <form action="/webapps/login/" onsubmit="return validate_form( this, false, true );"
 *         method="POST" name="login">
 * with user_id, password, login=Login (#entry-login), and hidden inputs
 * action=login, new_loc and blackboard.platform.security.NonceUtil.nonce.
 */
export function parseLoginPage(html: string): LoginPage {
  const root = parseHtml(html);

  const titleElement = findByTag(root, 'title');
  const title = titleElement ? elementText(titleElement) : '';
  const headings = findAll(root, (el) => /^h[1-3]$/.test(el.tag))
    .map((el) => elementText(el))
    .filter(Boolean);
  const heading = siteHeading(root, headings);

  const formElement = findLoginForm(root);
  let form: LoginFormInfo | null = null;
  let usernameField: LoginFieldInfo | null = null;
  let passwordField: LoginFieldInfo | null = null;
  let submitField: LoginFieldInfo | null = null;
  let nonceFieldName: string | null = null;
  let nonce: string | null = null;

  if (formElement) {
    const hidden: Record<string, string> = {};

    const controls = findAll(
      formElement,
      (el) => el.tag === 'input' || el.tag === 'button' || el.tag === 'select' || el.tag === 'textarea',
    ).filter((el) => !isDisabled(el));

    let firstTextInput: LoginFieldInfo | null = null;
    let fallbackSubmit: LoginFieldInfo | null = null;

    for (const control of controls) {
      if (control.tag === 'input') {
        const type = (control.attrs.type ?? 'text').toLowerCase();
        const name = control.attrs.name ?? '';
        const info = fieldInfo(control);
        if (type === 'hidden') {
          if (name) {
            hidden[name] = info.value;
            const lower = name.toLowerCase();
            if (name === BLACKBOARD_NONCE_FIELD || lower.includes('nonce')) {
              nonceFieldName = name;
              nonce = info.value;
            }
          }
          continue;
        }
        if (type === 'password') {
          passwordField ??= info;
          continue;
        }
        if (type === 'submit' || type === 'image') {
          const looksPrimary =
            info.id === 'entry-login' ||
            name.toLowerCase() === 'login' ||
            /^login$/i.test(info.value);
          if (!fallbackSubmit) fallbackSubmit = info;
          if (looksPrimary && !submitField) submitField = info;
          continue;
        }
        if (type === 'text' || type === 'email' || type === '') {
          const looksLikeUsername =
            name === 'user_id' ||
            info.id === 'user_id' ||
            /user(name|_id)?/i.test(name) ||
            /user(name|_id)?/i.test(info.id);
          if (!firstTextInput) firstTextInput = info;
          if (looksLikeUsername && !usernameField) usernameField = info;
        }
        continue;
      }

      if (control.tag === 'button') {
        const type = (control.attrs.type ?? 'submit').toLowerCase();
        if (type === 'submit' || type === '') {
          const info = fieldInfo(control, 'submit');
          const looksPrimary = info.id === 'entry-login' || info.name.toLowerCase() === 'login' || /^login$/i.test(info.value);
          if (!fallbackSubmit) fallbackSubmit = info;
          if (looksPrimary && !submitField) submitField = info;
        }
      }
    }

    usernameField ??= firstTextInput;
    submitField ??= fallbackSubmit;

    form = {
      action: formElement.attrs.action ?? '',
      method: (formElement.attrs.method ?? 'GET').toUpperCase(),
      name: formElement.attrs.name ?? '',
      onsubmit: formElement.attrs.onsubmit ?? null,
      usernameField,
      passwordField,
      submitField,
      hidden,
      nonceFieldName,
      nonce,
    };
  }

  const errorMessage = parseErrorElement(root);
  const links = parseLinks(root);
  const { announcements, maintenanceNotice } = parseAnnouncements(root);

  return {
    title,
    heading,
    headings,
    form,
    formAction: form ? form.action : null,
    method: form ? form.method : null,
    hasLoginForm: Boolean(form && usernameField && passwordField),
    usernameField,
    passwordField,
    submitField,
    nonce,
    nonceFieldName,
    hidden: form?.hidden ?? {},
    newLocation: form?.hidden.new_loc ?? null,
    errorMessage,
    hasErrorMessage: errorMessage !== null,
    links,
    announcements,
    maintenanceNotice,
  };
}

export interface LoginCredentials {
  username: string;
  password: string;
  newLocation?: string;
}

/**
 * Builds the application/x-www-form-urlencoded login POST body from a parsed
 * login page. Hidden fields (action, new_loc, nonce) are submitted, with the
 * nonce refreshed from the current render. No credentials are logged or retried.
 */
export function buildLoginFormBody(page: LoginPage, credentials: LoginCredentials): URLSearchParams {
  if (!page.form || !page.usernameField || !page.passwordField || !page.submitField) {
    throw new BlackboardLoginError(
      'UNEXPECTED_PAGE',
      'Blackboard login form fields were not found on the page',
    );
  }

  const { form, usernameField, passwordField, submitField } = page;
  const body = new URLSearchParams();

  for (const [name, value] of Object.entries(form.hidden)) {
    if (name === 'action' || name === 'new_loc') continue;
    if (name === form.nonceFieldName) continue;
    if (name === usernameField.name || name === passwordField.name || name === submitField.name) continue;
    body.set(name, value);
  }

  body.set('action', form.hidden.action ?? 'login');
  body.set('new_loc', credentials.newLocation ?? form.hidden.new_loc ?? '');
  if (form.nonceFieldName && form.nonce !== null) {
    body.set(form.nonceFieldName, form.nonce);
  }
  body.set(usernameField.name, credentials.username);
  body.set(passwordField.name, credentials.password);
  body.set(submitField.name, submitField.value);
  return body;
}
