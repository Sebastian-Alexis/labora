<script lang="ts">
  import { fade, fly } from 'svelte/transition';
  import Player from './components/Player.svelte';
  import { chime, notify, primeAudio } from './lib/alert';
  import { countdown, trackTime } from './lib/format';
  import { elapsed, endFocus, endLitSprint, remaining } from './lib/sprint';
  import { clock, data, health } from './lib/store.svelte';
  // Loaded here so syncing starts with the app, not when Settings is opened.
  import './lib/sync.svelte';
  import type { Phase } from './lib/types';
  import Break from './views/Break.svelte';
  import Breathe from './views/Breathe.svelte';
  import Cut from './views/Cut.svelte';
  import Debrief from './views/Debrief.svelte';
  import Focus from './views/Focus.svelte';
  import LitSprint from './views/LitSprint.svelte';
  import History from './views/History.svelte';
  import Scope from './views/Scope.svelte';
  import Settings from './views/Settings.svelte';
  import Think from './views/Think.svelte';
  import Today from './views/Today.svelte';

  const TABS = [
    { id: 'today', label: 'Today' },
    { id: 'history', label: 'History' },
    { id: 'settings', label: 'Settings' },
  ] as const;
  type Tab = (typeof TABS)[number]['id'];

  const PHASES: { id: Phase; label: string }[] = [
    { id: 'scope', label: 'Scope' },
    { id: 'cut', label: 'Clear' },
    { id: 'breathe', label: 'Breathe' },
    { id: 'focus', label: 'Focus' },
    { id: 'debrief', label: 'Debrief' },
    { id: 'break', label: 'Break' },
  ];

  const motion = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;

  /** Fetch the newest version of the app, give it a moment to take over, then reload into it. */
  async function update() {
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      await registration?.update();
      const incoming = registration?.installing ?? registration?.waiting;
      if (incoming) {
        const { promise, resolve } = Promise.withResolvers<void>();
        incoming.addEventListener('statechange', () => incoming.state === 'activated' && resolve());
        setTimeout(resolve, 8000);
        await promise;
      }
    } finally {
      location.reload();
    }
  }

  let tab = $state<Tab>('today');
  const phase = $derived(data.session?.phase ?? null);
  const phaseIndex = $derived(PHASES.findIndex((p) => p.id === phase));
  const view = $derived(phase ?? (data.thinking ? 'think' : data.litSprint ? 'lits' : tab));
  const timer = $derived(data.session?.timer ?? data.litSprint?.timer ?? null);
  const left = $derived(timer ? remaining(timer, clock.now) : null);

  function signal(title: string, body: string) {
    if (data.settings.sound) chime();
    notify(title, body);
  }

  // Fire when a timer reaches zero. A focus timer that ran out while the app
  // was closed still has to be logged; a break that ended unseen stays quiet.
  let lastLeft: number | null = null;
  $effect(() => {
    const was = lastLeft;
    lastLeft = left;
    if (left !== 0) return;
    if (phase === 'focus') {
      endFocus(data, clock.now);
      signal('Sprint stopped', 'It reached four hours, the longest a sprint can run.');
    } else if (phase === 'break' && was !== null && was > 0) {
      signal('Break over', 'Ready when you are.');
    } else if (data.litSprint) {
      endLitSprint(data, clock.now);
      signal('LIT sprint over', 'Small stuff handled. Back to what matters.');
    }
  });

  // A sprint keeps running past its target; crossing it is only a cue.
  let lastSpent: number | null = null;
  $effect(() => {
    const s = data.session;
    const spent = s && phase === 'focus' ? elapsed(s, clock.now) : null;
    const was = lastSpent;
    lastSpent = spent;
    if (s && spent !== null && was !== null && was < s.targetMs && spent >= s.targetMs) {
      signal('Target reached', 'Finish when you are ready, or keep going.');
    }
  });

  $effect(() => {
    // A focus sprint reads as a stopwatch; breaks and LIT sprints count down.
    const stopwatch = phase === 'focus' && data.session ? elapsed(data.session, clock.now) : null;
    document.title =
      stopwatch !== null
        ? `${trackTime(stopwatch / 1000)} · Focus`
        : left === null
          ? 'Labora'
          : `${countdown(left)} · ${phase === 'break' ? 'Break' : 'LITs'}`;
  });
</script>

<svelte:window onpointerdown={primeAudio} onkeydown={primeAudio} />

