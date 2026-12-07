import { describe, expect, it } from 'vitest';
import { age } from './format';
import {
  addLater,
  addMit,
  carryOver,
  daysSince,
  emptyData,
  laterToMit,
  leftovers,
  leftoversToLater,
  mitToLater,
  park,
  parkedToLater,
  parseData,
} from './sprint';

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const NOON = at(2026, 12, 3);
const TODAY = '2026-12-03';
const task = (id: string, text: string, extra: object = {}) => ({ id, text, done: false, ...extra });

describe('Later list', () => {
  it('records when an item was added and ignores blank ones', () => {
    const data = emptyData();
    expect(addLater(data, '   ', NOON)).toBe(false);
    expect(addLater(data, ' Start the term paper ', NOON)).toBe(true);
    expect(data.later).toMatchObject([{ text: 'Start the term paper', addedAt: NOON }]);
  });

  it("promotes an item into today's MITs and takes it off the list", () => {
    const data = emptyData();
    addLater(data, 'Start the term paper', NOON);
    expect(laterToMit(data, data.later[0]!.id, TODAY)).toBe(true);
    expect(data.later).toEqual([]);
    expect(data.days[TODAY]!.mits).toMatchObject([{ text: 'Start the term paper', done: false }]);
  });

  it('keeps the item when today already has its three MITs', () => {
    const data = emptyData();
    for (const t of ['a', 'b', 'c']) addMit(data, TODAY, t);
    addLater(data, 'Start the term paper', NOON);
    expect(laterToMit(data, data.later[0]!.id, TODAY)).toBe(false);
    expect(data.later).toHaveLength(1);
    expect(data.days[TODAY]!.mits).toHaveLength(3);
  });

  it('takes a parked thought off the parking lot', () => {
    const data = emptyData();
    park(data, 'Look into study abroad', NOON);
    parkedToLater(data, data.parking[0]!.id, NOON);
    expect(data.parking).toEqual([]);
    expect(data.later).toMatchObject([{ text: 'Look into study abroad', addedAt: NOON }]);
  });

  it("frees the slot when one of today's MITs is put off", () => {
    const data = emptyData();
    for (const t of ['a', 'b', 'c']) addMit(data, TODAY, t);
    mitToLater(data, data.days[TODAY]!.mits[1]!.id, NOON);
    expect(data.days[TODAY]!.mits.map((m) => m.text)).toEqual(['a', 'c']);
    expect(data.later.map((l) => l.text)).toEqual(['b']);
    expect(addMit(data, TODAY, 'd')).toBe(true);
  });
});

describe('a task lives in one place', () => {
  it('offers nothing to carry over once carried tasks are put off to Later', () => {
    const data = emptyData();
    addMit(data, '2026-12-02', 'essay outline');
    addMit(data, '2026-12-02', 'lab report');
    carryOver(data, TODAY);
    for (const mit of [...data.days[TODAY]!.mits]) mitToLater(data, mit.id, NOON);

    expect(leftovers(data, TODAY)).toEqual([]);
    carryOver(data, TODAY);
    expect(data.days[TODAY]!.mits).toEqual([]);
    expect(data.later.map((l) => l.text)).toEqual(['essay outline', 'lab report']);
  });

  it('moves leftovers to Later, off the days they were on, leaving finished ones', () => {
    const data = emptyData();
    addMit(data, '2026-12-01', 'older');
    addMit(data, '2026-12-02', 'finished');
    addMit(data, '2026-12-02', 'unfinished');
    data.days['2026-12-02']!.mits[0]!.done = true;

    leftoversToLater(data, TODAY, NOON);
    expect(data.later.map((l) => l.text)).toEqual(['older', 'unfinished']);
    expect(leftovers(data, TODAY)).toEqual([]);
    expect(data.days['2026-12-02']!.mits.map((m) => m.text)).toEqual(['finished']);
  });

  it('keeps that arrangement across a reload', () => {
    const data = emptyData();
    addMit(data, '2026-12-02', 'essay');
    addMit(data, '2026-12-02', 'lab');
    carryOver(data, TODAY);
    mitToLater(data, data.days[TODAY]!.mits[0]!.id, NOON);
    expect(parseData(JSON.stringify(data))).toEqual(data);
  });
});

