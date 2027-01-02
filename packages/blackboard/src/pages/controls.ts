import {
  childElements,
  cleanText,
  classList,
  elementText,
  findAll,
  findAllByTag,
  findById,
  hasAttr,
  parseHtml,
  type HtmlDocument,
  type HtmlElement,
  type HtmlNode,
} from '../html';

/**
 * Generic HTML form/anchor helpers used by authenticated Blackboard pages.
 *
 * The authenticated Learn UI renders many forms whose control names are the
 * stable protocol contract (for example assignment uploads and announcement
 * search). These helpers intentionally return descriptors without ever
 * submitting a form.
 */

export interface ParsedOption {
  value: string;
  text: string;
  selected: boolean;
  disabled: boolean;
}

export interface FormControl {
  tag: 'input' | 'select' | 'textarea' | 'button';
  name: string;
  id: string;
  type: string;
  value: string;
  checked: boolean;
  disabled: boolean;
  multiple: boolean;
  placeholder: string | null;
  options: ParsedOption[];
}

export interface ParsedForm {
  action: string;
  method: string;
  name: string;
  id: string;
  enctype: string;
  onsubmit: string | null;
  controls: FormControl[];
  hidden: Record<string, string>;
  fileInputs: FormControl[];
  textareas: FormControl[];
  selects: FormControl[];
  buttons: FormControl[];
}

function attr(element: HtmlElement, name: string): string {
  return element.attrs[name.toLowerCase()] ?? '';
}

function parseControl(element: HtmlElement): FormControl {
  const tag = element.tag as FormControl['tag'];
  const explicitType = attr(element, 'type').toLowerCase();
  let type = explicitType;
  if (tag === 'input') type = explicitType || 'text';
  else if (tag === 'button') type = explicitType || 'submit';
  else if (tag === 'select') type = 'select';
  else if (tag === 'textarea') type = 'textarea';

  const options: ParsedOption[] = [];
  if (tag === 'select') {
    for (const option of findAllByTag(element, 'option')) {
      const text = elementText(option);
      options.push({
        value: hasAttr(option, 'value') ? attr(option, 'value') : text,
        text,
        selected: hasAttr(option, 'selected'),
        disabled: hasAttr(option, 'disabled'),
      });
    }
  }

  let value = attr(element, 'value');
  if (tag === 'button' && !value) value = elementText(element);
  if (tag === 'textarea') value = elementText(element);
  if (tag === 'select') {
    const selected = options.find((option) => option.selected);
    value = selected?.value ?? options[0]?.value ?? '';
  }

  return {
    tag,
    name: attr(element, 'name'),
    id: attr(element, 'id'),
    type,
    value,
    checked: hasAttr(element, 'checked'),
    disabled: hasAttr(element, 'disabled'),
    multiple: hasAttr(element, 'multiple'),
    placeholder: hasAttr(element, 'placeholder') ? attr(element, 'placeholder') : null,
    options,
  };
}

function parseFormElement(form: HtmlElement): ParsedForm {
  const controls: FormControl[] = [];
  const hidden: Record<string, string> = {};

  const elements = findAll(
    form,
    (element) =>
      element.tag === 'input' ||
      element.tag === 'select' ||
      element.tag === 'textarea' ||
      element.tag === 'button',
  );

  for (const element of elements) {
    const control = parseControl(element);
    controls.push(control);
    if (control.tag === 'input' && control.type === 'hidden' && control.name) {
      hidden[control.name] = control.value;
    }
  }

  return {
    action: attr(form, 'action'),
    method: (attr(form, 'method') || 'GET').toUpperCase(),
    name: attr(form, 'name'),
    id: attr(form, 'id'),
    enctype: attr(form, 'enctype'),
    onsubmit: hasAttr(form, 'onsubmit') ? attr(form, 'onsubmit') : null,
    controls,
    hidden,
    fileInputs: controls.filter((control) => control.tag === 'input' && control.type === 'file'),
    textareas: controls.filter((control) => control.tag === 'textarea'),
    selects: controls.filter((control) => control.tag === 'select'),
    buttons: controls.filter(
      (control) =>
        control.tag === 'button' ||
        (control.tag === 'input' && ['submit', 'button', 'reset', 'image'].includes(control.type)),
    ),
  };
}

