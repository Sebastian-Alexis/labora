# Labora

A focus sprint timer for studying. Live at [labora.sebastianalexis.com](https://labora.sebastianalexis.com).

The goal is two hours of real study a day, run as two focus sprints, and then stopping. Each sprint follows the F-O-C-U-S method from UC Berkeley's COGSCI 175:

1. **Scope**: write what you will finish, break it into small steps, and double your time estimate.
2. **Clear**: phone in another room, Do Not Disturb on, email and chat closed.
3. **Breathe**: three deep breaths and an intention.
4. **Focus**: a stopwatch that runs until you finish it, with a chime at your target (50 minutes by default). Stray thoughts go in the parking lot.
5. **Debrief**: what got done, how you feel, what to change next time.
6. **Break**: five minutes off-screen. Scrolling is not a break.

## Around the sprint

- **Today** holds up to three most important tasks (MITs), a list of least important tasks (LITs) for the gaps between classes, the parking lot, and the day's sprint tally. Until the first sprint of the day, the task list leads the page.
- **Every sprint is tied to tasks.** Scoping lets you pick any number of today's MITs and LITs, a goal typed from scratch joins today's MITs, and you tick tasks off during the sprint or in the debrief.
- **Energy windows.** Pick a chronotype and when your peak starts; Today shows whether you are in your peak, dip, or creative window, and scoping flags a sprint started during the dip.
- **The last debrief comes back.** Your answer to "how can the next sprint go better?" is shown when you scope the next one.
- **Later.** A backlog for tasks that matter but not today, folded away under the MITs. One click promotes an item into today's three; each item shows how long it has been waiting, and turns orange after two weeks. It has no due dates, priorities or folders on purpose.
- **Parking lot.** One list that carries across days. A thought that has waited overnight, or any thought once the day is done, asks for a home: LITs, an MIT, Later, or the bin.
- **Carry-over.** Unfinished MITs from earlier days are listed under today's and can be moved onto today or into Later. A task is moved, never copied, so it only ever appears in one place.
- **LIT sprint.** A 10, 15 or 20 minute burst through the LIT list for the gaps between classes: one click to start, tick tasks off, done. It has no scoping or debrief, and its minutes count toward the daily focus goal.
- **Think time.** An untimed session around one open question, for problems where you don't have a plan yet.
- **Group sprints.** Match a posted end time before starting, or copy yours to share.
- **Calendar blocks.** Settings exports a daily repeating block per sprint as an `.ics` file, starting at your peak.
- **Focus album.** Load one album's audio files in Settings and a small player appears at the bottom: play, back, forward, volume, and a progress line. It remembers the track and position between visits, loops at the end, and answers the Mac's media keys.

History shows your streak, past debriefs, and think-time notes.

## Data

Everything is stored in the browser's `localStorage`. There is no account and no server. Settings has export and import for backups or moving to another browser.

The focus album is stored separately in the browser's IndexedDB. The files are never uploaded and are not included in the backup.

## Install as an app

The site is a PWA and works offline. In Chrome, use the install icon in the address bar. In Safari on macOS, choose File, then Add to Dock.

## Development

```sh
npm install
npm run dev      # local dev server
npm test         # unit tests for the sprint logic
npm run check    # type-check
npm run deploy   # build and publish to Cloudflare (needs `wrangler login`)
```

Svelte 5, Vite, and TypeScript. The sprint state machine and stats live in `src/lib/sprint.ts`; each phase is a view in `src/views/`.
