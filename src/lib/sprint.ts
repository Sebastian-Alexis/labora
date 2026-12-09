import { CHRONOTYPES, zoneAt } from './energy';
import { boardEmpty, canonical } from './merge';
import type {
  Data,
  Day,
  Debrief,
  LaterItem,
  LitSession,
  LitSprint,
  Parked,
  Phase,
  Session,
  Settings,
  Sprint,
  Task,
  Think,
  Thinking,
  Timer,
} from './types';

// Every function that takes `data` mutates it in place: `data` is the app's
// reactive state object. Objects are always re-read from `data` after being
// stored, because only the stored copy is reactive.

export const MAX_MITS = 3;

export const LIMITS = {
  dailyMinutes: { min: 30, max: 360, step: 15 },
  focusMinutes: { min: 5, max: 90, step: 5 },
  breakMinutes: { min: 1, max: 15, step: 1 },
  // Capped so the creative window still ends by midnight.
  peakStart: { min: 4, max: 12, step: 1 },
} as const;

export const DEFAULT_SETTINGS: Settings = {
  dailyMinutes: 120,
  focusMinutes: 50,
  breakMinutes: 5,
  sound: true,
  chronotype: 'bi',
  peakStart: 9,
  morningPrompt: true,
  volume: 0.6,
};

/**
 * The data format this code reads and writes. Raise it whenever older code
 * could no longer read what newer code saves: older code then leaves the data
 * alone instead of failing on it and starting over empty.
 */
export const FORMAT = 2;

/** The data was saved by a newer version of the app than this code. */
export class NewerFormat extends Error {}

export function emptyData(): Data {
  return {
    version: 1,
    format: FORMAT,
    stamps: { board: 0, settings: 0 },
    resetAt: 0,
    settings: { ...DEFAULT_SETTINGS },
    days: {},
    lits: [],
    parking: [],
    later: [],
    sprints: [],
    thinks: [],
    litSprints: [],
    session: null,
    thinking: null,
    litSprint: null,
  };
}

const uid = () => crypto.randomUUID();

// ---------------------------------------------------------------- dates

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day as YYYY-MM-DD. */
export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function keyToDate(key: string): Date {
  const [y = 0, m = 1, d = 1] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, n: number): string {
  const d = keyToDate(key);
  d.setDate(d.getDate() + n);
  return dayKey(d.getTime());
}

/** Whole calendar days from the day of `then` to the day of `now`. */
export function daysSince(then: number, now: number): number {
  const ms = keyToDate(dayKey(now)).getTime() - keyToDate(dayKey(then)).getTime();
  // Rounded because a day with a clock change is 23 or 25 hours long.
  return Math.round(ms / 86_400_000);
}

/** The `n` days ending at `today`, oldest first. */
export function lastDays(today: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
}

// ---------------------------------------------------------------- timer

export function startTimer(ms: number, now: number): Timer {
  return { endsAt: now + ms, remainingMs: ms };
}

export function remaining(timer: Timer, now: number): number {
  return timer.endsAt === null ? timer.remainingMs : Math.max(0, timer.endsAt - now);
}

export function pauseTimer(timer: Timer, now: number): Timer {
  return { endsAt: null, remainingMs: remaining(timer, now) };
}

export function resumeTimer(timer: Timer, now: number): Timer {
  return timer.endsAt === null ? startTimer(timer.remainingMs, now) : timer;
}

// ---------------------------------------------------------------- lists
//
// Every task lives in exactly one place. Moving it (carrying an MIT into
// today, sending a parked thought to Later) takes it out of where it was, so
// no two parts of the app can show different versions of the same thing.

function ensureDay(data: Data, key: string): Day {
  if (!data.days[key]) data.days[key] = { mits: [] };
  return data.days[key];
}

export function addMit(data: Data, day: string, text: string): boolean {
  const clean = text.trim();
  const mits = ensureDay(data, day).mits;
  if (!clean || mits.length >= MAX_MITS) return false;
  mits.push({ id: uid(), text: clean, done: false });
  return true;
}

