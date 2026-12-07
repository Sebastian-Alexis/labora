import { describe, expect, it } from 'vitest';
import {
  addDays,
  addLit,
  addMit,
  addStep,
  advance,
  beginSession,
  beginThinking,
  carryOver,
  dayKey,
  dayStats,
  DEFAULT_SETTINGS,
  emptyData,
  endBreak,
  endFocus,
  endThinking,
  groupEnd,
  lastLesson,
  leftovers,
  MAX_MITS,
  park,
  parkedToLit,
  parkedToMit,
  parseData,
  pauseTimer,
  remaining,
  resumeTimer,
  retreat,
  saveDebrief,
  staleParking,
  startFocus,
  startThinking,
  startTimer,
  streak,
  togglePause,
} from './sprint';
import type { Data, Sprint } from './types';

const MIN = 60_000;
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const NOON = at(2026, 12, 3);
const TODAY = '2026-12-03';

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
  advance(data, dayKey(now));
  advance(data, dayKey(now));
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
    advance(data, TODAY);
    expect(data.session!.phase).toBe('scope');
    data.session!.goal = 'Problem set 4';
    advance(data, TODAY);
    expect(data.session!.phase).toBe('cut');
  });

  it('steps back one phase at a time and discards the session from scoping', () => {
    const data = emptyData();
    beginSession(data, null);
    data.session!.goal = 'x';
    advance(data, TODAY);
    retreat(data);
    expect(data.session!.phase).toBe('scope');
    retreat(data);
    expect(data.session).toBeNull();
  });

  it('adds a goal typed without picking a task to today, linked to the sprint', () => {
    const data = emptyData();
    beginSession(data, null);
    data.session!.goal = ' Problem set 4 ';
    advance(data, TODAY);
    const mits = data.days[TODAY]!.mits;
    expect(mits).toMatchObject([{ text: 'Problem set 4', done: false }]);
    expect(data.session!.mitId).toBe(mits[0]!.id);
  });

  it('links a typed goal to the task it already names instead of duplicating it', () => {
    const data = emptyData();
    addMit(data, TODAY, 'Problem set 4');
    beginSession(data, null);
    data.session!.goal = 'problem set 4';
    advance(data, TODAY);
    expect(data.days[TODAY]!.mits).toHaveLength(1);
    expect(data.session!.mitId).toBe(data.days[TODAY]!.mits[0]!.id);
  });

  it('leaves the sprint unlinked when today already has its three tasks', () => {
    const data = emptyData();
    for (const t of ['a', 'b', 'c']) addMit(data, TODAY, t);
    beginSession(data, null);
    data.session!.goal = 'something else';
    advance(data, TODAY);
    expect(data.session).toMatchObject({ phase: 'cut', mitId: null });
    expect(data.days[TODAY]!.mits).toHaveLength(3);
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

  it('counts a sprint ended within its last 10 minutes, with only the time actually focused', () => {
    const data = focusing();
    endFocus(data, NOON + 40 * MIN);
    expect(data.sprints[0]).toMatchObject({ completed: true, focusedMs: 40 * MIN, endedAt: NOON + 40 * MIN });
    expect(dayStats(data.sprints, TODAY).sprints).toBe(1);
  });

  it('does not count a sprint ended with more than 10 minutes left', () => {
    const data = focusing();
    endFocus(data, NOON + 39 * MIN);
    expect(data.sprints[0]!.completed).toBe(false);
  });

  it('does not count a short sprint ended before its halfway point', () => {
    const data = emptyData();
    data.settings.focusMinutes = 15;
    beginSession(data, null);
    data.session!.goal = 'quick one';
    advance(data, TODAY);
    advance(data, TODAY);
    startFocus(data, NOON);
    endFocus(data, NOON + 6 * MIN);
    expect(data.sprints[0]!.completed).toBe(false);
  });

  it('adds LIT sprint time to the day\'s focus time without counting it as a sprint', () => {
    const data = focusing();
    endFocus(data, NOON + 50 * MIN);
    data.litSprints.push(
      { id: 'a', day: TODAY, startedAt: NOON + 60 * MIN, endedAt: NOON + 72 * MIN, finished: [] },
      { id: 'b', day: '2026-12-02', startedAt: 0, endedAt: 20 * MIN, finished: [] },
    );
    expect(dayStats(data.sprints, TODAY, data.litSprints)).toEqual({ sprints: 1, breaks: 0, focusedMs: 62 * MIN });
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
  const GOAL = 100 * MIN;
  const two = (day: string) => [sprint(day), sprint(day)];

  it('counts consecutive days that reached the focus goal, through today', () => {
    const sprints = [...two('2026-12-01'), ...two('2026-12-02'), ...two('2026-12-03')];
    expect(streak(sprints, [], GOAL, '2026-12-03')).toBe(3);
  });

  it('stays alive during a day whose goal is not met yet', () => {
    const sprints = [...two('2026-12-01'), ...two('2026-12-02'), sprint('2026-12-03')];
    expect(streak(sprints, [], GOAL, '2026-12-03')).toBe(2);
  });

  it('breaks on a day that fell short of the goal', () => {
    const sprints = [...two('2026-11-30'), sprint('2026-12-01'), ...two('2026-12-02')];
    expect(streak(sprints, [], GOAL, '2026-12-03')).toBe(1);
    expect(streak(sprints, [], GOAL, '2026-12-05')).toBe(0);
  });

  it('goes by minutes: sprints stopped short and LIT sprints add up to a day that counts', () => {
    const sprints = [
      sprint('2026-12-02', { completed: false, focusedMs: 30 * MIN }),
      sprint('2026-12-02', { completed: false, focusedMs: 45 * MIN }),
    ];
    const lits = [{ id: 'l', day: '2026-12-02', startedAt: 0, endedAt: 25 * MIN, finished: [] }];
    expect(streak(sprints, [], GOAL, '2026-12-03')).toBe(0);
    expect(streak(sprints, lits, GOAL, '2026-12-03')).toBe(1);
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
      JSON.stringify({ version: 1, days: {}, sprints: [], settings: { focusMinutes: 9000, dailyMinutes: 'lots' } }),
    );
    expect(parsed.settings).toEqual({ ...DEFAULT_SETTINGS, focusMinutes: 90 });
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

  it('re-judges stored sprints by the current rule for what counts, never downgrading one', () => {
    const stored = [
      sprint(TODAY, { id: 'near', completed: false, focusedMs: 41 * MIN }),
      sprint(TODAY, { id: 'far', completed: false, focusedMs: 23 * MIN }),
      sprint(TODAY, { id: 'full', completed: true, focusedMs: 50 * MIN }),
      sprint(TODAY, { id: 'odd', completed: true, focusedMs: 5 * MIN }),
    ];
    const parsed = parseData(JSON.stringify({ version: 1, days: {}, sprints: stored }));
    expect(parsed.sprints.map((s) => [s.id, s.completed])).toEqual([
      ['near', true],
      ['far', false],
      ['full', true],
      ['odd', true],
    ]);
    expect(dayStats(parsed.sprints, TODAY).sprints).toBe(3);
  });

  it('places sprints logged before energy zones existed, keeping any zone already recorded', () => {
    const stored = [
      sprint(TODAY, { id: 'old-dip', startedAt: at(2026, 12, 3, 14, 15) }),
      sprint(TODAY, { id: 'old-peak', startedAt: at(2026, 12, 3, 9, 30) }),
      sprint(TODAY, { id: 'recorded', startedAt: at(2026, 12, 3, 14, 15), zone: 'peak' }),
    ];
    const parsed = parseData(JSON.stringify({ version: 1, days: {}, sprints: stored }));
    expect(parsed.sprints.map((s) => s.zone)).toEqual(['dip', 'peak', 'peak']);

    const shifted = parseData(JSON.stringify({ version: 1, days: {}, sprints: stored, settings: { peakStart: 12 } }));
    expect(shifted.sprints[0]!.zone).toBe('peak');
  });

  it('loads a save from before LITs, think time and energy settings existed', () => {
    const legacy = {
      version: 1,
      settings: { sprintsPerDay: 3, focusMinutes: 45, breakMinutes: 5, sound: false },
      days: { [TODAY]: { mits: [{ id: 'a', text: 'kept', done: false }], parking: [] } },
      sprints: [sprint(TODAY)],
      session: null,
    };
    const parsed = parseData(JSON.stringify(legacy));
    expect(parsed).toMatchObject({ lits: [], thinks: [], thinking: null, days: legacy.days });
    expect(parsed.settings).toEqual({ ...DEFAULT_SETTINGS, focusMinutes: 45, sound: false });
    expect(parsed.sprints).toHaveLength(1);
  });

  it('rejects a file whose newer lists are malformed', () => {
    const base = { version: 1, days: {}, sprints: [] };
    expect(() => parseData(JSON.stringify({ ...base, lits: [{ text: 'no id' }] }))).toThrow('not a Labora export');
    expect(() => parseData(JSON.stringify({ ...base, thinks: 'none' }))).toThrow('not a Labora export');
  });
});

describe('group end time', () => {
  it('resolves a posted time to later today', () => {
    expect(groupEnd('12:45', NOON)).toBe(at(2026, 12, 3, 12, 45));
  });

  it('rolls past midnight for a late-night sprint', () => {
    expect(groupEnd('00:20', at(2026, 12, 3, 23, 40))).toBe(at(2026, 12, 4, 0, 20));
  });

  it('rejects times that are too close, too far, already past, or not a time', () => {
    expect(groupEnd('12:02', NOON)).toBeNull();
    expect(groupEnd('14:00', NOON)).toBeNull();
    expect(groupEnd('11:30', NOON)).toBeNull();
    expect(groupEnd('soon', NOON)).toBeNull();
  });

  it('runs the sprint exactly until the shared end and counts it as complete', () => {
    const data = emptyData();
    beginSession(data, null);
    data.session!.goal = 'group work';
    advance(data, TODAY);
    advance(data, TODAY);
    const end = groupEnd('12:40', NOON + 2 * MIN)!;
    startFocus(data, NOON + 2 * MIN, end);
    expect(remaining(data.session!.timer!, NOON + 10 * MIN)).toBe(30 * MIN);
    endFocus(data, end);
    expect(data.sprints[0]).toMatchObject({ completed: true, focusedMs: 38 * MIN, endedAt: end });
  });
});

describe('energy zone on sprints', () => {
  it('records the zone the sprint started in', () => {
    const inDip = focusing(at(2026, 12, 3, 14, 15));
    endFocus(inDip, at(2026, 12, 3, 15, 5));
    expect(inDip.sprints[0]!.zone).toBe('dip');

    const inPeak = focusing(at(2026, 12, 3, 9, 30));
    endFocus(inPeak, at(2026, 12, 3, 10, 20));
    expect(inPeak.sprints[0]!.zone).toBe('peak');
  });
});

describe('parking lot triage', () => {
  function parked(): Data {
    const data = emptyData();
    park(data, '2026-12-02', 'email TA');
    park(data, '2026-12-02', 'already handled');
    park(data, TODAY, 'look up Zeigarnik');
    data.days['2026-12-02']!.parking[1]!.done = true;
    return data;
  }

  it('surfaces only undone thoughts from earlier days as stale', () => {
    expect(staleParking(parked(), TODAY)).toMatchObject([{ day: '2026-12-02', item: { text: 'email TA' } }]);
  });

  it('moves a thought to the LITs list', () => {
    const data = parked();
    parkedToLit(data, '2026-12-02', data.days['2026-12-02']!.parking[0]!.id);
    expect(data.lits).toMatchObject([{ text: 'email TA', done: false }]);
    expect(data.days['2026-12-02']!.parking.map((p) => p.text)).toEqual(['already handled']);
  });

  it("moves a thought to another day's tasks", () => {
    const data = parked();
    const id = data.days[TODAY]!.parking[0]!.id;
    expect(parkedToMit(data, TODAY, id, '2026-12-04')).toBe(true);
    expect(data.days['2026-12-04']!.mits).toMatchObject([{ text: 'look up Zeigarnik' }]);
    expect(data.days[TODAY]!.parking).toEqual([]);
  });

  it('keeps the thought parked when the target day is already full', () => {
    const data = parked();
    for (const t of ['a', 'b', 'c']) addMit(data, '2026-12-04', t);
    const id = data.days[TODAY]!.parking[0]!.id;
    expect(parkedToMit(data, TODAY, id, '2026-12-04')).toBe(false);
    expect(data.days[TODAY]!.parking).toHaveLength(1);
    expect(data.days['2026-12-04']!.mits).toHaveLength(3);
  });

  it('ignores blank LITs', () => {
    const data = emptyData();
    expect(addLit(data, '  ')).toBe(false);
    expect(data.lits).toEqual([]);
  });
});

describe('last lesson', () => {
  const lesson = (improve: string) => ({ debrief: { accomplished: '', feeling: 0, improve } });

  it('returns the most recent non-empty answer, skipping later sprints that left it blank', () => {
    const sprints = [sprint(TODAY, lesson('older')), sprint(TODAY, lesson('phone in the other room')), sprint(TODAY, lesson('')), sprint(TODAY)];
    expect(lastLesson(sprints)).toBe('phone in the other room');
  });

  it('is null before any debrief has an answer', () => {
    expect(lastLesson([sprint(TODAY)])).toBeNull();
  });
});

describe('think time', () => {
  it('will not start without a question, and discards an unstarted draft without logging', () => {
    const data = emptyData();
    beginThinking(data);
    startThinking(data, NOON);
    expect(data.thinking!.startedAt).toBeNull();
    endThinking(data, NOON + MIN);
    expect(data).toMatchObject({ thinking: null, thinks: [] });
  });

  it('logs a started session with its question, notes and span', () => {
    const data = emptyData();
    beginThinking(data);
    data.thinking!.question = ' How should I structure the essay? ';
    startThinking(data, NOON);
    data.thinking!.notes = 'Lead with the counterexample.\n';
    endThinking(data, NOON + 25 * MIN);
    expect(data.thinking).toBeNull();
    expect(data.thinks).toMatchObject([
      {
        day: TODAY,
        question: 'How should I structure the essay?',
        notes: 'Lead with the counterexample.',
        startedAt: NOON,
        endedAt: NOON + 25 * MIN,
      },
    ]);
  });

  it('cannot begin while a sprint is in progress', () => {
    const data = focusing();
    beginThinking(data);
    expect(data.thinking).toBeNull();
  });

  it('blocks a sprint from starting until the think session ends', () => {
    const data = emptyData();
    beginThinking(data);
    beginSession(data, null);
    expect(data.session).toBeNull();
    endThinking(data, NOON);
    beginSession(data, null);
    expect(data.session?.phase).toBe('scope');
  });
});
