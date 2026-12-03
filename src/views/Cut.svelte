<script lang="ts">
  import Check from '../components/Check.svelte';
  import { advance, dayKey, retreat } from '../lib/sprint';
  import { data } from '../lib/store.svelte';

  const ITEMS = [
    { id: 'phone', title: 'Phone in another room', why: 'Face-down on the desk still costs you working memory.' },
    { id: 'dnd', title: 'Do Not Disturb on', why: 'No banners, no badges.' },
    { id: 'inbox', title: 'Email and chat closed', why: 'Log out. Messages get batched for later.' },
    { id: 'sound', title: 'Headphones or silence', why: 'If you play music, replay the same instrumental playlist.' },
    { id: 'people', title: 'People nearby know', why: 'Tell them you are sprinting and when you will be back.' },
  ];

  const session = $derived(data.session);

  function toggle(id: string, on: boolean) {
    if (!session) return;
    if (on) session.cut.push(id);
    else session.cut = session.cut.filter((x) => x !== id);
  }

  function next() {
    advance(data, dayKey(Date.now()));
  }

  // Enter on a focused button already activates that button.
  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) next();
  }
</script>

<svelte:window {onkeydown} />

{#if session}
  <div class="stack">
    <div>
      <h1>Cut distractions</h1>
      <p class="lede">Every switch away from the task costs you. Take one minute to make switching impossible.</p>
    </div>

    <ul class="card rows">
      {#each ITEMS as item (item.id)}
        {@const on = session.cut.includes(item.id)}
        <li class="row">
          <Check checked={on} label={item.title} onchange={(v) => toggle(item.id, v)} />
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
          <div class="item" onclick={() => toggle(item.id, !on)}>
            <p class="title">{item.title}</p>
            <p class="muted small">{item.why}</p>
          </div>
        </li>
      {/each}
    </ul>

    <div class="actions">
      <button type="button" class="btn ghost" onclick={() => retreat(data)}>Back</button>
      <button type="button" class="btn primary" onclick={next}>Continue</button>
    </div>
  </div>
{/if}

<style>
  .row {
    align-items: flex-start;
    padding: 12px 0;
  }

  .row:first-child {
    padding-top: 2px;
  }

  .row:last-child {
    padding-bottom: 2px;
  }

  .item {
    flex: 1;
  }

  .title {
    font-weight: 550;
    line-height: 20px;
  }
</style>
