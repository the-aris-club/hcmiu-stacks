import { findTableByHeaders, parseHtml } from '../html';
import {
  findSelectBySuffix,
  findSubmitButton,
  selectOptions,
  selectedValue,
  type ButtonInfo,
  type SelectOption,
} from './common';

export interface CurriculumRow {
  stt: string;
  maMH: string;
  tenMH: string;
  soTC: string;
  soTCHP: string;
  nam: string;
  hocKy: string;
  bbTuChon: string;
  daHoc: string;
  raw: Record<string, string>;
}

export interface CurriculumPage {
  programOptions: SelectOption[];
  selectedProgram: SelectOption | null;
  selectedNganh: string;
  rows: CurriculumRow[];
  controls: {
    programSelect: { id: string; name: string } | null;
    exportButton: ButtonInfo | null;
  };
}

export function parseCurriculumPage(html: string): CurriculumPage {
  const root = parseHtml(html);
  const select = findSelectBySuffix(root, 'dropNganhSV');
  const programOptions = select ? selectOptions(select) : [];
  const selectedProgram = programOptions.find((option) => option.selected) ?? null;

  const rows: CurriculumRow[] = [];
  const found = findTableByHeaders(root, ['STT', 'Mã môn học', 'Tên môn học', 'Số TC']);
  if (found) {
    const headers = found.headers.map((header) => header.trim().toLowerCase());
    for (let i = found.headerRowIndex + 1; i < found.rows.length; i += 1) {
      const row = found.rows[i];
      if (!row || row.cells.length < 4) continue;
      const raw: Record<string, string> = {};
      for (let column = 0; column < headers.length; column += 1) {
        raw[headers[column] ?? String(column)] = row.cells[column]?.text.trim() ?? '';
      }
      const field = (...names: string[]): string => {
        for (const name of names) {
          const value = raw[name.toLowerCase()];
          if (value !== undefined) return value;
        }
        return '';
      };
      const item: CurriculumRow = {
        stt: field('stt'),
        maMH: field('mã môn học'),
        tenMH: field('tên môn học'),
        soTC: field('số tc'),
        soTCHP: field('số tchp'),
        nam: field('năm'),
        hocKy: field('học kỳ'),
        bbTuChon: field('bb tự chọn'),
        daHoc: field('đã học'),
        raw,
      };
      if (!item.maMH && !item.tenMH && !item.stt) continue;
      rows.push(item);
    }
  }

  return {
    programOptions,
    selectedProgram,
    selectedNganh: selectedValue(programOptions),
    rows,
    controls: {
      programSelect: select ? { id: select.attrs.id ?? '', name: select.attrs.name ?? '' } : null,
      exportButton: findSubmitButton(root, 'btnExport'),
    },
  };
}
