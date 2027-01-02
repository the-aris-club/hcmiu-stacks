import { describe, expect, test } from 'bun:test';
import { scheduleToIcs, type ScheduleSlot } from '../src';

const slot = {
  weekday: 'Thứ Hai', periodStart: 1, periodCount: 2, courseName: 'Demo, course', courseCode: 'IT000', group: '1',
  room: 'R1', startDate: '18/01/2027', endDate: '01/03/2027',
} as ScheduleSlot;
const periods = { 1: ['08:00', '08:50'], 2: ['08:50', '09:40'] } as const;

describe('scheduleToIcs', () => {
  test('emits a weekly event in UTC from Vietnam time', () => {
    const ics = scheduleToIcs({ slots: [slot] }, periods as never, new Date('2027-01-02T00:00:00Z'));
    expect(ics).toContain('DTSTART:20270118T010000Z');
    expect(ics).toContain('DTEND:20270118T024000Z');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;UNTIL=20270301T165900Z');
    expect(ics).toContain('SUMMARY:Demo\\, course');
  });

  test('defaults to the published IU period table', () => {
    // periods 1-2: 08:00 to 09:40 in Vietnam
    expect(scheduleToIcs({ slots: [slot] })).toContain('DTEND:20270118T024000Z');
  });

  test('skips slots it cannot time', () => {
    expect(scheduleToIcs({ slots: [slot] }, {})).not.toContain('VEVENT');
  });
});
