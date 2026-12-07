import { CHRONOTYPES, zoneAt } from './energy';
import type {
  Data,
  Day,
  Debrief,
  LaterItem,
  LitSession,
  LitSprint,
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

export function emptyData(): Data {
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS },
    days: {},
    lits: [],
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

// ---------------------------------------------------------------- day lists

function ensureDay(data: Data, key: string): Day {
  if (!data.days[key]) data.days[key] = { mits: [], parking: [] };
  return data.days[key];
}

export function addMit(data: Data, day: string, text: string): boolean {
  const clean = text.trim();
  const mits = ensureDay(data, day).mits;
  if (!clean || mits.length >= MAX_MITS) return false;
  mits.push({ id: uid(), text: clean, done: false });
  return true;
}

export function park(data: Data, day: string, text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  ensureDay(data, day).parking.push({ id: uid(), text: clean, done: false });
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

/** Parked thoughts from earlier days that were never dealt with, oldest first. */
export function staleParking(data: Data, today: string): { day: string; item: Task }[] {
  return Object.keys(data.days)
    .filter((day) => day < today)
    .sort()
    .flatMap((day) => data.days[day]!.parking.filter((item) => !item.done).map((item) => ({ day, item })));
}

/** Triage: a parked thought turns out to be small admin. */
export function parkedToLit(data: Data, day: string, id: string): void {
  const parking = data.days[day]?.parking ?? [];
  const item = parking.find((p) => p.id === id);
  if (item && addLit(data, item.text)) removeTask(parking, id);
}

/** Triage: a parked thought is real work for `target` day. Fails when that day's MITs are full. */
export function parkedToMit(data: Data, day: string, id: string, target: string): boolean {
  const parking = data.days[day]?.parking ?? [];
  const item = parking.find((p) => p.id === id);
  if (!item || !addMit(data, target, item.text)) return false;
  removeTask(parking, id);
  return true;
}

export function findMit(data: Data, id: string): Task | undefined {
  for (const day of Object.values(data.days)) {
    const mit = day.mits.find((m) => m.id === id);
    if (mit) return mit;
  }
  return undefined;
}

/**
 * Unfinished MITs from the most recent earlier day that had any MITs, minus
 * the ones already dealt with: carried into a later day, or waiting in Later.
 * (The Later check is by text because days saved before carry-overs were
 * marked still hold unmarked copies of tasks that have since moved there.)
 */
export function leftovers(data: Data, today: string): { day: string; mits: Task[] } | null {
  const day = Object.keys(data.days)
    .filter((k) => k < today && data.days[k]!.mits.length > 0)
    .sort()
    .at(-1);
  if (!day) return null;
  const waiting = new Set(data.later.map((l) => l.text.trim().toLowerCase()));
  const mits = data.days[day]!.mits.filter(
    (m) => !m.done && !m.carried && !m.movedToLater && !waiting.has(m.text.trim().toLowerCase()),
  );
  return mits.length ? { day, mits } : null;
}

export function carryOver(data: Data, today: string): void {
  for (const mit of leftovers(data, today)?.mits ?? []) {
    if (addMit(data, today, mit.text)) mit.carried = true;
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
export function parkedToLater(data: Data, day: string, id: string, now: number): void {
  const parking = data.days[day]?.parking ?? [];
  const item = parking.find((p) => p.id === id);
  if (item && addLater(data, item.text, now)) removeTask(parking, id);
}

/** Take an MIT off `day`'s list and keep it for later, freeing its slot. */
export function mitToLater(data: Data, day: string, id: string, now: number): void {
  const mits = data.days[day]?.mits ?? [];
  const mit = mits.find((m) => m.id === id);
  if (mit && addLater(data, mit.text, now)) removeTask(mits, id);
}

/**
 * Move the unfinished MITs of the last planned day to Later instead of
 * carrying them into today. They stay on that day's record, marked, so the
 * carry-over offer doesn't fall back to an even older day's list.
 */
export function leftoversToLater(data: Data, today: string, now: number): void {
  for (const mit of leftovers(data, today)?.mits ?? []) {
    if (addLater(data, mit.text, now)) mit.movedToLater = true;
  }
}

// ---------------------------------------------------------------- session

/** A sprint, think time and a LIT sprint are mutually exclusive. */
const busy = (data: Data) => data.session !== null || data.thinking !== null || data.litSprint !== null;

export function beginSession(data: Data, mit: Task | null): void {
  if (busy(data)) return;
  data.session = {
    phase: 'scope',
    mitId: mit?.id ?? null,
    goal: mit?.text ?? '',
    steps: [],
    cut: [],
    timer: null,
    startedAt: null,
    plannedMs: 0,
    sprintId: null,
  };
}

export function selectMit(session: Session, mit: Task): void {
  session.mitId = mit.id;
  session.goal = mit.text;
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
 * Every sprint should move an MIT forward. A goal typed without picking one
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
    if (!s.mitId || !findMit(data, s.mitId)) s.mitId = linkGoal(data, today, s.goal);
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

/** Start the focus timer for the configured length, or until a shared `endsAt`. */
export function startFocus(data: Data, now: number, endsAt: number | null = null): void {
  const s = data.session;
  if (!s || s.phase !== 'breathe') return;
  s.plannedMs = endsAt === null ? data.settings.focusMinutes * 60_000 : endsAt - now;
  s.timer = startTimer(s.plannedMs, now);
  s.startedAt = now;
  s.phase = 'focus';
}

export function togglePause(data: Data, now: number): void {
  const s = data.session;
  if (!s?.timer) return;
  s.timer = s.timer.endsAt === null ? resumeTimer(s.timer, now) : pauseTimer(s.timer, now);
}

const EARLY_GRACE_MS = 10 * 60_000;

/**
 * Whether a sprint that stopped with `leftMs` on its timer counts toward the
 * daily goal: it ran out, or was ended in its last 10 minutes. It must also be
 * at least half done, so a short sprint can't count the moment it starts.
 */
function counts(plannedMs: number, leftMs: number): boolean {
  return leftMs <= EARLY_GRACE_MS && leftMs <= plannedMs / 2;
}

/**
 * Log the sprint and move to the debrief. Works both when the timer has run
 * out (possibly a while ago, if the app was closed) and when ending early.
 */
export function endFocus(data: Data, now: number): void {
  const s = data.session;
  if (!s || s.phase !== 'focus' || !s.timer || s.startedAt === null) return;
  const left = remaining(s.timer, now);
  const sprint: Sprint = {
    id: uid(),
    day: dayKey(s.startedAt),
    mitId: s.mitId,
    goal: s.goal.trim(),
    steps: s.steps.map((step) => ({ ...step })),
    plannedMs: s.plannedMs,
    focusedMs: s.plannedMs - left,
    startedAt: s.startedAt,
    endedAt: s.timer.endsAt !== null && left === 0 ? s.timer.endsAt : now,
    completed: counts(s.plannedMs, left),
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

export function saveDebrief(data: Data, debrief: Debrief, mitDone: boolean, now: number): void {
  const s = data.session;
  const sprint = sessionSprint(data);
  if (!s || s.phase !== 'debrief' || !sprint) return;
  sprint.debrief = {
    accomplished: debrief.accomplished.trim(),
    feeling: debrief.feeling,
    improve: debrief.improve.trim(),
  };
  if (mitDone && s.mitId) {
    const mit = findMit(data, s.mitId);
    if (mit) mit.done = true;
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
  /** Sprints that counted: see `completed` on Sprint. */
  sprints: number;
  breaks: number;
  /** Time in focus sprints, including ones ended early, plus LIT sprints. */
  focusedMs: number;
}

export function dayStats(sprints: Sprint[], day: string, litSprints: LitSprint[] = []): DayStats {
  const stats: DayStats = { sprints: 0, breaks: 0, focusedMs: 0 };
  for (const s of sprints) {
    if (s.day !== day) continue;
    if (s.completed) stats.sprints++;
    if (s.tookBreak) stats.breaks++;
    stats.focusedMs += s.focusedMs;
  }
  for (const l of litSprints) {
    if (l.day === day) stats.focusedMs += l.endedAt - l.startedAt;
  }
  return stats;
}

/**
 * Consecutive days that reached the daily focus goal. Today counts once its
 * goal is met; until then the streak that ended yesterday is still alive.
 */
export function streak(sprints: Sprint[], litSprints: LitSprint[], goalMs: number, today: string): number {
  const met = (day: string) => dayStats(sprints, day, litSprints).focusedMs >= goalMs;
  let day = met(today) ? today : addDays(today, -1);
  let n = 0;
  while (met(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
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

const isSprint = (v: unknown) =>
  isObj(v) &&
  typeof v.id === 'string' &&
  typeof v.day === 'string' &&
  typeof v.goal === 'string' &&
  typeof v.focusedMs === 'number' &&
  typeof v.plannedMs === 'number' &&
  typeof v.startedAt === 'number' &&
  typeof v.endedAt === 'number' &&
  typeof v.completed === 'boolean' &&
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

/** Parse stored or exported JSON, rejecting anything that isn't Labora data. */
export function parseData(raw: string): Data {
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  const bad = new Error('That file is not a Labora export.');
  if (!isObj(v) || v.version !== 1 || !isObj(v.days) || !Array.isArray(v.sprints)) throw bad;
  if (!v.sprints.every(isSprint)) throw bad;
  for (const day of Object.values(v.days)) {
    if (!isObj(day) || !Array.isArray(day.mits) || !Array.isArray(day.parking)) throw bad;
    if (!day.mits.every(isTask) || !day.parking.every(isTask)) throw bad;
  }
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
  return {
    version: 1,
    settings,
    days: v.days as Record<string, Day>,
    lits: lits as Task[],
    later: later as LaterItem[],
    // Sprints logged before a rule or field existed are brought up to date, so
    // history and streaks agree with how sprints are judged today. An older
    // sprint's energy zone can only be placed by the current peak hours.
    sprints: (v.sprints as Sprint[]).map((s) => ({
      ...s,
      completed: s.completed || counts(s.plannedMs, s.plannedMs - s.focusedMs),
      zone: s.zone ?? zoneAt(settings.peakStart, s.startedAt),
    })),
    thinks: thinks as Think[],
    litSprints: litSprints as LitSprint[],
    session: isSession(v.session, v.sprints) ? (v.session as unknown as Session) : null,
    thinking: isThinking(v.thinking) ? (v.thinking as unknown as Thinking) : null,
    litSprint: isLitSession(v.litSprint) ? (v.litSprint as unknown as LitSession) : null,
  };
}
