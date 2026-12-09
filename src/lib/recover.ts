import { blank, merge } from './merge';
import { emptyData, NewerFormat, parseData } from './sprint';
import type { Data } from './types';

/** What the browser holds when the app starts. */
export interface Stored {
  /** The saved data. */
  main: string | null;
  /** A copy older versions set aside when they could not read the saved data. */
  setAside: string | null;
  /** Daily backups, newest first. */
  backups: string[];
}

export interface Recovered {
  data: Data;
  /** The saved data is from a newer version of the app: nothing may be written. */
  outdated: boolean;
  /** The saved data exists but could not be read, so it must be kept somewhere safe. */
  unreadable: boolean;
  /** The set-aside copy was read and folded in, so it is no longer needed. */
  usedSetAside: boolean;
  notices: string[];
}

function read(raw: string | null): Data | null {
  if (!raw) return null;
  try {
    return parseData(raw);
  } catch {
    return null;
  }
}

/**
 * Work out what to start with. A copy that can't be read, or that has come
 * back empty, never replaces history that exists somewhere else on the device.
 */
export function recover(stored: Stored): Recovered {
  const result: Recovered = { data: emptyData(), outdated: false, unreadable: false, usedSetAside: false, notices: [] };

  if (stored.main) {
    try {
      result.data = parseData(stored.main);
    } catch (e) {
      if (e instanceof NewerFormat) return { ...result, outdated: true };
      result.unreadable = true;
    }
  }

  const aside = read(stored.setAside);
  if (aside) {
    const before = result.data.sprints.length;
    // Its history is always wanted; its task lists only if there are none here.
    const board = result.data.stamps.board === 0 ? 1 : 0;
    result.data = merge(result.data, { ...aside, stamps: { board, settings: 0 } });
    result.usedSetAside = true;
    const found = result.data.sprints.length - before;
    if (found > 0) {
      result.notices.push(`Recovered ${found} ${found === 1 ? 'sprint' : 'sprints'} from an earlier copy of your data that had been set aside.`);
    }
  }

  if (blank(result.data)) {
    for (const raw of stored.backups) {
      const backup = read(raw);
      if (!backup) continue;
      result.data = merge(result.data, backup);
      if (blank(result.data)) continue;
      result.notices.push(
        result.unreadable
          ? "Your saved data couldn't be read, so it was restored from the most recent backup in this browser."
          : 'Your saved data had come back empty, so it was restored from the most recent backup in this browser.',
      );
      return result;
    }
  }

  if (result.unreadable && blank(result.data)) {
    result.notices.push("Your saved data couldn't be read and there was no backup to restore. The unreadable copy has been kept: see Settings, Data.");
  }
  return result;
}
