import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { BlackboardEmulator, BlackboardStudentClient, calendarToIcs } from '../src';

const emulator = new BlackboardEmulator();
let running: ReturnType<BlackboardEmulator['start']>;
let student: BlackboardStudentClient;

beforeAll(async () => {
  running = emulator.start({ port: 0 });
  student = new BlackboardStudentClient({ baseUrl: running.url });
  await student.login('student.demo', 'demo-pass-1234');
});
afterAll(() => running.close());

describe('calendar and files', () => {
  test('reads events and renders them as ICS', async () => {
    const events = await student.fetchCalendarEvents(new Date('2027-01-01'), new Date('2027-02-01'));
    const ics = calendarToIcs(events, new Date('2027-01-02T00:00:00Z'));
    expect(ics).toContain('DTSTART:20270110T160000Z');
    expect(ics).toContain('SUMMARY:Synthetic assignment due');
  });

  test('downloads course files only from /bbcswebdav/ on the same host', async () => {
    const file = await student.downloadFile('/bbcswebdav/pid-1-dt-content-rid-2_1/xid-2_1');
    expect(new TextDecoder().decode(file.bytes)).toBe('Synthetic course file');
    await expect(student.downloadFile('https://example.invalid/bbcswebdav/x')).rejects.toThrow('Refusing');
    await expect(student.downloadFile('/webapps/login/?action=logout')).rejects.toThrow('Refusing');
    await expect(student.downloadFile('/bbcswebdav/x', { maxBytes: 4 })).rejects.toThrow('exceeds');
  });
});
