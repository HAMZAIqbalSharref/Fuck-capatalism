import { useCallback, useEffect, useState } from 'react';
import type { Song } from '../types';
import { getAllSongs } from '../db';

export function useLibrary() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const list = await getAllSongs();
      setSongs(list);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { songs, loaded, refresh };
}
