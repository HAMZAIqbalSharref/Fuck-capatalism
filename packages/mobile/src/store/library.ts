import { getAllSongs } from '../db';
import type { Song } from '../types';

/**
 * One in-memory copy of the library, shared by Home, Search and Library.
 *
 * Previously every screen re-queried SQLite and swapped in a brand new array
 * whenever it regained focus, which re-rendered the whole list and is what made
 * rows blank out while scrolling fast.
 */

export interface LibrarySnapshot {
  songs: Song[];
  loaded: boolean;
}

const EMPTY: LibrarySnapshot = { songs: [], loaded: false };

let snapshot: LibrarySnapshot = EMPTY;
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeLibrary(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getLibrarySnapshot(): LibrarySnapshot {
  return snapshot;
}

function load(force: boolean): Promise<void> {
  if (!force && snapshot.loaded) return Promise.resolve();
  if (inFlight) return inFlight;

  inFlight = getAllSongs()
    .then((songs) => {
      snapshot = { songs, loaded: true };
      emit();
    })
    .catch(() => {
      if (!snapshot.loaded) {
        snapshot = { ...snapshot, loaded: true };
        emit();
      }
    })
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
}

export function loadLibrary(): Promise<void> {
  return load(false);
}

/** Re-read after an import or a cleanup. */
export function refreshLibrary(): Promise<void> {
  return load(true);
}
