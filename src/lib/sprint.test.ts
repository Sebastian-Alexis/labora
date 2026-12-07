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
  dayLog,
  dayStats,
  DEFAULT_SETTINGS,
  elapsed,
  emptyData,
  endBreak,
  endFocus,
  endThinking,
  groupEnd,
  lastLesson,
  leftovers,
  MAX_MITS,
  MAX_SPRINT_MS,
  park,
  parkedToLit,
  parkedToMit,
  parseData,
  pauseTimer,
  remaining,
  resumeTimer,
  retreat,
  saveDebrief,
  sessionTasks,
  startFocus,
  startThinking,
  startTimer,
  toggleTask,
  resolveAway,
  witness,
  AWAY_MS,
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
    tasks: [],
    goal: 'x',
    steps: [],
    plannedMs: 50 * MIN,
    focusedMs: 50 * MIN,
    startedAt: 0,
    endedAt: 0,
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

  it('moves unfinished tasks from every earlier day into today, leaving finished ones behind', () => {
    const data = emptyData();
    addMit(data, '2026-11-30', 'older');
    addMit(data, '2026-12-02', 'finished');
    addMit(data, '2026-12-02', 'unfinished');
    data.days['2026-12-02']!.mits[0]!.done = true;
    const ids = leftovers(data, '2026-12-03').map((m) => m.id);

    carryOver(data, '2026-12-03');
    expect(data.days['2026-12-03']!.mits.map((m) => m.text)).toEqual(['older', 'unfinished']);
    expect(data.days['2026-12-03']!.mits.map((m) => m.id)).toEqual(ids);
    expect(data.days['2026-12-02']!.mits.map((m) => m.text)).toEqual(['finished']);
    expect(data.days['2026-11-30']!.mits).toEqual([]);
    expect(leftovers(data, '2026-12-03')).toEqual([]);
  });

  it('carries over only as many as today has room for and keeps offering the rest', () => {
    const data = emptyData();
    for (const t of ['a', 'b', 'c']) addMit(data, '2026-12-02', t);
    addMit(data, '2026-12-03', 'new today');
    addMit(data, '2026-12-03', 'another');

    carryOver(data, '2026-12-03');
    expect(data.days['2026-12-03']!.mits.map((m) => m.text)).toEqual(['new today', 'another', 'a']);
    expect(leftovers(data, '2026-12-03').map((m) => m.text)).toEqual(['b', 'c']);
  });

  it('never lists a carried task twice, however often carry-over runs', () => {
    const data = emptyData();
    addMit(data, '2026-12-02', 'essay');
    carryOver(data, '2026-12-03');
    carryOver(data, '2026-12-03');
    carryOver(data, '2026-12-04');
    const everywhere = Object.values(data.days).flatMap((d) => d.mits.map((m) => m.text));
    expect(everywhere).toEqual(['essay']);
    expect(data.days['2026-12-04']!.mits).toHaveLength(1);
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
    expect(data.session!.taskIds).toEqual([mits[0]!.id]);
  });

  it('links a typed goal to the task it already names instead of duplicating it', () => {
    const data = emptyData();
    addMit(data, TODAY, 'Problem set 4');
    beginSession(data, null);
    data.session!.goal = 'problem set 4';
    advance(data, TODAY);
    expect(data.days[TODAY]!.mits).toHaveLength(1);
    expect(data.session!.taskIds).toEqual([data.days[TODAY]!.mits[0]!.id]);
  });

  it('leaves the sprint unlinked when today already has its three tasks', () => {
    const data = emptyData();
    for (const t of ['a', 'b', 'c']) addMit(data, TODAY, t);
    beginSession(data, null);
    data.session!.goal = 'something else';
    advance(data, TODAY);
    expect(data.session).toMatchObject({ phase: 'cut', taskIds: [] });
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

  it('keeps running past its target and logs whatever was on the clock when finished', () => {
    const data = focusing();
    data.session!.steps.push({ id: 's', text: 'recall', minutes: 10, done: true });
    expect(data.session!.targetMs).toBe(50 * MIN);
    expect(elapsed(data.session!, NOON + 72 * MIN)).toBe(72 * MIN);
    endFocus(data, NOON + 72 * MIN);

    expect(data.session!.phase).toBe('debrief');
    expect(data.sprints).toMatchObject([
      {
        day: '2026-12-03',
        goal: 'Ch. 5 definitions',
        tasks: ['Ch. 5 definitions'],
        plannedMs: 50 * MIN,
        focusedMs: 72 * MIN,
        endedAt: NOON + 72 * MIN,
        steps: [{ text: 'recall', done: true }],
      },
    ]);
  });

  it('stops a sprint left running at the cap, dated to when the cap was reached', () => {
    const data = focusing();
    // The app was closed and reopened the next morning.
    endFocus(data, NOON + 20 * 60 * MIN);
    expect(data.sprints[0]).toMatchObject({ focusedMs: MAX_SPRINT_MS, endedAt: NOON + MAX_SPRINT_MS });
  });

  it('covers several MITs and LITs at once, with a goal that follows the selection until it is rewritten', () => {
    const data = emptyData();
    addMit(data, TODAY, 'Essay outline');
    addMit(data, TODAY, 'Lab report');
    addLit(data, 'Email TA');
    const [essay, lab] = data.days[TODAY]!.mits;
    const email = data.lits[0]!;
    beginSession(data, essay!);
    const s = data.session!;

    toggleTask(data, s, email.id);
    toggleTask(data, s, lab!.id);
    expect(s.goal).toBe('Essay outline + Email TA + Lab report');
    toggleTask(data, s, essay!.id);
    expect(s.goal).toBe('Email TA + Lab report');

    s.goal = 'Clear the small stuff';
    toggleTask(data, s, essay!.id);
    expect(s.goal).toBe('Clear the small stuff');
    expect(sessionTasks(data, s).map((t) => t.text)).toEqual(['Email TA', 'Lab report', 'Essay outline']);

    advance(data, TODAY);
    expect(data.days[TODAY]!.mits).toHaveLength(2);
  });

  it('ticks off only the tasks named in the debrief, MIT or LIT', () => {
    const data = focusing();
    addLit(data, 'Email TA');
    addLit(data, 'Renew book');
    const s = data.session!;
    s.taskIds.push(data.lits[0]!.id, data.lits[1]!.id);
    endFocus(data, NOON + 30 * MIN);
    saveDebrief(data, { accomplished: '', feeling: 0, improve: '' }, [data.lits[0]!.id, 'not-in-this-sprint'], NOON + 31 * MIN);
    expect(data.lits.map((l) => l.done)).toEqual([true, false]);
    expect(data.days[TODAY]!.mits[0]!.done).toBe(false);
    expect(data.sprints[0]!.tasks).toEqual(['Ch. 5 definitions', 'Email TA', 'Renew book']);
  });

  it('restores a session saved when a sprint had one task and a fixed length', () => {
    const { taskIds, targetMs, ...old } = focusing().session!;
    const stored = { ...focusing(), session: { ...old, mitId: 'm1', plannedMs: 50 * MIN } };
    const session = parseData(JSON.stringify(stored)).session!;
    expect(session).toMatchObject({ taskIds: ['m1'], targetMs: 50 * MIN, plannedMs: 50 * MIN });
    expect(session).not.toHaveProperty('mitId');
  });


  it('logs a sprint finished by hand with the time actually focused', () => {
    const data = focusing();
    endFocus(data, NOON + 23 * MIN);
    expect(data.sprints[0]).toMatchObject({ focusedMs: 23 * MIN, endedAt: NOON + 23 * MIN });
    expect(dayStats(data, '2026-12-03')).toEqual({ sprints: 1, breaks: 0, focusedMs: 23 * MIN });
  });

  it('adds LIT sprint time to the day\'s focus time without counting it as a sprint', () => {
    const data = focusing();
    endFocus(data, NOON + 50 * MIN);
    data.litSprints.push(
      { id: 'a', day: TODAY, startedAt: NOON + 60 * MIN, endedAt: NOON + 72 * MIN, finished: [] },
      { id: 'b', day: '2026-12-02', startedAt: 0, endedAt: 20 * MIN, finished: [] },
    );
    expect(dayStats(data, TODAY)).toEqual({ sprints: 1, breaks: 0, focusedMs: 62 * MIN });
  });

  it('lists a day in the order things happened, whatever kind they were', () => {
    const data = emptyData();
    data.sprints.push(sprint(TODAY, { id: 's1', startedAt: NOON }), sprint(TODAY, { id: 's2', startedAt: NOON + 180 * MIN }));
    data.litSprints.push({ id: 'l', day: TODAY, startedAt: NOON + 60 * MIN, endedAt: NOON + 70 * MIN, finished: [] });
    data.thinks.push({ id: 't', day: TODAY, question: 'q', notes: '', startedAt: NOON + 90 * MIN, endedAt: NOON + 100 * MIN });
    data.sprints.push(sprint('2026-12-02', { id: 'other day' }));
    expect(dayLog(data, TODAY).map((e) => e.kind)).toEqual(['sprint', 'lits', 'think', 'sprint']);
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
    saveDebrief(data, { accomplished: ' all defs ', feeling: 4, improve: '' }, data.session!.taskIds, NOON + 52 * MIN);

    expect(data.sprints[0]!.debrief).toEqual({ accomplished: 'all defs', feeling: 4, improve: '' });
    expect(data.days['2026-12-03']!.mits[0]!.done).toBe(true);
    expect(data.session!.phase).toBe('break');
    expect(remaining(data.session!.timer!, NOON + 54 * MIN)).toBe(3 * MIN);
  });

  it('counts a break only when it was taken, and closes the session either way', () => {
    for (const took of [true, false]) {
      const data = focusing();
      endFocus(data, NOON + 50 * MIN);
      saveDebrief(data, { accomplished: '', feeling: 0, improve: '' }, [], NOON + 52 * MIN);
      endBreak(data, took);
      expect(data.session).toBeNull();
      expect(dayStats(data, '2026-12-03').breaks).toBe(took ? 1 : 0);
      expect(data.days['2026-12-03']!.mits[0]!.done).toBe(false);
    }
  });
});

