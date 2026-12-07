import { emptyData, parseData, witness } from './sprint';
import type { Data } from './types';

/** Anything in progress is tied to the moment it was running; a backup carries finished work only. */
const IDLE = { session: null, thinking: null, litSprint: null } as const;

const KEY = 'labora:v1';

function load(): Data {
  const raw = localStorage.getItem(KEY);
  if (!raw) return emptyData();
  try {
    return parseData(raw);
  } catch {
    // Keep the unreadable copy: the next save would otherwise overwrite it.
    localStorage.setItem(`${KEY}:unreadable`, raw);
    return emptyData();
  }
}

export const data: Data = $state(load());

/** Wall-clock time, refreshed four times a second. */
export const clock = $state({ now: Date.now() });

// Before anything reads the stopwatch, account for time the app was not open.
witness(data, clock.now);

export function replaceData(next: Data): void {
  Object.assign(data, next);
}

export function exportJson(): string {
  return JSON.stringify({ ...$state.snapshot(data), ...IDLE }, null, 2);
}

export function importJson(raw: string): void {
  replaceData({ ...parseData(raw), ...IDLE });
}

$effect.root(() => {
  $effect(() => {
    localStorage.setItem(KEY, JSON.stringify(data));
  });
});

// Follow changes made in another tab or the installed app window.
window.addEventListener('storage', (e) => {
  if (e.key !== KEY || !e.newValue) return;
  try {
    replaceData(parseData(e.newValue));
  } catch {
    // Ignore a foreign write we can't read.
  }
});

const ticker = new Worker(new URL('./ticker.ts', import.meta.url), { type: 'module' });
ticker.onmessage = () => {
  const now = Date.now();
  witness(data, now);
  clock.now = now;
};
