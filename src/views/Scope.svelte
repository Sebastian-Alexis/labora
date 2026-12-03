<script lang="ts">
  import { addStep, advance, dayKey, removeTask, retreat, selectMit } from '../lib/sprint';
  import { clock, data } from '../lib/store.svelte';

  const session = $derived(data.session);
  const mits = $derived((data.days[dayKey(clock.now)]?.mits ?? []).filter((m) => !m.done));
  const focusMinutes = $derived(data.settings.focusMinutes);
  const estimate = $derived((session?.steps ?? []).reduce((sum, step) => sum + step.minutes, 0));

  let text = $state('');
  let mins = $state('');

  function submitStep(e: SubmitEvent) {
    e.preventDefault();
    if (session && addStep(session, text, parseInt(mins, 10))) {
      text = '';
      mins = '';
    }
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) advance(data);
  }
</script>

<svelte:window {onkeydown} />

{#if session}
  <div class="stack">
    <div>
      <h1>Scope it</h1>
      <p class="lede">Write down what you will finish in this sprint, then break it into the smallest steps you can. One-minute steps count.</p>
    </div>

    <section class="card">
      <label class="label" for="goal">This sprint, I will finish</label>
      {#if mits.length}
        <div class="chips">
          {#each mits as mit (mit.id)}
            <button type="button" class="chip" class:on={session.mitId === mit.id} aria-pressed={session.mitId === mit.id} onclick={() => selectMit(session, mit)}>
              {mit.text}
            </button>
          {/each}
        </div>
      {/if}
      <input
        id="goal"
        class="field"
        placeholder="Recall and write out the Ch. 5 definitions, then check"
        bind:value={session.goal}
        {@attach (el) => el.focus({ preventScroll: true })}
      />
      <p class="muted small tip">Studying? Scope recall and self-testing. Rereading and highlighting barely work.</p>
    </section>

    <section class="card">
      <h2>Steps</h2>
      <ul class="rows">
        {#each session.steps as step (step.id)}
          <li class="row">
            <span class="dot" aria-hidden="true"></span>
            <input
              class="plain"
              aria-label="Step"
              bind:value={step.text}
              onblur={() => {
                if (!step.text.trim()) removeTask(session.steps, step.id);
              }}
            />
            {#if step.minutes}
              <span class="muted small num">{step.minutes} min</span>
            {/if}
            <button type="button" class="icon-btn" aria-label="Remove: {step.text}" title="Remove" onclick={() => removeTask(session.steps, step.id)}>
              <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" /></svg>
            </button>
          </li>
        {/each}
        <li class="row">
          <span class="plus" aria-hidden="true">+</span>
          <form onsubmit={submitStep}>
            <input class="plain" aria-label="Add a step" placeholder="Add a step" bind:value={text} />
            <input class="plain mins num" aria-label="Estimated minutes" placeholder="min" inputmode="numeric" maxlength="3" bind:value={mins} />
            <button type="submit" hidden>Add</button>
          </form>
        </li>
      </ul>
      {#if estimate > 0}
        <p class="estimate small num" class:over={estimate * 2 > focusMinutes}>
          You estimated {estimate} min. Plan for {estimate * 2}: estimates run about 2× short.
          {#if estimate * 2 > focusMinutes}
            That is more than one {focusMinutes}-minute sprint, so trim the scope.
          {/if}
        </p>
      {/if}
    </section>

    <div class="actions">
      <button type="button" class="btn ghost" onclick={() => retreat(data)}>Cancel</button>
      <button type="button" class="btn primary" disabled={!session.goal.trim()} onclick={() => advance(data)}>Continue</button>
    </div>
  </div>
{/if}

<style>
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 10px;
  }

  .chip {
    appearance: none;
    max-width: 100%;
    padding: 5px 12px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: transparent;
    color: var(--muted);
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    transition:
      background-color 0.15s,
      color 0.15s,
      border-color 0.15s;
  }

  .chip:hover {
    color: var(--fg);
  }

  .chip.on {
    border-color: transparent;
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 550;
  }

  .tip {
    margin-top: 10px;
  }

  .dot {
    width: 6px;
    height: 6px;
    margin: 0 7px;
    flex: none;
    border-radius: 50%;
    background: var(--faint);
  }

  form {
    flex: 1;
    display: flex;
    gap: 10px;
    min-width: 0;
  }

  .row .mins {
    flex: none;
    width: 44px;
    text-align: right;
  }

  .estimate {
    margin-top: 10px;
    padding: 9px 12px;
    border-radius: 10px;
    background: var(--sunken);
    color: var(--muted);
  }

  .estimate.over {
    background: var(--accent-soft);
    color: var(--accent);
  }
</style>
