<script lang="ts">
  let {
    checked,
    label,
    onchange,
  }: { checked: boolean; label: string; onchange: (checked: boolean) => void } = $props();
</script>

<button
  type="button"
  class="check"
  class:on={checked}
  role="checkbox"
  aria-checked={checked}
  aria-label={label}
  onclick={() => onchange(!checked)}
>
  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 8.4l2.6 2.6L12 5.4" /></svg>
</button>

<style>
  .check {
    appearance: none;
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    flex: none;
    padding: 0;
    border: 1.5px solid var(--faint);
    border-radius: 50%;
    background: transparent;
    transition:
      background-color 0.18s var(--ease),
      border-color 0.18s var(--ease),
      transform 0.12s var(--ease);
  }

  .check:hover {
    border-color: var(--accent);
  }

  .check:active {
    transform: scale(0.88);
  }

  .check.on {
    background: var(--accent);
    border-color: var(--accent);
  }

  svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: var(--accent-fg);
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-dasharray: 12;
    stroke-dashoffset: 12;
    transition: stroke-dashoffset 0.22s var(--ease);
  }

  .on svg {
    stroke-dashoffset: 0;
  }
</style>
