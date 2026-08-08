import db from './index';
import { Playlist, Song } from '../utils/types';

export const playlistRepository = {
  async create(name: string, description = ''): Promise<Playlist> {
    const now = Date.now();
    const playlist: Playlist = {
      id: `pl_${now}`,
      name,
      description,
      songs: [],
      createdAt: now,
      updatedAt: now,
    };
    await db.playlists.put(playlist);
    return playlist;
  },

  async getAll(): Promise<Playlist[]> {
    return db.playlists.orderBy('updatedAt').reverse().toArray();
  },

  async get(id: string): Promise<Playlist | undefined> {
    return db.playlists.get(id);
  },

  async addSong(playlistId: string, song: Song): Promise<void> {
    const playlist = await db.playlists.get(playlistId);
    if (!playlist) throw new Error('Playlist not found');

    // Avoid duplicates
    if (playlist.songs.some(s => s.id === song.id)) return;

    playlist.songs.push(song);
    playlist.updatedAt = Date.now();
    await db.playlists.put(playlist);
  },

  async removeSong(playlistId: string, songId: string): Promise<void> {
    const playlist = await db.playlists.get(playlistId);
    if (!playlist) throw new Error('Playlist not found');

    playlist.songs = playlist.songs.filter(s => s.id !== songId);
    playlist.updatedAt = Date.now();
    await db.playlists.put(playlist);
  },

  async reorderSongs(playlistId: string, songs: Song[]): Promise<void> {
    const playlist = await db.playlists.get(playlistId);
    if (!playlist) throw new Error('Playlist not found');

    playlist.songs = songs;
    playlist.updatedAt = Date.now();
    await db.playlists.put(playlist);
  },

  async delete(id: string): Promise<void> {
    await db.playlists.delete(id);
  },
};