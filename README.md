# Labora

A focus sprint timer for studying. Live at [labora.sebastianalexis.com](https://labora.sebastianalexis.com).

The goal is two hours of real study a day, run as two focus sprints, and then stopping. Each sprint follows the F-O-C-U-S method from UC Berkeley's COGSCI 175:

1. **Scope**: write what you will finish, break it into small steps, and double your time estimate.
2. **Clear**: phone in another room, Do Not Disturb on, email and chat closed.
3. **Breathe**: three deep breaths and an intention.
4. **Focus**: 50 minutes on one task. Stray thoughts go in the parking lot.
5. **Debrief**: what got done, how you feel, what to change next time.
6. **Break**: five minutes off-screen. Scrolling is not a break.

The Today page holds up to three most important tasks, the parking lot, and the day's sprint tally. History shows your streak and past debriefs.

## Data

Everything is stored in the browser's `localStorage`. There is no account and no server. Settings has export and import for backups or moving to another browser.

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
