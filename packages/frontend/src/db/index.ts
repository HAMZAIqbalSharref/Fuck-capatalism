import Dexie, { Table } from 'dexie';
import { Song, Playlist } from '../utils/types';

class MusicDB extends Dexie {
  songs!: Table<Song, string>;
  playlists!: Table<Playlist, string>;

  constructor() {
    super('MusicPlayerDB');
    this.version(1).stores({
      songs: '&id, title, artist, album, status',
      playlists: '&id, name, updatedAt',
    });
  }
}

const db = new MusicDB();
export default db;