<script lang="ts">
  import Check from '../components/Check.svelte';
  import { FEELINGS, minutes } from '../lib/format';
  import { saveDebrief, sessionSprint, sessionTasks } from '../lib/sprint';
  import { data } from '../lib/store.svelte';

  const sprint = $derived(sessionSprint(data));
  // Tasks the sprint was for that weren't already ticked off during it.
  const open = $derived(data.session ? sessionTasks(data, data.session).filter((t) => !t.done) : []);
  const stepsDone = $derived(sprint?.steps.filter((s) => s.done).length ?? 0);

  let accomplished = $state('');
  let feeling = $state(0);
  let improve = $state('');
  let doneIds = $state<string[]>([]);

  function save() {
    saveDebrief(data, { accomplished, feeling, improve }, doneIds, Date.now());
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save();
  }
</script>

<svelte:window {onkeydown} />

{#if sprint}
  <div class="stack">
    <div>
      <h1>Sprint done</h1>
      <p class="lede num">
        {minutes(sprint.focusedMs)} min of focus{sprint.steps.length ? ` · ${stepsDone} of ${sprint.steps.length} steps done` : ''}. Two minutes to debrief, then a real break.
      </p>
    </div>

    <section class="card stack">
      <div>
        <label class="label" for="accomplished">What did you accomplish?</label>
        <textarea id="accomplished" class="field" bind:value={accomplished} {@attach (el) => el.focus({ preventScroll: true })}></textarea>
      </div>

      <div>
        <span class="label" id="feeling-label">How do you feel?</span>
        <div class="feelings" role="radiogroup" aria-labelledby="feeling-label">
          {#each FEELINGS as label, i (label)}
            <button type="button" role="radio" aria-checked={feeling === i + 1} class:on={feeling === i + 1} onclick={() => (feeling = feeling === i + 1 ? 0 : i + 1)}>
              {label}
            </button>
          {/each}
        </div>
      </div>

      <div>
        <label class="label" for="improve">How can the next sprint go better?</label>
        <textarea id="improve" class="field" bind:value={improve}></textarea>
      </div>

      {#each open as task (task.id)}
        {@const on = doneIds.includes(task.id)}
        <div class="mit">
          <Check
            checked={on}
            label="Mark task done: {task.text}"
            onchange={(v) => (doneIds = v ? [...doneIds, task.id] : doneIds.filter((id) => id !== task.id))}
          />
          <span>Finished <strong>{task.text}</strong></span>
        </div>
      {/each}
    </section>

    <div class="actions end">
      <button type="button" class="btn primary lg" onclick={save}>Take a brain break</button>
    </div>
  </div>
{/if}

<style>
  .feelings {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 6px;
  }

  .feelings button {
    appearance: none;
    height: 36px;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: transparent;
    color: var(--muted);
    font-size: 13px;
    font-weight: 550;
    transition:
      background-color 0.15s,
      color 0.15s,
      border-color 0.15s,
      transform 0.12s var(--ease);
  }

  .feelings button:hover {
    color: var(--fg);
  }

  .feelings button:active {
    transform: scale(0.96);
  }

  .feelings button.on {
    border-color: transparent;
    background: var(--accent-soft);
    color: var(--accent);
  }

  .mit {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .end {
    justify-content: flex-end;
  }
</style>