/** The parking lot is one list, not one per day: a thought stays in it until it is dealt with. */
export function park(data: Data, text: string, now: number): boolean {
  const clean = text.trim();
  if (!clean) return false;
  data.parking.push({ id: uid(), text: clean, done: false, parkedAt: now });
  return true;
}

export function removeTask(list: { id: string }[], id: string): void {
  const i = list.findIndex((t) => t.id === id);
  if (i !== -1) list.splice(i, 1);
}

export function addLit(data: Data, text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  data.lits.push({ id: uid(), text: clean, done: false });
  return true;
}

/** Triage: a parked thought turns out to be small admin. */
export function parkedToLit(data: Data, id: string): void {
  const item = data.parking.find((p) => p.id === id);
  if (item && addLit(data, item.text)) removeTask(data.parking, id);
}

/** Triage: a parked thought is real work for `target` day. Fails when that day's MITs are full. */
export function parkedToMit(data: Data, id: string, target: string): boolean {
  const item = data.parking.find((p) => p.id === id);
  if (!item || !addMit(data, target, item.text)) return false;
  removeTask(data.parking, id);
  return true;
}

export function findMit(data: Data, id: string): Task | undefined {
  for (const day of Object.values(data.days)) {
    const mit = day.mits.find((m) => m.id === id);
    if (mit) return mit;
  }
  return undefined;
}

/** Unfinished MITs still sitting on days before `today`, oldest first. */
export function leftovers(data: Data, today: string): Task[] {
  return Object.keys(data.days)
    .filter((day) => day < today)
    .sort()
    .flatMap((day) => data.days[day]!.mits.filter((m) => !m.done));
}

function takeOffItsDay(data: Data, id: string): void {
  for (const day of Object.values(data.days)) removeTask(day.mits, id);
}

/**
 * Move leftover MITs into `today`, as many as fit, keeping their ids so
 * sprints already run on them stay linked. The rest stay where they are.
 */
export function carryOver(data: Data, today: string): void {
  const mits = ensureDay(data, today).mits;
  for (const { id, text } of leftovers(data, today)) {
    if (mits.length >= MAX_MITS) return;
    takeOffItsDay(data, id);
    mits.push({ id, text, done: false });
  }
}

// ---------------------------------------------------------------- later

export function addLater(data: Data, text: string, now: number): boolean {
  const clean = text.trim();
  if (!clean) return false;
  data.later.push({ id: uid(), text: clean, addedAt: now });
  return true;
}

/** Promote a Later item to one of `today`'s MITs. Fails when today is full. */
export function laterToMit(data: Data, id: string, today: string): boolean {
  const item = data.later.find((l) => l.id === id);
  if (!item || !addMit(data, today, item.text)) return false;
  removeTask(data.later, id);
  return true;
}

/** Triage: a parked thought is important, but not for today or tomorrow. */
export function parkedToLater(data: Data, id: string, now: number): void {
  const item = data.parking.find((p) => p.id === id);
  if (item && addLater(data, item.text, now)) removeTask(data.parking, id);
}

/** Take an MIT off whichever day holds it and keep it for later. */
export function mitToLater(data: Data, id: string, now: number): void {
  const mit = findMit(data, id);
  if (mit && addLater(data, mit.text, now)) takeOffItsDay(data, id);
}

/** Move every leftover MIT to Later instead of carrying it into today. */
export function leftoversToLater(data: Data, today: string, now: number): void {
  for (const mit of leftovers(data, today)) mitToLater(data, mit.id, now);
}

// ---------------------------------------------------------------- session

/** A sprint, think time and a LIT sprint are mutually exclusive. */
const busy = (data: Data) => data.session !== null || data.thinking !== null || data.litSprint !== null;