export function parseFormsFromRoot(root: HtmlNode | HtmlDocument): ParsedForm[] {
  return findAllByTag(root, 'form').map(parseFormElement);
}

export function parseForms(html: string): ParsedForm[] {
  return parseFormsFromRoot(parseHtml(html));
}

export interface PageAnchor {
  href: string;
  text: string;
  id: string;
  className: string;
  title: string;
  ariaLabel: string;
  onclick: string;
}

export function parseAnchorsFromRoot(root: HtmlNode | HtmlDocument): PageAnchor[] {
  return findAllByTag(root, 'a').map((anchor) => ({
    href: attr(anchor, 'href'),
    text: elementText(anchor),
    id: attr(anchor, 'id'),
    className: attr(anchor, 'class'),
    title: attr(anchor, 'title'),
    ariaLabel: attr(anchor, 'aria-label'),
    onclick: attr(anchor, 'onclick'),
  }));
}

export function parseAnchors(html: string): PageAnchor[] {
  return parseAnchorsFromRoot(parseHtml(html));
}

/** Parses a URL path or absolute URL without throwing on malformed values. */
export function parseUrlLike(value: string, base = 'http://blackboard.local/'): URL | null {
  if (!value) return null;
  try {
    return new URL(value, base);
  } catch {
    return null;
  }
}

export function queryParam(value: string, name: string): string | null {
  const parsed = parseUrlLike(value);
  return parsed ? parsed.searchParams.get(name) : null;
}

/** Extracts query parameters from a URL-like string into a plain object (first value wins). */
export function queryParams(value: string): Record<string, string> {
  const parsed = parseUrlLike(value);
  if (!parsed) return {};
  const result: Record<string, string> = {};
  for (const [key, entry] of parsed.searchParams.entries()) {
    if (result[key] === undefined) result[key] = entry;
  }
  return result;
}

export function findByIdOrNull(root: HtmlNode | HtmlDocument, id: string): HtmlElement | null {
  return findById(root, id);
}

export function textOf(element: HtmlElement | null | undefined): string {
  return element ? elementText(element) : '';
}

const HIDDEN_HEADING_CLASSES = new Set(['hideoff', 'hidefromquicklinks']);

function isHiddenElement(element: HtmlElement): boolean {
  let current: HtmlElement | null = element;
  while (current) {
    const classes = classList(current).map((className) => className.toLowerCase());
    if (classes.some((className) => HIDDEN_HEADING_CLASSES.has(className))) return true;
    if (hasAttr(current, 'hidden')) return true;
    const style = (current.attrs.style ?? '').toLowerCase();
    if (/display\s*:\s*none|visibility\s*:\s*hidden/.test(style)) return true;
    current = current.parent;
  }
  return false;
}

/**
 * Finds the visible page heading.
 *
 * Learn pages include hidden accessibility headings such as
 * "Open Quick Links" (h1.hideoff.hideFromQuickLinks) and
 * "Page Landmarks" (h2.hideFromQuickLinks) before the real page heading.
 * Prefer the visible #pageTitleHeader/#pageTitleText pair, then the first
 * non-hidden h1 element. Returns null when a page exposes only hidden h1
 * headings (for example the portal shell, whose visible h2 elements are module
 * titles rather than a page heading).
 */
export function findPageHeading(root: HtmlNode | HtmlDocument): string | null {
  for (const id of ['pageTitleHeader', 'pageTitleText']) {
    const element = findById(root, id);
    if (!element || isHiddenElement(element)) continue;
    const text = elementText(element);
    if (text) return text;
  }
  for (const heading of findAll(root, (element) => element.tag === 'h1' && !isHiddenElement(element))) {
    const text = elementText(heading);
    if (text) return text;
  }
  return null;
}

export function compactText(value: string): string {
  return cleanText(value);
}

export function childElementsByName(element: HtmlElement, tag: string): HtmlElement[] {
  return childElements(element, tag);
}
