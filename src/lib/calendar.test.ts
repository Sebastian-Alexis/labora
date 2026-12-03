import { describe, expect, it } from 'vitest';
import { sprintBlocksIcs } from './calendar';
import { DEFAULT_SETTINGS } from './sprint';

const STAMP = Date.UTC(2026, 11, 3, 18, 45, 0);
const field = (ics: string, name: string) =>
  ics
    .split('\r\n')
    .filter((line) => line.startsWith(`${name}:`))
    .map((line) => line.slice(name.length + 1));

describe('sprintBlocksIcs', () => {
  it('books one daily hour per sprint, back to back from the start of peak hours', () => {
    const ics = sprintBlocksIcs(DEFAULT_SETTINGS, '2026-12-03', STAMP);
    expect(field(ics, 'DTSTART')).toEqual(['20261203T090000', '20261203T100000']);
    expect(field(ics, 'DTEND')).toEqual(['20261203T100000', '20261203T110000']);
    expect(field(ics, 'RRULE')).toEqual(['FREQ=DAILY', 'FREQ=DAILY']);
    expect(field(ics, 'SUMMARY')).toEqual(['Focus sprint 1', 'Focus sprint 2']);
    expect(field(ics, 'DTSTAMP')).toEqual(['20261203T184500Z', '20261203T184500Z']);
  });

  it('sizes blocks from the focus length and follows the peak start', () => {
    const ics = sprintBlocksIcs({ ...DEFAULT_SETTINGS, focusMinutes: 25, peakStart: 7, sprintsPerDay: 3 }, '2026-12-03', STAMP);
    expect(field(ics, 'DTSTART')).toEqual(['20261203T070000', '20261203T073500', '20261203T081000']);
    expect(field(ics, 'DTEND').at(-1)).toBe('20261203T084500');
  });

  it('keeps event ids stable so a re-import updates blocks instead of duplicating them', () => {
    const a = sprintBlocksIcs(DEFAULT_SETTINGS, '2026-12-03', STAMP);
    const b = sprintBlocksIcs({ ...DEFAULT_SETTINGS, peakStart: 10 }, '2026-12-10', STAMP + 1000);
    expect(field(a, 'UID')).toEqual(field(b, 'UID'));
  });

  it('is a well-formed calendar with CRLF line endings', () => {
    const ics = sprintBlocksIcs(DEFAULT_SETTINGS, '2026-12-03', STAMP);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n');
  });
});
