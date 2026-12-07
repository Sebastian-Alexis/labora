<script lang="ts">
  import Stepper from '../components/Stepper.svelte';
  import Switch from '../components/Switch.svelte';
  import { chime, notificationsSupported, primeAudio } from '../lib/alert';
  import { sprintBlocksIcs } from '../lib/calendar';
  import { CHRONOTYPES, windows } from '../lib/energy';
  import { hourLabel, hourSpan, span } from '../lib/format';
  import { player, removeAlbum, setAlbum } from '../lib/album.svelte';
  import { dayKey, emptyData, LIMITS } from '../lib/sprint';
  import { data, exportJson, importJson, replaceData } from '../lib/store.svelte';

  const win = $derived(windows(data.settings.peakStart));
  const asMinutes = (v: number) => `${v} min`;

  let permission = $state(notificationsSupported ? Notification.permission : 'denied');
  let importError = $state('');
  let erasing = $state(false);
  let picker: HTMLInputElement;
  let albumPicker: HTMLInputElement;
  let albumError = $state('');

  async function chooseAlbum() {
    const files = [...(albumPicker.files ?? [])];
    albumPicker.value = '';
    if (!files.length) return;
    try {
      await setAlbum(files);
      albumError = '';
    } catch (e) {
      albumError = e instanceof Error ? e.message : 'Could not store those files.';
    }
  }

  function download(name: string, type: string, content: string) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importFile() {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file) return;
    try {
      importJson(await file.text());
      importError = '';
    } catch (e) {
      importError = e instanceof Error ? e.message : 'Could not read that file.';
    }
  }

  function erase() {
    replaceData(emptyData());
    erasing = false;
  }
</script>

