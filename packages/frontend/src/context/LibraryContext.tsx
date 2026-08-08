import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Song, Playlist } from '../utils/types';
import { songRepository } from '../db/songRepository';
import { playlistRepository } from '../db/playlistRepository';

interface LibraryContextType {
  songs: Song[];
  playlists: Playlist[];
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  refreshLibrary: () => Promise<void>;
  addSongs: (songs: Song[]) => Promise<number>;
  removeSong: (id: string) => Promise<void>;
  createPlaylist: (name: string, desc?: string) => Promise<Playlist>;
  deletePlaylist: (id: string) => Promise<void>;
  addSongToPlaylist: (playlistId: string, song: Song) => Promise<void>;
  removeSongFromPlaylist: (playlistId: string, songId: string) => Promise<void>;
  reorderPlaylist: (playlistId: string, songs: Song[]) => Promise<void>;
}

const LibraryContext = createContext<LibraryContextType>(null!);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [searchQuery, setSearchQuery] = useState('');

  // Use Dexie's useLiveQuery for reactive updates
  const songs = useLiveQuery(() => songRepository.searchSongs(searchQuery), [searchQuery]) || [];
  const playlists = useLiveQuery(() => playlistRepository.getAll(), []) || [];

  const refreshLibrary = useCallback(async () => {
    // Force re-render via state
    setSearchQuery(prev => prev);
  }, []);

  const addSongs = useCallback(async (newSongs: Song[]) => {
    return songRepository.addSongs(newSongs);
  }, []);

  const removeSong = useCallback(async (id: string) => {
    await songRepository.removeSong(id);
  }, []);

  const createPlaylist = useCallback(async (name: string, desc = '') => {
    return playlistRepository.create(name, desc);
  }, []);

  const deletePlaylist = useCallback(async (id: string) => {
    await playlistRepository.delete(id);
  }, []);

  const addSongToPlaylist = useCallback(async (playlistId: string, song: Song) => {
    await playlistRepository.addSong(playlistId, song);
  }, []);

  const removeSongFromPlaylist = useCallback(async (playlistId: string, songId: string) => {
    await playlistRepository.removeSong(playlistId, songId);
  }, []);

  const reorderPlaylist = useCallback(async (playlistId: string, orderedSongs: Song[]) => {
    await playlistRepository.reorderSongs(playlistId, orderedSongs);
  }, []);

  return (
    <LibraryContext.Provider
      value={{
        songs,
        playlists,
        searchQuery,
        setSearchQuery,
        refreshLibrary,
        addSongs,
        removeSong,
        createPlaylist,
        deletePlaylist,
        addSongToPlaylist,
        removeSongFromPlaylist,
        reorderPlaylist,
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
}

export const useLibrary = () => useContext(LibraryContext);