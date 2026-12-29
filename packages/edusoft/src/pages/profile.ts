import {
  cleanText,
  findAllByTag,
  getTableRows,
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

export interface ProfilePage {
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
  buttons: {
    save: ButtonInfo | null;
    cancel: ButtonInfo | null;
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
  const fields = {
    phone1: fieldInfo(phone1Input),
    phone2: fieldInfo(phone2Input),
    email1: fieldInfo(email1Input),
    email2: fieldInfo(email2Input),
  };
  const message = findMessageText(root);

  return {
    account: labels.get('tài khoản') ?? '',
    fullName: labels.get('họ tên') ?? '',
    passwordLabel: labels.get('mật khẩu') ?? '',
    phone1: fields.phone1?.value ?? '',
    phone2: fields.phone2?.value ?? '',
    email1: fields.email1?.value ?? '',
    email2: fields.email2?.value ?? '',
    fields,
    buttons: {
      save: findSubmitButton(root, 'btnLuuLai'),
      cancel: findSubmitButton(root, 'btnHuyBo'),
    },
    ...(message ? { message } : {}),
  };
}
