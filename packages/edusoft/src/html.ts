import { decodeHtmlEntities } from './entities';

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

function findTagEnd(html: string, start: number): number {
  let quote: string | null = null;
  for (let i = start; i < html.length; i += 1) {
    const ch = html[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      return i;
    }
  }
  return html.length - 1;
}

function parseAttrs(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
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

const TABLE_SCOPED_CLOSE = new Set(['td', 'th', 'tr', 'thead', 'tbody', 'tfoot']);

/**
 * Closes the nearest matching element. Table-cell/row closing tags cannot cross
 * a table boundary; this mirrors browser error recovery for the extra
 * `</td></tr>` tokens observed inside malformed nested TKB tables.
 */
function popToMatchingTag(stack: Array<HtmlElement | HtmlDocument>, tag: string): void {
  const tableScoped = TABLE_SCOPED_CLOSE.has(tag);
  for (let i = stack.length - 1; i >= 1; i -= 1) {
    const node = stack[i];
    if (node?.type === 'element' && node.tag === tag) {
      stack.length = i;
      return;
    }
    if (tableScoped && node?.type === 'element' && node.tag === 'table') return;
  }
}

function shouldAutoClose(top: HtmlElement, incoming: string): boolean {
  if (top.tag === incoming && AUTO_CLOSE_SAME.has(incoming)) return true;
  if (incoming === 'tr' && (top.tag === 'td' || top.tag === 'th')) return true;
  if ((incoming === 'td' || incoming === 'th') && (top.tag === 'td' || top.tag === 'th')) return true;
  if (incoming === 'option' && top.tag === 'option') return true;
  return false;
}

export function parseHtml(html: string): HtmlDocument {
  const root: HtmlDocument = { type: 'document', children: [] };
  const stack: Array<HtmlElement | HtmlDocument> = [root];
  let index = 0;

  const currentParent = (): HtmlElement | HtmlDocument => stack[stack.length - 1] ?? root;

  const addText = (raw: string): void => {
    if (!raw) return;
    const text = decodeHtmlEntities(raw);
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
      addText(raw);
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
      popToMatchingTag(stack, name);
      index = tagEnd + 1;
      continue;
    }

    const selfClosingSlash = /\/\s*$/.test(rawTag);
    const body = selfClosingSlash ? rawTag.replace(/\/\s*$/, '') : rawTag;
    const nameMatch = /^([a-zA-Z][\w:-]*)/.exec(body);
    if (!nameMatch) {
      addText(html.slice(lt, tagEnd + 1));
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
      index += closeMatch ? (closeMatch.index + closeMatch[0].length) : rest.length;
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

/**
 * Detects injected hidden markup (observed on live Edusoft pages as a
 * low-opacity, one-pixel-high container carrying SEO-spam anchors). Hidden
 * elements are treated as untrusted presentation noise, never as domain data.
 */
export function isHiddenElement(element: HtmlElement): boolean {
  let current: HtmlElement | null = element;
  while (current) {
    if (Object.prototype.hasOwnProperty.call(current.attrs, 'hidden')) return true;
    if ((current.attrs['aria-hidden'] ?? '').toLowerCase() === 'true') return true;
    const style = (current.attrs.style ?? '').toLowerCase().replace(/\s+/g, '');
    if (style) {
      if (style.includes('display:none') || style.includes('visibility:hidden')) return true;
      if (/(?:^|;)opacity:0(?:\.0+)?(?:;|$)/.test(style)) return true;
      if (style.includes('overflow:hidden') && style.includes('height:1px')) return true;
    }
    current = current.parent;
  }
  return false;
}

export function childElements(node: HtmlElement, tag?: string): HtmlElement[] {
  return node.children.filter(isElement).filter((child) => (tag ? child.tag === tag.toLowerCase() : true));
}

export interface CellInfo {
  node: HtmlElement;
  text: string;
  header: boolean;
  rowspan: number;
  colspan: number;
  startRow: number;
  startColumn: number;
}

export interface RowInfo {
  node: HtmlElement;
  cells: CellInfo[];
}

function positiveSpan(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? '1', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export function getTableRows(table: HtmlElement): RowInfo[] {
  const rowNodes: HtmlElement[] = [];
  for (const child of childElements(table)) {
    if (child.tag === 'tr') rowNodes.push(child);
    else if (child.tag === 'thead' || child.tag === 'tbody' || child.tag === 'tfoot') {
      for (const row of childElements(child, 'tr')) rowNodes.push(row);
    }
  }
  // Columns occupied by rowspans from earlier rows: column -> exclusive end row.
  const occupiedUntil: number[] = [];
  return rowNodes.map((rowNode, rowIndex) => {
    const cells: CellInfo[] = [];
    let column = 0;
    for (const cellNode of childElements(rowNode)) {
      if (cellNode.tag !== 'td' && cellNode.tag !== 'th') continue;
      while ((occupiedUntil[column] ?? -1) > rowIndex) column += 1;
      const cell: CellInfo = {
        node: cellNode,
        text: elementText(cellNode),
        header: cellNode.tag === 'th',
        rowspan: positiveSpan(cellNode.attrs.rowspan),
        colspan: positiveSpan(cellNode.attrs.colspan),
        startRow: rowIndex,
        startColumn: column,
      };
      cells.push(cell);
      if (cell.rowspan > 1) {
        for (let offset = 0; offset < cell.colspan; offset += 1) {
          occupiedUntil[column + offset] = rowIndex + cell.rowspan;
        }
      }
      column += cell.colspan;
    }
    return { node: rowNode, cells };
  });
}

export interface MatrixSlot {
  cell: CellInfo;
  row: number;
  column: number;
  isOrigin: boolean;
}

export function tableMatrix(table: HtmlElement): Array<Array<MatrixSlot | null>> {
  const rows = getTableRows(table);
  const matrix: Array<Array<MatrixSlot | null>> = [];
  for (let r = 0; r < rows.length; r += 1) {
    matrix[r] ??= [];
    for (const cell of rows[r]?.cells ?? []) {
      for (let dr = 0; dr < cell.rowspan; dr += 1) {
        const targetRow = r + dr;
        matrix[targetRow] ??= [];
        for (let dc = 0; dc < cell.colspan; dc += 1) {
          const targetColumn = cell.startColumn + dc;
          matrix[targetRow][targetColumn] = {
            cell,
            row: targetRow,
            column: targetColumn,
            isOrigin: dr === 0 && dc === 0,
          };
        }
      }
    }
  }
  return matrix;
}

export interface FoundTable {
  table: HtmlElement;
  rows: RowInfo[];
  headerRowIndex: number;
  headers: string[];
}

function normalizeHeader(value: string): string {
  return cleanText(value).toLowerCase();
}

export function findTableByHeaders(root: HtmlNode | HtmlDocument, requiredHeaders: string[]): FoundTable | null {
  const wanted = requiredHeaders.map(normalizeHeader);
  const candidates: FoundTable[] = [];
  for (const table of findAllByTag(root, 'table')) {
    const rows = getTableRows(table);
    for (let i = 0; i < rows.length; i += 1) {
      const cells = rows[i]?.cells ?? [];
      const headers = cells.map((cell) => cell.text);
      const normalized = headers.map(normalizeHeader);
      if (wanted.every((header) => normalized.includes(header))) {
        candidates.push({ table, rows, headerRowIndex: i, headers });
        break;
      }
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.rows.length - a.rows.length);
  return candidates[0] ?? null;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function decodeEntities(value: string): string {
  return decodeHtmlEntities(value);
}
