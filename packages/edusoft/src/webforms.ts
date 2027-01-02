import { EdusoftError, type EdusoftPostbackErrorCode } from './errors';
import {
  childElements,
  cleanText,
  elementText,
  findAllByTag,
  findById,
  getAttr,
  hasAttr,
  parseHtml,
  textContent,
  type HtmlElement,
} from './html';

export interface SelectOptionInfo {
  value: string;
  label: string;
  selected: boolean;
  disabled: boolean;
}

export interface FormControlInfo {
  tag: 'input' | 'select' | 'textarea' | 'button';
  id: string;
  name: string;
  type: string;
  value: string;
  disabled: boolean;
  checked: boolean;
  options?: SelectOptionInfo[];
  element: HtmlElement;
}

export interface FormState {
  id: string;
  action: string;
  method: string;
  enctype: string;
  fields: Record<string, string>;
  controls: FormControlInfo[];
}

function optionInfo(option: HtmlElement): SelectOptionInfo {
  return {
    value: option.attrs.value ?? '',
    label: cleanText(textContent(option)),
    selected: hasAttr(option, 'selected'),
    disabled: hasAttr(option, 'disabled'),
  };
}

function inputType(input: HtmlElement): string {
  return (input.attrs.type ?? 'text').toLowerCase();
}

function isSuccessfulInput(input: HtmlElement): boolean {
  const type = inputType(input);
  if (hasAttr(input, 'disabled')) return false;
  if (type === 'submit' || type === 'button' || type === 'reset' || type === 'image' || type === 'file') return false;
  if (type === 'radio' || type === 'checkbox') return hasAttr(input, 'checked');
  return true;
}

function controlFromElement(element: HtmlElement): FormControlInfo | null {
  if (element.tag === 'input') {
    const name = element.attrs.name ?? '';
    if (!name) return null;
    const type = inputType(element);
    return {
      tag: 'input',
      id: element.attrs.id ?? '',
      name,
      type,
      value: element.attrs.value ?? '',
      disabled: hasAttr(element, 'disabled'),
      checked: hasAttr(element, 'checked'),
      element,
    };
  }

  if (element.tag === 'select') {
    const name = element.attrs.name ?? '';
    if (!name) return null;
    const optionElements = childrenOrDescendantsOptions(element);
    const options = optionElements.map(optionInfo);
    const selected = options.find((option) => option.selected && !option.disabled)
      ?? options.find((option) => option.selected)
      ?? options.find((option) => !option.disabled)
      ?? options[0];
    if (selected && !options.some((option) => option.selected)) selected.selected = true;
    return {
      tag: 'select',
      id: element.attrs.id ?? '',
      name,
      type: 'select-one',
      value: selected?.value ?? '',
      disabled: hasAttr(element, 'disabled'),
      checked: false,
      options,
      element,
    };
  }

  if (element.tag === 'textarea') {
    const name = element.attrs.name ?? '';
    if (!name) return null;
    return {
      tag: 'textarea',
      id: element.attrs.id ?? '',
      name,
      type: 'textarea',
      value: textContent(element),
      disabled: hasAttr(element, 'disabled'),
      checked: false,
      element,
    };
  }

  if (element.tag === 'button') {
    const name = element.attrs.name ?? '';
    return {
      tag: 'button',
      id: element.attrs.id ?? '',
      name,
      type: (element.attrs.type ?? 'submit').toLowerCase(),
      value: element.attrs.value ?? '',
      disabled: hasAttr(element, 'disabled'),
      checked: false,
      element,
    };
  }

  return null;
}

function childrenOrDescendantsOptions(select: HtmlElement): HtmlElement[] {
  const direct = childElements(select, 'option');
  const options: HtmlElement[] = [...direct];
  const visit = (element: HtmlElement): void => {
    for (const child of childElements(element)) {
      if (child.tag === 'option') {
        if (!options.includes(child)) options.push(child);
      } else if (child.tag === 'optgroup') {
        visit(child);
      }
    }
  };
  visit(select);
  return options;
}