describe('time while the app was not open', () => {
  it('does nothing while the app keeps being seen', () => {
    const data = focusing();
    for (let m = 1; m <= 30; m++) witness(data, NOON + m * MIN);
    expect(data.session!.away).toBeNull();
    expect(elapsed(data.session!, NOON + 30 * MIN)).toBe(30 * MIN);
  });

  it('flags a gap, keeps the time when told to, and takes it off when not', () => {
    for (const counted of [true, false]) {
      const data = focusing();
      for (let m = 1; m <= 10; m++) witness(data, NOON + m * MIN);
      witness(data, NOON + 52 * MIN);
      expect(data.session!.away).toEqual({ since: NOON + 10 * MIN, ms: 42 * MIN });
      expect(elapsed(data.session!, NOON + 52 * MIN)).toBe(52 * MIN);

      resolveAway(data, counted);
      expect(data.session!.away).toBeNull();
      expect(elapsed(data.session!, NOON + 60 * MIN)).toBe(counted ? 60 * MIN : 18 * MIN);
    }
  });

  it('adds up two gaps left unanswered', () => {
    const data = focusing();
    witness(data, NOON + 20 * MIN);
    witness(data, NOON + 21 * MIN);
    witness(data, NOON + 40 * MIN);
    expect(data.session!.away).toEqual({ since: NOON, ms: 39 * MIN });
  });

  it('stops the clock where it was last seen when the cap passed with the app closed', () => {
    const data = focusing();
    witness(data, NOON + 25 * MIN);
    witness(data, NOON + 20 * 60 * MIN);
    expect(data.session!.timer!.endsAt).toBeNull();
    expect(elapsed(data.session!, NOON + 20 * 60 * MIN)).toBe(25 * MIN);
    expect(data.session!.phase).toBe('focus');
  });

  it('does not treat a pause as time away', () => {
    const data = focusing();
    togglePause(data, NOON + 10 * MIN);
    witness(data, NOON + 50 * MIN);
    togglePause(data, NOON + 50 * MIN);
    witness(data, NOON + 50 * MIN + AWAY_MS - 1);
    expect(data.session!.away).toBeNull();
  });
});