<div class="app" data-tone={view === 'break' || view === 'think' ? 'break' : 'focus'}>
  <header>
    {#if phase}
      <ol class="trail" aria-label="Sprint progress" in:fade={{ duration: 200 * motion }}>
        {#each PHASES as p, i (p.id)}
          <li class:on={i === phaseIndex} class:past={i < phaseIndex} aria-current={i === phaseIndex ? 'step' : undefined}>
            {p.label}
          </li>
        {/each}
      </ol>
    {:else if view === 'think' || view === 'lits'}
      <p class="trail" in:fade={{ duration: 200 * motion }}><span class="on">{view === 'think' ? 'Think time' : 'LIT sprint'}</span></p>
    {:else}
      <nav class="tabs" style:--i={TABS.findIndex((t) => t.id === tab)} in:fade={{ duration: 200 * motion }}>
        <span class="thumb"></span>
        {#each TABS as t (t.id)}
          <button type="button" class:on={tab === t.id} aria-current={tab === t.id ? 'page' : undefined} onclick={() => (tab = t.id)}>
            {t.label}
          </button>
        {/each}
      </nav>
    {/if}
  </header>

  {#each health.notices as notice, i (notice)}
    <p class="note notice" role="status">
      <span>{notice}</span>
      <button type="button" class="btn ghost sm" onclick={() => health.notices.splice(i, 1)}>Dismiss</button>
    </p>
  {/each}

  {#if health.outdated}
    <section class="card stack outdated" role="alert">
      <h1>Reload to update</h1>
      <p class="lede">
        Your saved data comes from a newer version of Labora than the one running in this window. To keep it safe, nothing
        can be changed here until this window is on the new version.
      </p>
      <div><button type="button" class="btn primary" onclick={update}>Reload</button></div>
    </section>
  {:else}
  <main class="stage">
    {#key view}
      <section class="view" in:fly={{ y: 10, duration: 320 * motion, delay: 110 * motion }} out:fade={{ duration: 110 * motion }}>
        {#if view === 'today'}
          <Today />
        {:else if view === 'history'}
          <History />
        {:else if view === 'settings'}
          <Settings />
        {:else if view === 'scope'}
          <Scope />
        {:else if view === 'cut'}
          <Cut />
        {:else if view === 'breathe'}
          <Breathe />
        {:else if view === 'focus'}
          <Focus />
        {:else if view === 'debrief'}
          <Debrief />
        {:else if view === 'think'}
          <Think />
        {:else if view === 'lits'}
          <LitSprint />
        {:else}
          <Break />
        {/if}
      </section>
    {/key}
  </main>
  {/if}
</div>

<Player />

<style>
  .app {
    max-width: 620px;
    min-height: 100dvh;
    margin: 0 auto;
    padding: 18px 20px 104px;
  }

  header {
    display: grid;
    place-items: center;
    height: 40px;
    margin-bottom: 30px;
  }

  .tabs {
    position: relative;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    width: min(300px, 100%);
    padding: 3px;
    border-radius: 11px;
    background: var(--sunken);
  }

  .tabs button {
    appearance: none;
    position: relative;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--muted);
    font-size: 13px;
    font-weight: 550;
    transition: color 0.2s;
  }

  .tabs button.on {
    color: var(--fg);
  }

  .thumb {
    position: absolute;
    top: 3px;
    bottom: 3px;
    left: 3px;
    width: calc((100% - 6px) / 3);
    border-radius: 8px;
    background: var(--raised);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14);
    transform: translateX(calc(var(--i) * 100%));
    transition: transform 0.3s var(--ease);
  }

  .trail {
    display: flex;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
    color: var(--faint);
    font-size: 12.5px;
    font-weight: 550;
  }

  .trail li,
  .trail span {
    padding: 4px 10px;
    border-radius: 999px;
    transition:
      background-color 0.3s,
      color 0.3s;
  }

  .trail li.past {
    color: var(--muted);
  }

  .trail li.on,
  .trail span.on {
    background: var(--accent-soft);
    color: var(--accent);
  }

  .notice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;
  }

  .outdated {
    padding: 24px;
  }

  /* Outgoing and incoming views share one grid cell so they cross-fade in place. */
  .stage {
    display: grid;
  }

  .view {
    grid-area: 1 / 1;
    min-width: 0;
  }

  @media (max-width: 460px) {
    .trail {
      font-size: 11.5px;
    }

    .trail li {
      padding: 4px 6px;
    }
  }
</style>
