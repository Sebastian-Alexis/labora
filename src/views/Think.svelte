<script lang="ts">
  import { timeOfDay } from '../lib/format';
  import { endThinking, startThinking } from '../lib/sprint';
  import { data } from '../lib/store.svelte';

  const thinking = $derived(data.thinking);

  function start(e: SubmitEvent) {
    e.preventDefault();
    startThinking(data, Date.now());
  }
</script>

{#if thinking && thinking.startedAt === null}
  <form class="stack" onsubmit={start}>
    <div>
      <h1>Think time</h1>
      <p class="lede">
        Sprints assume you already know the plan. For an open problem, drop the timer and the task list, and bring one question.
      </p>
    </div>

    <section class="card">
      <label class="label" for="question">The one question</label>
      <input
        id="question"
        class="field"
        placeholder="How should I structure the argument for this essay?"
        bind:value={thinking.question}
        {@attach (el) => el.focus({ preventScroll: true })}
      />
    </section>

    <ul class="card rows tips">
      <li class="row">Go somewhere else, or take a walk. Walking boosts creative thinking.</li>
      <li class="row">Let your mind wander. Insight shows up when your attention is idle.</li>
      <li class="row">Stuck? Stop and come back later. Your brain keeps working on it in the background.</li>
    </ul>

    <div class="actions">
      <button type="button" class="btn ghost" onclick={() => endThinking(data, Date.now())}>Cancel</button>
      <button type="submit" class="btn primary" disabled={!thinking.question.trim()}>Start thinking</button>
    </div>
  </form>
{:else if thinking?.startedAt}
  <div class="stack">
    <div class="open">
      <p class="muted small num">Started {timeOfDay(thinking.startedAt)} · no timer</p>
      <h1>{thinking.question}</h1>
    </div>

    <textarea
      class="field notes"
      aria-label="Notes"
      placeholder="Catch ideas here when they come. Otherwise, leave the screen."
      bind:value={thinking.notes}
    ></textarea>

    <div class="actions end">
      <button type="button" class="btn primary lg" onclick={() => endThinking(data, Date.now())}>Done thinking</button>
    </div>
  </div>
{/if}

<style>
  .tips .row {
    padding: 8px 0;
    color: var(--muted);
    font-size: 14px;
  }

  .open {
    padding: 12px 0 4px;
    text-align: center;
  }

  .open h1 {
    margin-top: 8px;
    text-wrap: balance;
  }

  textarea.notes {
    min-height: 220px;
  }

  .end {
    justify-content: flex-end;
  }
</style>
