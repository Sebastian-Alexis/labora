<script lang="ts">
  import Check from '../components/Check.svelte';
  import Ring from '../components/Ring.svelte';
  import { minutes, plural, timeOfDay, trackTime } from '../lib/format';
  import { elapsed, endFocus, park, resolveAway, sessionTasks, togglePause } from '../lib/sprint';
  import { clock, data } from '../lib/store.svelte';

  const session = $derived(data.session);
  const timer = $derived(session?.timer ?? null);
  const spent = $derived(session ? elapsed(session, clock.now) : 0);
  const target = $derived(session?.targetMs ?? 0);
  const paused = $derived(timer?.endsAt === null);
  const tasks = $derived(session ? sessionTasks(data, session) : []);
  const parked = $derived(data.parking.filter((p) => !p.done).length);

  let thought = $state('');
  let confirming = $state(false);
  let copied = $state(false);

  // For group sprints: the leader posts when the sprint is due to end.
  async function copyEnd() {
    await navigator.clipboard.writeText(`Focus sprint ends at ${timeOfDay(Date.now() + target - spent)}`);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }

  function submitThought(e: SubmitEvent) {
    e.preventDefault();
    if (park(data, thought, Date.now())) thought = '';
  }

  function onkeydown(e: KeyboardEvent) {
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement;
    if (e.key === ' ' && !typing) {
      e.preventDefault();
      togglePause(data, Date.now());
    }
  }
</script>

<svelte:window {onkeydown} />

{#if session && timer}
  <div class="stack focus">
    <p class="goal">{session.goal}</p>

    {#if session.away}
      <div class="note warn away" role="alert">
        <p class="num">
          Labora was closed or asleep for {minutes(session.away.ms)} min, from {timeOfDay(session.away.since)}. Were you working?
        </p>
        <div class="away-actions">
          <button type="button" class="btn sm" onclick={() => resolveAway(data, true)}>Yes, count it</button>
          <button type="button" class="btn sm" onclick={() => resolveAway(data, false)}>No, take it off</button>
        </div>
      </div>
    {/if}

    <Ring progress={Math.min(1, spent / target)} size={290} stroke={9}>
      <!-- A stopwatch: it counts up until the sprint is finished by hand. -->
      <div class="time num" class:paused>{trackTime(spent / 1000)}</div>
      <div class="muted small num">
        {#if paused}
          Paused
        {:else if spent < target}
          aiming for {minutes(target)} min · {timeOfDay(clock.now + target - spent)}
        {:else}
          past your {minutes(target)} min target · finish when ready
        {/if}
      </div>
    </Ring>

    {#if tasks.length > 1 || session.steps.length}
      <ul class="card rows steps">
        {#if tasks.length > 1}
          {#each tasks as task (task.id)}
            <li class="row">
              <Check checked={task.done} label="Done: {task.text}" onchange={(v) => (task.done = v)} />
              <span class="text task" class:struck={task.done}>{task.text}</span>
            </li>
          {/each}
        {/if}
        {#each session.steps as step (step.id)}
          <li class="row">
            <Check checked={step.done} label="Done: {step.text}" onchange={(v) => (step.done = v)} />
            <span class="text" class:struck={step.done}>{step.text}</span>
          </li>
        {/each}
      </ul>
    {/if}

    <form class="park" onsubmit={submitThought}>
      <input class="field" aria-label="Park a thought" placeholder="Stray thought? Park it here and get back to work." bind:value={thought} />
      {#if parked}
        <p class="muted small num">{plural(parked, 'thought')} parked for later</p>
      {/if}
    </form>

    <div class="controls">
      {#if confirming}
        <span class="muted small">End this sprint now?</span>
        <button type="button" class="btn" onclick={() => (confirming = false)}>Keep going</button>
        <button type="button" class="btn danger" onclick={() => endFocus(data, Date.now())}>End sprint</button>
      {:else}
        <button type="button" class="btn ghost" onclick={() => togglePause(data, Date.now())}>
          {paused ? 'Resume' : 'Pause'}
        </button>
        {#if !paused && spent < target}
          <button type="button" class="btn ghost" title="Share with a group so everyone ends together" onclick={copyEnd}>
            {copied ? 'Copied' : 'Copy end time'}
          </button>
        {/if}
        <button type="button" class="btn ghost" onclick={() => (confirming = true)}>Finish</button>
      {/if}
    </div>
  </div>
{/if}

<style>
  .focus {
    align-items: center;
    gap: 22px;
  }

  .away {
    align-self: stretch;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .away-actions {
    display: flex;
    gap: 6px;
  }

  .task {
    font-weight: 600;
  }

  .goal {
    max-width: 30ch;
    font-size: 19px;
    font-weight: 600;
    letter-spacing: -0.01em;
    text-align: center;
    text-wrap: balance;
  }

  .time {
    font-family: var(--font-round);
    font-size: 68px;
    font-weight: 600;
    line-height: 1;
    letter-spacing: -0.02em;
    transition: opacity 0.3s;
  }

  .time.paused {
    opacity: 0.45;
  }

  .steps,
  .park {
    align-self: stretch;
  }

  .park p {
    margin-top: 8px;
    text-align: center;
  }

  .controls {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 36px;
  }
</style>
