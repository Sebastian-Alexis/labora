<script lang="ts">
  import Ring from '../components/Ring.svelte';
  import { countdown } from '../lib/format';
  import { endBreak, remaining } from '../lib/sprint';
  import { clock, data } from '../lib/store.svelte';

  const IDEAS = [
    { title: 'Water or a snack', why: 'Mild dehydration alone drags thinking down. Pick protein over sugar.' },
    { title: 'Move', why: 'Four-minute Tabata: 20 seconds all-out, 10 seconds rest, 8 rounds.' },
    { title: 'Get some light', why: 'Step outside or stand at a window.' },
    { title: 'Look at greenery', why: 'Under a minute of it restores focus. Plants count.' },
    { title: 'Close your eyes', why: 'Ten seconds or more. Let your mind go idle.' },
  ];

  const timer = $derived(data.session?.timer ?? null);
  const total = $derived(data.settings.breakMinutes * 60_000);
  const left = $derived(timer ? remaining(timer, clock.now) : 0);
</script>

<div class="stack break">
  <div class="copy">
    <h1>{left > 0 ? 'Brain break' : 'Break over'}</h1>
    <p class="lede">Stop taking in information. Stand up and leave the screen. Scrolling is not a break.</p>
  </div>

  <Ring progress={1 - left / total} size={200} stroke={8}>
    <div class="time num">{countdown(left)}</div>
  </Ring>

  <ul class="card rows ideas">
    {#each IDEAS as idea (idea.title)}
      <li class="row">
        <span class="title">{idea.title}</span>
        <span class="muted small why">{idea.why}</span>
      </li>
    {/each}
  </ul>

  <div class="actions">
    <button type="button" class="btn ghost" onclick={() => endBreak(data, false)}>Skip break</button>
    <button type="button" class="btn primary" onclick={() => endBreak(data, true)}>I took my break</button>
  </div>
</div>

<style>
  .break {
    align-items: center;
    gap: 24px;
  }

  .copy {
    text-align: center;
  }

  .time {
    font-family: var(--font-round);
    font-size: 46px;
    font-weight: 600;
    line-height: 1;
    letter-spacing: -0.02em;
  }

  .ideas {
    align-self: stretch;
  }

  .ideas .row {
    align-items: baseline;
    gap: 14px;
    padding: 9px 0;
  }

  .title {
    flex: none;
    width: 11.5em;
    font-weight: 600;
  }

  .why {
    flex: 1;
  }

  @media (max-width: 520px) {
    .ideas .row {
      flex-direction: column;
      gap: 0;
    }

    .title {
      width: auto;
    }
  }

  .actions {
    align-self: stretch;
  }
</style>
