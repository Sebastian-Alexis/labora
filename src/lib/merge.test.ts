import { describe, expect, it } from 'vitest';
import { blank, canonical, merge, shared } from './merge';
import { recover } from './recover';
import { addLit, addMit, DEFAULT_SETTINGS, emptyData, FORMAT, NewerFormat, parseData } from './sprint';
import type { Data, Sprint } from './types';

const MIN = 60_000;
const T0 = new Date(2026, 11, 3, 9, 0).getTime();
const DAY = '2026-12-03';

function sprint(id: string, at: number, over: Partial<Sprint> = {}): Sprint {
  return { id, day: DAY, tasks: [], goal: id, steps: [], plannedMs: 50 * MIN, focusedMs: 50 * MIN, startedAt: at, endedAt: at + 50 * MIN, debrief: null, tookBreak: false, zone: 'peak', ...over };
}

/** A copy with history and tasks, its board and settings last changed at `at`. */
function copy(at: number, sprints: Sprint[], task = 'essay'): Data {
  const data = emptyData();
  addMit(data, DAY, task);
  data.sprints = sprints;
  data.stamps = { board: at, settings: at };
  return data;
}

const same = (a: Data, b: Data) => expect(canonical(shared(a))).toBe(canonical(shared(b)));

describe('merge', () => {
  it('keeps every log entry from both sides, in time order', () => {
    const a = copy(T0, [sprint('s1', T0), sprint('s3', T0 + 200 * MIN)]);
    const b = copy(T0, [sprint('s2', T0 + 100 * MIN), sprint('s1', T0)]);
    b.litSprints.push({ id: 'l1', day: DAY, startedAt: T0 + 60 * MIN, endedAt: T0 + 70 * MIN, finished: ['x'] });
    b.thinks.push({ id: 't1', day: DAY, question: 'q', notes: '', startedAt: T0 + 80 * MIN, endedAt: T0 + 90 * MIN });

    const merged = merge(a, b);
    expect(merged.sprints.map((s) => s.id)).toEqual(['s1', 's2', 's3']);
    expect(merged.litSprints).toHaveLength(1);
    expect(merged.thinks).toHaveLength(1);
  });

  it('gives the same result whichever side merges the other, and merging again changes nothing', () => {
    const a = copy(T0 + 5, [sprint('s1', T0), sprint('s2', T0 + 100 * MIN, { debrief: { accomplished: 'a', feeling: 3, improve: '' } })], 'essay');
    const b = copy(T0 + 5, [sprint('s2', T0 + 100 * MIN, { tookBreak: true }), sprint('s3', T0 + 200 * MIN)], 'lab report');
    b.settings = { ...b.settings, dailyMinutes: 90 };

    const ab = merge(a, b);
    same(ab, merge(b, a));
    same(merge(ab, b), ab);
    same(merge(ab, a), ab);
  });

  it('can never lose history to an empty copy', () => {
    const full = copy(T0, [sprint('s1', T0), sprint('s2', T0 + 100 * MIN)]);
    for (const merged of [merge(full, emptyData()), merge(emptyData(), full)]) {
      expect(merged.sprints).toHaveLength(2);
      expect(merged.days[DAY]!.mits.map((m) => m.text)).toEqual(['essay']);
    }
  });

  it('takes the task lists from whichever side changed them last, and the settings likewise', () => {
    const older = copy(T0, []);
    const newer = copy(T0 + MIN, [], 'lab report');
    addLit(newer, 'email TA');
    older.settings = { ...older.settings, dailyMinutes: 90 };
    older.stamps.settings = T0 + 2 * MIN;

    const merged = merge(older, newer);
    expect(merged.days[DAY]!.mits.map((m) => m.text)).toEqual(['lab report']);
    expect(merged.lits.map((l) => l.text)).toEqual(['email TA']);
    expect(merged.settings.dailyMinutes).toBe(90);
    expect(merged.stamps).toEqual({ board: T0 + MIN, settings: T0 + 2 * MIN });
  });

  it('lets a list that was emptied on purpose stay empty', () => {
    const before = copy(T0, []);
    const emptied = emptyData();
    emptied.stamps.board = T0 + MIN;
    expect(merge(before, emptied).days).toEqual({});
  });

  it('keeps a debrief and a break recorded on one side only', () => {
    const debrief = { accomplished: 'all of it', feeling: 4, improve: '' };
    const merged = merge(copy(T0, [sprint('s1', T0, { debrief })]), copy(T0, [sprint('s1', T0, { tookBreak: true })]));
    expect(merged.sprints).toMatchObject([{ id: 's1', debrief, tookBreak: true }]);
  });

  it('drops what was logged before an erase, on both sides, and keeps what came after', () => {
    const erased = { ...emptyData(), resetAt: T0 + 150 * MIN, stamps: { board: T0 + 150 * MIN, settings: T0 + 150 * MIN } };
    erased.sprints = [sprint('after', T0 + 200 * MIN)];
    const stale = copy(T0, [sprint('before', T0), sprint('also before', T0 + 100 * MIN)]);

    const merged = merge(stale, erased);
    expect(merged.sprints.map((s) => s.id)).toEqual(['after']);
    expect(merged.days).toEqual({});
    expect(merged.resetAt).toBe(T0 + 150 * MIN);
  });

  it("leaves this device's sprint in progress alone", () => {
    const mine = copy(T0, []);
    mine.thinking = { question: 'q', notes: '', startedAt: T0 };
    expect(merge(mine, copy(T0 + MIN, [])).thinking).toEqual(mine.thinking);
  });
});