export function extractFormState(html: string, options: { formId?: string; formIndex?: number } = {}): FormState {
  const document = parseHtml(html);
  const forms = findAllByTag(document, 'form');
  if (forms.length === 0) throw new EdusoftError('No HTML form found');
  const form = options.formId
    ? forms.find((candidate) => candidate.attrs.id === options.formId)
    : forms[options.formIndex ?? 0];
  if (!form) throw new EdusoftError(`Form not found: ${options.formId ?? String(options.formIndex ?? 0)}`);

  const controls: FormControlInfo[] = [];
  const fields: Record<string, string> = {};

  const walk = (element: HtmlElement): void => {
    for (const child of childElements(element)) {
      const control = controlFromElement(child);
      if (control) {
        controls.push(control);
        if (!control.disabled && control.name) {
          if (control.tag === 'input') {
            if (isSuccessfulInput(child)) fields[control.name] = control.value;
          } else if (control.tag === 'select' || control.tag === 'textarea') {
            fields[control.name] = control.value;
          }
        }
      }
      walk(child);
    }
  };
  walk(form);

  return {
    id: form.attrs.id ?? '',
    action: form.attrs.action ?? '',
    method: (form.attrs.method ?? 'get').toUpperCase(),
    enctype: form.attrs.enctype ?? 'application/x-www-form-urlencoded',
    fields,
    controls,
  };
}

export function getFormControl(state: FormState, identifier: { name?: string; id?: string }): FormControlInfo | undefined {
  return state.controls.find((control) => {
    if (identifier.name !== undefined && control.name !== identifier.name) return false;
    if (identifier.id !== undefined && control.id !== identifier.id) return false;
    return true;
  });
}

export function getFormControlByNameSuffix(state: FormState, suffix: string): FormControlInfo | undefined {
  return state.controls.find((control) => control.name.endsWith(suffix) || control.id.endsWith(suffix));
}

export interface BuildPostDataOptions {
  eventTarget?: string;
  eventArgument?: string;
}

export type FieldOverrides = Record<string, string | number | boolean | undefined>;

export function buildPostData(
  state: FormState,
  overrides: FieldOverrides = {},
  options: BuildPostDataOptions = {},
): Record<string, string> {
  const data: Record<string, string> = { ...state.fields };
  if (options.eventTarget !== undefined) {
    data.__EVENTTARGET = options.eventTarget;
    data.__EVENTARGUMENT = options.eventArgument ?? '';
  }
  for (const [name, value] of Object.entries(overrides)) {
    if (value === undefined) continue;
    data[name] = String(value);
  }
  return data;
}

export function encodePostData(data: Record<string, string>): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(data)) params.append(name, value);
  return params.toString();
}

export interface AutoPostBackTarget {
  target: string;
  argument: string;
}

export function parseAutoPostBackTarget(element: HtmlElement): AutoPostBackTarget | null {
  const source = element.attrs.onchange ?? element.attrs.onclick ?? '';
  if (!source) return null;
  const match = /__doPostBack\(\s*\\?['"]([^'"]*?)\\?['"]\s*,\s*\\?['"]([^'"]*?)\\?['"]\s*\)/.exec(source);
  if (!match) return null;
  return { target: match[1] ?? '', argument: match[2] ?? '' };
}

export function findFormElementById(html: string, id: string): HtmlElement | null {
  return findById(parseHtml(html), id);
}

/** Recognises the stock ASP.NET error texts for rejected form state (inferred, not observed on HCMIU). */
export function detectPostbackError(html: string): EdusoftPostbackErrorCode | null {
  if (/Invalid postback or callback argument/i.test(html)) return 'EVENT_VALIDATION';
  if (/Validation of viewstate MAC failed|The state information is invalid for this page|Invalid viewstate/i.test(html)) return 'VIEWSTATE';
  return null;
}

export function hasLoginPasswordField(html: string): boolean {
  const document = parseHtml(html);
  return findAllByTag(document, 'input').some((input) => {
    const type = (input.attrs.type ?? '').toLowerCase();
    const name = input.attrs.name ?? '';
    const id = input.attrs.id ?? '';
    return type === 'password' && (/txtMatKhau|password|passwd/i.test(name) || /txtMatKhau|password/i.test(id));
  });
}

export function extractTextById(html: string, id: string): string {
  const element = findById(parseHtml(html), id);
  return element ? elementText(element) : '';
}
