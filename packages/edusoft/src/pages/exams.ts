import {
  cleanText,
  elementText,
  findAll,
  findAllByTag,
  findTableByHeaders,
  isHiddenElement,
  parseHtml,
} from '../html';
import {
  findSelectBySuffix,
  parseStudentInfo,
  selectOptions,
  selectedValue,
  type SelectOption,
  type StudentInfo,
} from './common';

export type ExamKind = 'final' | 'midterm';

export interface ExamRow {
  stt: string;
  maMH: string;
  tenMH: string;
  mergeGroup: string;
  examGroup: string;
  quantity: string;
  date: string;
  startTime: string;
  durationMinutes: string;
  room: string;
  note: string;
  examForm: string;
  examRound: string;
  raw: Record<string, string>;
}

export interface ExamLink {
  id: string;
  text: string;
  href: string;
}

export interface ExamPage {
  kind: ExamKind;
  title: string;
  printLink: ExamLink | null;
  student: StudentInfo;
  semesterOptions: SelectOption[];
  selectedSemester: string;
  exams: ExamRow[];
  controls: {
    semesterSelect: { id: string; name: string; options: SelectOption[] } | null;
  };
}

function normalizedHeader(value: string): string {
  return cleanText(value).toLowerCase();
}

function emptyExam(raw: Record<string, string>): ExamRow {
  return {
    stt: '',
    maMH: '',
    tenMH: '',
    mergeGroup: '',
    examGroup: '',
    quantity: '',
    date: '',
    startTime: '',
    durationMinutes: '',
    room: '',
    note: '',
    examForm: '',
    examRound: '',
    raw,
  };
}

function applyExamField(exam: ExamRow, header: string, value: string): void {
  switch (header) {
    case 'stt':
      exam.stt = value;
      break;
    case 'mã môn học':
      exam.maMH = value;
      break;
    case 'tên môn học':
      exam.tenMH = value;
      break;
    case 'ghép thi':
      exam.mergeGroup = value;
      break;
    case 'tổ thi':
      exam.examGroup = value;
      break;
    case 'số lượng':
      exam.quantity = value;
      break;
    case 'ngày thi':
      exam.date = value;
      break;
    case 'giờ bđ':
      exam.startTime = value;
      break;
    case 'số phút':
      exam.durationMinutes = value;
      break;
    case 'phòng':
    case 'tên phòng':
      exam.room = value;
      break;
    case 'ghi chú':
      exam.note = value;
      break;
    case 'hình thức thi':
      exam.examForm = value;
      break;
    case 'đợt thi':
      exam.examRound = value;
      break;
    default:
      break;
  }
}

export function parseExamsPage(html: string, kind?: ExamKind): ExamPage {
  const root = parseHtml(html);
  const semesterSelect = findSelectBySuffix(root, 'dropNHHK');
  const semesterOptions = semesterSelect ? selectOptions(semesterSelect) : [];
  const resolvedKind: ExamKind = kind ?? (semesterSelect ? 'final' : 'midterm');
  const titleElement = findAll(root, (element) => /(?:lblTitle|lblTieuDe)$/i.test(element.attrs.id ?? ''))[0];
  const title = titleElement ? cleanText(elementText(titleElement)) : '';
  const printAnchor = findAllByTag(root, 'a').find((anchor) => {
    if (isHiddenElement(anchor)) return false;
    const href = anchor.attrs.href ?? '';
    const id = anchor.attrs.id ?? '';
    return /Report\/ViewLichThi\.aspx/i.test(href) || /(?:^|_)lkIN$/i.test(id);
  });
  const printLink = printAnchor
    ? {
        id: printAnchor.attrs.id ?? '',
        text: cleanText(elementText(printAnchor)),
        href: printAnchor.attrs.href ?? '',
      }
    : null;

  const found = findTableByHeaders(root, ['STT', 'Mã Môn Học', 'Tên Môn Học', 'Ngày Thi']);
  const exams: ExamRow[] = [];

  if (found) {
    const headers = found.headers.map(normalizedHeader);
    for (let i = found.headerRowIndex + 1; i < found.rows.length; i += 1) {
      const row = found.rows[i];
      if (!row || row.cells.length < 4) continue;
      const raw: Record<string, string> = {};
      const exam = emptyExam(raw);
      for (let column = 0; column < headers.length; column += 1) {
        const header = headers[column] ?? '';
        const value = cleanText(row.cells[column]?.text ?? '');
        raw[header] = value;
        applyExamField(exam, header, value);
      }
      if (!exam.maMH && !exam.tenMH && !exam.date) continue;
      exams.push(exam);
    }
  }

  return {
    kind: resolvedKind,
    title,
    printLink,
    student: parseStudentInfo(root),
    semesterOptions,
    selectedSemester: selectedValue(semesterOptions),
    exams,
    controls: {
      semesterSelect: semesterSelect
        ? { id: semesterSelect.attrs.id ?? '', name: semesterSelect.attrs.name ?? '', options: semesterOptions }
        : null,
    },
  };
}

export function parseFinalExamsPage(html: string): ExamPage {
  return parseExamsPage(html, 'final');
}

export function parseMidtermExamsPage(html: string): ExamPage {
  return parseExamsPage(html, 'midterm');
}

export function examHeaders(html: string): string[] {
  const root = parseHtml(html);
  const found = findTableByHeaders(root, ['STT', 'Mã Môn Học', 'Tên Môn Học', 'Ngày Thi']);
  return found?.headers ?? [];
}

// Keeps the helper imports live for callers that inspect raw table anchors.
export function examTableCount(html: string): number {
  const root = parseHtml(html);
  return findAllByTag(root, 'table').length + findAll(root, (element) => element.tag === 'a' && elementText(element) !== '').length * 0;
}
