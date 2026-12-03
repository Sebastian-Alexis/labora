<script lang="ts">
  import { primeAudio } from '../lib/alert';
  import { timeOfDay } from '../lib/format';
  import { groupEnd, retreat, startFocus } from '../lib/sprint';
  import { clock, data } from '../lib/store.svelte';

  const BREATHS = 3;
  const IN_MS = 4000;
  const OUT_MS = 6000;

  const mountedAt = Date.now();
  const elapsed = $derived(Math.max(0, clock.now - mountedAt));
  const breath = $derived(Math.floor(elapsed / (IN_MS + OUT_MS)));
  const finished = $derived(breath >= BREATHS);
  const cue = $derived(finished ? 'Ready' : elapsed % (IN_MS + OUT_MS) < IN_MS ? 'Breathe in' : 'Breathe out');

  // Group sprints share one end time: the leader posts it, everyone else matches it.
  let grouped = $state(false);
  let groupTime = $state('');
  const sharedEnd = $derived(grouped ? groupEnd(groupTime, clock.now) : null);
  const blocked = $derived(grouped && sharedEnd === null);

  function start() {
    if (blocked) return;
    primeAudio();
    startFocus(data, Date.now(), sharedEnd);
  }

  // Enter on a focused button already activates that button.
  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) start();
  }
</script>

<svelte:window {onkeydown} />

<div class="stack breathe">
  <div class="orb-wrap" aria-hidden="true">
    <div class="orb" style:--breaths={BREATHS} style:--cycle="{IN_MS + OUT_MS}ms"></div>
  </div>

  <div class="copy" aria-live="polite">
    <h1>{cue}</h1>
    <p class="lede num">
      {#if finished}
        For the next {data.settings.focusMinutes} minutes, only this:
      {:else}
        Breath {breath + 1} of {BREATHS}. Set an intention to focus.
      {/if}
    </p>
    <p class="goal">{data.session?.goal}</p>
  </div>

  <div class="group">
    {#if grouped}
      <label class="muted small" for="group-end">Group ends at</label>
      <input id="group-end" class="field" type="time" bind:value={groupTime} />
      <button type="button" class="btn ghost sm" onclick={() => (grouped = false)}>Use my own timer</button>
      {#if groupTime && blocked}
        <p class="note warn">Pick an end time 5 to 90 minutes from now.</p>
      {/if}
    {:else}
      <button type="button" class="btn ghost sm" onclick={() => (grouped = true)}>Sprinting with a group? Match their end time</button>
    {/if}
  </div>

  <div class="actions">
    <button type="button" class="btn ghost" onclick={() => retreat(data)}>Back</button>
    <button type="button" class="btn primary lg" disabled={blocked} onclick={start}>
      {sharedEnd === null ? `Start ${data.settings.focusMinutes}-minute sprint` : `Start sprint to ${timeOfDay(sharedEnd)}`}
    </button>
  </div>
</div>

<style>
  .breathe {
    align-items: center;
    gap: 28px;
    padding-top: 12px;
    text-align: center;
  }

  .orb-wrap {
    display: grid;
    place-items: center;
    width: 220px;
    height: 220px;
  }

  .orb {
    width: 200px;
    height: 200px;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--accent) 55%, white), var(--accent));
    box-shadow: 0 0 60px var(--accent-soft);
    transform: scale(0.55);
    opacity: 0.75;
    animation: breathe var(--cycle) ease-in-out var(--breaths) both;
  }

  /* 40% of the cycle inhaling, 60% exhaling: 4s in, 6s out. */
  @keyframes breathe {
    0%,
    100% {
      transform: scale(0.55);
      opacity: 0.75;
    }

    40% {
      transform: scale(1);
      opacity: 1;
    }
  }

  .goal {
    margin-top: 14px;
    font-size: 18px;
    font-weight: 600;
    text-wrap: balance;
  }

  .group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 10px;
    margin-top: -8px;
  }

  .group .field {
    width: auto;
    padding: 6px 10px;
  }

  .group .note {
    flex-basis: 100%;
  }

  .actions {
    align-self: stretch;
  }
</style>