describe('data format', () => {
  it('refuses data saved by a newer version instead of misreading it', () => {
    expect(() => parseData(JSON.stringify({ ...emptyData(), format: FORMAT + 1 }))).toThrow(NewerFormat);
  });

  it('ranks a save from before changes were time-stamped above nothing and below any change since', () => {
    const { stamps, format, resetAt, ...legacy } = copy(T0, [sprint('s1', T0)]);
    expect(parseData(JSON.stringify(legacy)).stamps).toEqual({ board: 1, settings: 0 });
    expect(parseData(JSON.stringify({ ...legacy, settings: { ...DEFAULT_SETTINGS, dailyMinutes: 90 } })).stamps.settings).toBe(1);

    const { stamps: _, ...wiped } = emptyData();
    expect(parseData(JSON.stringify(wiped)).stamps).toEqual({ board: 0, settings: 0 });
  });
});

describe('starting up', () => {
  const full = copy(T0, [sprint('s1', T0), sprint('s2', T0 + 100 * MIN)]);
  const text = (d: object) => JSON.stringify(d);

  it('starts from the saved data when it reads fine', () => {
    const result = recover({ main: text(full), setAside: null, backups: [] });
    same(result.data, full);
    expect(result).toMatchObject({ outdated: false, unreadable: false, notices: [] });
  });

  it('restores the newest readable backup when the saved data has come back empty', () => {
    const older = copy(T0 - 1000, [sprint('s1', T0)]);
    const result = recover({ main: text(emptyData()), setAside: null, backups: ['{broken', text(full), text(older)] });
    same(result.data, full);
    expect(result.notices).toHaveLength(1);
  });

  it('restores a backup and flags the saved data for safekeeping when it cannot be read', () => {
    const result = recover({ main: '{"version":1,"days":', setAside: null, backups: [text(full)] });
    expect(result.data.sprints).toHaveLength(2);
    expect(result.unreadable).toBe(true);
  });

  it('touches nothing when the saved data is from a newer version', () => {
    const result = recover({ main: text({ ...full, format: FORMAT + 1 }), setAside: null, backups: [text(full)] });
    expect(result.outdated).toBe(true);
    expect(blank(result.data)).toBe(true);
  });

  it('folds in a copy an older version set aside, taking its task lists only when there are none', () => {
    const { stamps, format, resetAt, ...aside } = copy(T0, [sprint('old1', T0 - 500 * MIN), sprint('old2', T0 - 400 * MIN)], 'old task');

    const intoEmpty = recover({ main: text(emptyData()), setAside: text(aside), backups: [] });
    expect(intoEmpty.data.sprints.map((s) => s.id)).toEqual(['old1', 'old2']);
    expect(intoEmpty.data.days[DAY]!.mits.map((m) => m.text)).toEqual(['old task']);
    expect(intoEmpty).toMatchObject({ usedSetAside: true });
    expect(intoEmpty.notices[0]).toContain('Recovered 2 sprints');

    const intoFull = recover({ main: text(full), setAside: text(aside), backups: [] });
    expect(intoFull.data.sprints.map((s) => s.id)).toEqual(['old1', 'old2', 's1', 's2']);
    expect(intoFull.data.days[DAY]!.mits.map((m) => m.text)).toEqual(['essay']);
  });

  it('leaves an unreadable set-aside copy where it is', () => {
    expect(recover({ main: text(full), setAside: 'not json', backups: [] }).usedSetAside).toBe(false);
  });

  it('does not bring back what was erased on purpose', () => {
    const erased = { ...emptyData(), resetAt: T0 + 300 * MIN, stamps: { board: T0 + 300 * MIN, settings: T0 + 300 * MIN } };
    const result = recover({ main: text(erased), setAside: null, backups: [text(full)] });
    expect(blank(result.data)).toBe(true);
    expect(result.notices).toEqual([]);
  });
});