export function beginSession(data: Data, mit: Task | null): void {
  if (busy(data)) return;
  data.session = {
    phase: 'scope',
    taskIds: mit ? [mit.id] : [],
    goal: mit?.text ?? '',
    steps: [],
    cut: [],
    timer: null,
    startedAt: null,
    plannedMs: 0,
    targetMs: 0,
    seenAt: null,
    away: null,
    sprintId: null,
  };
}

/** An MIT (on any day) or a LIT, by id. */
export function findTask(data: Data, id: string): Task | undefined {
  return findMit(data, id) ?? data.lits.find((l) => l.id === id);
}

/** The tasks a sprint is for, skipping any that have since been deleted. */
export function sessionTasks(data: Data, session: Session): Task[] {
  return session.taskIds.flatMap((id) => findTask(data, id) ?? []);
}

const joined = (tasks: Task[]) => tasks.map((t) => t.text).join(' + ');

/**
 * Add a task to the sprint or take it off. The goal follows the selection
 * for as long as it hasn't been rewritten by hand.
 */
export function toggleTask(data: Data, session: Session, id: string): void {
  const before = joined(sessionTasks(data, session));
  session.taskIds = session.taskIds.includes(id) ? session.taskIds.filter((x) => x !== id) : [...session.taskIds, id];
  if (!session.goal.trim() || session.goal === before) session.goal = joined(sessionTasks(data, session));
}

export function addStep(session: Session, text: string, minutes: number): boolean {
  const clean = text.trim();
  if (!clean) return false;
  session.steps.push({
    id: uid(),
    text: clean,
    minutes: Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : 0,
    done: false,
  });
  return true;
}

const SETUP: readonly Phase[] = ['scope', 'cut', 'breathe'];

/**
 * Every sprint should move a task forward. A goal typed without picking any
 * joins today's MITs, or links to the one it already names; it stays unlinked
 * only when today's list is full.
 */
function linkGoal(data: Data, today: string, goal: string): string | null {
  const text = goal.trim();
  const mits = ensureDay(data, today).mits;
  const same = mits.find((m) => m.text.toLowerCase() === text.toLowerCase());
  if (same) return same.id;
  return addMit(data, today, text) ? mits.at(-1)!.id : null;
}

/** Step through the pre-focus phases. Scoping needs a goal before moving on. */
export function advance(data: Data, today: string): void {
  const s = data.session;
  if (!s) return;
  const i = SETUP.indexOf(s.phase);
  if (i === -1 || i === SETUP.length - 1) return;
  if (s.phase === 'scope') {
    if (!s.goal.trim()) return;
    if (sessionTasks(data, s).length === 0) {
      const id = linkGoal(data, today, s.goal);
      s.taskIds = id ? [id] : [];
    }
  }
  s.phase = SETUP[i + 1]!;
}

/** Step back through the pre-focus phases; backing out of scoping discards the session. */
export function retreat(data: Data): void {
  const s = data.session;
  if (!s) return;
  const i = SETUP.indexOf(s.phase);
  if (i === -1) return;
  if (i === 0) data.session = null;
  else s.phase = SETUP[i - 1]!;
}

/**
 * A posted "HH:MM" end time resolved to the next moment the clock reads it,
 * or null when a sprint can't sensibly end then. Lets a group share one end.
 */
export function groupEnd(hhmm: string, now: number): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!match) return null;
  const end = new Date(now);
  end.setHours(Number(match[1]), Number(match[2]), 0, 0);
  if (end.getTime() <= now) end.setDate(end.getDate() + 1);
  const minutes = (end.getTime() - now) / 60_000;
  return minutes >= LIMITS.focusMinutes.min && minutes <= LIMITS.focusMinutes.max ? end.getTime() : null;
}

/**
 * A sprint is a stopwatch: it runs until it is finished by hand. This cap
 * only exists so one left running by mistake can't log a whole night.
 */
export const MAX_SPRINT_MS = 4 * 3_600_000;

