<script lang="ts">
  import { slide } from 'svelte/transition';
  import Check from '../components/Check.svelte';
  import Ring from '../components/Ring.svelte';
  import { windows, zoneAt } from '../lib/energy';
  import { age, FEELINGS, hourLabel, hourSpan, minutes, monthDay, plural, timeOfDay, weekday } from '../lib/format';
  import {
    addDays,
    addLater,
    addLit,
    addMit,
    beginSession,
    beginLitSprint,
    beginThinking,
    carryOver,
    daysSince,
    dayKey,
    dayStats,
    LIT_SPRINT_MINUTES,
    laterToMit,
    leftovers,
    leftoversToLater,
    MAX_MITS,
    mitToLater,
    park,
    parkedToLater,
    parkedToLit,
    parkedToMit,
    removeTask,
    staleParking,
    streak,
  } from '../lib/sprint';
  import { clock, data } from '../lib/store.svelte';
  import type { Task } from '../lib/types';

  const today = $derived(dayKey(clock.now));
  const tomorrow = $derived(addDays(today, 1));
  const mits = $derived(data.days[today]?.mits ?? []);
  const parking = $derived(data.days[today]?.parking ?? []);
  const sprints = $derived(data.sprints.filter((s) => s.day === today));
  const thinks = $derived(data.thinks.filter((t) => t.day === today));
  const litSprints = $derived(data.litSprints.filter((s) => s.day === today));
  const stats = $derived(dayStats(data.sprints, today, data.litSprints));
  const goal = $derived(data.settings.sprintsPerDay);
  const goalMet = $derived(stats.sprints >= goal);
  const run = $derived(streak(data.sprints, goal, today));
  const carry = $derived(mits.length === 0 ? leftovers(data, today) : null);
  const stale = $derived(staleParking(data, today));

  const win = $derived(windows(data.settings.peakStart));
  const zone = $derived(zoneAt(data.settings.peakStart, clock.now));
  const energy = $derived.by(() => {
    if (zone === 'peak') return `Peak hours until ${hourLabel(win.peak[1])}. Do your hardest work now.`;
    if (zone === 'dip') return `Energy dip until ${hourLabel(win.dip[1])}. Better for small tasks or a break.`;
    if (zone === 'creative') return `Creative window until ${hourLabel(win.creative[1])}. A good fit for think time.`;
    return `Peak hours are ${hourSpan(win.peak)}.`;
  });

  // The day is wrapping up once the sprint goal is met or the last window has closed.
  const dayOver = $derived(goalMet || new Date(clock.now).getHours() >= win.creative[1]);
  // Until the first sprint, the task list leads the page: plan before you start.
  const planFirst = $derived(data.settings.morningPrompt && sprints.length === 0);

  let newMit = $state('');
  let newLit = $state('');
  let newParked = $state('');
  let newLater = $state('');

  // The Later list stays folded away so it doesn't compete with today's three.
  let laterOpen = $state(false);
  /** Days after which a Later item is flagged as going stale. */
  const STALE_DAYS = 14;
  const oldest = $derived(Math.max(0, ...data.later.map((l) => daysSince(l.addedAt, clock.now))));
  const todayFull = $derived(mits.length >= MAX_MITS);

  // A ticked item lingers briefly, fading, so a mis-click can be undone; then
  // it leaves the list. Nothing is deleted: each list keeps its done items
  // behind a "Show n done" toggle.
  const FADE_MS = 4000;
  const collapse = { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180 };
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let fading = $state<string[]>([]);
  const show = $state({ mits: false, lits: false, parking: false });
  const onScreen = (item: Task) => !item.done || fading.includes(item.id);
  const tuckedAway = (list: Task[]) => list.filter((item) => !onScreen(item)).length;

  function tick(item: Task, done: boolean) {
    item.done = done;
    clearTimeout(timers.get(item.id));
    fading = fading.filter((id) => id !== item.id);
    if (!done) return;
    fading.push(item.id);
    timers.set(
      item.id,
      setTimeout(() => (fading = fading.filter((id) => id !== item.id)), FADE_MS),
    );
  }

  function start(mit: Task | null) {
    beginSession(data, mit ?? mits.find((m) => !m.done) ?? null);
  }

  function submitMit(e: SubmitEvent) {
    e.preventDefault();
    if (addMit(data, today, newMit)) newMit = '';
  }

  function submitLit(e: SubmitEvent) {
    e.preventDefault();
    if (addLit(data, newLit)) newLit = '';
  }

  function submitParked(e: SubmitEvent) {
    e.preventDefault();
    if (park(data, today, newParked)) newParked = '';
  }

  function submitLater(e: SubmitEvent) {
    e.preventDefault();
    if (addLater(data, newLater, Date.now())) newLater = '';
  }
