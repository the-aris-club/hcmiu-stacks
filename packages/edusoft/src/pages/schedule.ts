import {
  cleanText,
  elementText,
  findAllByTag,
  getTableRows,
  parseHtml,
  tableMatrix,
  type HtmlElement,
  type RowInfo,
} from '../html';
import { findSelectBySuffix, selectOptions, selectedValue, type SelectOption } from './common';

export interface ScheduleSlot {
  weekday: string;
  periodStart: number;
  periodCount: number;
  courseName: string;
  courseCode: string;
  group: string;
  room: string;
  lecturer: string;
  startDate: string;
  endDate: string;
  classCode: string;
  creditsText: string;
  classId: string;
  note: string;
  controlId: string;
  tooltip: string[];
}

export interface SchedulePage {
  semesterOptions: SelectOption[];
  scheduleTypeOptions: SelectOption[];
  weekOptions: SelectOption[];
  selectedSemester: string;
  selectedScheduleType: string;
  selectedWeek: string;
  note: string;
  note2: string;
  slots: ScheduleSlot[];
  controls: {
    semesterSelect?: { id: string; name: string };
    typeSelect?: { id: string; name: string };
    weekSelect?: { id: string; name: string };
    printButton: { id: string; value: string } | null;
  };
}

function parseTooltipArgs(attribute: string): string[] | null {
  const callIndex = attribute.indexOf('ddrivetip(');
  if (callIndex === -1) return null;
  let index = callIndex + 'ddrivetip('.length;
  const args: string[] = [];
  let current = '';
  let quote: string | null = null;
  let started = false;
  let quoted = false;

  const push = (): void => {
    args.push(quoted ? current : current.trim());
    current = '';
    started = false;
    quoted = false;
  };

  while (index < attribute.length) {
    const ch = attribute[index];
    if (quote) {
      if (ch === '\\') {
        const next = attribute[index + 1];
        if (next !== undefined) {
          current += next;
          index += 2;
          continue;
        }
      }
      if (ch === quote) {
        quote = null;
        index += 1;
        continue;
      }
      current += ch;
      index += 1;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      quoted = true;
      started = true;
      index += 1;
      continue;
    }
    if (ch === ',') {
      push();
      index += 1;
      continue;
    }
    if (ch === ')') {
      if (started || current.trim() !== '') push();
      break;
    }
    if (!/\s/.test(ch ?? '')) started = true;
    current += ch ?? '';
    index += 1;
  }
  return args.length > 0 ? args : null;
}

function splitCourseGroup(value: string): { code: string; group: string } {
  const parts = cleanText(value).split(/\s+/).filter(Boolean);
  return { code: parts[0] ?? '', group: parts.slice(1).join(' ') };
}

function cellTooltip(cell: HtmlElement): string | null {
  for (const attr of Object.values(cell.attrs)) {
    if (attr.includes('ddrivetip(')) return attr;
  }
  return null;
}

function slotFromCell(cell: HtmlElement, weekday: string, rowPeriod: number, cellObj: { rowspan: number }): ScheduleSlot | null {
  const tooltipAttribute = cellTooltip(cell);
  if (tooltipAttribute) {
    const tooltip = parseTooltipArgs(tooltipAttribute) ?? [];
    if (tooltip.length >= 3) {
      const courseGroup = splitCourseGroup(tooltip[2] ?? '');
      return {
        weekday: tooltip[3] || weekday,
        periodStart: Number.parseInt(tooltip[6] ?? '', 10) || rowPeriod,
        periodCount: Number.parseInt(tooltip[7] ?? '', 10) || cellObj.rowspan,
        courseName: tooltip[1] ?? '',
        courseCode: courseGroup.code,
        group: courseGroup.group,
        room: tooltip[5] ?? '',
        lecturer: tooltip[8] ?? '',
        startDate: tooltip[9] ?? '',
        endDate: tooltip[10] ?? '',
        classCode: tooltip[0] ?? '',
        creditsText: tooltip[4] ?? '',
        classId: tooltip[12] ?? '',
        note: tooltip[11] ?? '',
        controlId: tooltip[13] ?? '',
        tooltip,
      };
    }
  }

  const nestedTable = findAllByTag(cell, 'table')[0];
  const lines: string[] = [];
  if (nestedTable) {
    for (const row of getTableRows(nestedTable)) {
      const cellText = row.cells.map((item) => cleanText(item.text)).join(' ').trim();
      if (cellText) lines.push(cellText);
    }
  } else {
    const text = cleanText(elementText(cell));
    // The first and last grid columns repeat the period label (e.g. "Tiết 4"); they
    // are structural cells, not course entries.
    if (/^Tiết\s+\d+$/i.test(text)) return null;
    if (text) lines.push(text);
  }
  const courseName = lines[0] ?? '';
  const roomLine = lines[1] ?? '';
  const room = roomLine.replace(/^(?:lblp|Phòng|Phong)\s*:\s*/i, '').trim();
  if (!courseName && !room) return null;
  return {
    weekday,
    periodStart: rowPeriod,
    periodCount: cellObj.rowspan,
    courseName,
    courseCode: '',
    group: '',
    room,
    lecturer: '',
    startDate: '',
    endDate: '',
    classCode: '',
    creditsText: '',
    classId: '',
    note: '',
    controlId: '',
    tooltip: lines,
  };
}

