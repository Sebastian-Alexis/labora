import type { Chronotype, Zone } from './types';

/**
 * Typical peak start per chronotype. Bi-phasic is the course's mid-morning
 * peak; the shifted presets are rough offsets from it, meant to be adjusted.
 */
export const CHRONOTYPES: readonly { id: Chronotype; label: string; peakStart: number }[] = [
  { id: 'am', label: 'AM-shifted', peakStart: 7 },
  { id: 'bi', label: 'Bi-phasic', peakStart: 9 },
  { id: 'pm', label: 'PM-shifted', peakStart: 12 },
];

// Hours each window lasts. They run back to back from the start of the peak:
// analytical peak, then the dip, then the creative stretch.
const PEAK_HOURS = 4;
const DIP_HOURS = 3;
const CREATIVE_HOURS = 5;

export type Span = readonly [start: number, end: number];

export interface Windows {
  peak: Span;
  dip: Span;
  creative: Span;
}

/** The day's windows as hours of the day, e.g. peak [9, 13]. */
export function windows(peakStart: number): Windows {
  const dip = peakStart + PEAK_HOURS;
  const creative = dip + DIP_HOURS;
  return { peak: [peakStart, dip], dip: [dip, creative], creative: [creative, creative + CREATIVE_HOURS] };
}

export function zoneAt(peakStart: number, ts: number): Zone {
  const d = new Date(ts);
  const hour = d.getHours() + d.getMinutes() / 60;
  const w = windows(peakStart);
  if (hour < w.peak[0] || hour >= w.creative[1]) return 'off';
  if (hour < w.peak[1]) return 'peak';
  return hour < w.dip[1] ? 'dip' : 'creative';
}
