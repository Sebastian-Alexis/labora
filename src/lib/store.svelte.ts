import { flushSync } from 'svelte';
import { blank, canonical, merge } from './merge';
import { recover } from './recover';
import { dayKey, emptyData, NewerFormat, parseData, witness } from './sprint';
import type { Data } from './types';

/** Anything in progress is tied to the moment it was running; a backup carries finished work only. */
const IDLE = { session: null, thinking: null, litSprint: null } as const;
const IN_PROGRESS = ['session', 'thinking', 'litSprint'] as const;
const SHARED = ['format', 'resetAt', 'stamps', 'settings', 'days', 'lits', 'parking', 'later', 'sprints', 'litSprints', 'thinks'] as const;

const KEY = 'labora:v1';
/** One backup per day, keyed by the day. */
const BACKUP = 'labora:backup:';
/** Saved data that could not be read, kept as it was. */
const RESCUE = 'labora:rescue:';
/** Where versions before the rescue copies put unreadable data. */
const SET_ASIDE = 'labora:v1:unreadable';
const BACKUPS_KEPT = 7;
const RESCUES_KEPT = 3;

const keysWith = (prefix: string) => Object.keys(localStorage).filter((k) => k.startsWith(prefix)).sort();

/** Store `value` under `key`, then drop all but the newest `kept` entries with that prefix. Storage being full is not fatal. */
function keep(prefix: string, key: string, value: string, kept: number): void {
  try {
    localStorage.setItem(key, value);
    for (const old of keysWith(prefix).slice(0, -kept)) localStorage.removeItem(old);
  } catch {
    // Out of space: the main save matters more than this copy.
  }
}

const stored = {
  main: localStorage.getItem(KEY),
  setAside: localStorage.getItem(SET_ASIDE),
  backups: keysWith(BACKUP)
    .reverse()
    .flatMap((k) => localStorage.getItem(k) ?? []),
};
const start = recover(stored);
if (start.unreadable && stored.main) keep(RESCUE, RESCUE + new Date().toISOString(), stored.main, RESCUES_KEPT);
if (start.usedSetAside) localStorage.removeItem(SET_ASIDE);

export const data: Data = $state(start.data);

/**
 * `outdated`: the saved data comes from a newer version of the app than the
 * code running in this window, so this window must not save anything.
 */
export const health = $state({ outdated: start.outdated, notices: start.notices });

/** Wall-clock time, refreshed four times a second. */
export const clock = $state({ now: Date.now() });

// Before anything reads the stopwatch, account for time the app was not open.
witness(data, clock.now);

function backUp(): void {
  const snapshot = $state.snapshot(data) as Data;
  if (health.outdated || blank(snapshot)) return;
  keep(BACKUP, BACKUP + dayKey(Date.now()), JSON.stringify({ ...snapshot, ...IDLE }), BACKUPS_KEPT);
}

function save(): void {
  if (!health.outdated) localStorage.setItem(KEY, JSON.stringify(data));
}

// The task lists and the settings each carry the time of their last change,
// which is what lets the newest copy win when two are merged.
const boardText = () => JSON.stringify([data.days, data.lits, data.parking, data.later]);
let board = boardText();
let settings = JSON.stringify(data.settings);

$effect.root(() => {
  $effect(() => {
    const boardNow = boardText();
    const settingsNow = JSON.stringify(data.settings);
    if (boardNow !== board) data.stamps.board = Date.now();
    if (settingsNow !== settings) data.stamps.settings = Date.now();
    board = boardNow;
    settings = settingsNow;
    save();
  });
});

/**
 * Fold another copy of the data into this one. Used for everything that
 * arrives from outside: another window, the sync server, an imported file.
 */
export function absorb(theirs: Data): void {
  // Let a change made a moment ago get its time stamp before it is compared.
  flushSync();
  const merged = merge($state.snapshot(data) as Data, theirs);
  const target = data as unknown as Record<string, unknown>;
  for (const key of SHARED) {
    if (canonical(merged[key]) !== canonical(data[key])) target[key] = merged[key];
  }
  // What was just adopted keeps the time stamp it came with.
  board = boardText();
  settings = JSON.stringify(data.settings);
}

export function exportJson(): string {
  return JSON.stringify({ ...$state.snapshot(data), ...IDLE }, null, 2);
}

/** Add a backup file's history to what is here, and take its task lists and settings. */
export function importJson(raw: string): void {
  const now = Date.now();
  absorb({ ...parseData(raw), ...IDLE, stamps: { board: now, settings: now } });
}

/** Erase everything, here and (through `resetAt`) in every copy this one later merges with. */
export function eraseAll(): void {
  const now = Date.now();
  Object.assign(data, emptyData(), { resetAt: now, stamps: { board: now, settings: now } });
  for (const key of [...keysWith(BACKUP), ...keysWith(RESCUE), SET_ASIDE]) localStorage.removeItem(key);
  board = boardText();
  settings = JSON.stringify(data.settings);
}

/** Saved data that could not be read, newest first, for downloading. */
export function rescued(): { name: string; text: string }[] {
  return keysWith(RESCUE)
    .reverse()
    .map((key) => ({ name: key.slice(RESCUE.length), text: localStorage.getItem(key) ?? '' }));
}

// Follow changes made in another tab or the installed app window. Their copy
// is merged, never simply adopted: a window that has lost its data, or runs
// older code, must not be able to empty this one.
let lastForeign = '';
window.addEventListener('storage', (e) => {
  if (e.key !== KEY || !e.newValue) return;
  let theirs: Data;
  try {
    theirs = parseData(e.newValue);
  } catch (err) {
    if (err instanceof NewerFormat) health.outdated = true;
    return;
  }
  absorb(theirs);
  const target = data as unknown as Record<string, unknown>;
  for (const key of IN_PROGRESS) {
    if (canonical(theirs[key]) !== canonical(data[key])) target[key] = theirs[key];
  }
  // If this window knows more than what they wrote, write it back, once per
  // distinct write of theirs so two windows can't answer each other forever.
  const mine = JSON.stringify(data);
  if (e.newValue !== lastForeign && canonical(JSON.parse(mine)) !== canonical(JSON.parse(e.newValue))) save();
  lastForeign = e.newValue;
});

backUp();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') backUp();
});
// Ask the browser not to clear this site's storage when disk space runs low.
void navigator.storage?.persist?.();

const ticker = new Worker(new URL('./ticker.ts', import.meta.url), { type: 'module' });
ticker.onmessage = () => {
  const now = Date.now();
  witness(data, now);
  clock.now = now;
};