</script>

{#snippet removeButton(list: { id: string }[], item: { id: string; text: string }, shown = false)}
  <button type="button" class="icon-btn" class:shown aria-label="Remove: {item.text}" title="Remove" onclick={() => removeTask(list, item.id)}>
    <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" /></svg>
  </button>
{/snippet}

<!-- A parked thought waiting for a home: small admin, real work for `target` day, the Later list, or nothing. -->
{#snippet triageRow(day: string, item: Task, target: string, targetLabel: string)}
  {@const full = (data.days[target]?.mits.length ?? 0) >= MAX_MITS}
  <li class="row">
    <span class="text">{item.text}</span>
    <button type="button" class="btn sm" title="Move to least important tasks" onclick={() => parkedToLit(data, day, item.id)}>LITs</button>
    <button
      type="button"
      class="btn sm"
      disabled={full}
      title={full ? `${targetLabel} already has ${MAX_MITS} tasks` : `Make it one of ${targetLabel.toLowerCase()}'s most important tasks`}
      onclick={() => parkedToMit(data, day, item.id, target)}
    >
      {targetLabel}
    </button>
    <button type="button" class="btn sm" title="Important, but not yet: keep it in Later" onclick={() => parkedToLater(data, day, item.id, Date.now())}>
      Later
    </button>
    {@render removeButton(data.days[day]?.parking ?? [], item, true)}
  </li>
{/snippet}

{#snippet mitCard()}
  <section class="card">
    <h2>{planFirst && mits.length === 0 ? "Start here: today's most important tasks" : 'Most important tasks'}</h2>
    <ul class="rows">
      {#each mits.filter((m) => show.mits || onScreen(m)) as mit (mit.id)}
        <li class="row" class:fading={fading.includes(mit.id)} out:slide={collapse}>
          <Check checked={mit.done} label="Done: {mit.text}" onchange={(v) => tick(mit, v)} />
          <input
            class="plain"
            class:struck={mit.done}
            aria-label="Task"
            bind:value={mit.text}
            onblur={() => {
              if (!mit.text.trim()) removeTask(mits, mit.id);
            }}
            onkeydown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
          {#if !mit.done}
            <button
              type="button"
              class="btn sm on-hover"
              class:shown={dayOver}
              title="Not today: move it to Later"
              onclick={() => mitToLater(data, today, mit.id, Date.now())}
            >
              Later
            </button>
            <button type="button" class="icon-btn" aria-label="Sprint on: {mit.text}" title="Sprint on this" onclick={() => start(mit)}>
              <svg class="solid" viewBox="0 0 14 14" aria-hidden="true"><path d="M4.5 3l6 4-6 4z" /></svg>
            </button>
          {/if}
          {@render removeButton(mits, mit)}
        </li>
      {/each}
      {#if mits.length < MAX_MITS}
        <li class="row">
          <span class="plus" aria-hidden="true">+</span>
          <form onsubmit={submitMit}>
            <input
              class="plain"
              aria-label="Add a most important task"
              placeholder={mits.length ? 'Add another' : 'What moves you forward today? Up to 3.'}
              bind:value={newMit}
            />
          </form>
        </li>
      {/if}
    </ul>
    {@render doneToggle('mits', tuckedAway(mits))}
    {#if carry}
      <div class="carry">
        <button type="button" class="btn" onclick={() => carryOver(data, today)}>
          Carry over {plural(carry.mits.length, 'unfinished task')} from {weekday(carry.day)}
        </button>
        <button type="button" class="btn" title="Keep them, but not for today" onclick={() => leftoversToLater(data, today, Date.now())}>
          Move to Later
        </button>
      </div>
    {/if}
  </section>

  <section class="card">
    <h2 class="later-head" class:open={laterOpen}>
      <button type="button" aria-expanded={laterOpen} onclick={() => (laterOpen = !laterOpen)}>
        <span>Later</span>
        <span class="summary num">
          {#if data.later.length}
            {plural(data.later.length, 'task')} · oldest {age(oldest)}
          {:else}
            Important, but not today
          {/if}
        </span>
        <svg class="chevron" viewBox="0 0 14 14" aria-hidden="true"><path d="M5 3l4 4-4 4" /></svg>
      </button>
    </h2>
    {#if laterOpen}
      <ul class="rows" transition:slide={collapse}>
        {#each data.later as item (item.id)}
          {@const days = daysSince(item.addedAt, clock.now)}
          <li class="row">
            <span class="bullet" aria-hidden="true"></span>
            <input
              class="plain"
              aria-label="Task for later"
              bind:value={item.text}
              onblur={() => {
                if (!item.text.trim()) removeTask(data.later, item.id);
              }}
              onkeydown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
            />
            <span class="age small num" class:stale={days >= STALE_DAYS} title="How long this has been waiting">{age(days)}</span>
            <button
              type="button"
              class="btn sm"
              disabled={todayFull}
              title={todayFull ? `Today already has ${MAX_MITS} tasks` : "Make it one of today's most important tasks"}
              onclick={() => laterToMit(data, item.id, today)}
            >
              Today
            </button>
            {@render removeButton(data.later, item, true)}
          </li>
        {/each}
        <li class="row">
          <span class="plus" aria-hidden="true">+</span>
          <form onsubmit={submitLater}>
            <input
              class="plain"
              aria-label="Add a task for later"
              placeholder={data.later.length ? 'Add another' : 'Matters, but not today. No dates, no priorities.'}
              bind:value={newLater}
            />
          </form>
        </li>
      </ul>
    {/if}
  </section>
{/snippet}

{#snippet doneToggle(list: 'mits' | 'lits' | 'parking', count: number)}
  {#if count}
    <button type="button" class="btn ghost sm done-toggle num" onclick={() => (show[list] = !show[list])}>
      {show[list] ? 'Hide' : 'Show'} {count} done
    </button>
  {/if}
{/snippet}

<div class="stack">
  <div class="heading">
    <div>
      <h1>{weekday(today)}</h1>
      <p class="lede">{monthDay(today)}</p>
      <p class="energy small" data-zone={zone}><span class="dot" aria-hidden="true"></span>{energy}</p>
    </div>
    {#if run > 0}
      <span class="streak num" title="Consecutive days you hit your sprint goal">{plural(run, 'day')} in a row</span>
    {/if}
  </div>

  {#if stale.length}
    <section class="card">
      <h2>Still parked from earlier</h2>
      <ul class="rows">
        {#each stale as { day, item } (item.id)}
          {@render triageRow(day, item, today, 'Today')}
        {/each}
      </ul>
    </section>
  {/if}

  {#if planFirst}
    {@render mitCard()}
  {/if}

  <section class="card hero">
    <div class="tally">
      <div class="slots" aria-hidden="true">
        {#each { length: Math.max(goal, stats.sprints) }, i}
          <Ring progress={i < stats.sprints ? 1 : 0} size={46} stroke={5}>
            {#if i < stats.sprints}
              <svg class="tick" viewBox="0 0 16 16"><path d="M4 8.4l2.6 2.6L12 5.4" /></svg>
            {:else}
              <span class="slot-n num">{i + 1}</span>
            {/if}
          </Ring>
        {/each}
      </div>
      <div>
        {#if goalMet}
          <p class="status">Done for today</p>
          <p class="muted small num">
            {plural(stats.sprints, 'sprint')}, {minutes(stats.focusedMs)} min of focus. Stop here. Rest is part of the method.
          </p>
        {:else}
          <p class="status num">{stats.sprints} of {goal} sprints</p>
          <p class="muted small num">
            {minutes(stats.focusedMs)} min focused · {plural(stats.breaks, 'brain break')}
          </p>
        {/if}
      </div>
    </div>
    <div class="hero-actions">
      {#if goalMet}
        <button type="button" class="btn ghost" onclick={() => start(null)}>Run an extra sprint</button>
      {:else}
        <button type="button" class="btn primary lg" onclick={() => start(null)}>
          Start sprint {stats.sprints + 1}
        </button>
      {/if}
      <button type="button" class="btn ghost" title="Untimed, for an open question you have no plan for yet" onclick={() => beginThinking(data)}>
        Think time
      </button>
    </div>
  </section>

  {#if !planFirst}
    {@render mitCard()}
  {/if}

  <section class="card">
    <div class="card-head">
      <h2>Least important tasks</h2>
      <div class="head-actions">
        {#if data.lits.some((l) => !l.done)}
          <span class="muted small">LIT sprint</span>
          {#each LIT_SPRINT_MINUTES as m (m)}
            <button type="button" class="btn sm num" title="Knock out small tasks for {m} minutes" onclick={() => beginLitSprint(data, m, Date.now())}>
              {m} min
            </button>
          {/each}
        {/if}
      </div>
    </div>
    <ul class="rows">
      {#each data.lits.filter((l) => show.lits || onScreen(l)) as lit (lit.id)}
        <li class="row" class:fading={fading.includes(lit.id)} out:slide={collapse}>
          <Check checked={lit.done} label="Done: {lit.text}" onchange={(v) => tick(lit, v)} />
          <input
            class="plain"
            class:struck={lit.done}
            aria-label="Small task"
            bind:value={lit.text}
            onblur={() => {
              if (!lit.text.trim()) removeTask(data.lits, lit.id);
            }}
            onkeydown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
          {@render removeButton(data.lits, lit)}
        </li>
      {/each}
      <li class="row">
        <span class="plus" aria-hidden="true">+</span>
        <form onsubmit={submitLit}>
          <input
            class="plain"
            aria-label="Add a least important task"
            placeholder={data.lits.length ? 'Add another' : 'Quick admin for the gaps between classes, not your peak hours.'}
            bind:value={newLit}
          />
        </form>
      </li>
    </ul>
    {@render doneToggle('lits', tuckedAway(data.lits))}
    {#if show.lits && tuckedAway(data.lits)}
      <button type="button" class="btn ghost sm done-toggle" onclick={() => (data.lits = data.lits.filter(onScreen))}>Clear done</button>
    {/if}
  </section>

  <section class="card">
    <h2>Parking lot</h2>
    {#if dayOver && parking.some((p) => !p.done)}
      <p class="muted small triage-hint">The day is wrapping up. Give each thought a home.</p>
    {/if}
    <ul class="rows">
      {#each parking.filter((p) => show.parking || onScreen(p)) as item (item.id)}
        {#if dayOver && !item.done}
          {@render triageRow(today, item, tomorrow, 'Tomorrow')}
        {:else}
          <li class="row" class:fading={fading.includes(item.id)} out:slide={collapse}>
            <Check checked={item.done} label="Dealt with: {item.text}" onchange={(v) => tick(item, v)} />
            <span class="text" class:struck={item.done}>{item.text}</span>
            {@render removeButton(parking, item)}
          </li>
        {/if}
      {/each}
      <li class="row">
        <span class="plus" aria-hidden="true">+</span>
        <form onsubmit={submitParked}>
          <input
            class="plain"
            aria-label="Park a thought"
            placeholder={parking.length ? 'Park another thought' : 'Stray thoughts go here, not into your sprint.'}
            bind:value={newParked}
          />
        </form>
      </li>
    </ul>
    {@render doneToggle('parking', tuckedAway(parking))}
  </section>

  {#if sprints.length || thinks.length || litSprints.length}
    <section class="card">
      <h2>Today so far</h2>
      <ul class="rows">
        {#each sprints as sprint (sprint.id)}
          <li class="row log">
            <span class="muted small num when">{timeOfDay(sprint.startedAt)}</span>
            <span class="text">{sprint.goal}</span>
            <span class="muted small num">
              {minutes(sprint.focusedMs)} min{sprint.completed ? '' : ', ended early'}{sprint.debrief?.feeling
                ? ` · ${FEELINGS[sprint.debrief.feeling - 1]}`
                : ''}
            </span>
          </li>
        {/each}
        {#each litSprints as run (run.id)}
          <li class="row log">
            <span class="muted small num when">{timeOfDay(run.startedAt)}</span>
            <span class="text">LIT sprint</span>
            <span class="muted small num">{plural(run.finished.length, 'task')} done · {minutes(run.endedAt - run.startedAt)} min</span>
          </li>
        {/each}
        {#each thinks as think (think.id)}
          <li class="row log">
            <span class="muted small num when">{timeOfDay(think.startedAt)}</span>
            <span class="text">{think.question}</span>
            <span class="muted small num">think time · {minutes(think.endedAt - think.startedAt)} min</span>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
</div>

<style>
  .heading {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
    padding: 0 2px 4px;
  }

  .energy {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 10px;
    color: var(--muted);
  }

  .energy .dot {
    width: 8px;
    height: 8px;
    flex: none;
    border-radius: 50%;
    background: var(--faint);
  }

  .energy[data-zone='peak'] .dot {
    background: var(--ember);
  }

  .energy[data-zone='creative'] .dot {
    background: var(--green);
  }

  .streak {
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--accent);
    font-size: 12.5px;
    font-weight: 600;
    white-space: nowrap;
  }

  .hero {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 20px;
  }

  .tally {
    display: flex;
    align-items: center;
    gap: 16px;
  }

  .slots {
    display: flex;
    gap: 8px;
  }

  .slot-n {
    color: var(--faint);
    font-size: 14px;
    font-weight: 600;
  }

  .tick {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: var(--accent);
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .status {
    font-size: 19px;
    font-weight: 650;
    letter-spacing: -0.01em;
  }

  .hero-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .hero-actions .primary {
    flex: 1;
  }

  .hero-actions .ghost {
    height: 46px;
  }

  form {
    flex: 1;
    display: flex;
    min-width: 0;
  }

  .carry {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
  }

  .carry .btn:first-child {
    flex: 1;
  }

  /* Shown on hover like the row's icon buttons, and always once the day is wrapping up. */
  .on-hover {
    opacity: 0;
  }

  .row:hover .on-hover,
  .on-hover:focus-visible,
  .on-hover.shown {
    opacity: 1;
  }

  @media (hover: none) {
    .on-hover {
      opacity: 1;
    }
  }

  .later-head {
    margin: 0;
  }

  .later-head.open {
    margin-bottom: 6px;
  }

  .later-head button {
    appearance: none;
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  .summary {
    flex: 1;
    min-width: 0;
    color: var(--faint);
    font-weight: 400;
  }

  .chevron {
    width: 14px;
    height: 14px;
    flex: none;
    fill: none;
    stroke: var(--faint);
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
    transition: transform 0.2s var(--ease);
  }

  .open .chevron {
    transform: rotate(90deg);
  }

  .bullet {
    width: 6px;
    height: 6px;
    margin: 0 7px;
    flex: none;
    border-radius: 50%;
    background: var(--faint);
  }

  .age {
    flex: none;
    color: var(--faint);
  }

  .age.stale {
    color: var(--accent);
  }

  .icon-btn .solid {
    fill: currentColor;
    stroke-width: 1;
  }

  /* Holds for a beat, then fades over the rest of FADE_MS. */
  .fading {
    animation: fade-away 4s ease-in forwards;
  }

  @keyframes fade-away {
    0%,
    35% {
      opacity: 1;
    }

    100% {
      opacity: 0;
    }
  }

  .done-toggle {
    margin-top: 6px;
  }

  .head-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .triage-hint {
    margin-bottom: 4px;
  }

  .log .when {
    width: 66px;
    flex: none;
  }

  .log {
    padding: 6px 0;
  }
</style>
