<script lang="ts">
  import { windows, zoneAt } from '../lib/energy';
  import { hourSpan } from '../lib/format';
  import { addStep, advance, dayKey, lastLesson, MAX_MITS, removeTask, retreat, sessionTasks, toggleTask } from '../lib/sprint';
  import { clock, data } from '../lib/store.svelte';

  const session = $derived(data.session);
  const today = $derived(dayKey(clock.now));
  const todayMits = $derived(data.days[today]?.mits ?? []);
  const picked = $derived(session ? sessionTasks(data, session) : []);
  const openMits = $derived(todayMits.filter((m) => !m.done));
  const openLits = $derived(data.lits.filter((l) => !l.done));
  const focusMinutes = $derived(data.settings.focusMinutes);
  const estimate = $derived((session?.steps ?? []).reduce((sum, step) => sum + step.minutes, 0));
  const lesson = $derived(lastLesson(data.sprints));
  const win = $derived(windows(data.settings.peakStart));
  const inDip = $derived(zoneAt(data.settings.peakStart, clock.now) === 'dip');

  let text = $state('');
  let mins = $state('');

  function submitStep(e: SubmitEvent) {
    e.preventDefault();
    if (session && addStep(session, text, parseInt(mins, 10))) {
      text = '';
      mins = '';
    }
  }

  function next() {
    advance(data, dayKey(Date.now()));
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) next();
  }
</script>

<svelte:window {onkeydown} />

{#if session}
  <div class="stack">
    <div>
      <h1>Scope it</h1>
      <p class="lede">Write down what you will finish in this sprint, then break it into the smallest steps you can. One-minute steps count.</p>
    </div>

    {#if inDip}
      <p class="note warn">
        You're in your {hourSpan(win.dip)} dip. Analytical work goes better in your {hourSpan(win.peak)} peak; small tasks or a
        break fit this window better.
      </p>
    {/if}

    {#if lesson}
      <p class="note"><strong>Last sprint, you said:</strong> {lesson}</p>
    {/if}

    <section class="card">
      {#if openMits.length || openLits.length}
        <span class="label" id="task-label">What is this sprint for? Pick as many as you like.</span>
        <div class="chips" role="group" aria-labelledby="task-label">
          {#each [...openMits, ...openLits] as task (task.id)}
            {@const on = session.taskIds.includes(task.id)}
            <button type="button" class="chip" class:on role="checkbox" aria-checked={on} onclick={() => toggleTask(data, session, task.id)}>
              {task.text}{#if openLits.includes(task)}<span class="kind">LIT</span>{/if}
            </button>
          {/each}
        </div>
      {/if}
      <label class="label" for="goal">This sprint, I will finish</label>
      <input
        id="goal"
        class="field"
        placeholder="Recall and write out the Ch. 5 definitions, then check"
        bind:value={session.goal}
        {@attach (el) => el.focus({ preventScroll: true })}
      />
      <p class="muted small tip">
        {#if !picked.length && todayMits.length < MAX_MITS}
          Not one of today's tasks yet, so it will be added to them.
        {:else if !picked.length}
          Today already has {MAX_MITS} tasks, so this sprint won't count toward one.
        {/if}
        Studying? Scope recall and self-testing. Rereading and highlighting barely work.
      </p>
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
            <input
              class="plain mins num"
              aria-label="Minutes for: {step.text}"
              placeholder="min"
              inputmode="numeric"
              maxlength="3"
              value={step.minutes || ''}
              oninput={(e) => {
                const n = parseInt(e.currentTarget.value, 10);
                step.minutes = n > 0 ? n : 0;
              }}
              onkeydown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
            />
            {#if step.minutes}
              <span class="muted small">min</span>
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
        <p class="note estimate num" class:warn={estimate * 2 > focusMinutes}>
          You estimated {estimate} min. Plan for {estimate * 2}: estimates run about 2× short.
          {#if estimate * 2 > focusMinutes}
            That is more than one {focusMinutes}-minute sprint, so trim the scope.
          {/if}
        </p>
      {/if}
    </section>

    <div class="actions">
      <button type="button" class="btn ghost" onclick={() => retreat(data)}>Cancel</button>
      <button type="button" class="btn primary" disabled={!session.goal.trim()} onclick={next}>Continue</button>
    </div>
  </div>
{/if}

<style>
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 14px;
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

  .kind {
    margin-left: 6px;
    font-size: 10.5px;
    font-weight: 650;
    letter-spacing: 0.04em;
    opacity: 0.6;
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
  }
</style>
