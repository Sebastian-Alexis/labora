<script lang="ts">
  let {
    value,
    min,
    max,
    step,
    label,
    format = String,
    onchange,
  }: {
    value: number;
    min: number;
    max: number;
    step: number;
    label: string;
    format?: (value: number) => string;
    onchange: (value: number) => void;
  } = $props();
</script>

<div class="stepper" role="group" aria-label={label}>
  <button type="button" aria-label="Decrease {label}" disabled={value <= min} onclick={() => onchange(Math.max(min, value - step))}>
    <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 7h8" /></svg>
  </button>
  <span class="value num">{format(value)}</span>
  <button type="button" aria-label="Increase {label}" disabled={value >= max} onclick={() => onchange(Math.min(max, value + step))}>
    <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 7h8M7 3v8" /></svg>
  </button>
</div>

<style>
  .stepper {
    display: inline-flex;
    align-items: center;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
    overflow: hidden;
  }

  button {
    appearance: none;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--muted);
    transition: background-color 0.15s;
  }

  button:hover {
    background: var(--sunken);
    color: var(--fg);
  }

  button:disabled {
    opacity: 0.3;
    pointer-events: none;
  }

  svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
  }

  .value {
    min-width: 64px;
    padding: 0 4px;
    text-align: center;
    font-weight: 550;
  }
</style>