/** Start the stopwatch, aiming for the configured length or for a shared `endsAt`. */
export function startFocus(data: Data, now: number, endsAt: number | null = null): void {
  const s = data.session;
  if (!s || s.phase !== 'breathe') return;
  s.targetMs = endsAt === null ? data.settings.focusMinutes * 60_000 : endsAt - now;
  s.plannedMs = MAX_SPRINT_MS;
  s.timer = startTimer(s.plannedMs, now);
  s.startedAt = now;
  s.seenAt = now;
  s.away = null;
  s.phase = 'focus';
}

/** Time on the stopwatch so far, not counting pauses. */
export function elapsed(session: Session, now: number): number {
  return session.timer ? session.plannedMs - remaining(session.timer, now) : 0;
}

export function togglePause(data: Data, now: number): void {
  const s = data.session;
  if (!s?.timer) return;
  s.timer = s.timer.endsAt === null ? resumeTimer(s.timer, now) : pauseTimer(s.timer, now);
  s.seenAt = now;
}

/** A gap this long between sightings of a running sprint means the app was closed or the computer asleep. */
export const AWAY_MS = 5 * 60_000;
/** How often a running sprint's last-seen time is refreshed. */
const SEEN_EVERY_MS = 15_000;

/**
 * Note that the app is open at `now`. The stopwatch runs on the wall clock,
 * so time spent with the app closed would otherwise count as focus unasked.
 * After such a gap the sprint keeps its time but flags it for the user to
 * keep or drop. If the cap passed unseen, the clock stops where it was last
 * seen instead of logging hours nobody watched.
 */
export function witness(data: Data, now: number): void {
  const s = data.session;
  if (!s || s.phase !== 'focus' || !s.timer || s.timer.endsAt === null) return;
  const seen = s.seenAt ?? now;
  const gap = now - seen;
  if (gap >= AWAY_MS) {
    if (now >= s.timer.endsAt) s.timer = { endsAt: null, remainingMs: s.timer.endsAt - seen };
    else s.away = { since: s.away?.since ?? seen, ms: (s.away?.ms ?? 0) + gap };
    s.seenAt = now;
  } else if (s.seenAt === null || gap >= SEEN_EVERY_MS) {
    s.seenAt = now;
  }
}

/** Answer the away question: keep the flagged time as focus, or take it off the stopwatch. */
export function resolveAway(data: Data, counted: boolean): void {
  const s = data.session;
  if (!s?.away || !s.timer) return;
  if (!counted) {
    s.timer =
      s.timer.endsAt === null
        ? { endsAt: null, remainingMs: s.timer.remainingMs + s.away.ms }
        : { endsAt: s.timer.endsAt + s.away.ms, remainingMs: s.timer.remainingMs };
  }
  s.away = null;
}

/**
 * Log the sprint and move to the debrief: when it is finished by hand, or
 * when it hits the cap (possibly a while ago, if the app was closed).
 */
export function endFocus(data: Data, now: number): void {
  const s = data.session;
  if (!s || s.phase !== 'focus' || !s.timer || s.startedAt === null) return;
  const left = remaining(s.timer, now);
  const sprint: Sprint = {
    id: uid(),
    day: dayKey(s.startedAt),
    tasks: sessionTasks(data, s).map((t) => t.text),
    goal: s.goal.trim(),
    steps: s.steps.map((step) => ({ ...step })),
    plannedMs: s.targetMs,
    focusedMs: s.plannedMs - left,
    startedAt: s.startedAt,
    endedAt: s.timer.endsAt !== null && left === 0 ? s.timer.endsAt : now,
    debrief: null,
    tookBreak: false,
    zone: zoneAt(data.settings.peakStart, s.startedAt),
  };
  data.sprints.push(sprint);
  s.sprintId = sprint.id;
  s.timer = null;
  s.phase = 'debrief';
}

export function sessionSprint(data: Data): Sprint | undefined {
  const id = data.session?.sprintId;
  return id ? data.sprints.find((x) => x.id === id) : undefined;
}

