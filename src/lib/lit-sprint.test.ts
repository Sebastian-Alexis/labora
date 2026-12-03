import { describe, expect, it } from 'vitest';
import {
  addLit,
  beginLitSprint,
  beginSession,
  beginThinking,
  emptyData,
  endLitSprint,
  endThinking,
  litsFinished,
  parseData,
  remaining,
} from './sprint';
import type { Data } from './types';

const MIN = 60_000;
const NOON = new Date(2026, 11, 3, 12, 0).getTime();

function withLits(...texts: string[]): Data {
  const data = emptyData();
  for (const text of texts) addLit(data, text);
  return data;
}

describe('LIT sprint', () => {
  it('runs for the chosen length', () => {
    const data = withLits('email TA');
    beginLitSprint(data, 15, NOON);
    expect(remaining(data.litSprint!.timer, NOON + 4 * MIN)).toBe(11 * MIN);
  });

  it('logs only the tasks ticked during it, not ones already done', () => {
    const data = withLits('done earlier', 'email TA', 'renew book', 'left over');
    data.lits[0]!.done = true;
    beginLitSprint(data, 15, NOON);
    data.lits[1]!.done = true;
    data.lits[2]!.done = true;
    expect(litsFinished(data).map((l) => l.text)).toEqual(['email TA', 'renew book']);

    endLitSprint(data, NOON + 9 * MIN);
    expect(data.litSprint).toBeNull();
    expect(data.litSprints).toMatchObject([
      { day: '2026-12-03', startedAt: NOON, endedAt: NOON + 9 * MIN, finished: ['email TA', 'renew book'] },
    ]);
  });

  it('counts a task added mid-sprint and drops one that was unticked again', () => {
    const data = withLits('email TA');
    beginLitSprint(data, 10, NOON);
    data.lits[0]!.done = true;
    data.lits[0]!.done = false;
    addLit(data, 'print handout');
    data.lits[1]!.done = true;
    endLitSprint(data, NOON + 5 * MIN);
    expect(data.litSprints[0]!.finished).toEqual(['print handout']);
  });

  it('ends at its deadline when the timer ran out while the app was closed', () => {
    const data = withLits('email TA');
    beginLitSprint(data, 10, NOON);
    endLitSprint(data, NOON + 3 * 60 * MIN);
    expect(data.litSprints[0]!.endedAt).toBe(NOON + 10 * MIN);
  });

  it('is exclusive with a focus sprint and think time, in both directions', () => {
    const data = withLits('email TA');
    beginLitSprint(data, 10, NOON);
    beginSession(data, null);
    beginThinking(data);
    expect(data).toMatchObject({ session: null, thinking: null });
    endLitSprint(data, NOON + MIN);

    beginThinking(data);
    beginLitSprint(data, 10, NOON);
    expect(data.litSprint).toBeNull();
    endThinking(data, NOON);

    beginSession(data, null);
    beginLitSprint(data, 10, NOON);
    expect(data.litSprint).toBeNull();
  });

  it('survives a reload mid-sprint and drops a corrupt one', () => {
    const data = withLits('email TA');
    beginLitSprint(data, 10, NOON);
    expect(parseData(JSON.stringify(data)).litSprint).toEqual(data.litSprint);
    expect(parseData(JSON.stringify({ ...data, litSprint: { ...data.litSprint, timer: null } })).litSprint).toBeNull();
  });

  it('loads a save from before LIT sprints existed', () => {
    const { litSprints, litSprint, ...older } = emptyData();
    expect(parseData(JSON.stringify(older))).toMatchObject({ litSprints: [], litSprint: null });
  });
});
