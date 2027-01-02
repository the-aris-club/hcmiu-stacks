/** Parsers for the Learn web calendar JSON (observed shape, fields we use). */
import { BlackboardError } from '../errors';

export interface CalendarEvent {
  id: string;
  title: string;
  /** ISO timestamps as sent by the server. */
  start: string;
  end: string;
  calendarId: string;
  calendarName: string;
  eventType: string;
  allDay: boolean;
}

export function parseCalendarEvents(json: string): CalendarEvent[] {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    value = null;
  }
  if (!Array.isArray(value)) throw new BlackboardError('Calendar response was not a JSON array');
  return value.map((item: Record<string, unknown>) => {
    const field = (name: string): string => (typeof item[name] === 'string' ? (item[name] as string) : '');
    return {
      id: field('id'),
      title: field('title'),
      start: field('start'),
      end: field('end'),
      calendarId: field('calendarId'),
      calendarName: field('calendarName'),
      eventType: field('eventType'),
      allDay: item.allDay === true,
    };
  });
}

const pad = (n: number): string => String(n).padStart(2, '0');
const stamp = (d: Date): string =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
const text = (value: string): string => value.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n|\r/g, '\\n');

export function calendarToIcs(events: CalendarEvent[], now = new Date()): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//hcmiu-stacks//blackboard//EN'];
  for (const event of events) {
    const start = new Date(event.start);
    const end = new Date(event.end || event.start);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) continue;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${encodeURIComponent(event.id)}@blackboard.invalid`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(end)}`,
      `SUMMARY:${text(event.title)}`,
      `CATEGORIES:${text(event.calendarName)}`,
      'END:VEVENT',
    );
  }
  return [...lines, 'END:VCALENDAR', ''].join('\r\n');
}
