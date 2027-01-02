import type { SchedulePage } from './pages/schedule';

/**
 * Wall-clock start and end of each numbered period in Vietnam time, e.g.
 * { 1: ['08:00', '08:50'] }. The official HCMIU period table is unknown, so the
 * caller must supply it.
 */
export type PeriodTimes = Record<number, [start: string, end: string]>;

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
export function scheduleToIcs(page: Pick<SchedulePage, 'slots'>, periods: PeriodTimes, now = new Date()): string {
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
