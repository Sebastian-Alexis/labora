<script lang="ts">
  import Stepper from '../components/Stepper.svelte';
  import { chime, notificationsSupported, primeAudio } from '../lib/alert';
  import { dayKey, emptyData, LIMITS, parseData } from '../lib/sprint';
  import { data, exportJson, replaceData } from '../lib/store.svelte';

  let permission = $state(notificationsSupported ? Notification.permission : 'denied');
  let importError = $state('');
  let erasing = $state(false);
  let picker: HTMLInputElement;

  function download() {
    const url = URL.createObjectURL(new Blob([exportJson()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `labora-${dayKey(Date.now())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importFile() {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file) return;
    try {
      replaceData({ ...parseData(await file.text()), session: null });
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
      <span>Sprints per day</span>
      <Stepper label="Sprints per day" value={data.settings.sprintsPerDay} {...LIMITS.sprintsPerDay} onchange={(v) => (data.settings.sprintsPerDay = v)} />
    </div>
    <div class="setting">
      <span>Focus length</span>
      <Stepper label="Focus length" unit="min" value={data.settings.focusMinutes} {...LIMITS.focusMinutes} onchange={(v) => (data.settings.focusMinutes = v)} />
    </div>
    <div class="setting">
      <span>Break length</span>
      <Stepper label="Break length" unit="min" value={data.settings.breakMinutes} {...LIMITS.breakMinutes} onchange={(v) => (data.settings.breakMinutes = v)} />
    </div>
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
        <button type="button" class="switch" class:on={data.settings.sound} role="switch" aria-checked={data.settings.sound} aria-label="Chime when a timer ends" onclick={() => (data.settings.sound = !data.settings.sound)}>
          <span></span>
        </button>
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
        <button type="button" class="btn" onclick={download}>Export</button>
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

  .setting + .setting {
    border-top: 1px solid var(--border);
  }

  .inline {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .about {
    margin-bottom: 4px;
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

  .switch span {
    display: block;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
    transition: transform 0.22s var(--ease);
  }

  .switch.on span {
    transform: translateX(16px);
  }
</style>
