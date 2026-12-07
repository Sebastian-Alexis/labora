<script lang="ts">
  import { FEELINGS, hours, minutes, plural, shortDate, timeOfDay, weekdayInitial } from '../lib/format';
  import { dayKey, dayStats, lastDays, streak } from '../lib/sprint';
  import { clock, data } from '../lib/store.svelte';

  const STRIP_DAYS = 14;

  const today = $derived(dayKey(clock.now));
  const goalMs = $derived(data.settings.dailyMinutes * 60_000);
  const strip = $derived(
    lastDays(today, STRIP_DAYS).map((day) => ({ day, stats: dayStats(data.sprints, day, data.litSprints) })),
  );
  const weekMs = $derived(strip.slice(-7).reduce((sum, d) => sum + d.stats.focusedMs, 0));
  const completed = $derived(data.sprints.filter((s) => s.completed).length);
  const days = $derived(
    [...new Set([...data.sprints, ...data.thinks, ...data.litSprints].map((x) => x.day))].sort().reverse(),
  );
</script>

<div class="stack">
  <div class="heading">
    <h1>History</h1>
  </div>

  <section class="card">
    <dl class="stats">
      <div>
        <dd class="num">{streak(data.sprints, data.litSprints, goalMs, today)}</dd>
        <dt>day streak</dt>
      </div>
      <div>
        <dd class="num">{hours(weekMs)}</dd>
        <dt>hours, last 7 days</dt>
      </div>
      <div>
        <dd class="num">{completed}</dd>
        <dt>sprints completed</dt>
      </div>
    </dl>

    <ol class="strip" aria-label="Focus time per day against your goal, last {STRIP_DAYS} days">
      {#each strip as { day, stats } (day)}
        <li class:today={day === today} title="{shortDate(day)}: {minutes(stats.focusedMs)} min">
          <span class="bar"><span class="fill" class:met={stats.focusedMs >= goalMs} style:height="{Math.min(1, stats.focusedMs / goalMs) * 100}%"></span></span>
          <span class="initial">{weekdayInitial(day)}</span>
        </li>
      {/each}
    </ol>
  </section>

  {#each days as day (day)}
    {@const stats = dayStats(data.sprints, day, data.litSprints)}
    <section class="card">
      <h2 class="num">{shortDate(day)} · {plural(stats.sprints, 'sprint')} · {minutes(stats.focusedMs)} min</h2>
      <ul class="rows">
        {#each data.sprints.filter((s) => s.day === day) as sprint (sprint.id)}
          <li class="entry">
            <div class="top">
              <span class="goal">{sprint.goal}</span>
              <span class="muted small num meta">
                {timeOfDay(sprint.startedAt)} · {minutes(sprint.focusedMs)} min{sprint.completed ? '' : ', ended early'}{sprint.zone ===
                'dip'
                  ? ', in your dip'
                  : ''}
              </span>
            </div>
            {#if sprint.debrief?.accomplished}
              <p class="detail"><span class="muted">Done:</span> {sprint.debrief.accomplished}</p>
            {/if}
            {#if sprint.debrief?.improve}
              <p class="detail"><span class="muted">Next time:</span> {sprint.debrief.improve}</p>
            {/if}
            {#if sprint.debrief?.feeling}
              <p class="detail"><span class="muted">Felt:</span> {FEELINGS[sprint.debrief.feeling - 1]}</p>
            {/if}
          </li>
        {/each}
        {#each data.litSprints.filter((s) => s.day === day) as run (run.id)}
          <li class="entry">
            <div class="top">
              <span class="goal">LIT sprint</span>
              <span class="muted small num meta">
                {timeOfDay(run.startedAt)} · {minutes(run.endedAt - run.startedAt)} min · {plural(run.finished.length, 'task')} done
              </span>
            </div>
            {#if run.finished.length}
              <p class="detail">{run.finished.join(' · ')}</p>
            {/if}
          </li>
        {/each}
        {#each data.thinks.filter((t) => t.day === day) as think (think.id)}
          <li class="entry">
            <div class="top">
              <span class="goal">{think.question}</span>
              <span class="muted small num meta">
                {timeOfDay(think.startedAt)} · think time, {minutes(think.endedAt - think.startedAt)} min
              </span>
            </div>
            {#if think.notes}
              <p class="detail notes">{think.notes}</p>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {:else}
    <p class="empty muted">No sprints yet. Your first one is {data.settings.focusMinutes} minutes away.</p>
  {/each}
</div>

<style>
  .heading {
    padding: 0 2px 4px;
  }

  .stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    margin: 0 0 18px;
  }

  dd {
    margin: 0;
    font-family: var(--font-round);
    font-size: 30px;
    font-weight: 650;
    line-height: 1.1;
    letter-spacing: -0.02em;
  }

  dt {
    color: var(--muted);
    font-size: 12.5px;
  }

  .strip {
    display: grid;
    grid-template-columns: repeat(14, 1fr);
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .strip li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }

  .bar {
    display: flex;
    align-items: flex-end;
    width: 100%;
    height: 44px;
    border-radius: 6px;
    background: var(--sunken);
    overflow: hidden;
  }

  .fill {
    width: 100%;
    background: color-mix(in srgb, var(--accent) 45%, transparent);
    transition: height 0.4s var(--ease);
  }

  .fill.met {
    background: var(--accent);
  }

  .initial {
    color: var(--faint);
    font-size: 11px;
    font-weight: 600;
  }

  .today .initial {
    color: var(--accent);
  }

  .entry {
    padding: 10px 0;
  }

  .entry + .entry {
    border-top: 1px solid var(--border);
  }

  .entry:first-child {
    padding-top: 2px;
  }

  .entry:last-child {
    padding-bottom: 2px;
  }

  .top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }

  .goal {
    font-weight: 550;
    overflow-wrap: anywhere;
  }

  .meta {
    flex: none;
  }

  .notes {
    white-space: pre-wrap;
  }

  .detail {
    margin-top: 3px;
    font-size: 13.5px;
    overflow-wrap: anywhere;
    user-select: text;
    -webkit-user-select: text;
    cursor: text;
  }

  .empty {
    padding: 28px 0;
    text-align: center;
  }
</style>
