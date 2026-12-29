import {
  cleanText,
  elementText,
  findAll,
  findAllByTag,
  parseHtml,
  type HtmlElement,
  type HtmlNode,
  type HtmlDocument,
} from '../html';
import { directCellTexts, findMessageText } from './common';

export interface NotificationImageAction {
  id: string;
  src: string;
  onclick: string;
}

export interface NotificationItem {
  checkboxId: string;
  name: string;
  value: string;
  sender: string;
  subject: string;
  date: string;
  raw: string[];
}

export interface NotificationPage {
  title: string;
  selectAll: { id: string; name: string; checked: boolean } | null;
  labels: {
    senderColumn: string;
    subjectColumn: string;
    dateColumn: string;
    sender: string;
    date: string;
    senderValue: string;
    dateValue: string;
  };
  actions: {
    attach: NotificationImageAction | null;
    deleteSelected: NotificationImageAction | null;
  };
  items: NotificationItem[];
  message?: string;
}

function textBySuffix(root: HtmlNode | HtmlDocument, suffix: string): string {
  const wanted = suffix.toLowerCase();
  const element = findAll(root, (candidate) => (candidate.attrs.id ?? '').toLowerCase().endsWith(wanted))[0];
  return element ? cleanText(elementText(element)) : '';
}

function imageByIdSuffix(root: HtmlNode | HtmlDocument, suffix: string): NotificationImageAction | null {
  const wanted = suffix.toLowerCase();
  const image = findAllByTag(root, 'img').find((candidate) => (candidate.attrs.id ?? '').toLowerCase().endsWith(wanted));
  if (!image) return null;
  return {
    id: image.attrs.id ?? '',
    src: image.attrs.src ?? '',
    onclick: image.attrs.onclick ?? '',
  };
}

function ancestorRow(element: HtmlElement): HtmlElement | null {
  let current: HtmlElement | null = element;
  while (current) {
    if (current.tag === 'tr') return current;
    current = current.parent;
  }
  return null;
}

function rowHasSelectAll(row: HtmlElement): boolean {
  return findAllByTag(row, 'input').some((input) => (input.attrs.id ?? '').toLowerCase().endsWith('chkall'));
}

function parseItems(root: HtmlNode | HtmlDocument): NotificationItem[] {
  const items: NotificationItem[] = [];
  const seenRows = new Set<HtmlElement>();
  for (const input of findAllByTag(root, 'input')) {
    if ((input.attrs.type ?? '').toLowerCase() !== 'checkbox') continue;
    const id = input.attrs.id ?? '';
    const name = input.attrs.name ?? '';
    if (((id || name).toLowerCase().endsWith('chkall'))) continue;
    const row = ancestorRow(input);
    if (!row || seenRows.has(row) || rowHasSelectAll(row)) continue;
    seenRows.add(row);
    const cells = directCellTexts(row);
    const nonEmpty = cells.filter((value) => value !== '');
    items.push({
      checkboxId: id,
      name,
      value: input.attrs.value ?? '',
      sender: nonEmpty[0] ?? '',
      subject: nonEmpty[1] ?? '',
      date: nonEmpty[2] ?? '',
      raw: cells,
    });
  }
  return items;
}

export function parseNotificationPage(html: string): NotificationPage {
  const root = parseHtml(html);
  const selectAllInput = findAllByTag(root, 'input').find((input) => (input.attrs.id ?? '').toLowerCase().endsWith('chkall')) ?? null;
  const message = findMessageText(root);
  return {
    title: textBySuffix(root, 'lblTieuDe'),
    selectAll: selectAllInput
      ? {
          id: selectAllInput.attrs.id ?? '',
          name: selectAllInput.attrs.name ?? '',
          checked: Object.prototype.hasOwnProperty.call(selectAllInput.attrs, 'checked'),
        }
      : null,
    labels: {
      senderColumn: textBySuffix(root, 'lblTitleNguoiGoi'),
      subjectColumn: textBySuffix(root, 'lblTitleChuDe'),
      dateColumn: textBySuffix(root, 'lblTitleNgayGoi'),
      sender: textBySuffix(root, 'lblNguoiGoi'),
      date: textBySuffix(root, 'lblNgayGoi'),
      senderValue: textBySuffix(root, 'lblVarNguoiGoi'),
      dateValue: textBySuffix(root, 'lblVarNgayGoi'),
    },
    actions: {
      attach: imageByIdSuffix(root, 'imgTitleAttach'),
      deleteSelected: imageByIdSuffix(root, 'imgTitleXoaChon'),
    },
    items: parseItems(root),
    ...(message ? { message } : {}),
  };
}