/** Save the debrief, tick off the sprint's tasks named in `doneIds`, and start the break. */
export function saveDebrief(data: Data, debrief: Debrief, doneIds: string[], now: number): void {
  const s = data.session;
  const sprint = sessionSprint(data);
  if (!s || s.phase !== 'debrief' || !sprint) return;
  sprint.debrief = {
    accomplished: debrief.accomplished.trim(),
    feeling: debrief.feeling,
    improve: debrief.improve.trim(),
  };
  for (const task of sessionTasks(data, s)) {
    if (doneIds.includes(task.id)) task.done = true;
  }
  s.timer = startTimer(data.settings.breakMinutes * 60_000, now);
  s.phase = 'break';
}

export function endBreak(data: Data, took: boolean): void {
  const s = data.session;
  const sprint = sessionSprint(data);
  if (!s || s.phase !== 'break') return;
  if (sprint) sprint.tookBreak = took;
  data.session = null;
}

// ---------------------------------------------------------------- think time

export function beginThinking(data: Data): void {
  if (busy(data)) return;
  data.thinking = { question: '', notes: '', startedAt: null };
}

export function startThinking(data: Data, now: number): void {
  const t = data.thinking;
  if (t && t.startedAt === null && t.question.trim()) t.startedAt = now;
}

/** Log the session if it was started; otherwise just discard the draft. */
export function endThinking(data: Data, now: number): void {
  const t = data.thinking;
  if (!t) return;
  if (t.startedAt !== null) {
    data.thinks.push({
      id: uid(),
      day: dayKey(t.startedAt),
      question: t.question.trim(),
      notes: t.notes.trim(),
      startedAt: t.startedAt,
      endedAt: now,
    });
  }
  data.thinking = null;
}

// ---------------------------------------------------------------- LIT sprint

/** Lengths on offer: the course puts LITs in the 15-20 minute gaps between classes. */
export const LIT_SPRINT_MINUTES = [10, 15, 20] as const;

export function beginLitSprint(data: Data, minutes: number, now: number): void {
  if (busy(data)) return;
  data.litSprint = {
    timer: startTimer(minutes * 60_000, now),
    startedAt: now,
    plannedMs: minutes * 60_000,
    doneBefore: data.lits.filter((l) => l.done).map((l) => l.id),
  };
}

/** LITs ticked since the LIT sprint began. */
export function litsFinished(data: Data): Task[] {
  const before = data.litSprint?.doneBefore ?? [];
  return data.lits.filter((l) => l.done && !before.includes(l.id));
}

/** Log the LIT sprint, whether it was finished by hand or its timer ran out (possibly while the app was closed). */
export function endLitSprint(data: Data, now: number): void {
  const s = data.litSprint;
  if (!s) return;
  data.litSprints.push({
    id: uid(),
    day: dayKey(s.startedAt),
    startedAt: s.startedAt,
    endedAt: s.timer.endsAt !== null && remaining(s.timer, now) === 0 ? s.timer.endsAt : now,
    finished: litsFinished(data).map((l) => l.text),
  });
  data.litSprint = null;
}

// ---------------------------------------------------------------- stats

export interface DayStats {
  /** Focus sprints started that day, however long they ran. */
  sprints: number;
  breaks: number;
  /** Time in focus sprints plus LIT sprints. */
  focusedMs: number;
}

// Stats and the activity log are worked out from the whole of `data` in one
// place, so Today and History can never count or list a day differently.

export function dayStats(data: Data, day: string): DayStats {
  const stats: DayStats = { sprints: 0, breaks: 0, focusedMs: 0 };
  for (const s of data.sprints) {
    if (s.day !== day) continue;
    stats.sprints++;
    if (s.tookBreak) stats.breaks++;
    stats.focusedMs += s.focusedMs;
  }
  for (const l of data.litSprints) {
    if (l.day === day) stats.focusedMs += l.endedAt - l.startedAt;
  }
  return stats;
}

