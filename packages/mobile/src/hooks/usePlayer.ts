import { useSyncExternalStore } from 'react';
import { getPlayerSnapshot, subscribePlayer } from '../services/player';
import type { Song } from '../types';

/** Live playback state: current song, queue, position, shuffle and repeat. */
export function usePlayer() {
  return useSyncExternalStore(subscribePlayer, getPlayerSnapshot);
}

/**
 * Only the playing song's id. Lists use this instead of `usePlayer` so the
 * twice-a-second position updates don't re-render hundreds of rows.
 */
export function useCurrentSongId(): string | null {
  return useSyncExternalStore(subscribePlayer, () => getPlayerSnapshot().currentSong?.id ?? null);
}

let queueCache: { queue: Song[]; index: number } | null = null;

/** Queue + pointer only — ignores the position ticks that fire twice a second. */
export function useQueue(): { queue: Song[]; index: number } {
  return useSyncExternalStore(subscribePlayer, () => {
    const snapshot = getPlayerSnapshot();
    if (!queueCache || queueCache.queue !== snapshot.queue || queueCache.index !== snapshot.index) {
      queueCache = { queue: snapshot.queue, index: snapshot.index };
    }
    return queueCache;
  });
}
