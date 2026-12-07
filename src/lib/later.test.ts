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
    park(data, TODAY, 'Look into study abroad');
    parkedToLater(data, TODAY, data.days[TODAY]!.parking[0]!.id, NOON);
    expect(data.days[TODAY]!.parking).toEqual([]);
    expect(data.later).toMatchObject([{ text: 'Look into study abroad', addedAt: NOON }]);
  });

  it("frees the slot when one of today's MITs is put off", () => {
    const data = emptyData();
    for (const t of ['a', 'b', 'c']) addMit(data, TODAY, t);
    mitToLater(data, TODAY, data.days[TODAY]!.mits[1]!.id, NOON);
    expect(data.days[TODAY]!.mits.map((m) => m.text)).toEqual(['a', 'c']);
    expect(data.later.map((l) => l.text)).toEqual(['b']);
    expect(addMit(data, TODAY, 'd')).toBe(true);
  });
});

describe('carry-over after tasks have moved on', () => {
  it("is not offered again once today's carried-over MITs are all put off to Later", () => {
    const data = emptyData();
    addMit(data, '2026-12-02', 'essay outline');
    addMit(data, '2026-12-02', 'lab report');
    carryOver(data, TODAY);
    for (const mit of [...data.days[TODAY]!.mits]) mitToLater(data, TODAY, mit.id, NOON);

    expect(data.days[TODAY]!.mits).toEqual([]);
    expect(leftovers(data, TODAY)).toBeNull();
    carryOver(data, TODAY);
    expect(data.days[TODAY]!.mits).toEqual([]);
    expect(data.later.map((l) => l.text)).toEqual(['essay outline', 'lab report']);
  });

  it('skips a task already waiting in Later, for days saved before carry-overs were marked', () => {
    const data = emptyData();
    addMit(data, '2026-12-02', 'Essay outline');
    addMit(data, '2026-12-02', 'lab report');
    addLater(data, 'essay outline ', NOON);

    expect(leftovers(data, TODAY)?.mits.map((m) => m.text)).toEqual(['lab report']);
    carryOver(data, TODAY);
    expect(data.days[TODAY]!.mits.map((m) => m.text)).toEqual(['lab report']);
  });

  it('is not offered again after the carried-over MITs are deleted from today', () => {
    const data = emptyData();
    addMit(data, '2026-12-02', 'essay outline');
    carryOver(data, TODAY);
    data.days[TODAY]!.mits.length = 0;
    expect(leftovers(data, TODAY)).toBeNull();
  });
});

describe('leftovers moved to Later', () => {
  it('moves only the unfinished MITs and stops offering them for carry-over', () => {
    const data = emptyData();
    addMit(data, '2026-12-02', 'finished');
    addMit(data, '2026-12-02', 'unfinished');
    data.days['2026-12-02']!.mits[0]!.done = true;

    leftoversToLater(data, TODAY, NOON);
    expect(data.later.map((l) => l.text)).toEqual(['unfinished']);
    expect(leftovers(data, TODAY)).toBeNull();
    carryOver(data, TODAY);
    expect(data.days[TODAY]).toBeUndefined();
  });

  it("does not fall back to an older day's list once the last one is dealt with", () => {
    const data = emptyData();
    addMit(data, '2026-12-01', 'essay outline');
    addMit(data, '2026-12-02', 'essay outline');

    leftoversToLater(data, TODAY, NOON);
    expect(data.later).toHaveLength(1);
    expect(leftovers(data, TODAY)).toBeNull();
  });

  it('remembers the move across a reload', () => {
    const data = emptyData();
    addMit(data, '2026-12-02', 'unfinished');
    leftoversToLater(data, TODAY, NOON);
    const reloaded = parseData(JSON.stringify(data));
    expect(leftovers(reloaded, TODAY)).toBeNull();
    expect(reloaded.later).toEqual(data.later);
  });
});

describe('Later list in saved data', () => {
  it('is empty for a save from before it existed', () => {
    const { later, ...older } = emptyData();
    expect(parseData(JSON.stringify(older)).later).toEqual([]);
  });

  it('rejects a malformed list', () => {
    const base = { version: 1, days: {}, sprints: [] };
    expect(() => parseData(JSON.stringify({ ...base, later: [{ id: 'a', text: 'no date' }] }))).toThrow(
      'not a Labora export',
    );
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
