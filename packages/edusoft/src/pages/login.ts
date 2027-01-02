import { EdusoftError } from '../errors';
import { extractFormState, findFormElementById, type FormState } from '../webforms';
import { cleanText, elementText, findAll, parseHtml } from '../html';
import { labelForIdMap } from './common';

export const EDUSOFT_LOGIN_ERROR_MESSAGES = {
  serveroverload: 'Server quá tải, vui lòng đăng nhập lại!',
  sessionreuse: 'Vui lòng tắt và mở lại trình duyệt!',
} as const;

export interface LoginFieldInfo {
  name: string;
  id: string;
  value: string;
}

export interface LoginPage {
  form: FormState;
  formAction: string;
  usernameField: LoginFieldInfo | null;
  passwordField: LoginFieldInfo | null;
  submitField: LoginFieldInfo | null;
  errorMessage?: string;
  hasLoginForm: boolean;
}

function fieldInfo(name: string, id: string, value: string): LoginFieldInfo {
  return { name, id, value };
}

export function parseLoginPage(html: string): LoginPage {
  const root = parseHtml(html);
  let form: FormState;
  try {
    form = extractFormState(html, { formId: 'form1' });
  } catch {
    form = extractFormState(html);
  }

  const username = form.controls.find((control) => /txtTaiKhoa|username|userName|user_id/i.test(control.name) || /txtTaiKhoa/i.test(control.id));
  const password = form.controls.find((control) => control.tag === 'input' && control.type === 'password');
  const submit = form.controls.find((control) => control.tag === 'input' && control.type === 'submit' && /DangNhap|login/i.test(`${control.name} ${control.id}`));

  const labels = labelForIdMap(root);
  void labels;

  let errorMessage: string | undefined;
  const errorElement = findAll(root, (element) => {
    const id = (element.attrs.id ?? '').toLowerCase();
    const className = (element.attrs.class ?? '').toLowerCase();
    return /(error|loi|baoloi|invalid)/.test(id) || /(error|loi)/.test(className);
  }).find((element) => cleanText(elementText(element)) !== '');
  if (errorElement) errorMessage = cleanText(elementText(errorElement));

  return {
    form,
    formAction: form.action,
    usernameField: username ? fieldInfo(username.name, username.id, username.value) : null,
    passwordField: password ? fieldInfo(password.name, password.id, password.value) : null,
    submitField: submit ? fieldInfo(submit.name, submit.id, submit.value) : null,
    errorMessage,
    hasLoginForm: Boolean(username && password),
  };
}

export function parseLoginErrorFromUrl(url: string): { code: keyof typeof EDUSOFT_LOGIN_ERROR_MESSAGES; message: string } | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  for (const code of Object.keys(EDUSOFT_LOGIN_ERROR_MESSAGES) as Array<keyof typeof EDUSOFT_LOGIN_ERROR_MESSAGES>) {
    if (parsed.searchParams.get('err') === code) {
      return { code, message: EDUSOFT_LOGIN_ERROR_MESSAGES[code] };
    }
  }
  return null;
}

export function requireLoginFields(page: LoginPage): { usernameName: string; passwordName: string; submitName: string; submitValue: string } {
  if (!page.usernameField || !page.passwordField || !page.submitField) {
    throw new EdusoftError('Login form fields were not found on the page');
  }
  return {
    usernameName: page.usernameField.name,
    passwordName: page.passwordField.name,
    submitName: page.submitField.name,
    submitValue: page.submitField.value,
  };
}

export function findLoginFormField(html: string, id: string): string {
  return findFormElementById(html, id)?.attrs.value ?? '';
}