const WEEKDAYS: Record<string, string> = {
  'THỨ HAI': 'Thứ Hai',
  'THỨ BA': 'Thứ Ba',
  'THỨ TƯ': 'Thứ Tư',
  'THỨ NĂM': 'Thứ Năm',
  'THỨ SÁU': 'Thứ Sáu',
  'THỨ BẢY': 'Thứ Bảy',
  'CHỦ NHẬT': 'Chủ Nhật',
};

function normalizeWeekday(text: string): string | null {
  return WEEKDAYS[text.trim().toUpperCase()] ?? null;
}

export function parseSchedulePage(html: string): SchedulePage {
  const root = parseHtml(html);
  const semesterSelect = findSelectBySuffix(root, 'ddlChonNHHK');
  const typeSelect = findSelectBySuffix(root, 'ddlLoai');
  const weekSelect = findSelectBySuffix(root, 'ddlTuan');
  const semesterOptions = semesterSelect ? selectOptions(semesterSelect) : [];
  const scheduleTypeOptions = typeSelect ? selectOptions(typeSelect) : [];
  const weekOptions = weekSelect ? selectOptions(weekSelect) : [];

  const noteElement = findAllByTag(root, 'span').find((span) => (span.attrs.id ?? '').endsWith('lblNote'));
  const note2Element = findAllByTag(root, 'span').find((span) => (span.attrs.id ?? '').endsWith('lblNote2'));
  const note = noteElement ? cleanText(elementText(noteElement)) : '';
  const note2 = note2Element ? cleanText(elementText(note2Element)) : '';

  const printInput = findAllByTag(root, 'input').find((input) => (input.attrs.id ?? '') === 'InTKB' || (input.attrs.id ?? '').endsWith('InTKB'));

  const slots: ScheduleSlot[] = [];
  let grid: HtmlElement | null = null;
  let gridRows: RowInfo[] = [];
  let headerRowIndex = -1;

  for (const table of findAllByTag(root, 'table')) {
    const rows = getTableRows(table);
    const candidateHeaderIndex = rows.findIndex((row) => {
      const texts = row.cells.map((cell) => cell.text.toUpperCase());
      return texts.includes('THỨ HAI') && texts.includes('THỨ BA');
    });
    if (candidateHeaderIndex !== -1) {
      grid = table;
      gridRows = rows;
      headerRowIndex = candidateHeaderIndex;
      break;
    }
  }

  if (grid && headerRowIndex !== -1) {
    const matrix = tableMatrix(grid);
    const headerRow = gridRows[headerRowIndex];
    const weekdayColumns = new Map<number, string>();
    for (const cell of headerRow?.cells ?? []) {
      const weekday = normalizeWeekday(cell.text);
      if (!weekday) continue;
      for (let offset = 0; offset < cell.colspan; offset += 1) {
        weekdayColumns.set(cell.startColumn + offset, weekday);
      }
    }
    const seenCells = new Set<HtmlElement>();
    for (let rowIndex = headerRowIndex + 1; rowIndex < gridRows.length; rowIndex += 1) {
      const label = cleanText(gridRows[rowIndex]?.cells[0]?.text ?? '');
      const periodMatch = /Tiết\s+(\d+)/i.exec(label);
      if (!periodMatch) continue;
      const rowPeriod = Number.parseInt(periodMatch[1] ?? '', 10);
      for (const [column, weekday] of weekdayColumns.entries()) {
        const slot = matrix[rowIndex]?.[column];
        if (!slot) continue;
        if (seenCells.has(slot.cell.node)) continue;
        seenCells.add(slot.cell.node);
        const parsed = slotFromCell(slot.cell.node, weekday, rowPeriod, { rowspan: slot.cell.rowspan });
        if (parsed) slots.push(parsed);
      }
    }
  }

  return {
    semesterOptions,
    scheduleTypeOptions,
    weekOptions,
    selectedSemester: selectedValue(semesterOptions),
    selectedScheduleType: selectedValue(scheduleTypeOptions),
    selectedWeek: selectedValue(weekOptions),
    note,
    note2,
    slots,
    controls: {
      semesterSelect: semesterSelect ? { id: semesterSelect.attrs.id ?? '', name: semesterSelect.attrs.name ?? '' } : undefined,
      typeSelect: typeSelect ? { id: typeSelect.attrs.id ?? '', name: typeSelect.attrs.name ?? '' } : undefined,
      weekSelect: weekSelect ? { id: weekSelect.attrs.id ?? '', name: weekSelect.attrs.name ?? '' } : undefined,
      printButton: printInput ? { id: printInput.attrs.id ?? 'InTKB', value: printInput.attrs.value ?? '' } : null,
    },
  };
}
