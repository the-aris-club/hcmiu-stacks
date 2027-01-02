import type { SchedulePage } from './pages/schedule';

/** Wall-clock start and end of each numbered period in Vietnam time. */
export type PeriodTimes = Record<number, [start: string, end: string]>;

/**
 * Periods 1-12 as published in IU timetable notices (cohorts 2024 and 2026,
 * edusoftweb chitietthongtin ids 1454 and 1638). Evening periods 13-16 appear in
 * graduate timetables but their clock times are unknown.
 */
export const HCMIU_PERIODS: PeriodTimes = {
  1: ['08:00', '08:50'],
  2: ['08:50', '09:40'],
  3: ['09:40', '10:30'],
  4: ['10:35', '11:25'],
  5: ['11:25', '12:15'],
  6: ['12:15', '13:05'],
  7: ['13:15', '14:05'],
  8: ['14:05', '14:55'],
  9: ['14:55', '15:45'],
  10: ['15:50', '16:40'],
  11: ['16:40', '17:30'],
  12: ['17:30', '18:20'],
};

const WEEKDAY = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const OFFSET_MS = 7 * 3_600_000;

const pad = (n: number): string => String(n).padStart(2, '0');
const stamp = (d: Date): string =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
const text = (value: string): string => value.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n|\r/g, '\\n');

/** Midnight UTC of a dd/mm/yyyy date, or null. */
function parseDate(value: string): number | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  return match ? Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1])) : null;
}

function at(day: number, time: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(day + hours! * 3_600_000 + minutes! * 60_000 - OFFSET_MS);
}

/** One weekly event per slot. Slots without dates or period times are skipped. */
export function scheduleToIcs(page: Pick<SchedulePage, 'slots'>, periods: PeriodTimes = HCMIU_PERIODS, now = new Date()): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//hcmiu-stacks//edusoft//EN'];
  for (const slot of page.slots) {
    const from = parseDate(slot.startDate);
    const to = parseDate(slot.endDate);
    const weekday = WEEKDAY.indexOf(slot.weekday);
    const start = periods[slot.periodStart]?.[0];
    const end = periods[slot.periodStart + slot.periodCount - 1]?.[1];
    if (from === null || to === null || weekday < 0 || !start || !end) continue;
    const first = from + ((weekday - new Date(from).getUTCDay() + 7) % 7) * 86_400_000;
    if (first > to) continue;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${encodeURIComponent([slot.courseCode || slot.courseName, slot.group, weekday, slot.periodStart, first].join('-'))}@edusoft.invalid`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(at(first, start))}`,
      `DTEND:${stamp(at(first, end))}`,
      `RRULE:FREQ=WEEKLY;UNTIL=${stamp(at(to, '23:59'))}`,
      `SUMMARY:${text(slot.courseName)}`,
      `LOCATION:${text(slot.room)}`,
      'END:VEVENT',
    );
  }
  return [...lines, 'END:VCALENDAR', ''].join('\r\n');
}
