import { data } from './store.svelte';
import { albumOrder, isAudio, savedPosition, trackTitle, type Position } from './tracks';

// The focus album lives in IndexedDB on this device only. It is never part of
// the exported backup and never leaves the browser.

interface StoredTrack {
  position: number;
  name: string;
  blob: Blob;
}

const DB = 'labora-album';
const STORE = 'tracks';
/** Where playback stopped, so the album picks up there after a reload. */
const POSITION_KEY = 'labora:album-position';

/** Presses of "back" within this many seconds of a track's start go to the previous track instead of restarting. */
const RESTART_AFTER_SECONDS = 3;

function open(): Promise<IDBDatabase> {
  const { promise, resolve, reject } = Promise.withResolvers<IDBDatabase>();
  const request = indexedDB.open(DB, 1);
  request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'position' });
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
  return promise;
}

async function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const db = await open();
  const { promise, resolve, reject } = Promise.withResolvers<T>();
  const tx = db.transaction(STORE, mode);
  const request = run(tx.objectStore(STORE));
  tx.oncomplete = () => resolve(request ? request.result : (undefined as T));
  tx.onerror = tx.onabort = () => reject(tx.error);
  return promise.finally(() => db.close());
}

export const player = $state({
  /** Track titles in album order; empty until an album is loaded. */
  titles: [] as string[],
  index: 0,
  playing: false,
  /** Seconds into the current track, and its length (0 until known). */
  time: 0,
  duration: 0,
  error: '',
});

const audio = new Audio();
let blobs: Blob[] = [];
let url: string | null = null;

function remember(position: Position): void {
  localStorage.setItem(POSITION_KEY, JSON.stringify(position));
}

/** Load a track, ready to play from `time` seconds in. */
function cue(index: number, time = 0): void {
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(blobs[index]!);
  audio.src = url;
  // Set before the track has loaded, this becomes where playback starts.
  audio.currentTime = time;
  player.index = index;
  player.time = time;
  player.duration = 0;
  player.error = '';
  remember({ index, time });
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: player.titles[index], album: 'Focus album' });
  }
}

/** Swap in a set of tracks, cued at `resume` when given and otherwise unstarted. */
function adopt(tracks: StoredTrack[], resume: Position | null): void {
  audio.pause();
  audio.removeAttribute('src');
  if (url) URL.revokeObjectURL(url);
  url = null;
  blobs = tracks.map((t) => t.blob);
  player.titles = tracks.map((t) => trackTitle(t.name));
  player.index = 0;
  player.time = 0;
  player.duration = 0;
  player.error = '';
  if (resume) cue(resume.index, resume.time);
  else localStorage.removeItem(POSITION_KEY);
}

/** Play from where the album was left (the start, the first time), or pause. */
export function toggle(): void {
  if (!blobs.length) return;
  if (!audio.paused) return audio.pause();
  if (!url) cue(0);
  void audio.play();
}

function jump(index: number): void {
  const keepPlaying = !audio.paused;
  cue(index);
  if (keepPlaying) void audio.play();
}

/** The album loops: after the last track comes the first. */
export function next(): void {
  if (blobs.length) jump((player.index + 1) % blobs.length);
}

export function previous(): void {
  if (!blobs.length) return;
  if (audio.currentTime > RESTART_AFTER_SECONDS || player.index === 0) {
    if (url) audio.currentTime = 0;
  } else {
    jump(player.index - 1);
  }
}

/** Replace the stored album with the audio among `files`, ordered by file name. */
export async function setAlbum(files: File[]): Promise<void> {
  const tracks = albumOrder(files.filter(isAudio)).map((file, position) => ({ position, name: file.name, blob: file as Blob }));
  if (!tracks.length) throw new Error('None of those files are audio.');
  await transact('readwrite', (store) => {
    store.clear();
    for (const track of tracks) store.put(track);
  });
  // Without this the browser may evict the album when disk space runs low.
  void navigator.storage?.persist?.();
  adopt(tracks, null);
}

export async function removeAlbum(): Promise<void> {
  await transact('readwrite', (store) => {
    store.clear();
  });
  adopt([], null);
}

audio.addEventListener('play', () => (player.playing = true));
audio.addEventListener('pause', () => (player.playing = false));
audio.addEventListener('durationchange', () => {
  player.duration = Number.isFinite(audio.duration) ? audio.duration : 0;
});
audio.addEventListener('timeupdate', () => {
  if (!url) return;
  // The event fires several times a second; saving once per second is plenty.
  const second = Math.floor(audio.currentTime) !== Math.floor(player.time);
  player.time = audio.currentTime;
  if (second) remember({ index: player.index, time: audio.currentTime });
});
audio.addEventListener('ended', () => {
  cue((player.index + 1) % blobs.length);
  void audio.play();
});
audio.addEventListener('error', () => {
  if (url) player.error = `This browser can't play "${player.titles[player.index]}".`;
});

if ('mediaSession' in navigator) {
  // The Mac's media keys and Control Center drive the same three controls.
  navigator.mediaSession.setActionHandler('play', toggle);
  navigator.mediaSession.setActionHandler('pause', toggle);
  navigator.mediaSession.setActionHandler('nexttrack', next);
  navigator.mediaSession.setActionHandler('previoustrack', previous);
}

$effect.root(() => {
  $effect(() => {
    audio.volume = data.settings.volume;
  });
});

transact<StoredTrack[]>('readonly', (store) => store.getAll()).then(
  (tracks) => adopt(tracks, savedPosition(localStorage.getItem(POSITION_KEY), tracks.length)),
  () => {
    // No readable album; the player simply stays hidden until one is loaded.
  },
);
