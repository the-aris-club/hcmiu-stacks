/**
 * Tolerant DOM-lite HTML parser for Blackboard Learn public pages.
 *
 * This is a self-contained, dependency-free parser modelled on the style used by
 * packages/edusoft/src/html.ts. It intentionally does not implement the full HTML5
 * tree-construction algorithm; it is tolerant of malformed markup (unclosed tags,
 * stray closing tags, nested <html> fragments inside announcements, etc.) which is
 * enough for the Blackboard Learn login / catalog pages captured with REA.
 *
 * Observed page structures:
 *   - root page: ev_e41ca96c83d4869b60a8c88769de0b43af98827d11c18c7bb7f441a671b42f6e
 *   - /webapps/login/: ev_f37c3fb443b6091572b5493d6c0ac6ca8789265581587fcce6f41132d95291e6
 *   - guest login: ev_645414195eb1352d4b03699849b3531db68ffbed1eabb0759b6729b8a528b531
 */

export interface HtmlElement {
  type: 'element';
  tag: string;
  attrs: Record<string, string>;
  children: HtmlNode[];
  parent: HtmlElement | null;
}

export interface HtmlText {
  type: 'text';
  text: string;
  parent: HtmlElement | null;
}

export interface HtmlDocument {
  type: 'document';
  children: HtmlNode[];
}

export type HtmlNode = HtmlElement | HtmlText;

const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

const RAW_TEXT_ELEMENTS = new Set(['script', 'style']);

const AUTO_CLOSE_SAME = new Set(['option', 'li', 'p', 'tr', 'td', 'th']);

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  copy: '\u00a9',
  reg: '\u00ae',
  trade: '\u2122',
  ndash: '\u2013',
  mdash: '\u2014',
  hellip: '\u2026',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ldquo: '\u201c',
  rdquo: '\u201d',
  laquo: '\u00ab',
  raquo: '\u00bb',
  times: '\u00d7',
  divide: '\u00f7',
  bull: '\u2022',
  middot: '\u00b7',
  euro: '\u20ac',
  pound: '\u00a3',
  yen: '\u00a5',
  cent: '\u00a2',
  deg: '\u00b0',
  plusmn: '\u00b1',
  frac12: '\u00bd',
  sup2: '\u00b2',
  sup3: '\u00b3',
  shy: '\u00ad',
  zwj: '\u200d',
  zwnj: '\u200c',
};

const ENTITY_PATTERN = /&(#[xX][0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g;

/** Decodes the common named and numeric HTML character references used by Learn pages. */
export function decodeHtmlEntities(input: string): string {
  if (!input.includes('&')) return input;
  return input.replace(ENTITY_PATTERN, (match, body: string) => {
    if (body.startsWith('#')) {
      const isHex = body[1] === 'x' || body[1] === 'X';
      const codePoint = Number.parseInt(body.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      if (!Number.isFinite(codePoint) || codePoint < 0 || codePoint > 0x10ffff) return match;
      try {
        return String.fromCodePoint(codePoint);
      } catch {
        return match;
      }
    }
    const named = NAMED_ENTITIES[body.toLowerCase()];
    return named !== undefined ? named : match;
  });
}

function isAfterEquals(html: string, index: number): boolean {
  let cursor = index - 1;
  while (cursor >= 0 && /\s/.test(html[cursor] ?? '')) cursor -= 1;
  return cursor >= 0 && html[cursor] === '=';
}

function findTagEnd(html: string, start: number): number {
  let quote: string | null = null;
  for (let i = start; i < html.length; i += 1) {
    const ch = html[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      // Only quotes that start an attribute value should open a quoted
      // section. Live Learn markup occasionally contains malformed attributes
      // such as style="a: b" aria-expanded="true", where blindly toggling on
      // every quote would swallow the tag boundary and subsequent modules.
      if (isAfterEquals(html, i)) {
        quote = ch;
        continue;
      }
    }
    if (ch === '>') return i;
  }
  return html.length - 1;
}

function parseAttrs(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source)) !== null) {
    const name = (match[1] ?? '').toLowerCase();
    if (!name) continue;
    const raw = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[name] = decodeHtmlEntities(raw);
  }
  return attrs;
}

function appendNode(parent: HtmlElement | HtmlDocument, node: HtmlNode): void {
  node.parent = parent.type === 'element' ? parent : null;
  parent.children.push(node);
}

function popToMatchingTag(stack: Array<HtmlElement | HtmlDocument>, tag: string): void {
  for (let i = stack.length - 1; i >= 1; i -= 1) {
    const node = stack[i];
    if (node?.type === 'element' && node.tag === tag) {
      stack.length = i;
      return;
    }
  }
}

function shouldAutoClose(top: HtmlElement, incoming: string): boolean {
  if (top.tag === incoming && AUTO_CLOSE_SAME.has(incoming)) return true;
  if (incoming === 'tr' && (top.tag === 'td' || top.tag === 'th')) return true;
  if ((incoming === 'td' || incoming === 'th') && (top.tag === 'td' || top.tag === 'th')) return true;
  if (incoming === 'option' && top.tag === 'option') return true;
  if (incoming === 'p' && top.tag === 'p') return true;
  return false;
}