<div class="stack">
  <div class="heading">
    <h1>Settings</h1>
  </div>

  <section class="card">
    <h2>Sprint</h2>
    <div class="setting">
      <span>Daily focus goal</span>
      <Stepper label="daily focus goal" format={span} value={data.settings.dailyMinutes} {...LIMITS.dailyMinutes} onchange={(v) => (data.settings.dailyMinutes = v)} />
    </div>
    <div class="setting">
      <span>Sprint target</span>
      <Stepper label="sprint target" format={asMinutes} value={data.settings.focusMinutes} {...LIMITS.focusMinutes} onchange={(v) => (data.settings.focusMinutes = v)} />
    </div>
    <div class="setting">
      <span>Break length</span>
      <Stepper label="break length" format={asMinutes} value={data.settings.breakMinutes} {...LIMITS.breakMinutes} onchange={(v) => (data.settings.breakMinutes = v)} />
    </div>
    <div class="setting">
      <span>Lead Today with your task list until the first sprint</span>
      <Switch label="Lead Today with your task list until the first sprint" on={data.settings.morningPrompt} onchange={(v) => (data.settings.morningPrompt = v)} />
    </div>
  </section>

  <section class="card">
    <h2>Energy</h2>
    <div class="setting">
      <span id="chronotype-label">Chronotype</span>
      <div class="segments" role="radiogroup" aria-labelledby="chronotype-label">
        {#each CHRONOTYPES as type (type.id)}
          <button
            type="button"
            role="radio"
            aria-checked={data.settings.chronotype === type.id}
            class:on={data.settings.chronotype === type.id}
            onclick={() => {
              data.settings.chronotype = type.id;
              data.settings.peakStart = type.peakStart;
            }}
          >
            {type.label}
          </button>
        {/each}
      </div>
    </div>
    <div class="setting">
      <span>Peak starts at</span>
      <Stepper label="peak start" format={hourLabel} value={data.settings.peakStart} {...LIMITS.peakStart} onchange={(v) => (data.settings.peakStart = v)} />
    </div>
    <p class="muted small about">
      Peak {hourSpan(win.peak)} for analytical work, dip {hourSpan(win.dip)} for small tasks and breaks, creative {hourSpan(win.creative)}.
    </p>
    <div class="setting">
      <span>Daily sprint blocks for your calendar</span>
      <button
        type="button"
        class="btn"
        onclick={() => download('labora-sprints.ics', 'text/calendar', sprintBlocksIcs(data.settings, dayKey(Date.now()), Date.now()))}
      >
        Download .ics
      </button>
    </div>
  </section>

  <section class="card">
    <h2>Focus album</h2>
    <p class="muted small about">
      One album, played start to finish in file-name order, from the player at the bottom of the window. The files stay in this
      browser on this device; they are not uploaded and are not part of the backup.
    </p>
    <div class="setting">
      <span class="num">{player.titles.length ? `${player.titles.length} tracks loaded` : 'No album loaded'}</span>
      <div class="inline">
        {#if player.titles.length}
          <button type="button" class="btn danger" onclick={removeAlbum}>Remove</button>
        {/if}
        <button type="button" class="btn" onclick={() => albumPicker.click()}>{player.titles.length ? 'Replace' : 'Choose files'}</button>
        <input type="file" accept="audio/*,.flac,.m4a,.opus" multiple hidden bind:this={albumPicker} onchange={chooseAlbum} />
      </div>
    </div>
    {#if albumError}
      <p class="error small" role="alert">{albumError}</p>
    {/if}
  </section>

  <section class="card">
    <h2>Alerts</h2>
    <div class="setting">
      <span>Chime when a timer ends</span>
      <div class="inline">
        {#if data.settings.sound}
          <button
            type="button"
            class="btn ghost"
            onclick={() => {
              primeAudio();
              chime();
            }}>Test</button
          >
        {/if}
        <Switch label="Chime when a timer ends" on={data.settings.sound} onchange={(v) => (data.settings.sound = v)} />
      </div>
    </div>
    <div class="setting">
      <span>Notification when a timer ends</span>
      {#if !notificationsSupported}
        <span class="muted small">Not supported here</span>
      {:else if permission === 'granted'}
        <span class="muted small">On</span>
      {:else if permission === 'denied'}
        <span class="muted small">Blocked in browser settings</span>
      {:else}
        <button type="button" class="btn" onclick={async () => (permission = await Notification.requestPermission())}>Turn on</button>
      {/if}
    </div>
  </section>

  <section class="card">
    <h2>Data</h2>
    <p class="muted small about">Everything lives in this browser only. Export a backup if the history matters to you.</p>
    <div class="setting">
      <span>Backup</span>
      <div class="inline">
        <button type="button" class="btn" onclick={() => download(`labora-${dayKey(Date.now())}.json`, 'application/json', exportJson())}>Export</button>
        <button type="button" class="btn" onclick={() => picker.click()}>Import</button>
        <input type="file" accept="application/json,.json" hidden bind:this={picker} onchange={importFile} />
      </div>
    </div>
    {#if importError}
      <p class="error small" role="alert">{importError}</p>
    {/if}
    <div class="setting">
      <span>Erase all data</span>
      <div class="inline">
        {#if erasing}
          <button type="button" class="btn" onclick={() => (erasing = false)}>Cancel</button>
          <button type="button" class="btn danger" onclick={erase}>Erase everything</button>
        {:else}
          <button type="button" class="btn danger" onclick={() => (erasing = true)}>Erase</button>
        {/if}
      </div>
    </div>
  </section>

  <p class="muted small install">
    To run Labora in its own window: in Chrome, use the install icon in the address bar. In Safari, choose File, then Add to Dock.
  </p>
</div>

<style>
  .heading {
    padding: 0 2px 4px;
  }

  .setting {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 50px;
  }

  .setting + .setting,
  .about + .setting {
    border-top: 1px solid var(--border);
  }

  .inline {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .about {
    padding: 4px 0 10px;
  }

  .error {
    padding-bottom: 8px;
    color: var(--danger);
  }

  .install {
    padding: 0 4px;
    text-align: center;
    text-wrap: balance;
  }

  .segments {
    display: flex;
    padding: 3px;
    border-radius: 10px;
    background: var(--sunken);
  }

  .segments button {
    appearance: none;
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--muted);
    font-size: 13px;
    font-weight: 550;
    white-space: nowrap;
    transition:
      background-color 0.2s,
      color 0.2s;
  }

  .segments button.on {
    background: var(--raised);
    color: var(--fg);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14);
  }
</style>
