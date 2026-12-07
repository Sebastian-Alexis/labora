import { keyToDate } from './sprint';

/** m:ss, rounding up so the display reaches 0:00 exactly when time is up. */
export function countdown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Elapsed or total track time as m:ss, rounding down like every music player. */
export function trackTime(seconds: number): string {
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export const minutes = (ms: number) => Math.round(ms / 60_000);

export function hours(ms: number): string {
  const h = ms / 3_600_000;
  return h >= 10 ? String(Math.round(h)) : h.toFixed(1).replace(/\.0$/, '');
}

export const timeOfDay = (ts: number) =>
  new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** An hour of the day as a clock label: 9 → "9 AM", 13 → "1 PM", 24 → "12 AM". */
export const hourLabel = (hour: number) =>
  new Date(2000, 0, 1, hour).toLocaleTimeString([], { hour: 'numeric' });

export const hourSpan = (span: readonly [number, number]) => `${hourLabel(span[0])}–${hourLabel(span[1])}`;

export const weekday = (key: string) =>
  keyToDate(key).toLocaleDateString([], { weekday: 'long' });

export const weekdayInitial = (key: string) =>
  keyToDate(key).toLocaleDateString([], { weekday: 'narrow' });

export const monthDay = (key: string) =>
  keyToDate(key).toLocaleDateString([], { month: 'long', day: 'numeric' });

export const shortDate = (key: string) =>
  keyToDate(key).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });

export const FEELINGS = ['Drained', 'Low', 'Okay', 'Good', 'Great'] as const;

/** How long something has been waiting, from a count of days: "today", "3 days", "2 weeks", "4 months". */
export function age(days: number): string {
  if (days <= 0) return 'today';
  if (days < 14) return plural(days, 'day');
  if (days < 60) return plural(Math.floor(days / 7), 'week');
  return plural(Math.floor(days / 30), 'month');
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A length of time in its largest whole unit: 120 → "2 hours", 90 → "90 min". */
export const span = (mins: number) => (mins % 60 === 0 ? plural(mins / 60, 'hour') : `${mins} min`);
