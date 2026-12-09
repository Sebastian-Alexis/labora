export type Phase = 'scope' | 'cut' | 'breathe' | 'focus' | 'debrief' | 'break';

export type Chronotype = 'am' | 'bi' | 'pm';

/** Where a moment falls in the day's energy curve. */
export type Zone = 'peak' | 'dip' | 'creative' | 'off';

export interface Task {
  id: string;
  text: string;
  done: boolean;
}

/** Important, but not for today: a backlog that feeds the MIT list. */
export interface LaterItem {
  id: string;
  text: string;
  addedAt: number;
}

export interface Step {
  id: string;
  text: string;
  /** The user's own estimate; 0 when not estimated. */
  minutes: number;
  done: boolean;
}

export interface Day {
  /** Most Important Tasks, capped at MAX_MITS. */
  mits: Task[];
}

/** A thought captured mid-sprint, to deal with later. */
export interface Parked extends Task {
  parkedAt: number;
}

/** `endsAt` is a wall-clock deadline while running and null while paused. */
export interface Timer {
  endsAt: number | null;
  remainingMs: number;
}

export interface Debrief {
  accomplished: string;
  /** 1 (drained) to 5 (great); 0 when not answered. */
  feeling: number;
  improve: string;
}

export interface Sprint {
  id: string;
  /** Local YYYY-MM-DD of the moment focus started. */
  day: string;
  /** Names of the MITs and LITs the sprint was for. */
  tasks: string[];
  goal: string;
  steps: Step[];
  /** The length the sprint aimed for; it may have run shorter or longer. */
  plannedMs: number;
  focusedMs: number;
  startedAt: number;
  endedAt: number;
  debrief: Debrief | null;
  tookBreak: boolean;
  /** Energy zone at the start. Absent on sprints logged before zones existed. */
  zone?: Zone;
}

/** The sprint in progress, from scoping until the brain break ends. */
export interface Session {
  phase: Phase;
  /** Ids of the MITs and LITs this sprint is for. */
  taskIds: string[];
  goal: string;
  steps: Step[];
  /** Ids of ticked distraction-checklist items. */
  cut: string[];
  /** Focus timer during `focus`, break timer during `break`. */
  timer: Timer | null;
  startedAt: number | null;
  /** Length of the running timer: the cap on a sprint, since focus counts up. */
  plannedMs: number;
  /** How long the sprint aims to run. Reaching it is a cue, not a stop. */
  targetMs: number;
  /** When the app was last seen open with this sprint running. */
  seenAt: number | null;
  /** Time that passed with the app closed or asleep, awaiting a keep-or-drop answer. */
  away: { since: number; ms: number } | null;
  /** Set once focus ends and the sprint is logged. */
  sprintId: string | null;
}

/** An untimed think-time session in progress; `startedAt` is null while the question is being written. */
export interface Thinking {
  question: string;
  notes: string;
  startedAt: number | null;
}

/** A short burst through the LIT list in progress, sized for a gap between classes. */
export interface LitSession {
  timer: Timer;
  startedAt: number;
  plannedMs: number;
  /** Ids of LITs already ticked when it began, so only new ticks count. */
  doneBefore: string[];
}

/** A finished LIT sprint. */
export interface LitSprint {
  id: string;
  day: string;
  startedAt: number;
  endedAt: number;
  /** Texts of the LITs ticked off during it. */
  finished: string[];
}

/** A finished think-time session. */
export interface Think {
  id: string;
  day: string;
  question: string;
  notes: string;
  startedAt: number;
  endedAt: number;
}

export interface Settings {
  /** Minutes of focus that make the day done. */
  dailyMinutes: number;
  focusMinutes: number;
  breakMinutes: number;
  sound: boolean;
  chronotype: Chronotype;
  /** Hour of day (0-23) when peak focus begins. */
  peakStart: number;
  /** Lead the Today page with the MIT list until the day's first sprint. */
  morningPrompt: boolean;
  /** Focus album volume, 0 to 1. */
  volume: number;
}

export interface Data {
  version: 1;
  /** Shape of this data. Code refuses to touch data in a newer format than it knows. */
  format: number;
  /** When the task lists, and when the settings, were last changed. The newest copy of each wins a merge. */
  stamps: { board: number; settings: number };
  /** When everything was last erased. Log entries from before it are dropped in a merge. */
  resetAt: number;
  settings: Settings;
  days: Record<string, Day>;
  /** Least Important Tasks: small admin that carries over until done. */
  lits: Task[];
  /** The parking lot: one list across days. */
  parking: Parked[];
  later: LaterItem[];
  sprints: Sprint[];
  thinks: Think[];
  litSprints: LitSprint[];
  session: Session | null;
  thinking: Thinking | null;
  litSprint: LitSession | null;
}
