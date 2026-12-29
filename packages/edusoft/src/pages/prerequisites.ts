import { findAllByTag, findTableByHeaders, parseHtml } from '../html';
import { findSubmitButton, radioOptions, type ButtonInfo, type RadioOption } from './common';

export interface PrerequisiteRow {
  stt: string;
  maDangKy: string;
  tenDangKy: string;
  maYeuCau: string;
  tenYeuCau: string;
  heDaoTao: string;
  nganh: string;
  khoi: string;
  raw: Record<string, string>;
}

export interface PrerequisitesPage {
  typeOptions: RadioOption[];
  selectedType: string;
  selectedTypeLabel: string;
  rows: PrerequisiteRow[];
  controls: {
    exportButton: ButtonInfo | null;
  };
}

export function parsePrerequisitesPage(html: string): PrerequisitesPage {
  const root = parseHtml(html);
  const typeOptions = radioOptions(root, (input) => (input.attrs.id ?? '').includes('radLoaiTQ'));
  if (typeOptions.length > 0 && !typeOptions.some((option) => option.checked)) {
    const first = typeOptions[0];
    if (first) first.checked = true;
  }
  const selected = typeOptions.find((option) => option.checked) ?? typeOptions[0];

  const rows: PrerequisiteRow[] = [];
  const found = findTableByHeaders(root, ['STT', 'Mã môn đăng ký', 'Tên môn đăng ký', 'Mã môn yêu cầu']);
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
      const item: PrerequisiteRow = {
        stt: field('stt'),
        maDangKy: field('mã môn đăng ký'),
        tenDangKy: field('tên môn đăng ký'),
        maYeuCau: field('mã môn yêu cầu'),
        tenYeuCau: field('tên môn yêu cầu', 'tên môn yêu cầu'),
        heDaoTao: field('hệ đào tạo'),
        nganh: field('ngành'),
        khoi: field('khối'),
        raw,
      };
      if (!item.maDangKy && !item.maYeuCau && !item.tenDangKy) continue;
      rows.push(item);
    }
  }

  return {
    typeOptions,
    selectedType: selected?.value ?? '',
    selectedTypeLabel: selected?.label ?? '',
    rows,
    controls: {
      exportButton: findSubmitButton(root, 'btnExport'),
    },
  };
}

export function prerequisiteTableCount(html: string): number {
  const root = parseHtml(html);
  return findAllByTag(root, 'table').length;
}
