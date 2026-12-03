export type Phase = 'scope' | 'cut' | 'breathe' | 'focus' | 'debrief' | 'break';

export interface Task {
  id: string;
  text: string;
  done: boolean;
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
  /** Parking lot: thoughts captured mid-sprint to deal with later. */
  parking: Task[];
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
  mitId: string | null;
  goal: string;
  steps: Step[];
  plannedMs: number;
  focusedMs: number;
  startedAt: number;
  endedAt: number;
  /** True only when the focus timer ran to zero. */
  completed: boolean;
  debrief: Debrief | null;
  tookBreak: boolean;
}

/** The sprint in progress, from scoping until the brain break ends. */
export interface Session {
  phase: Phase;
  mitId: string | null;
  goal: string;
  steps: Step[];
  /** Ids of ticked distraction-checklist items. */
  cut: string[];
  /** Focus timer during `focus`, break timer during `break`. */
  timer: Timer | null;
  startedAt: number | null;
  plannedMs: number;
  /** Set once focus ends and the sprint is logged. */
  sprintId: string | null;
}

export interface Settings {
  sprintsPerDay: number;
  focusMinutes: number;
  breakMinutes: number;
  sound: boolean;
}

export interface Data {
  version: 1;
  settings: Settings;
  days: Record<string, Day>;
  sprints: Sprint[];
  session: Session | null;
}
