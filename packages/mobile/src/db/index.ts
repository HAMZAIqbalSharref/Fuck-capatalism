import * as SQLite from 'expo-sqlite';
import type { Song } from '../types';

let db: SQLite.SQLiteDatabase | null = null;

export async function initDb(): Promise<void> {
  if (db) return;
  db = await SQLite.openDatabaseAsync('fuck-capitalism.db');
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS songs (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      album TEXT NOT NULL DEFAULT '',
      duration REAL NOT NULL DEFAULT 0,
      cover_uri TEXT,
      uri TEXT NOT NULL,
      file_name TEXT NOT NULL,
      added_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_songs_artist_title ON songs (lower(artist), lower(title));
  `);
}

function requireDb(): SQLite.SQLiteDatabase {
  if (!db) throw new Error('Database not initialized');
  return db;
}

interface SongRow {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  cover_uri: string | null;
  uri: string;
  file_name: string;
}

function rowToSong(r: SongRow): Song {
  return {
    id: r.id,
    title: r.title,
    artist: r.artist,
    album: r.album,
    duration: r.duration,
    albumArt: r.cover_uri,
    uri: r.uri,
    fileName: r.file_name,
  };
}

export async function getAllSongs(): Promise<Song[]> {
  const rows = await requireDb().getAllAsync<SongRow>(
    'SELECT id, title, artist, album, duration, cover_uri, uri, file_name FROM songs ORDER BY added_at DESC',
  );
  return rows.map(rowToSong);
}

export async function getSongCount(): Promise<number> {
  const row = await requireDb().getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM songs');
  return row?.c ?? 0;
}

/** Dedup key: case-insensitive artist + title. */
export async function songExists(artist: string, title: string): Promise<boolean> {
  const row = await requireDb().getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) AS c FROM songs WHERE lower(artist) = lower(?) AND lower(title) = lower(?)',
    [artist, title],
  );
  return (row?.c ?? 0) > 0;
}

export async function insertSongs(songs: Song[]): Promise<void> {
  const d = requireDb();
  await d.withTransactionAsync(async () => {
    for (const s of songs) {
      await d.runAsync(
        'INSERT INTO songs (id, title, artist, album, duration, cover_uri, uri, file_name, added_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        s.id,
        s.title,
        s.artist,
        s.album,
        s.duration,
        s.albumArt,
        s.uri,
        s.fileName,
        Date.now(),
      );
    }
  });
}

export async function removeSong(id: string): Promise<void> {
  await requireDb().runAsync('DELETE FROM songs WHERE id = ?', [id]);
}

/** Backfill the real duration once track-player has reported it. */
export async function updateSongDuration(id: string, duration: number): Promise<void> {
  await requireDb().runAsync('UPDATE songs SET duration = ? WHERE id = ?', [duration, id]);
}
