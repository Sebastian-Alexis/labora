import { describe, expect, it } from 'vitest';
import { windows, zoneAt } from './energy';

const at = (h: number, min = 0) => new Date(2026, 11, 3, h, min).getTime();

describe('energy windows', () => {
  it('lays peak, dip and creative back to back from the peak start', () => {
    expect(windows(9)).toEqual({ peak: [9, 13], dip: [13, 16], creative: [16, 21] });
  });

  it('places each boundary minute in the window that is starting', () => {
    expect(zoneAt(9, at(8, 59))).toBe('off');
    expect(zoneAt(9, at(9, 0))).toBe('peak');
    expect(zoneAt(9, at(12, 59))).toBe('peak');
    expect(zoneAt(9, at(13, 0))).toBe('dip');
    expect(zoneAt(9, at(15, 59))).toBe('dip');
    expect(zoneAt(9, at(16, 0))).toBe('creative');
    expect(zoneAt(9, at(20, 59))).toBe('creative');
    expect(zoneAt(9, at(21, 0))).toBe('off');
  });

  it('shifts every window with the peak start', () => {
    expect(zoneAt(12, at(13, 0))).toBe('peak');
    expect(zoneAt(12, at(17, 0))).toBe('dip');
    expect(zoneAt(12, at(23, 30))).toBe('creative');
    expect(zoneAt(7, at(13, 0))).toBe('dip');
  });
});
