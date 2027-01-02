import {
  cleanText,
  elementText,
  findAll,
  findAllByTag,
  findById,
  getTableRows,
  parseHtml,
  type HtmlDocument,
  type HtmlElement,
  type HtmlNode,
} from '../html';
import {
  collectVisibleLinks,
  findMessageText,
  parseGenericTables,
  type GenericTable,
  type PageLink,
} from './common';

export type GenericPageKind = 'home' | 'detail' | 'list' | 'about' | 'generic';

export interface NewsItem {
  id: string;
  title: string;
  date: string;
  href: string;
}

export interface ContentSection {
  id: string;
  index: number;
  text: string;
  links: PageLink[];
  news: NewsItem[];
}

export interface ArticleInfo {
  title: string;
  body: string;
  links: PageLink[];
}

export interface AboutInfo {
  product: string;
  version: string;
  updatedAt: string;
  website: { text: string; href: string };
  copyright: string;
  vendor: string;
  contact: string;
  email: string;
  school: string;
  unit: string;
}

export interface GenericPage {
  kind: GenericPageKind;
  title: string;
  message?: string;
  tables: GenericTable[];
  links: PageLink[];
  news: NewsItem[];
  sections: ContentSection[];
  article: ArticleInfo | null;
  about?: AboutInfo;
}

function textBySuffix(root: HtmlNode | HtmlDocument, suffix: string): string {
  const wanted = suffix.toLowerCase();
  const element = findAll(root, (candidate) => (candidate.attrs.id ?? '').toLowerCase().endsWith(wanted))[0];
  return element ? cleanText(elementText(element)) : '';
}

function hrefOfId(root: HtmlNode | HtmlDocument, suffix: string): string {
  const wanted = suffix.toLowerCase();
  const element = findAll(root, (candidate) => (candidate.attrs.id ?? '').toLowerCase().endsWith(wanted))[0];
  return element?.attrs.href ?? '';
}

