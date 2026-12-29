import { cleanText, elementText, findAll, findAllByTag, parseHtml } from '../html';
import { collectVisibleLinks, parseGenericTables, type GenericTable, type PageLink } from './common';

export interface EInvoicePage {
  title: string;
  invoices: Array<Record<string, string>>;
  tables: GenericTable[];
  links: PageLink[];
}

export function parseEInvoicePage(html: string): EInvoicePage {
  const root = parseHtml(html);
  let title = '';
  const titleElement = findAll(root, (element) => /(?:lblTitle|lblDanhSach)$/i.test(element.attrs.id ?? ''))[0];
  if (titleElement) title = cleanText(elementText(titleElement));
  if (!title) {
    const candidate = findAllByTag(root, 'h1').concat(findAllByTag(root, 'h2'), findAllByTag(root, 'h3'))
      .map((element) => cleanText(elementText(element)))
      .find((text) => /hóa đơn|hoá đơn|danh sách/i.test(text));
    title = candidate ?? '';
  }

  const tables = parseGenericTables(root, { skipWithControls: true });
  const invoiceTable = tables.find((table) => table.headers.some((header) => /hóa đơn|hoá đơn|invoice|ký hiệu|mẫu số/i.test(header)));
  const links = collectVisibleLinks(root)
    .filter((link) => !/default\.aspx\?page=/i.test(link.href));

  return {
    title,
    invoices: invoiceTable?.rows ?? [],
    tables,
    links,
  };
}
