import { useEffect, useState, useSyncExternalStore } from 'react';
import { getRecentlyPlayed } from '../db';
import { getLibrarySnapshot, loadLibrary, refreshLibrary, subscribeLibrary } from '../store/library';
import type { Song } from '../types';
import { usePlayer } from './usePlayer';

/** The whole library, from the shared in-memory store. */
export function useLibrary() {
  const snapshot = useSyncExternalStore(subscribeLibrary, getLibrarySnapshot);

  useEffect(() => {
    loadLibrary();
  }, []);

  return { songs: snapshot.songs, loaded: snapshot.loaded, refresh: refreshLibrary };
}

/**
 * Most recently played songs. Refreshes when the current track changes, since
 * that is the only moment play history can grow.
 */
export function useRecentlyPlayed(limit = 12): Song[] {
  const { currentSong } = usePlayer();
  const [songs, setSongs] = useState<Song[]>([]);

  useEffect(() => {
    let alive = true;
    getRecentlyPlayed(limit)
      .then((rows) => {
        if (alive) setSongs(rows);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [limit, currentSong?.id]);

  return songs;
}
