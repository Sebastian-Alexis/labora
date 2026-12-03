<script lang="ts">
  import Check from '../components/Check.svelte';
  import Ring from '../components/Ring.svelte';
  import { FEELINGS, minutes, monthDay, plural, timeOfDay, weekday } from '../lib/format';
  import {
    addMit,
    beginSession,
    carryOver,
    dayKey,
    dayStats,
    leftovers,
    MAX_MITS,
    park,
    removeTask,
    streak,
  } from '../lib/sprint';
  import { clock, data } from '../lib/store.svelte';
  import type { Task } from '../lib/types';

  const today = $derived(dayKey(clock.now));
  const mits = $derived(data.days[today]?.mits ?? []);
  const parking = $derived(data.days[today]?.parking ?? []);
  const sprints = $derived(data.sprints.filter((s) => s.day === today));
  const stats = $derived(dayStats(data.sprints, today));
  const goal = $derived(data.settings.sprintsPerDay);
  const goalMet = $derived(stats.sprints >= goal);
  const run = $derived(streak(data.sprints, goal, today));
  const carry = $derived(mits.length === 0 ? leftovers(data, today) : null);

  let newMit = $state('');
  let newParked = $state('');

  function start(mit: Task | null) {
    beginSession(data, mit ?? mits.find((m) => !m.done) ?? null);
  }

  function submitMit(e: SubmitEvent) {
    e.preventDefault();
    if (addMit(data, today, newMit)) newMit = '';
  }

  function submitParked(e: SubmitEvent) {
    e.preventDefault();
    if (park(data, today, newParked)) newParked = '';
  }
</script>

<div class="stack">
  <div class="heading">
    <div>
      <h1>{weekday(today)}</h1>
      <p class="lede">{monthDay(today)}</p>
    </div>
    {#if run > 0}
      <span class="streak num" title="Consecutive days you hit your sprint goal">{plural(run, 'day')} in a row</span>
    {/if}
  </div>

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
    {#if goalMet}
      <button type="button" class="btn ghost" onclick={() => start(null)}>Run an extra sprint</button>
    {:else}
      <button type="button" class="btn primary lg" onclick={() => start(null)}>
        Start sprint {stats.sprints + 1}
      </button>
    {/if}
  </section>

  <section class="card">
    <h2>Most important tasks</h2>
    <ul class="rows">
      {#each mits as mit (mit.id)}
        <li class="row">
          <Check checked={mit.done} label="Done: {mit.text}" onchange={(v) => (mit.done = v)} />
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
            <button type="button" class="icon-btn" aria-label="Sprint on: {mit.text}" title="Sprint on this" onclick={() => start(mit)}>
              <svg class="solid" viewBox="0 0 14 14" aria-hidden="true"><path d="M4.5 3l6 4-6 4z" /></svg>
            </button>
          {/if}
          <button type="button" class="icon-btn" aria-label="Remove: {mit.text}" title="Remove" onclick={() => removeTask(mits, mit.id)}>
            <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" /></svg>
          </button>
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
    {#if carry}
      <button type="button" class="btn carry" onclick={() => carryOver(data, today)}>
        Carry over {plural(carry.mits.length, 'unfinished task')} from {weekday(carry.day)}
      </button>
    {/if}
  </section>

  <section class="card">
    <h2>Parking lot</h2>
    <ul class="rows">
      {#each parking as item (item.id)}
        <li class="row">
          <Check checked={item.done} label="Dealt with: {item.text}" onchange={(v) => (item.done = v)} />
          <span class="text" class:struck={item.done}>{item.text}</span>
          <button type="button" class="icon-btn" aria-label="Remove: {item.text}" title="Remove" onclick={() => removeTask(parking, item.id)}>
            <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" /></svg>
          </button>
        </li>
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
  </section>

  {#if sprints.length}
    <section class="card">
      <h2>Today's sprints</h2>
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

  form {
    flex: 1;
    display: flex;
    min-width: 0;
  }

  .carry {
    width: 100%;
    margin-top: 10px;
  }

  .icon-btn .solid {
    fill: currentColor;
    stroke-width: 1;
  }

  .log .when {
    width: 66px;
    flex: none;
  }

  .log {
    padding: 6px 0;
  }
</style>