function decodeLinkParts(href: string): { slug: string; id: string; type: string } | null {
  const match = /default\.aspx\?([^#]*)/i.exec(href);
  if (!match) return null;
  const query = match[1] ?? '';
  const params = new Map<string, string>();
  for (const pair of query.split('&')) {
    const equals = pair.indexOf('=');
    if (equals <= 0) continue;
    const key = pair.slice(0, equals).toLowerCase();
    const raw = pair.slice(equals + 1);
    try {
      params.set(key, decodeURIComponent(raw));
    } catch {
      params.set(key, raw);
    }
  }
  return {
    slug: (params.get('page') ?? '').toLowerCase(),
    id: params.get('id') ?? '',
    type: params.get('type') ?? '',
  };
}

function parseNews(link: PageLink): NewsItem | null {
  const parts = decodeLinkParts(link.href);
  if (!parts || parts.slug !== 'chitietthongtin' || !parts.id) return null;
  let title = cleanText(link.text);
  let date = '';
  const dateMatch = /^(.*?)\s*\((\d{1,2}\/\d{1,2}\/\d{4})\)\s*$/.exec(title);
  if (dateMatch) {
    title = (dateMatch[1] ?? '').trim();
    date = dateMatch[2] ?? '';
  }
  title = title.replace(/\.\.\.$/, '').trim();
  return { id: parts.id, title: title || link.text, date, href: link.href };
}

function dedupeNews(items: NewsItem[]): NewsItem[] {
  const seen = new Set<string>();
  const result: NewsItem[] = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
  }
  return result;
}

function isContentContainer(table: HtmlElement): boolean {
  let current: HtmlElement | null = table;
  while (current) {
    const id = current.attrs.id ?? '';
    const className = current.attrs.class ?? '';
    if (/tbThongTin|tbViTri\d|Panel_main|Panel1|Panel2|Panel3/i.test(id)) return true;
    if (/\bclassTable\b/i.test(className)) return true;
    current = current.parent;
  }
  return false;
}

function parseArticle(table: HtmlElement): ArticleInfo | null {
  const rows = getTableRows(table);
  if (rows.length === 0) return null;
  const first = rows[0];
  if (!first) return null;
  const title = cleanText(first.cells.map((cell) => cell.text).join(' '));
  const bodyRows = rows.slice(1);
  const body = cleanText(bodyRows.map((row) => row.cells.map((cell) => cell.text).join(' ')).join(' '));
  const links: PageLink[] = [];
  for (const row of bodyRows) {
    for (const cell of row.cells) {
      for (const link of collectVisibleLinks(cell.node)) {
        links.push(link);
      }
    }
  }
  if (!title && !body) return null;
  return { title, body, links };
}

function parseAbout(root: HtmlNode | HtmlDocument): AboutInfo {
  const rawUpdated = textBySuffix(root, 'lblNgayNangCap');
  return {
    product: textBySuffix(root, 'Label1'),
    version: textBySuffix(root, 'Label2'),
    updatedAt: rawUpdated.replace(/^Ngày nâng cấp:\s*/i, '').trim(),
    website: {
      text: textBySuffix(root, 'HyperLink1'),
      href: hrefOfId(root, 'HyperLink1'),
    },
    copyright: textBySuffix(root, 'Label4'),
    vendor: textBySuffix(root, 'Label5'),
    contact: [textBySuffix(root, 'Label7'), textBySuffix(root, 'Label8')].filter(Boolean).join(' | '),
    email: textBySuffix(root, 'Label8'),
    school: textBySuffix(root, 'Lab_truong'),
    unit: textBySuffix(root, 'Lab_Phong'),
  };
}

export function parseGenericPage(html: string): GenericPage {
  const root = parseHtml(html);
  const links = collectVisibleLinks(root);
  const news = dedupeNews(links.map(parseNews).filter((item): item is NewsItem => item !== null));

  const title =
    textBySuffix(root, 'lblTitle') ||
    textBySuffix(root, 'lblTieuDe') ||
    textBySuffix(root, 'lbThongTin') ||
    textBySuffix(root, 'lblDanhSach') ||
    (() => {
      const heading = findAllByTag(root, 'h1').concat(findAllByTag(root, 'h2'), findAllByTag(root, 'h3'))[0];
      return heading ? cleanText(elementText(heading)) : '';
    })();

  const isAbout = Boolean(findById(root, 'ContentPlaceHolder1_ctl00_Lab_truong')) ||
    Boolean(findAll(root, (element) => (element.attrs.id ?? '').endsWith('Panel_main'))[0]);

  const sectionTables = findAll(root, (element) => element.tag === 'table' && /tbViTri\d+$/i.test(element.attrs.id ?? ''));
  const sections: ContentSection[] = sectionTables.map((table, index) => {
    const sectionLinks = collectVisibleLinks(table);
    return {
      id: table.attrs.id ?? '',
      index,
      text: cleanText(elementText(table)),
      links: sectionLinks,
      news: dedupeNews(sectionLinks.map(parseNews).filter((item): item is NewsItem => item !== null)),
    };
  });

  const contentTable = findAll(root, (element) => element.tag === 'table' && /tbThongTin$/i.test(element.attrs.id ?? ''))[0] ?? null;
  let article: ArticleInfo | null = null;

  let kind: GenericPageKind = 'generic';
  if (isAbout) kind = 'about';
  else if (sections.length > 0) kind = 'home';
  else if (contentTable) {
    const rowCount = getTableRows(contentTable).length;
    const looksLikeList = news.length > 2 || rowCount > 2 || /xem tất cả|danh sách|bản tin/i.test(title);
    kind = looksLikeList ? 'list' : 'detail';
    if (kind === 'detail') article = parseArticle(contentTable);
  }

  const message = findMessageText(root);
  const about = isAbout ? parseAbout(root) : undefined;
  return {
    kind,
    title,
    ...(message ? { message } : {}),
    tables: parseGenericTables(root, { skipWithControls: true, skipTable: isContentContainer }),
    links,
    news,
    sections,
    article,
    ...(about ? { about } : {}),
  };
}
