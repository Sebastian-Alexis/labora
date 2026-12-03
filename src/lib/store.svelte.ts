import { emptyData, parseData } from './sprint';
import type { Data } from './types';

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

export function replaceData(next: Data): void {
  Object.assign(data, next);
}

// A backup carries finished work only: an in-progress sprint or think-time
// session is tied to the moment it was running.
export function exportJson(): string {
  return JSON.stringify({ ...$state.snapshot(data), session: null, thinking: null }, null, 2);
}

export function importJson(raw: string): void {
  replaceData({ ...parseData(raw), session: null, thinking: null });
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
  clock.now = Date.now();
};
