<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    progress,
    size = 280,
    stroke = 10,
    children,
  }: { progress: number; size?: number; stroke?: number; children?: Snippet } = $props();

  const r = $derived((size - stroke) / 2);
  const circumference = $derived(2 * Math.PI * r);
  const offset = $derived(circumference * (1 - Math.min(1, Math.max(0, progress))));
</script>

<div class="ring" style:--size="{size}px">
  <svg viewBox="0 0 {size} {size}" aria-hidden="true">
    <circle class="track" cx={size / 2} cy={size / 2} {r} stroke-width={stroke} />
    <circle
      class="bar"
      cx={size / 2}
      cy={size / 2}
      {r}
      stroke-width={stroke}
      stroke-dasharray={circumference}
      stroke-dashoffset={offset}
      transform="rotate(-90 {size / 2} {size / 2})"
    />
  </svg>
  <div class="inner">{@render children?.()}</div>
</div>

<style>
  .ring {
    position: relative;
    width: min(var(--size), 72vw);
    aspect-ratio: 1;
    flex: none;
  }

  svg {
    display: block;
    width: 100%;
    height: 100%;
  }

  circle {
    fill: none;
  }

  .track {
    stroke: var(--sunken);
  }

  /* The clock ticks every 250ms; a matching linear transition makes the arc glide. */
  .bar {
    stroke: var(--accent);
    stroke-linecap: round;
    transition:
      stroke-dashoffset 0.25s linear,
      stroke 0.4s;
  }

  .inner {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    align-content: center;
    text-align: center;
  }
</style>
