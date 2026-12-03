import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMit,
  addStep,
  advance,
  beginSession,
  carryOver,
  dayKey,
  dayStats,
  emptyData,
  endBreak,
  endFocus,
  leftovers,
  MAX_MITS,
  parseData,
  pauseTimer,
  remaining,
  resumeTimer,
  retreat,
  saveDebrief,
  startFocus,
  startTimer,
  streak,
  togglePause,
} from './sprint';
import type { Data, Sprint } from './types';

const MIN = 60_000;
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const NOON = at(2026, 12, 3);

function sprint(day: string, over: Partial<Sprint> = {}): Sprint {
  return {
    id: `${day}-${Math.random()}`,
    day,
    mitId: null,
    goal: 'x',
    steps: [],
    plannedMs: 50 * MIN,
    focusedMs: 50 * MIN,
    startedAt: 0,
    endedAt: 0,
    completed: true,
    debrief: null,
    tookBreak: false,
    ...over,
  };
}

/** A session that has been scoped and started focusing at `now`. */
function focusing(now = NOON): Data {
  const data = emptyData();
  addMit(data, dayKey(now), 'Ch. 5 definitions');
  beginSession(data, data.days[dayKey(now)]!.mits[0]!);
  advance(data);
  advance(data);
  startFocus(data, now);
  return data;
}

