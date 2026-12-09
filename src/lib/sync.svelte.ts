import { canonical, shared } from './merge';
import { NewerFormat, parseData } from './sprint';
import { absorb, data, health } from './store.svelte';
import type { Data } from './types';

// Sync sends this browser's data to a server you run yourself, which merges
// it into its copy and sends the result back. The same merge rules apply on
// both ends (see merge.ts), so neither side can lose history to the other.
// The address is kept per browser, outside the synced data.

const ADDRESS = 'labora:sync';
/** Wait this long after a change before sending, so a burst of edits is one request. */
const QUIET_MS = 2000;
/** How often to check for changes made elsewhere. */
const EVERY_MS = 60_000;
const TIMEOUT_MS = 15_000;

export const sync = $state({
  /** The server's address, or '' when sync is off. */
  url: localStorage.getItem(ADDRESS) ?? '',
  busy: false,
  /** When the last sync succeeded; 0 if none has yet. */
  at: 0,
  /** Why the last attempt failed, or ''. */
  problem: '',
});

/** The shared data as the server last confirmed having it. */
let agreed = '';
let timer: ReturnType<typeof setTimeout> | undefined;
/** Syncs in a row that ended with this browser still differing from the server. */
let unsettled = 0;

const mine = () => canonical(shared($state.snapshot(data) as Data));

/**
 * Chrome treats a tailnet address as the local network and asks before a
 * public site may reach it. A refusal looks like any other network failure,
 * so ask the browser directly. The permission has had two names; the first
 * one the browser knows is the one it enforces. Browsers that know neither
 * don't block.
 */
async function blockedByBrowser(): Promise<boolean> {
  for (const name of ['local-network', 'local-network-access']) {
    try {
      return (await navigator.permissions.query({ name: name as PermissionName })).state === 'denied';
    } catch {
      // Not a permission this browser has.
    }
  }
  return false;
}

export async function syncNow(): Promise<void> {
  if (!sync.url || sync.busy || health.outdated) return;
  clearTimeout(timer);
  sync.busy = true;
  try {
    const response = await fetch(`${sync.url}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(shared($state.snapshot(data) as Data)),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 409) throw new Error('The sync server is running an older Labora than this window. Update and restart it.');
    if (response.status === 401 || response.status === 403 || response.status === 404) {
      throw new Error('The sync server did not accept that address. Check it against the one the server printed.');
    }
    if (!response.ok) throw new Error(`The sync server answered with an error (${response.status}).`);
    const theirs = parseData(await response.text());
    absorb(theirs);
    agreed = canonical(shared(theirs));
    sync.at = Date.now();
    sync.problem = '';
    // Anything changed here while the request was out still has to be sent.
    if (mine() === agreed) unsettled = 0;
    else timer = setTimeout(syncNow, QUIET_MS * 2 ** Math.min(unsettled++, 5));
  } catch (e) {
    if (e instanceof NewerFormat) health.outdated = true;
    // fetch reports an unreachable server as a TypeError and a timeout as a DOMException.
    if (e instanceof TypeError || e instanceof DOMException) {
      sync.problem = (await blockedByBrowser())
        ? 'This browser is blocking Labora from reaching your sync server. In the site settings for this page, allow access to devices on your local network, then press Sync now.'
        : "Can't reach the sync server. Your changes are safe in this browser and will sync when it is reachable. If the browser asks to let this site reach devices on your local network, allow it.";
    } else {
      sync.problem = e instanceof Error ? e.message : 'Sync failed.';
    }
  } finally {
    sync.busy = false;
  }
}

/** Turn sync on with the server's address, or off with ''. */
export function connect(address: string): void {
  const url = address.trim().replace(/\/+$/, '').replace(/\/sync$/, '');
  sync.url = url;
  sync.at = 0;
  sync.problem = '';
  agreed = '';
  if (url) localStorage.setItem(ADDRESS, url);
  else localStorage.removeItem(ADDRESS);
  void syncNow();
}

$effect.root(() => {
  $effect(() => {
    if (!sync.url || mine() === agreed) return;
    clearTimeout(timer);
    timer = setTimeout(syncNow, QUIET_MS);
  });
});

setInterval(syncNow, EVERY_MS);
window.addEventListener('online', syncNow);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void syncNow();
});
void syncNow();