export function parseHtml(html: string): HtmlDocument {
  const root: HtmlDocument = { type: 'document', children: [] };
  const stack: Array<HtmlElement | HtmlDocument> = [root];
  let index = 0;

  const currentParent = (): HtmlElement | HtmlDocument => stack[stack.length - 1] ?? root;

  const addText = (raw: string, decode = true): void => {
    if (!raw) return;
    const text = decode ? decodeHtmlEntities(raw) : raw;
    if (!text) return;
    appendNode(currentParent(), { type: 'text', text, parent: null });
  };

  while (index < html.length) {
    const lt = html.indexOf('<', index);
    if (lt === -1) {
      addText(html.slice(index));
      break;
    }
    if (lt > index) addText(html.slice(index, lt));

    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      index = end === -1 ? html.length : end + 3;
      continue;
    }
    if (html.startsWith('<![CDATA[', lt)) {
      const end = html.indexOf(']]>', lt + 9);
      const raw = html.slice(lt + 9, end === -1 ? html.length : end);
      addText(raw, false);
      index = end === -1 ? html.length : end + 3;
      continue;
    }
    if (html.startsWith('<!', lt) || html.startsWith('<?', lt)) {
      const end = html.indexOf('>', lt + 2);
      index = end === -1 ? html.length : end + 1;
      continue;
    }

    const tagEnd = findTagEnd(html, lt + 1);
    const rawTag = html.slice(lt + 1, tagEnd);

    if (rawTag.startsWith('/')) {
      const name = rawTag.slice(1).trim().split(/\s/)[0]?.toLowerCase() ?? '';
      if (name) popToMatchingTag(stack, name);
      index = tagEnd + 1;
      continue;
    }

    const selfClosingSlash = /\/\s*$/.test(rawTag);
    const body = selfClosingSlash ? rawTag.replace(/\/\s*$/, '') : rawTag;
    const nameMatch = /^([a-zA-Z][\w:-]*)/.exec(body);
    if (!nameMatch) {
      addText(html.slice(lt, tagEnd + 1), false);
      index = tagEnd + 1;
      continue;
    }

    const tag = (nameMatch[1] ?? '').toLowerCase();
    const attrSource = body.slice(nameMatch[0].length);
    const attrs = parseAttrs(attrSource);

    while (stack.length > 1) {
      const top = stack[stack.length - 1];
      if (top?.type !== 'element' || !shouldAutoClose(top, tag)) break;
      stack.pop();
    }

    const element: HtmlElement = { type: 'element', tag, attrs, children: [], parent: null };
    appendNode(currentParent(), element);
    index = tagEnd + 1;

    if (RAW_TEXT_ELEMENTS.has(tag) && !selfClosingSlash) {
      const closePattern = new RegExp(`</${tag}\\s*>`, 'i');
      const rest = html.slice(index);
      const closeMatch = closePattern.exec(rest);
      const raw = closeMatch ? rest.slice(0, closeMatch.index) : rest;
      if (raw) {
        element.children.push({ type: 'text', text: raw, parent: element });
      }
      index += closeMatch ? closeMatch.index + closeMatch[0].length : rest.length;
      continue;
    }

    if (!VOID_ELEMENTS.has(tag) && !selfClosingSlash) {
      stack.push(element);
    }
  }

  return root;
}

export function isElement(node: HtmlNode | null | undefined): node is HtmlElement {
  return node?.type === 'element';
}

export function isDocument(node: HtmlNode | HtmlDocument): node is HtmlDocument {
  return node.type === 'document';
}

export function walkElements(root: HtmlNode | HtmlDocument, visit: (element: HtmlElement) => void): void {
  if (root.type === 'text') return;
  for (const child of root.children) {
    if (child.type === 'element') {
      visit(child);
      walkElements(child, visit);
    }
  }
}

export function findAll(root: HtmlNode | HtmlDocument, predicate: (element: HtmlElement) => boolean): HtmlElement[] {
  const result: HtmlElement[] = [];
  walkElements(root, (element) => {
    if (predicate(element)) result.push(element);
  });
  return result;
}

export function findAllByTag(root: HtmlNode | HtmlDocument, tag: string): HtmlElement[] {
  const wanted = tag.toLowerCase();
  return findAll(root, (element) => element.tag === wanted);
}

export function findByTag(root: HtmlNode | HtmlDocument, tag: string): HtmlElement | null {
  return findAllByTag(root, tag)[0] ?? null;
}

export function findById(root: HtmlNode | HtmlDocument, id: string): HtmlElement | null {
  return findAll(root, (element) => element.attrs.id === id)[0] ?? null;
}

export function getAttr(element: HtmlElement, name: string): string | undefined {
  return element.attrs[name.toLowerCase()];
}

export function hasAttr(element: HtmlElement, name: string): boolean {
  return Object.prototype.hasOwnProperty.call(element.attrs, name.toLowerCase());
}

export function classList(element: HtmlElement): string[] {
  return (element.attrs.class ?? '').split(/\s+/).filter(Boolean);
}

export function hasClass(element: HtmlElement, name: string): boolean {
  return classList(element).includes(name);
}

export function findAllByClass(root: HtmlNode | HtmlDocument, name: string): HtmlElement[] {
  return findAll(root, (element) => hasClass(element, name));
}

export function hasAncestorTag(element: HtmlElement, tag: string): boolean {
  const wanted = tag.toLowerCase();
  let current = element.parent;
  while (current) {
    if (current.tag === wanted) return true;
    current = current.parent;
  }
  return false;
}

export function textContent(node: HtmlNode | HtmlDocument, options: { includeScripts?: boolean } = {}): string {
  if (node.type === 'text') return node.text;
  if (node.type === 'element' && !options.includeScripts && RAW_TEXT_ELEMENTS.has(node.tag)) return '';
  return node.children.map((child) => textContent(child, options)).join('');
}

export function cleanText(value: string): string {
  return value.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

export function elementText(element: HtmlElement): string {
  return cleanText(textContent(element));
}

export function childElements(node: HtmlElement, tag?: string): HtmlElement[] {
  return node.children.filter(isElement).filter((child) => (tag ? child.tag === tag.toLowerCase() : true));
}
