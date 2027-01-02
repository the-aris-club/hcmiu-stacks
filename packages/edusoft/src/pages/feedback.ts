import { cleanText, elementText, findAllByTag, parseHtml, textContent, type HtmlElement } from '../html';
import {
  findInputBySuffix,
  findMessageText,
  findSelectBySuffix,
  findSubmitButton,
  findTextareaBySuffix,
  parseGenericTables,
  selectOptions,
  type ButtonInfo,
  type SelectOption,
} from './common';

export interface FeedbackPage {
  subjectInput: { id: string; name: string; value: string } | null;
  categoryOptions: SelectOption[];
  contentInput: { id: string; name: string; value: string } | null;
  buttons: {
    save: ButtonInfo | null;
    cancel: ButtonInfo | null;
  };
  viewResponsesLink: { id: string; text: string; href: string } | null;
  items: Array<Record<string, string>>;
  message?: string;
}

function isFeedbackTable(table: { headers: string[] }): boolean {
  const headers = table.headers.map((header) => cleanText(header).toLowerCase());
  return headers.some((header) => header.includes('chủ đề') || header.includes('nội dung') || header.includes('subject') || header.includes('content'));
}

export function parseFeedbackPage(html: string): FeedbackPage {
  const root = parseHtml(html);
  const subject = findInputBySuffix(root, 'txtSubject');
  const categorySelect = findSelectBySuffix(root, 'dropPhanLoai');
  const contentArea = findTextareaBySuffix(root, 'txtContent');
  const link = findAllByTag(root, 'a').find((anchor) => (anchor.attrs.id ?? '').endsWith('LinkButton1'));
  const message = findMessageText(root);
  const tables = parseGenericTables(root, { skipWithControls: true });
  const feedbackTable = tables.find((table) => isFeedbackTable(table));
  const contentValue = contentArea ? textContent(contentArea) : '';

  return {
    subjectInput: subject
      ? { id: subject.attrs.id ?? '', name: subject.attrs.name ?? '', value: subject.attrs.value ?? '' }
      : null,
    categoryOptions: categorySelect ? selectOptions(categorySelect) : [],
    contentInput: contentArea
      ? { id: contentArea.attrs.id ?? '', name: contentArea.attrs.name ?? '', value: contentValue }
      : null,
    buttons: {
      save: findSubmitButton(root, 'btnSave'),
      cancel: findSubmitButton(root, 'btnHuy'),
    },
    viewResponsesLink: link
      ? { id: link.attrs.id ?? '', text: cleanText(elementText(link)), href: link.attrs.href ?? '' }
      : null,
    items: feedbackTable?.rows ?? [],
    ...(message ? { message } : {}),
  };
}
