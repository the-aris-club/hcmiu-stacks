import {
  cleanText,
  elementText,
  findAll,
  findAllByTag,
  findTableByHeaders,
  getTableRows,
  parseHtml,
  type HtmlDocument,
  type HtmlElement,
  type HtmlNode,
} from '../html';
import { findInputBySuffix, findSubmitButton, parseNumberOrNull, type ButtonInfo } from './common';

export interface GradeSummary {
  gpa10: number | null;
  gpa4: number | null;
  cumulativeGpa10: number | null;
  cumulativeGpa4: number | null;
  passedCredits: number | null;
  accumulatedCredits: number | null;
  classification: string;
}

export interface GradeRow {
  stt: string;
  maMH: string;
  tenMH: string;
  tc: number | null;
  percentQT: number | null;
  percentKT: number | null;
  percentThi: number | null;
  exerciseScore: number | null;
  testScore: number | null;
  examScore1: number | null;
  firstOverallScore10: number | null;
  overallScore10: number | null;
  firstOverallLetter: string;
  overallLetter: string;
  raw: string[];
}

export interface GradeSemester {
  label: string;
  courses: GradeRow[];
  summary: GradeSummary;
}

export interface GradesToggleLink {
  id: string;
  text: string;
  href: string;
}

export interface GradesPage {
  semesters: GradeSemester[];
  summary: GradeSummary;
  warnings: string[];
  controls: {
    semesterInput: { id: string; name: string; value: string } | null;
    submitButton: ButtonInfo | null;
    exportButton: ButtonInfo | null;
    toggleLinks: GradesToggleLink[];
    reportHref: string;
  };
}

function emptySummary(): GradeSummary {
  return {
    gpa10: null,
    gpa4: null,
    cumulativeGpa10: null,
    cumulativeGpa4: null,
    passedCredits: null,
    accumulatedCredits: null,
    classification: '',
  };
}

function applySummary(summary: GradeSummary, text: string): void {
  const separator = text.lastIndexOf(':');
  if (separator < 0) return;
  const label = text.slice(0, separator).trim().toLowerCase();
  const value = text.slice(separator + 1).trim();
  const numeric = parseNumberOrNull(value);

  if (label.includes('điểm trung bình học kỳ hệ 10/100')) summary.gpa10 = numeric;
  else if (label.includes('điểm trung bình học kỳ hệ 4')) summary.gpa4 = numeric;
  else if (label.includes('điểm trung bình tích lũy (hệ 4)')) summary.cumulativeGpa4 = numeric;
  else if (label.includes('điểm trung bình tích lũy')) summary.cumulativeGpa10 = numeric;
  else if (label.includes('số tín chỉ tích lũy')) summary.accumulatedCredits = numeric;
  else if (label.includes('số tín chỉ đạt')) summary.passedCredits = numeric;
  else if (label.includes('phân loại điểm trung bình hk')) summary.classification = value;
}

function parseGradeRow(cells: Array<{ text: string }>): GradeRow {
  const text = (index: number): string => cells[index]?.text ?? '';
  return {
    stt: text(0),
    maMH: text(1),
    tenMH: text(2),
    tc: parseNumberOrNull(text(3)),
    percentQT: parseNumberOrNull(text(4)),
    percentKT: parseNumberOrNull(text(5)),
    percentThi: parseNumberOrNull(text(6)),
    exerciseScore: parseNumberOrNull(text(7)),
    testScore: parseNumberOrNull(text(8)),
    examScore1: parseNumberOrNull(text(9)),
    firstOverallScore10: parseNumberOrNull(text(10)),
    overallScore10: parseNumberOrNull(text(11)),
    firstOverallLetter: text(12),
    overallLetter: text(13),
    raw: cells.map((cell) => cell.text),
  };
}

function warningTexts(root: HtmlNode | HtmlDocument): string[] {
  const warnings: string[] = [];
  for (const element of findAll(root, (candidate) => {
    const id = (candidate.attrs.id ?? '').replace(/[^a-zA-Z]/g, '').toLowerCase();
    return id.endsWith('lblthongbaomonchuadg') || id.endsWith('lblthongbao');
  })) {
    const text = cleanText(elementText(element));
    if (text) warnings.push(text);
  }
  return [...new Set(warnings)];
}

export function parseGradesPage(html: string): GradesPage {
  const root = parseHtml(html);
  const semesters: GradeSemester[] = [];
  let current: GradeSemester | null = null;
  const found = findTableByHeaders(root, ['STT', 'Mã Môn', 'Tên Môn']);

  if (found) {
    const rows = found.rows;
    for (let i = found.headerRowIndex + 1; i < rows.length; i += 1) {
      const row = rows[i];
      if (!row) continue;
      if (row.cells.length === 1) {
        const text = cleanText(row.cells[0]?.text ?? '');
        if (!text) continue;
        if (/^Học kỳ\s/i.test(text)) {
          current = { label: text, courses: [], summary: emptySummary() };
          semesters.push(current);
        } else if (current) {
          applySummary(current.summary, text);
        }
        continue;
      }
      if (row.cells.length >= 14) {
        if (!current) {
          current = { label: '', courses: [], summary: emptySummary() };
          semesters.push(current);
        }
        current.courses.push(parseGradeRow(row.cells));
      }
    }
  }

  const latestSummary = semesters.length > 0 ? (semesters[semesters.length - 1]?.summary ?? emptySummary()) : emptySummary();
  const semesterInput = findInputBySuffix(root, 'txtChonHK');
  const reportAnchor = findAllByTag(root, 'a').find((anchor) => (anchor.attrs.href ?? '').includes('Report_xemDiemThi.aspx'));
  const toggleLinks: GradesToggleLink[] = findAllByTag(root, 'a')
    .filter((anchor) => /lnkChangeview\d*$/i.test(anchor.attrs.id ?? ''))
    .map((anchor) => ({
      id: anchor.attrs.id ?? '',
      text: cleanText(elementText(anchor)),
      href: anchor.attrs.href ?? '',
    }));

  return {
    semesters,
    summary: latestSummary,
    warnings: warningTexts(root),
    controls: {
      semesterInput: semesterInput
        ? { id: semesterInput.attrs.id ?? '', name: semesterInput.attrs.name ?? '', value: semesterInput.attrs.value ?? '' }
        : null,
      submitButton: findSubmitButton(root, 'btnChonHK'),
      exportButton: findSubmitButton(root, 'btnExport'),
      toggleLinks,
      reportHref: reportAnchor?.attrs.href ?? '',
    },
  };
}

export function parseGradeTableRows(html: string): GradeRow[] {
  const page = parseGradesPage(html);
  return page.semesters.flatMap((semester) => semester.courses);
}

// Exposed for callers that need the raw direct rows of a transcript table.
export function directTranscriptRows(html: string): string[][] {
  const root = parseHtml(html);
  const found = findTableByHeaders(root, ['STT', 'Mã Môn', 'Tên Môn']);
  if (!found) return [];
  return getTableRows(found.table).map((row) => row.cells.map((cell) => cleanText(cell.text)));
}
