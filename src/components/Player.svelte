<script lang="ts">
  import { next, player, previous, toggle } from '../lib/album.svelte';
  import { trackTime } from '../lib/format';
  import { data } from '../lib/store.svelte';
</script>

{#if player.titles.length}
  <div class="player" role="group" aria-label="Focus album">
    <div class="buttons">
      <button type="button" aria-label="Previous track" title="Previous" onclick={previous}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M15.5 4.5v11L7 10zM5 4.5v11" /></svg>
      </button>
      <button type="button" class="main" aria-label={player.playing ? 'Pause' : 'Play'} title={player.playing ? 'Pause' : 'Play'} onclick={toggle}>
        {#if player.playing}
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6.5 4.5v11M13.5 4.5v11" /></svg>
        {:else}
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6.5 4l10 6-10 6z" /></svg>
        {/if}
      </button>
      <button type="button" aria-label="Next track" title="Next" onclick={next}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 4.5v11L13 10zM15 4.5v11" /></svg>
      </button>
    </div>

    <div class="now">
      <div class="line">
        {#if player.error}
          <span class="title error">{player.error}</span>
        {:else}
          <span class="title">{player.titles[player.index]}</span>
        {/if}
        <span class="count num">{player.index + 1} of {player.titles.length}</span>
        <span class="clock num">{trackTime(player.time)}{player.duration ? ` / ${trackTime(player.duration)}` : ''}</span>
      </div>
      <div class="progress" aria-hidden="true">
        <span style:width="{player.duration ? Math.min(100, (player.time / player.duration) * 100) : 0}%"></span>
      </div>
    </div>

    <input
      class="volume"
      type="range"
      min="0"
      max="1"
      step="0.01"
      aria-label="Volume"
      title="Volume"
      value={data.settings.volume}
      oninput={(e) => (data.settings.volume = e.currentTarget.valueAsNumber)}
    />
  </div>
{/if}

<style>
  .player {
    position: fixed;
    left: 50%;
    bottom: 16px;
    z-index: 10;
    display: flex;
    align-items: center;
    gap: 12px;
    width: min(580px, calc(100vw - 24px));
    padding: 8px 16px 8px 10px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface);
    box-shadow: var(--shadow);
    transform: translateX(-50%);
  }

  /* Frosted glass only where the browser can blur what is behind it and the
     user hasn't asked for less transparency; otherwise the bar stays solid. */
  @supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) {
    @media not (prefers-reduced-transparency: reduce) {
      .player {
        background: color-mix(in srgb, var(--surface) 82%, transparent);
        backdrop-filter: blur(20px) saturate(1.6);
        -webkit-backdrop-filter: blur(20px) saturate(1.6);
      }
    }
  }

  .buttons {
    display: flex;
    align-items: center;
    gap: 2px;
    flex: none;
  }

  button {
    appearance: none;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--muted);
    transition:
      background-color 0.15s,
      color 0.15s,
      transform 0.12s var(--ease);
  }

  button:hover {
    background: var(--sunken);
    color: var(--fg);
  }

  button:active {
    transform: scale(0.9);
  }

  button.main {
    width: 36px;
    height: 36px;
    color: var(--fg);
  }

  svg {
    width: 18px;
    height: 18px;
    fill: currentColor;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .now {
    display: flex;
    flex-direction: column;
    gap: 5px;
    flex: 1;
    min-width: 0;
  }

  .line {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
  }

  .clock {
    flex: none;
    margin-left: auto;
    color: var(--muted);
    font-size: 12px;
  }

  .progress {
    height: 3px;
    border-radius: 2px;
    background: var(--sunken);
    overflow: hidden;
  }

  .progress span {
    display: block;
    height: 100%;
    border-radius: 2px;
    background: var(--accent);
    transition: width 0.25s linear;
  }

  .title {
    overflow: hidden;
    font-size: 13.5px;
    font-weight: 550;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .title.error {
    color: var(--danger);
    font-weight: 500;
  }

  .count {
    flex: none;
    color: var(--faint);
    font-size: 12px;
  }

  .volume {
    width: 92px;
    flex: none;
    accent-color: var(--accent);
    cursor: default;
  }

  @media (max-width: 460px) {
    .count {
      display: none;
    }

    .volume {
      width: 64px;
    }
  }
</style>