describe('saves from before each task lived in one place', () => {
  const settings = {};
  const old = (days: object, extra: object = {}) => parseData(JSON.stringify({ version: 1, settings, days, sprints: [], ...extra }));

  it('merges the per-day parking lots into one list, dated by their day', () => {
    const parsed = old({
      '2026-12-01': { mits: [], parking: [task('p1', 'email TA'), task('p2', 'handled', { done: true })] },
      [TODAY]: { mits: [], parking: [task('p3', 'look up Zeigarnik')] },
    });
    expect(parsed.parking.map((p) => [p.text, p.done, daysSince(p.parkedAt, NOON)])).toEqual([
      ['email TA', false, 2],
      ['handled', true, 2],
      ['look up Zeigarnik', false, 0],
    ]);
    expect(parsed.days[TODAY]).toEqual({ mits: [] });
  });

  it('drops the copy a carry-over left behind, keeping the task where it went', () => {
    const parsed = old({
      '2026-12-01': { mits: [task('a1', 'Essay outline')], parking: [] },
      '2026-12-02': { mits: [task('a2', 'essay outline'), task('b', 'never carried')], parking: [] },
      [TODAY]: { mits: [task('a3', 'Essay outline', { done: true })], parking: [] },
    });
    expect(leftovers(parsed, TODAY).map((m) => m.text)).toEqual(['never carried']);
    expect(parsed.days[TODAY]!.mits).toHaveLength(1);
  });

  it('drops copies of tasks that have since gone to Later, and ones marked as moved on', () => {
    const parsed = old(
      {
        '2026-12-02': {
          mits: [task('a', 'lab report'), task('b', 'marked', { carried: true }), task('c', 'also marked', { movedToLater: true })],
          parking: [],
        },
        [TODAY]: { mits: [], parking: [] },
      },
      { later: [{ id: 'l', text: 'Lab report', addedAt: NOON }] },
    );
    expect(leftovers(parsed, TODAY)).toEqual([]);
    expect(parsed.later).toHaveLength(1);
  });

  it('never drops a finished task, or one that was simply done again on a later day', () => {
    const parsed = old({
      '2026-12-02': { mits: [task('a', 'review notes', { done: true })], parking: [] },
      [TODAY]: { mits: [task('b', 'review notes')], parking: [] },
    });
    expect(parsed.days['2026-12-02']!.mits).toHaveLength(1);
    expect(parsed.days[TODAY]!.mits).toHaveLength(1);
  });

  it('leaves current saves alone, even when a task and a Later item share a name', () => {
    const data = emptyData();
    addMit(data, '2026-12-02', 'essay');
    addMit(data, TODAY, 'essay');
    addLater(data, 'essay', NOON);
    expect(parseData(JSON.stringify(data))).toEqual(data);
  });

  it('has an empty Later list when the save predates it, and rejects a malformed one', () => {
    expect(old({}).later).toEqual([]);
    expect(() => old({}, { later: [{ id: 'a', text: 'no date' }] })).toThrow('not a Labora export');
    expect(() => old({}, { parking: [{ id: 'a', text: 'no date', done: false }] })).toThrow('not a Labora export');
  });
});

describe('item age', () => {
  it('counts calendar days, not 24-hour periods', () => {
    expect(daysSince(at(2026, 12, 3, 9), at(2026, 12, 3, 23))).toBe(0);
    expect(daysSince(at(2026, 12, 2, 23, 50), at(2026, 12, 3, 0, 10))).toBe(1);
    expect(daysSince(at(2026, 11, 19), at(2026, 12, 3))).toBe(14);
  });

  it('is unaffected by the hour lost or gained at a clock change', () => {
    expect(daysSince(at(2026, 3, 7), at(2026, 3, 9))).toBe(2);
    expect(daysSince(at(2026, 10, 31), at(2026, 11, 2))).toBe(2);
  });

  it('reads in days, then weeks, then months', () => {
    expect(age(0)).toBe('today');
    expect(age(1)).toBe('1 day');
    expect(age(13)).toBe('13 days');
    expect(age(14)).toBe('2 weeks');
    expect(age(59)).toBe('8 weeks');
    expect(age(60)).toBe('2 months');
    expect(age(400)).toBe('13 months');
  });
});