/**
 * Consecutive days that reached the daily focus goal. Today counts once its
 * goal is met; until then the streak that ended yesterday is still alive.
 */
export function streak(data: Data, today: string): number {
  const goalMs = data.settings.dailyMinutes * 60_000;
  const met = (day: string) => dayStats(data, day).focusedMs >= goalMs;
  let day = met(today) ? today : addDays(today, -1);
  let n = 0;
  while (met(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/** One thing that happened on a day. */
export type LogEntry =
  | { kind: 'sprint'; id: string; at: number; sprint: Sprint }
  | { kind: 'lits'; id: string; at: number; run: LitSprint }
  | { kind: 'think'; id: string; at: number; think: Think };

/** Everything logged on `day`, in the order it happened. */
export function dayLog(data: Data, day: string): LogEntry[] {
  const entries: LogEntry[] = [
    ...data.sprints.filter((s) => s.day === day).map((sprint) => ({ kind: 'sprint' as const, id: sprint.id, at: sprint.startedAt, sprint })),
    ...data.litSprints.filter((r) => r.day === day).map((run) => ({ kind: 'lits' as const, id: run.id, at: run.startedAt, run })),
    ...data.thinks.filter((t) => t.day === day).map((think) => ({ kind: 'think' as const, id: think.id, at: think.startedAt, think })),
  ];
  return entries.sort((a, b) => a.at - b.at);
}

/** Days with anything logged, newest first. */
export function loggedDays(data: Data): string[] {
  return [...new Set([...data.sprints, ...data.litSprints, ...data.thinks].map((x) => x.day))].sort().reverse();
}

/** The most recent answer to "how can the next sprint go better?". */
export function lastLesson(sprints: Sprint[]): string | null {
  return sprints.findLast((s) => s.debrief?.improve)?.debrief?.improve ?? null;
}

// ---------------------------------------------------------------- persistence

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function clampSetting(v: unknown, key: keyof typeof LIMITS): number {
  const { min, max } = LIMITS[key];
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.min(max, Math.max(min, Math.round(v)))
    : DEFAULT_SETTINGS[key];
}

const isTask = (v: unknown) =>
  isObj(v) && typeof v.id === 'string' && typeof v.text === 'string' && typeof v.done === 'boolean';

const isParked = (v: unknown) => isTask(v) && typeof (v as Record<string, unknown>).parkedAt === 'number';

const isSprint = (v: unknown) =>
  isObj(v) &&
  typeof v.id === 'string' &&
  typeof v.day === 'string' &&
  typeof v.goal === 'string' &&
  typeof v.focusedMs === 'number' &&
  typeof v.plannedMs === 'number' &&
  typeof v.startedAt === 'number' &&
  typeof v.endedAt === 'number' &&
  typeof v.tookBreak === 'boolean' &&
  Array.isArray(v.steps);

const isTimer = (v: unknown) =>
  isObj(v) && Number.isFinite(v.remainingMs) && (v.endsAt === null || Number.isFinite(v.endsAt));

const isLaterItem = (v: unknown) =>
  isObj(v) && typeof v.id === 'string' && typeof v.text === 'string' && typeof v.addedAt === 'number';

const isThink = (v: unknown) =>
  isObj(v) &&
  typeof v.id === 'string' &&
  typeof v.day === 'string' &&
  typeof v.question === 'string' &&
  typeof v.notes === 'string' &&
  typeof v.startedAt === 'number' &&
  typeof v.endedAt === 'number';

const isThinking = (v: unknown) =>
  isObj(v) &&
  typeof v.question === 'string' &&
  typeof v.notes === 'string' &&
  (v.startedAt === null || Number.isFinite(v.startedAt));

const isLitSprint = (v: unknown) =>
  isObj(v) &&
  typeof v.id === 'string' &&
  typeof v.day === 'string' &&
  typeof v.startedAt === 'number' &&
  typeof v.endedAt === 'number' &&
  Array.isArray(v.finished);

const isLitSession = (v: unknown) =>
  isObj(v) &&
  isTimer(v.timer) &&
  Number.isFinite(v.startedAt) &&
  Number.isFinite(v.plannedMs) &&
  Number(v.plannedMs) > 0 &&
  Array.isArray(v.doneBefore);

/**
 * A session is only worth restoring if its phase has what its screen needs;
 * otherwise the app would reopen on a view it cannot render or leave.
 */
function isSession(v: unknown, sprints: unknown[]): boolean {
  if (!isObj(v) || typeof v.goal !== 'string' || !Array.isArray(v.steps) || !Array.isArray(v.cut)) return false;
  switch (v.phase) {
    case 'scope':
    case 'cut':
    case 'breathe':
      return true;
    case 'focus':
      return isTimer(v.timer) && Number.isFinite(v.startedAt) && Number.isFinite(v.plannedMs) && Number(v.plannedMs) > 0;
    case 'debrief':
      return sprints.some((s) => (s as Sprint).id === v.sprintId);
    case 'break':
      return isTimer(v.timer);
    default:
      return false;
  }
}

type StoredMit = Task & { carried?: true; movedToLater?: true };
type StoredDay = { mits: StoredMit[]; parking?: Task[] };

/**
 * Bring older saves to "every task lives in one place". They kept a parking
 * lot per day, and left a copy of each carried-over MIT on the day it came
 * from. Per-day parking is merged into the one list, dated by its day. Stale
 * MIT copies are dropped: ones marked as moved on, and, for saves from before
 * the single parking lot (the only ones that hold unmarked copies), unfinished
 * ones whose name reappears on a later day or in the Later list.
 */
function singleHome(
  stored: Record<string, StoredDay>,
  parking: Parked[] | undefined,
  later: LaterItem[],
): { days: Record<string, Day>; parking: Parked[] } {
  const keys = Object.keys(stored).sort();
  const name = (t: { text: string }) => t.text.trim().toLowerCase();
  const waiting = new Set(later.map(name));
  const days: Record<string, Day> = {};
  const lot = [...(parking ?? [])];
  keys.forEach((key, i) => {
    const day = stored[key]!;
    const newer = new Set(keys.slice(i + 1).flatMap((k) => stored[k]!.mits.map(name)));
    const isLatest = i === keys.length - 1;
    const isCopy = (m: StoredMit) =>
      m.carried ||
      m.movedToLater ||
      (parking === undefined && !m.done && (newer.has(name(m)) || (!isLatest && waiting.has(name(m)))));
    days[key] = { mits: day.mits.filter((m) => !isCopy(m)).map(({ id, text, done }) => ({ id, text, done })) };
    const noon = keyToDate(key).setHours(12);
    for (const p of day.parking ?? []) lot.push({ id: p.id, text: p.text, done: p.done, parkedAt: noon });
  });
  return { days, parking: lot };
}

/** A session saved before sprints could cover several tasks, or ran open-ended, lacks the newer fields. */
function restoreSession(v: unknown): Session {
  const { mitId, ...s } = v as Session & { mitId?: string | null };
  return {
    ...s,
    taskIds: Array.isArray(s.taskIds) ? s.taskIds.filter((id) => typeof id === 'string') : mitId ? [mitId] : [],
    targetMs: Number.isFinite(s.targetMs) ? s.targetMs : s.plannedMs,
    seenAt: Number.isFinite(s.seenAt) ? s.seenAt : null,
    away: s.away && Number.isFinite(s.away.since) && Number.isFinite(s.away.ms) ? s.away : null,
  };
}

/** Parse stored or exported JSON, rejecting anything that isn't Labora data. */
export function parseData(raw: string): Data {
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  const bad = new Error('That file is not a Labora export.');
  if (isObj(v) && typeof v.format === 'number' && v.format > FORMAT) {
    throw new NewerFormat('That data was saved by a newer version of Labora.');
  }
  if (!isObj(v) || v.version !== 1 || !isObj(v.days) || !Array.isArray(v.sprints)) throw bad;
  if (!v.sprints.every(isSprint)) throw bad;
  for (const day of Object.values(v.days)) {
    if (!isObj(day) || !Array.isArray(day.mits) || !day.mits.every(isTask)) throw bad;
    if (day.parking !== undefined && (!Array.isArray(day.parking) || !day.parking.every(isTask))) throw bad;
  }
  if (v.parking !== undefined && (!Array.isArray(v.parking) || !v.parking.every(isParked))) throw bad;
  // Lists added after the first release are absent from older saves.
  const lits = v.lits ?? [];
  const thinks = v.thinks ?? [];
  const litSprints = v.litSprints ?? [];
  const later = v.later ?? [];
  if (!Array.isArray(lits) || !lits.every(isTask)) throw bad;
  if (!Array.isArray(thinks) || !thinks.every(isThink)) throw bad;
  if (!Array.isArray(litSprints) || !litSprints.every(isLitSprint)) throw bad;
  if (!Array.isArray(later) || !later.every(isLaterItem)) throw bad;
  const stored = isObj(v.settings) ? v.settings : {};
  const settings: Settings = {
    dailyMinutes: clampSetting(stored.dailyMinutes, 'dailyMinutes'),
    focusMinutes: clampSetting(stored.focusMinutes, 'focusMinutes'),
    breakMinutes: clampSetting(stored.breakMinutes, 'breakMinutes'),
    sound: typeof stored.sound === 'boolean' ? stored.sound : DEFAULT_SETTINGS.sound,
    chronotype: CHRONOTYPES.find((c) => c.id === stored.chronotype)?.id ?? DEFAULT_SETTINGS.chronotype,
    peakStart: clampSetting(stored.peakStart, 'peakStart'),
    morningPrompt: typeof stored.morningPrompt === 'boolean' ? stored.morningPrompt : DEFAULT_SETTINGS.morningPrompt,
    volume:
      typeof stored.volume === 'number' && stored.volume >= 0 && stored.volume <= 1
        ? stored.volume
        : DEFAULT_SETTINGS.volume,
  };
  const parsed: Data = {
    version: 1,
    format: FORMAT,
    stamps: { board: 0, settings: 0 },
    resetAt: typeof v.resetAt === 'number' && Number.isFinite(v.resetAt) ? v.resetAt : 0,
    settings,
    ...singleHome(v.days as Record<string, StoredDay>, v.parking as Parked[] | undefined, later as LaterItem[]),
    lits: lits as Task[],
    later: later as LaterItem[],
    // Sprints logged before energy zones existed are placed by the current
    // peak hours, the only ones known. `completed` and `mitId` are retired
    // fields that older saves still carry.
    sprints: (v.sprints as (Sprint & { completed?: boolean; mitId?: string | null })[]).map(({ completed, mitId, ...s }) => ({
      ...s,
      tasks: Array.isArray(s.tasks) ? s.tasks : [],
      zone: s.zone ?? zoneAt(settings.peakStart, s.startedAt),
    })),
    thinks: thinks as Think[],
    litSprints: litSprints as LitSprint[],
    session: isSession(v.session, v.sprints) ? restoreSession(v.session) : null,
    thinking: isThinking(v.thinking) ? (v.thinking as unknown as Thinking) : null,
    litSprint: isLitSession(v.litSprint) ? (v.litSprint as unknown as LitSession) : null,
  };
  // Saves from before changes were time-stamped: content ranks above nothing
  // at all, and below any change made since.
  parsed.stamps =
    isObj(v.stamps) && Number.isFinite(v.stamps.board) && Number.isFinite(v.stamps.settings)
      ? { board: v.stamps.board as number, settings: v.stamps.settings as number }
      : {
          board: boardEmpty(parsed) ? 0 : 1,
          settings: canonical(settings) === canonical(DEFAULT_SETTINGS) ? 0 : 1,
        };
  return parsed;
}
