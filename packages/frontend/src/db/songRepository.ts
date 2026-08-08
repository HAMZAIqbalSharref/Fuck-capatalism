import db from './index';
import { Song } from '../utils/types';

export const songRepository = {
  async addSongs(songs: Song[]): Promise<number> {
    const ids = await db.songs.bulkPut(songs, { allKeys: true });
    return ids.length;
  },

  async getAllSongs(): Promise<Song[]> {
    return db.songs.orderBy('title').toArray();
  },

  async getSong(id: string): Promise<Song | undefined> {
    return db.songs.get(id);
  },

  async searchSongs(query: string): Promise<Song[]> {
    if (!query) return this.getAllSongs();
    const q = query.toLowerCase();
    return db.songs
      .filter(s => s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q))
      .toArray();
  },

  async removeSong(id: string): Promise<void> {
    await db.songs.delete(id);
  },

  async count(): Promise<number> {
    return db.songs.count();
  },
};