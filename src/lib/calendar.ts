import { keyToDate } from './sprint';
import type { Settings } from './types';

/** Scoping, clearing distractions, breathing, the debrief and the break around the focus timer. */
const OVERHEAD_MINUTES = 10;

const pad = (n: number) => String(n).padStart(2, '0');

/** Floating local time: the event stays at this clock time in whatever zone the calendar is in. */
const local = (d: Date) =>
  `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

/**
 * An iCalendar file with one daily repeating block per sprint, back to back
 * from the start of peak hours. UIDs are stable, so importing again after a
 * settings change updates the existing blocks instead of duplicating them.
 */
export function sprintBlocksIcs(settings: Settings, firstDay: string, now: number): string {
  const blockMinutes = settings.focusMinutes + OVERHEAD_MINUTES;
  const day = keyToDate(firstDay);
  const at = (minutes: number) =>
    new Date(day.getFullYear(), day.getMonth(), day.getDate(), settings.peakStart, minutes);
  const stamp = new Date(now).toISOString().replace(/[-:]|\.\d{3}/g, '');

  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Labora//Focus Sprints//EN'];
  // As many blocks as it takes to reach the daily focus goal.
  const blocks = Math.max(1, Math.round(settings.dailyMinutes / settings.focusMinutes));
  for (let i = 0; i < blocks; i++) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:sprint-${i + 1}@labora`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${local(at(i * blockMinutes))}`,
      `DTEND:${local(at((i + 1) * blockMinutes))}`,
      'RRULE:FREQ=DAILY',
      `SUMMARY:Focus sprint ${i + 1}`,
      `DESCRIPTION:${settings.focusMinutes} minutes of focus on one scoped task\\, then a debrief and a real break.`,
      'TRANSP:OPAQUE',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
