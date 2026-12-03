<script lang="ts">
  let { on, label, onchange }: { on: boolean; label: string; onchange: (on: boolean) => void } = $props();
</script>

<button type="button" class="switch" class:on role="switch" aria-checked={on} aria-label={label} onclick={() => onchange(!on)}>
  <span></span>
</button>

<style>
  .switch {
    appearance: none;
    width: 42px;
    height: 26px;
    flex: none;
    padding: 2px;
    border: 0;
    border-radius: 999px;
    background: var(--faint);
    transition: background-color 0.2s;
  }

  .switch.on {
    background: var(--accent);
  }

  span {
    display: block;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
    transition: transform 0.22s var(--ease);
  }

  .on span {
    transform: translateX(16px);
  }
</style>