describe('dates', () => {
  it('keys a timestamp by its local calendar day, not UTC', () => {
    expect(dayKey(at(2026, 12, 3, 0, 5))).toBe('2026-12-03');
    expect(dayKey(at(2026, 12, 3, 23, 55))).toBe('2026-12-03');
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('timer', () => {
  it('counts down against the wall clock and never goes below zero', () => {
    const t = startTimer(50 * MIN, NOON);
    expect(remaining(t, NOON + 20 * MIN)).toBe(30 * MIN);
    expect(remaining(t, NOON + 3 * 60 * MIN)).toBe(0);
  });

  it('holds its remaining time while paused and picks up from there on resume', () => {
    const paused = pauseTimer(startTimer(50 * MIN, NOON), NOON + 10 * MIN);
    expect(remaining(paused, NOON + 45 * MIN)).toBe(40 * MIN);
    const resumed = resumeTimer(paused, NOON + 45 * MIN);
    expect(remaining(resumed, NOON + 50 * MIN)).toBe(35 * MIN);
    expect(resumed.endsAt).toBe(NOON + 85 * MIN);
  });
});

describe('most important tasks', () => {
  it(`caps a day at ${MAX_MITS} and ignores blank entries`, () => {
    const data = emptyData();
    expect(addMit(data, '2026-12-03', '   ')).toBe(false);
    for (const t of ['a', 'b', 'c']) expect(addMit(data, '2026-12-03', t)).toBe(true);
    expect(addMit(data, '2026-12-03', 'd')).toBe(false);
    expect(data.days['2026-12-03']!.mits.map((m) => m.text)).toEqual(['a', 'b', 'c']);
  });

  it('carries over only the unfinished tasks from the most recent earlier day', () => {
    const data = emptyData();
    addMit(data, '2026-11-30', 'stale');
    addMit(data, '2026-12-02', 'finished');
    addMit(data, '2026-12-02', 'unfinished');
    data.days['2026-12-02']!.mits[0]!.done = true;

    expect(leftovers(data, '2026-12-03')?.day).toBe('2026-12-02');
    carryOver(data, '2026-12-03');
    expect(data.days['2026-12-03']!.mits).toMatchObject([{ text: 'unfinished', done: false }]);
    expect(data.days['2026-12-02']!.mits).toHaveLength(2);
  });

  it('offers nothing to carry over when the last day was fully finished', () => {
    const data = emptyData();
    addMit(data, '2026-12-01', 'old unfinished');
    addMit(data, '2026-12-02', 'finished');
    data.days['2026-12-02']!.mits[0]!.done = true;
    expect(leftovers(data, '2026-12-03')).toBeNull();
  });
});

describe('session flow', () => {
  it('will not leave scoping without a goal', () => {
    const data = emptyData();
    beginSession(data, null);
    advance(data);
    expect(data.session!.phase).toBe('scope');
    data.session!.goal = 'Problem set 4';
    advance(data);
    expect(data.session!.phase).toBe('cut');
  });

  it('steps back one phase at a time and discards the session from scoping', () => {
    const data = emptyData();
    beginSession(data, null);
    data.session!.goal = 'x';
    advance(data);
    retreat(data);
    expect(data.session!.phase).toBe('scope');
    retreat(data);
    expect(data.session).toBeNull();
  });

  it('drops non-positive and non-numeric step estimates to "not estimated"', () => {
    const data = emptyData();
    beginSession(data, null);
    addStep(data.session!, 'outline', NaN);
    addStep(data.session!, 'draft', -5);
    addStep(data.session!, 'check', 12);
    expect(data.session!.steps.map((s) => s.minutes)).toEqual([0, 0, 12]);
  });

  it('logs a full sprint when the timer runs out, dated to when it actually ended', () => {
    const data = focusing();
    data.session!.steps.push({ id: 's', text: 'recall', minutes: 10, done: true });
    // The app was closed and reopened two hours later.
    endFocus(data, NOON + 120 * MIN);

    expect(data.session!.phase).toBe('debrief');
    expect(data.sprints).toMatchObject([
      {
        day: '2026-12-03',
        goal: 'Ch. 5 definitions',
        completed: true,
        focusedMs: 50 * MIN,
        endedAt: NOON + 50 * MIN,
        steps: [{ text: 'recall', done: true }],
      },
    ]);
  });

  it('records an early end as partial focus that does not count as a completed sprint', () => {
    const data = focusing();
    endFocus(data, NOON + 23 * MIN);
    expect(data.sprints[0]).toMatchObject({ completed: false, focusedMs: 23 * MIN, endedAt: NOON + 23 * MIN });
    expect(dayStats(data.sprints, '2026-12-03')).toEqual({ sprints: 0, breaks: 0, focusedMs: 23 * MIN });
  });

  it('does not count paused time as focus', () => {
    const data = focusing();
    togglePause(data, NOON + 10 * MIN);
    togglePause(data, NOON + 40 * MIN);
    endFocus(data, NOON + 45 * MIN);
    expect(data.sprints[0]!.focusedMs).toBe(15 * MIN);
  });

  it('attributes a sprint that crosses midnight to the day it started', () => {
    const start = at(2026, 12, 3, 23, 30);
    const data = focusing(start);
    endFocus(data, start + 50 * MIN);
    expect(data.sprints[0]!.day).toBe('2026-12-03');
  });

  it('saves the debrief, ticks the linked task only when asked, and starts the break timer', () => {
    const data = focusing();
    endFocus(data, NOON + 50 * MIN);
    saveDebrief(data, { accomplished: ' all defs ', feeling: 4, improve: '' }, true, NOON + 52 * MIN);

    expect(data.sprints[0]!.debrief).toEqual({ accomplished: 'all defs', feeling: 4, improve: '' });
    expect(data.days['2026-12-03']!.mits[0]!.done).toBe(true);
    expect(data.session!.phase).toBe('break');
    expect(remaining(data.session!.timer!, NOON + 54 * MIN)).toBe(3 * MIN);
  });

  it('counts a break only when it was taken, and closes the session either way', () => {
    for (const took of [true, false]) {
      const data = focusing();
      endFocus(data, NOON + 50 * MIN);
      saveDebrief(data, { accomplished: '', feeling: 0, improve: '' }, false, NOON + 52 * MIN);
      endBreak(data, took);
      expect(data.session).toBeNull();
      expect(dayStats(data.sprints, '2026-12-03').breaks).toBe(took ? 1 : 0);
      expect(data.days['2026-12-03']!.mits[0]!.done).toBe(false);
    }
  });
});

describe('streak', () => {
  const two = (day: string) => [sprint(day), sprint(day)];

  it('counts consecutive days that met the goal, through today', () => {
    const sprints = [...two('2026-12-01'), ...two('2026-12-02'), ...two('2026-12-03')];
    expect(streak(sprints, 2, '2026-12-03')).toBe(3);
  });

  it('stays alive during a day whose goal is not met yet', () => {
    const sprints = [...two('2026-12-01'), ...two('2026-12-02'), sprint('2026-12-03')];
    expect(streak(sprints, 2, '2026-12-03')).toBe(2);
  });

  it('breaks on a missed day and ignores sprints that were ended early', () => {
    const sprints = [
      ...two('2026-11-30'),
      sprint('2026-12-01'),
      sprint('2026-12-01', { completed: false }),
      ...two('2026-12-02'),
    ];
    expect(streak(sprints, 2, '2026-12-03')).toBe(1);
    expect(streak(sprints, 2, '2026-12-05')).toBe(0);
  });
});

describe('parseData', () => {
  it('round-trips a full data set, including an in-flight session', () => {
    const data = focusing();
    expect(parseData(JSON.stringify(data))).toEqual(data);
  });

  it('rejects JSON that is not Labora data', () => {
    expect(() => parseData('not json')).toThrow('not valid JSON');
    expect(() => parseData('{"version":2,"days":{},"sprints":[]}')).toThrow('not a Labora export');
    expect(() => parseData('{"version":1,"days":{},"sprints":[{"id":"x"}]}')).toThrow('not a Labora export');
    expect(() => parseData('{"version":1,"days":{"2026-12-03":{"mits":[{}],"parking":[]}},"sprints":[]}')).toThrow(
      'not a Labora export',
    );
  });

  it('repairs missing or out-of-range settings instead of rejecting the file', () => {
    const parsed = parseData(
      JSON.stringify({ version: 1, days: {}, sprints: [], settings: { focusMinutes: 9000, sprintsPerDay: 'many' } }),
    );
    expect(parsed.settings).toEqual({ sprintsPerDay: 2, focusMinutes: 90, breakMinutes: 5, sound: true });
    expect(parsed.session).toBeNull();
  });

  it('drops a session whose phase is missing what its screen needs, keeping the rest', () => {
    const base = focusing();
    const withSession = (patch: object) => JSON.stringify({ ...base, session: { ...base.session, ...patch } });

    expect(parseData(withSession({ timer: null })).session).toBeNull();
    expect(parseData(withSession({ plannedMs: 'fifty' })).session).toBeNull();
    expect(parseData(withSession({ phase: 'break', timer: { endsAt: 'soon' } })).session).toBeNull();
    expect(parseData(withSession({ phase: 'debrief', timer: null, sprintId: 'gone' })).session).toBeNull();
    expect(parseData(withSession({ phase: 'nap' })).session).toBeNull();
    expect(parseData(withSession({ timer: null })).days).toEqual(base.days);
  });

  it('restores a debrief or break session that still points at its logged sprint', () => {
    const data = focusing();
    endFocus(data, NOON + 50 * MIN);
    expect(parseData(JSON.stringify(data)).session?.phase).toBe('debrief');
    saveDebrief(data, { accomplished: '', feeling: 0, improve: '' }, false, NOON + 52 * MIN);
    expect(parseData(JSON.stringify(data)).session?.phase).toBe('break');
  });
});
