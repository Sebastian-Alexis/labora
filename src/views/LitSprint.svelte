<script lang="ts">
  import Check from '../components/Check.svelte';
  import Ring from '../components/Ring.svelte';
  import { countdown, plural, timeOfDay } from '../lib/format';
  import { addLit, endLitSprint, litsFinished, remaining } from '../lib/sprint';
  import { clock, data } from '../lib/store.svelte';

  const sprint = $derived(data.litSprint);
  const left = $derived(sprint ? remaining(sprint.timer, clock.now) : 0);
  const finished = $derived(litsFinished(data));
  // What was already ticked before this sprint stays out of the way.
  const list = $derived(data.lits.filter((l) => !l.done || finished.includes(l)));

  let text = $state('');

  function submit(e: SubmitEvent) {
    e.preventDefault();
    if (addLit(data, text)) text = '';
  }
</script>

{#if sprint}
  <div class="stack lits">
    <div class="clock">
      <Ring progress={1 - left / sprint.plannedMs} size={150} stroke={7}>
        <div class="time num">{countdown(left)}</div>
      </Ring>
      <div>
        <h1>{list.length && finished.length === list.length ? 'All clear' : 'Small stuff, fast'}</h1>
        <p class="lede num">
          {plural(finished.length, 'task')} done{#if sprint.timer.endsAt !== null}. Ends at {timeOfDay(sprint.timer.endsAt)}{/if}.
        </p>
      </div>
    </div>

    <ul class="card rows">
      {#each list as lit (lit.id)}
        <li class="row">
          <Check checked={lit.done} label="Done: {lit.text}" onchange={(v) => (lit.done = v)} />
          <span class="text" class:struck={lit.done}>{lit.text}</span>
        </li>
      {/each}
      <li class="row">
        <span class="plus" aria-hidden="true">+</span>
        <form onsubmit={submit}>
          <input class="plain" aria-label="Add a least important task" placeholder="Add another small task" bind:value={text} />
        </form>
      </li>
    </ul>

    <div class="actions end">
      <button type="button" class="btn primary" onclick={() => endLitSprint(data, Date.now())}>Finish</button>
    </div>
  </div>
{/if}

<style>
  .clock {
    display: flex;
    align-items: center;
    gap: 22px;
    padding: 0 2px;
  }

  .time {
    font-family: var(--font-round);
    font-size: 34px;
    font-weight: 600;
    line-height: 1;
    letter-spacing: -0.02em;
  }

  form {
    flex: 1;
    display: flex;
    min-width: 0;
  }

  .end {
    justify-content: flex-end;
  }

  @media (max-width: 460px) {
    .clock {
      flex-direction: column;
      text-align: center;
    }
  }
</style>