describe('streak', () => {
  const two = (day: string) => [sprint(day), sprint(day)];
  // Goal of 100 minutes: two full 50-minute sprints.
  function logged(sprints: Sprint[]): Data {
    const data = emptyData();
    data.settings.dailyMinutes = 100;
    data.sprints = sprints;
    return data;
  }

  it('counts consecutive days that reached the focus goal, through today', () => {
    const data = logged([...two('2026-12-01'), ...two('2026-12-02'), ...two('2026-12-03')]);
    expect(streak(data, '2026-12-03')).toBe(3);
  });

  it('stays alive during a day whose goal is not met yet', () => {
    const data = logged([...two('2026-12-01'), ...two('2026-12-02'), sprint('2026-12-03')]);
    expect(streak(data, '2026-12-03')).toBe(2);
  });

  it('breaks on a day that fell short of the goal', () => {
    const data = logged([...two('2026-11-30'), sprint('2026-12-01'), ...two('2026-12-02')]);
    expect(streak(data, '2026-12-03')).toBe(1);
    expect(streak(data, '2026-12-05')).toBe(0);
  });

  it('goes by minutes: short sprints and LIT sprints add up to a day that counts', () => {
    const data = logged([
      sprint('2026-12-02', { focusedMs: 30 * MIN }),
      sprint('2026-12-02', { focusedMs: 45 * MIN }),
    ]);
    expect(streak(data, '2026-12-03')).toBe(0);
    data.litSprints.push({ id: 'l', day: '2026-12-02', startedAt: 0, endedAt: 25 * MIN, finished: [] });
    expect(streak(data, '2026-12-03')).toBe(1);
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
    saveDebrief(data, { accomplished: '', feeling: 0, improve: '' }, [], NOON + 52 * MIN);
    expect(parseData(JSON.stringify(data)).session?.phase).toBe('break');
  });

  it('drops the retired completed flag that older saves carry on each sprint', () => {
    const stored = [{ ...sprint(TODAY, { id: 'old', focusedMs: 41 * MIN }), completed: false }];
    const parsed = parseData(JSON.stringify({ version: 1, days: {}, sprints: stored }));
    expect(parsed.sprints[0]).not.toHaveProperty('completed');
    expect(parsed.sprints[0]).toMatchObject({ id: 'old', focusedMs: 41 * MIN });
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
    expect(parsed).toMatchObject({ lits: [], thinks: [], thinking: null, parking: [] });
    expect(parsed.days).toEqual({ [TODAY]: { mits: legacy.days[TODAY]!.mits } });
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

  it('aims the sprint at the shared end without stopping there', () => {
    const data = emptyData();
    beginSession(data, null);
    data.session!.goal = 'group work';
    advance(data, TODAY);
    advance(data, TODAY);
    const end = groupEnd('12:40', NOON + 2 * MIN)!;
    startFocus(data, NOON + 2 * MIN, end);
    expect(data.session!.targetMs).toBe(38 * MIN);
    expect(data.session!.phase).toBe('focus');
    endFocus(data, end + 5 * MIN);
    expect(data.sprints[0]).toMatchObject({ plannedMs: 38 * MIN, focusedMs: 43 * MIN });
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

describe('parking lot', () => {
  function parked(): Data {
    const data = emptyData();
    park(data, 'email TA', NOON - 24 * 60 * MIN);
    park(data, 'look up Zeigarnik', NOON);
    return data;
  }

  it('is one list that keeps a thought from an earlier day alongside today\'s', () => {
    const data = parked();
    expect(park(data, '  ', NOON)).toBe(false);
    expect(data.parking).toMatchObject([
      { text: 'email TA', done: false, parkedAt: NOON - 24 * 60 * MIN },
      { text: 'look up Zeigarnik', done: false, parkedAt: NOON },
    ]);
  });

  it('moves a thought to the LITs list', () => {
    const data = parked();
    parkedToLit(data, data.parking[0]!.id);
    expect(data.lits).toMatchObject([{ text: 'email TA', done: false }]);
    expect(data.parking.map((p) => p.text)).toEqual(['look up Zeigarnik']);
  });

  it("moves a thought to a day's tasks", () => {
    const data = parked();
    expect(parkedToMit(data, data.parking[1]!.id, '2026-12-04')).toBe(true);
    expect(data.days['2026-12-04']!.mits).toMatchObject([{ text: 'look up Zeigarnik' }]);
    expect(data.parking.map((p) => p.text)).toEqual(['email TA']);
  });

  it('keeps the thought parked when the target day is already full', () => {
    const data = parked();
    for (const t of ['a', 'b', 'c']) addMit(data, '2026-12-04', t);
    expect(parkedToMit(data, data.parking[1]!.id, '2026-12-04')).toBe(false);
    expect(data.parking).toHaveLength(2);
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
