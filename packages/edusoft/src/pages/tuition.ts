import { parseHtml } from '../html';
import { extractFormState } from '../webforms';
import {
  findInputBySuffix,
  findMessageText,
  findSubmitButton,
  parseGenericTables,
  radioOptions,
  type ButtonInfo,
  type GenericTable,
  type RadioOption,
} from './common';

export interface TuitionPage {
  formAction: string;
  formMethod: string;
  modes: RadioOption[];
  selectedMode: string;
  selectedModeLabel: string;
  semesterInput: { id: string; name: string; value: string } | null;
  submitButton: ButtonInfo | null;
  tables: GenericTable[];
  message?: string;
}

export function parseTuitionPage(html: string): TuitionPage {
  const root = parseHtml(html);
  let formAction = '';
  let formMethod = 'POST';
  try {
    const form = extractFormState(html);
    formAction = form.action;
    formMethod = form.method;
  } catch {
    // The parser still works on fragments that do not contain a complete form.
  }

  const modes = radioOptions(root, (input) => (input.attrs.id ?? '').includes('rdXem') || /DiemTB/i.test(input.attrs.name ?? ''));
  if (modes.length > 0 && !modes.some((mode) => mode.checked)) {
    const first = modes[0];
    if (first) first.checked = true;
  }
  const selected = modes.find((mode) => mode.checked) ?? modes[0];
  const semesterInput = findInputBySuffix(root, 'txtNHHK');
  const message = findMessageText(root);

  return {
    formAction,
    formMethod,
    modes,
    selectedMode: selected?.value ?? '',
    selectedModeLabel: selected?.label ?? '',
    semesterInput: semesterInput
      ? { id: semesterInput.attrs.id ?? '', name: semesterInput.attrs.name ?? '', value: semesterInput.attrs.value ?? '' }
      : null,
    submitButton: findSubmitButton(root, 'btnTim'),
    tables: parseGenericTables(root, { skipWithControls: true }),
    ...(message ? { message } : {}),
  };
}

export function tuitionTableRows(html: string): Array<Record<string, string>> {
  return parseTuitionPage(html).tables.flatMap((table) => table.rows);
}
