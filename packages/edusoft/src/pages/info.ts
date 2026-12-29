import { cleanText, elementText, findAll, findAllByTag, parseHtml } from '../html';
import { parseGenericTables, type GenericTable } from './common';

export interface GenericPage {
  title: string;
  message?: string;
  tables: GenericTable[];
  links: Array<{ text: string; href: string }>;
}

export function parseGenericPage(html: string): GenericPage {
  const root = parseHtml(html);
  const titleElement = findAll(root, (element) => /(?:lblTitle|pageTitle)$/i.test(element.attrs.id ?? ''))[0];
  let title = titleElement ? cleanText(elementText(titleElement)) : '';
  if (!title) {
    const heading = findAllByTag(root, 'h1').concat(findAllByTag(root, 'h2'), findAllByTag(root, 'h3'))[0];
    if (heading) title = cleanText(elementText(heading));
  }
  const messageElement = findAll(root, (element) => /(?:lblMessage|lblThongBao)$/i.test(element.attrs.id ?? ''))[0];
  const message = messageElement ? cleanText(elementText(messageElement)) : undefined;
  const links = findAllByTag(root, 'a')
    .map((anchor) => ({ text: cleanText(elementText(anchor)), href: anchor.attrs.href ?? '' }))
    .filter((link) => link.href && !/^javascript:/i.test(link.href));
  return {
    title,
    ...(message ? { message } : {}),
    tables: parseGenericTables(root, { skipWithControls: true }),
    links,
  };
}
