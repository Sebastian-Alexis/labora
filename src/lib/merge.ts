import type { Data, Sprint } from './types';

// Two copies of the data (two windows, a browser and the sync server, a
// backup and what is on screen) are combined here, and only here. The rules
// are built so that combining can never lose history:
//
// - The logs (sprints, LIT sprints, think time) are a union. An entry that
//   exists on either side exists in the result.
// - The board (task lists) and the settings each travel as a whole, and the
//   side that changed them most recently wins.
// - Erasing is a point in time: entries from before it are dropped everywhere.
//
// The result is the same whichever side is "mine", so two copies that merge
// with each other always end up identical.

/** JSON with object keys sorted, so equal values always give equal text. */
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}

/** Everything except what is in progress on this device. */
export type Shared = Omit<Data, 'session' | 'thinking' | 'litSprint'>;

export function shared(data: Data): Shared {
  const { session, thinking, litSprint, ...rest } = data;
  return rest;
}

const board = (d: Data) => ({ days: d.days, lits: d.lits, parking: d.parking, later: d.later });

export function boardEmpty(d: Data): boolean {
  return !d.lits.length && !d.parking.length && !d.later.length && Object.values(d.days).every((day) => !day.mits.length);
}

/** No history and no tasks: a fresh start, or what is left after a wipe. */
export function blank(d: Data): boolean {
  return boardEmpty(d) && !d.sprints.length && !d.litSprints.length && !d.thinks.length;
}

/** Of two versions of the same thing, pick one in a way that doesn't depend on which is `x`. */
function either<T>(x: T, y: T): T {
  return canonical(y) > canonical(x) ? y : x;
}

/** Whether `theirs` replaces `mine`: it is newer, or equally new and picked by `either`. */
function newer(mineAt: number, theirsAt: number, mine: unknown, theirs: unknown): boolean {
  return theirsAt > mineAt || (theirsAt === mineAt && either(mine, theirs) === theirs);
}

/** A sprint only ever gains its debrief and its break, so two copies combine by keeping both. */
function joinSprints(x: Sprint, y: Sprint): Sprint {
  const debrief = x.debrief && y.debrief ? either(x.debrief, y.debrief) : (x.debrief ?? y.debrief);
  return { ...either(x, y), debrief, tookBreak: x.tookBreak || y.tookBreak };
}

function union<T extends { id: string; startedAt: number }>(a: T[], b: T[], resetAt: number, join: (x: T, y: T) => T): T[] {
  const byId = new Map<string, T>();
  for (const item of [...a, ...b]) {
    const seen = byId.get(item.id);
    byId.set(item.id, seen ? join(seen, item) : item);
  }
  return [...byId.values()]
    .filter((item) => item.startedAt >= resetAt)
    .sort((x, y) => x.startedAt - y.startedAt || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
}

/** Combine `theirs` into `mine`. What is in progress on this device stays as `mine` has it. */
export function merge(mine: Data, theirs: Data): Data {
  const resetAt = Math.max(mine.resetAt, theirs.resetAt);
  const boardFrom = newer(mine.stamps.board, theirs.stamps.board, board(mine), board(theirs)) ? theirs : mine;
  const settingsFrom = newer(mine.stamps.settings, theirs.stamps.settings, mine.settings, theirs.settings) ? theirs : mine;
  return {
    ...mine,
    format: Math.max(mine.format, theirs.format),
    resetAt,
    stamps: { board: boardFrom.stamps.board, settings: settingsFrom.stamps.settings },
    settings: settingsFrom.settings,
    ...board(boardFrom),
    sprints: union(mine.sprints, theirs.sprints, resetAt, joinSprints),
    litSprints: union(mine.litSprints, theirs.litSprints, resetAt, either),
    thinks: union(mine.thinks, theirs.thinks, resetAt, either),
  };
}
