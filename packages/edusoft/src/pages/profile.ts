import {
  cleanText,
  elementText,
  findAll,
  findAllByTag,
  getTableRows,
  isHiddenElement,
  parseHtml,
  type HtmlDocument,
  type HtmlElement,
  type HtmlNode,
} from '../html';
import {
  findInputBySuffix,
  findMessageText,
  findSubmitButton,
  type ButtonInfo,
} from './common';

export interface AccountFieldInfo {
  name: string;
  id: string;
  value: string;
}

export interface ProfileLinkInfo {
  id: string;
  text: string;
  href: string;
  target: string;
  argument: string;
}

export interface ProfilePage {
  mode: 'info' | 'password';
  title: string;
  account: string;
  fullName: string;
  passwordLabel: string;
  phone1: string;
  phone2: string;
  email1: string;
  email2: string;
  fields: {
    phone1: AccountFieldInfo | null;
    phone2: AccountFieldInfo | null;
    email1: AccountFieldInfo | null;
    email2: AccountFieldInfo | null;
  };
  passwordFields: {
    current: AccountFieldInfo | null;
    newPassword: AccountFieldInfo | null;
    confirm: AccountFieldInfo | null;
  };
  buttons: {
    save: ButtonInfo | null;
    cancel: ButtonInfo | null;
  };
  links: {
    changePassword: ProfileLinkInfo | null;
    editPhone: ProfileLinkInfo | null;
    editEmail: ProfileLinkInfo | null;
  };
  message?: string;
}

function fieldInfo(element: HtmlElement | null): AccountFieldInfo | null {
  if (!element) return null;
  return {
    name: element.attrs.name ?? '',
    id: element.attrs.id ?? '',
    value: element.attrs.value ?? '',
  };
}

function linkInfo(element: HtmlElement | null): ProfileLinkInfo | null {
  if (!element) return null;
  const href = element.attrs.href ?? '';
  const call = /__doPostBack\(\s*\\?['"]([^'"]*?)\\?['"]\s*,\s*\\?['"]([^'"]*?)\\?['"]\s*\)/.exec(href);
  return {
    id: element.attrs.id ?? '',
    text: cleanText(elementText(element)),
    href,
    target: call?.[1] ?? '',
    argument: call?.[2] ?? '',
  };
}

function findLinkBySuffix(root: HtmlNode | HtmlDocument, suffix: string): ProfileLinkInfo | null {
  const wanted = suffix.toLowerCase();
  const anchor = findAllByTag(root, 'a').find((candidate) => {
    if (isHiddenElement(candidate)) return false;
    const id = (candidate.attrs.id ?? '').toLowerCase();
    return id.endsWith(wanted);
  });
  return linkInfo(anchor ?? null);
}

function labelValueMap(root: HtmlNode | HtmlDocument): Map<string, string> {
  const values = new Map<string, string>();
  for (const table of findAllByTag(root, 'table')) {
    for (const row of getTableRows(table)) {
      if (row.cells.length < 2) continue;
      const label = cleanText(row.cells[0]?.text ?? '').replace(/:$/, '').trim().toLowerCase();
      const value = cleanText(row.cells[1]?.text ?? '');
      if (['tài khoản', 'họ tên', 'mật khẩu'].includes(label) && !values.has(label)) {
        values.set(label, value);
      }
    }
  }
  return values;
}

export function parseProfilePage(html: string): ProfilePage {
  const root = parseHtml(html);
  const labels = labelValueMap(root);
  const phone1Input = findInputBySuffix(root, 'txtDT1');
  const phone2Input = findInputBySuffix(root, 'txtDT2');
  const email1Input = findInputBySuffix(root, 'txtEmail1');
  const email2Input = findInputBySuffix(root, 'txtEmail2');
  const currentPasswordInput = findInputBySuffix(root, 'txtMKHienTai');
  const newPasswordInput = findInputBySuffix(root, 'txtMKMoi');
  const confirmPasswordInput = findInputBySuffix(root, 'txtXacNhanMK');
  const fields = {
    phone1: fieldInfo(phone1Input),
    phone2: fieldInfo(phone2Input),
    email1: fieldInfo(email1Input),
    email2: fieldInfo(email2Input),
  };
  const passwordFields = {
    current: fieldInfo(currentPasswordInput),
    newPassword: fieldInfo(newPasswordInput),
    confirm: fieldInfo(confirmPasswordInput),
  };
  const titleElement = findAll(root, (element) => /(?:lblTieuDe|lblTitle)$/i.test(element.attrs.id ?? ''))[0] ??
    findAllByTag(root, 'h2')[0];
  const title = titleElement ? cleanText(elementText(titleElement)) : '';
  const message = findMessageText(root);
  const mode: ProfilePage['mode'] = currentPasswordInput || newPasswordInput || confirmPasswordInput ? 'password' : 'info';

  return {
    mode,
    title,
    account: labels.get('tài khoản') ?? '',
    fullName: labels.get('họ tên') ?? '',
    passwordLabel: labels.get('mật khẩu') ?? '',
    phone1: fields.phone1?.value ?? '',
    phone2: fields.phone2?.value ?? '',
    email1: fields.email1?.value ?? '',
    email2: fields.email2?.value ?? '',
    fields,
    passwordFields,
    buttons: {
      save: findSubmitButton(root, 'btnLuuLai'),
      cancel: findSubmitButton(root, 'btnHuyBo'),
    },
    links: {
      changePassword: findLinkBySuffix(root, 'btnTDMKhau') ?? findLinkBySuffix(root, 'lbtnChangePass'),
      editPhone: findLinkBySuffix(root, 'btnEditPhone'),
      editEmail: findLinkBySuffix(root, 'btnEditEmail'),
    },
    ...(message ? { message } : {}),
  };
}
