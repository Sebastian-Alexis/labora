const AUDIO_EXTENSION = /\.(mp3|m4a|aac|flac|wav|ogg|oga|opus|aiff?|webm)$/i;

/** Browsers leave `type` empty for formats they don't recognise, so the extension counts too. */
export function isAudio(file: { name: string; type: string }): boolean {
  return file.type.startsWith('audio/') || AUDIO_EXTENSION.test(file.name);
}

/**
 * Album order from file names: "2 Intro" before "10 Outro", and disc 1 before
 * disc 2 when names carry a disc prefix like "1-03" or "2-01".
 */
export function albumOrder<T extends { name: string }>(files: T[]): T[] {
  const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  return [...files].sort((a, b) => byName.compare(a.name, b.name));
}

/** A place in the album: which track, and how many seconds into it. */
export interface Position {
  index: number;
  time: number;
}

/** The stored playback position, if it still points into an album of `trackCount` tracks. */
export function savedPosition(raw: string | null, trackCount: number): Position | null {
  let v: unknown;
  try {
    v = JSON.parse(raw ?? 'null');
  } catch {
    return null;
  }
  if (typeof v !== 'object' || v === null) return null;
  const { index, time } = v as Record<string, unknown>;
  const valid =
    Number.isInteger(index) && (index as number) >= 0 && (index as number) < trackCount && Number.isFinite(time) && (time as number) >= 0;
  return valid ? { index: index as number, time: time as number } : null;
}

/** Titles that appear more than once in the album, each listed once, in album order. */
export function repeatedTitles(titles: string[]): string[] {
  const key = (t: string) => t.trim().toLowerCase();
  const counts = new Map<string, number>();
  for (const t of titles) counts.set(key(t), (counts.get(key(t)) ?? 0) + 1);
  return titles.filter((t, i) => counts.get(key(t))! > 1 && titles.findIndex((x) => key(x) === key(t)) === i);
}

/** A display title from a file name: no extension, no leading track or disc number. */
export function trackTitle(fileName: string): string {
  const base = fileName.replace(AUDIO_EXTENSION, '');
  const title = base.replace(/^\s*\d{1,3}(\s*-\s*\d{1,3})?\s*[-–.)_\s]\s*/, '').trim();
  return title || base;
}
