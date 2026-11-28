import * as SQLite from 'expo-sqlite';
import * as FileSystem from 'expo-file-system/legacy';
import type { Playlist, Song } from '../types';
import { genId } from '../utils/id';

let db: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<void> | null = null;

/** Bump when the schema below changes; migrations run against `PRAGMA user_version`. */
const SCHEMA_VERSION = 3;

/**
 * Liked Songs is a playlist like any other, with a reserved id. That keeps
 * "liked" and "in a playlist" one piece of code and one set of rules.
 */
export const LIKED_PLAYLIST_ID = 'liked';

/**
 * Identity of a song for de-duplication: the same artist/title/album imported
 * twice is the same song, whatever the file is called. Normalised so casing and
 * stray whitespace don't create a second copy.
 */
export function dedupeKeyOf(title: string, artist: string, album: string): string {
  const norm = (value: string) =>
    value
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .replace(/[’']/g, "'")
      .trim();
  return norm(artist) + '\u0001' + norm(title) + '\u0001' + norm(album);
}

/** Idempotent: every query awaits this, so call order never matters. */
export function initDb(): Promise<void> {
  if (!initPromise) {
    initPromise = open().catch((error) => {
      initPromise = null;
      throw error;
    });
  }
  return initPromise;
}

async function open(): Promise<void> {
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
    CREATE TABLE IF NOT EXISTS plays (
      song_id TEXT NOT NULL,
      played_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_plays_played_at ON plays (played_at DESC);
    CREATE TABLE IF NOT EXISTS playlists (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      source TEXT,
      position INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS playlist_songs (
      playlist_id TEXT NOT NULL,
      song_id TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      added_at INTEGER NOT NULL,
      PRIMARY KEY (playlist_id, song_id)
    );
    CREATE INDEX IF NOT EXISTS idx_playlist_songs ON playlist_songs (playlist_id, position);
  `);
  await ensureLikedPlaylist();
  await migrate();
}

/** Idempotent: the built-in Liked Songs collection always exists. */
async function ensureLikedPlaylist(): Promise<void> {
  await requireDb().runAsync(
    'INSERT OR IGNORE INTO playlists (id, name, source, position, created_at) VALUES (?, ?, ?, ?, ?)',
    [LIKED_PLAYLIST_ID, 'Liked Songs', LIKED_PLAYLIST_ID, -1, Date.now()],
  );
}

function requireDb(): SQLite.SQLiteDatabase {
  if (!db) throw new Error('Database not initialized');
  return db;
}

async function migrate(): Promise<void> {
  const d = requireDb();
  const versionRow = await d.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = versionRow?.user_version ?? 0;

  const columns = await d.getAllAsync<{ name: string }>('PRAGMA table_info(songs)');
  if (!columns.some((c) => c.name === 'dedupe_key')) {
    await d.execAsync('ALTER TABLE songs ADD COLUMN dedupe_key TEXT');
  }

  if (version < 2) {
    await dedupeExistingRows();
    await d.execAsync(
      'CREATE UNIQUE INDEX IF NOT EXISTS idx_songs_dedupe ON songs (dedupe_key)',
    );
  }

  if (version < SCHEMA_VERSION) {
    // Playlist memberships never outlive their song row. Existing songs are left
    // untouched: they stay in the library, just outside any playlist.
    await d.execAsync('DELETE FROM playlist_songs WHERE song_id NOT IN (SELECT id FROM songs)');
    await d.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  }
}

/**
 * One-time cleanup. Earlier versions de-duplicated on the file name while
 * storing tag values, so re-importing the same folder could add a second row
 * (and a second copy of the MP3) for the same song. Collapse those now and
 * delete the redundant copies so phone storage is reclaimed too.
 */
async function dedupeExistingRows(): Promise<number> {
  const d = requireDb();
  const rows = await d.getAllAsync<{
    id: string;
    title: string;
    artist: string;
    album: string;
    uri: string;
    cover_uri: string | null;
  }>('SELECT id, title, artist, album, uri, cover_uri FROM songs ORDER BY added_at ASC, rowid ASC');

  const keptUris = new Set<string>();
  const duplicateIds: string[] = [];
  const orphanFiles: string[] = [];
  const keyUpdates: Array<{ id: string; key: string }> = [];
  const seen = new Set<string>();

  for (const row of rows) {
    const key = dedupeKeyOf(row.title, row.artist, row.album);
    if (seen.has(key)) {
      duplicateIds.push(row.id);
      if (!keptUris.has(row.uri)) {
        orphanFiles.push(row.uri);
        if (row.cover_uri) orphanFiles.push(row.cover_uri);
      }
      continue;
    }
    seen.add(key);
    keptUris.add(row.uri);
    keyUpdates.push({ id: row.id, key });
  }

  await d.withTransactionAsync(async () => {
    // Clear every key first: rows we are about to delete still hold the old
    // values, and re-assigning keys while the unique index exists could collide
    // with one of them mid-transaction.
    await d.runAsync('UPDATE songs SET dedupe_key = NULL');
    for (const id of duplicateIds) {
      await d.runAsync('DELETE FROM songs WHERE id = ?', id);
    }
    for (const update of keyUpdates) {
      await d.runAsync('UPDATE songs SET dedupe_key = ? WHERE id = ?', update.key, update.id);
    }
  });

  for (const file of orphanFiles) {
    // Best effort: a missing file must never block the migration.
    try {
      await FileSystem.deleteAsync(file, { idempotent: true });
    } catch {
      // ignore
    }
  }

  return duplicateIds.length;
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

const SONG_COLUMNS = 'id, title, artist, album, duration, cover_uri, uri, file_name';

export async function getAllSongs(): Promise<Song[]> {
  await initDb();
  const rows = await requireDb().getAllAsync<SongRow>(
    `SELECT ${SONG_COLUMNS} FROM songs ORDER BY added_at DESC`,
  );
  return rows.map(rowToSong);
}

export async function getSongCount(): Promise<number> {
  await initDb();
  const row = await requireDb().getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM songs');
  return row?.c ?? 0;
}

/** True when a song with this identity is already in the library. */
export async function songExists(key: string): Promise<boolean> {
  await initDb();
  const row = await requireDb().getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) AS c FROM songs WHERE dedupe_key = ?',
    [key],
  );
  return (row?.c ?? 0) > 0;
}

export async function insertSongs(songs: Song[]): Promise<void> {
  if (songs.length === 0) return;
  await initDb();
  const d = requireDb();
  await d.withTransactionAsync(async () => {
    for (const s of songs) {
      await d.runAsync(
        `INSERT OR IGNORE INTO songs (id, title, artist, album, duration, cover_uri, uri, file_name, added_at, dedupe_key)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        s.id,
        s.title,
        s.artist,
        s.album,
        s.duration,
        s.albumArt,
        s.uri,
        s.fileName,
        Date.now(),
        dedupeKeyOf(s.title, s.artist, s.album),
      );
    }
  });
}

export async function removeSong(id: string): Promise<void> {
  await initDb();
  const d = requireDb();
  await d.withTransactionAsync(async () => {
    await d.runAsync('DELETE FROM playlist_songs WHERE song_id = ?', [id]);
    await d.runAsync('DELETE FROM songs WHERE id = ?', [id]);
  });
}

/** Backfill the real duration once the player has reported it. */
export async function updateSongDuration(id: string, duration: number): Promise<void> {
  await initDb();
  await requireDb().runAsync('UPDATE songs SET duration = ? WHERE id = ?', [duration, id]);
}

export interface RepairRow {
  id: string;
  uri: string;
  fileName: string;
  coverUri: string | null;
}

/** Rows that still need their tags re-read from the audio file on disk. */
export async function getSongsForRepair(): Promise<RepairRow[]> {
  await initDb();
  const rows = await requireDb().getAllAsync<{
    id: string;
    uri: string;
    file_name: string;
    cover_uri: string | null;
  }>('SELECT id, uri, file_name, cover_uri FROM songs');
  return rows.map((r) => ({ id: r.id, uri: r.uri, fileName: r.file_name, coverUri: r.cover_uri }));
}

/** Replace stale metadata; the dedupe key is recomputed by `dedupeLibrary`. */
export async function updateSongMetadata(
  id: string,
  data: { title: string; artist: string; album: string; coverUri: string | null },
): Promise<void> {
  await initDb();
  await requireDb().runAsync(
    'UPDATE songs SET title = ?, artist = ?, album = ?, cover_uri = ?, dedupe_key = NULL WHERE id = ?',
    data.title,
    data.artist,
    data.album,
    data.coverUri,
    id,
  );
}

/** Recompute keys, drop duplicates and (re)create the unique index. */
export async function dedupeLibrary(): Promise<number> {
  await initDb();
  const removed = await dedupeExistingRows();
  await requireDb().execAsync(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_songs_dedupe ON songs (dedupe_key)',
  );
  return removed;
}

const RECENT_PLAYS_LIMIT = 200;

/** Remember that a song was played, so Home can show "Recently played". */
export async function recordPlay(songId: string): Promise<void> {
  try {
    await initDb();
    const d = requireDb();
    await d.runAsync('INSERT INTO plays (song_id, played_at) VALUES (?, ?)', songId, Date.now());
    await d.runAsync(
      `DELETE FROM plays WHERE played_at < (
         SELECT played_at FROM plays ORDER BY played_at DESC LIMIT 1 OFFSET ?
       )`,
      RECENT_PLAYS_LIMIT,
    );
  } catch {
    // play history is a nicety — never break playback over it
  }
}

// ---------------------------------------------------------------- collections

const SONG_COLUMNS_ALIASED = SONG_COLUMNS.split(', ')
  .map((c) => 's.' + c)
  .join(', ');

/** Every playlist in the library, newest first. Liked Songs is queried separately. */
export async function getPlaylists(): Promise<Playlist[]> {
  await initDb();
  const rows = await requireDb().getAllAsync<{
    id: string;
    name: string;
    count: number;
    cover_uri: string | null;
  }>(
    `SELECT p.id, p.name, COUNT(ps.song_id) AS count,
            (SELECT s.cover_uri
               FROM playlist_songs x JOIN songs s ON s.id = x.song_id
              WHERE x.playlist_id = p.id
              ORDER BY x.position
              LIMIT 1) AS cover_uri
       FROM playlists p
       LEFT JOIN playlist_songs ps ON ps.playlist_id = p.id
      WHERE p.id <> ?
      GROUP BY p.id
      ORDER BY p.created_at DESC`,
    [LIKED_PLAYLIST_ID],
  );
  return rows.map((r) => ({ id: r.id, name: r.name, count: r.count, coverUri: r.cover_uri }));
}

/** How many songs are in one collection (used for Liked Songs). */
export async function getPlaylistCount(playlistId: string): Promise<number> {
  await initDb();
  const row = await requireDb().getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) AS c FROM playlist_songs WHERE playlist_id = ?',
    [playlistId],
  );
  return row?.c ?? 0;
}

/** A playlist's songs, in the playlist's own order. */
export async function getPlaylistSongs(playlistId: string): Promise<Song[]> {
  await initDb();
  const rows = await requireDb().getAllAsync<SongRow>(
    `SELECT ${SONG_COLUMNS_ALIASED}
       FROM songs s JOIN playlist_songs ps ON ps.song_id = s.id
      WHERE ps.playlist_id = ?
      ORDER BY ps.position, ps.added_at`,
    [playlistId],
  );
  return rows.map(rowToSong);
}

/**
 * Find a playlist by its source (a Spotify playlist id), else by its name, and
 * create it when neither matches. Returns the playlist id.
 */
export async function upsertPlaylist(name: string, source: string): Promise<string> {
  await initDb();
  const d = requireDb();
  const bySource = source
    ? await d.getFirstAsync<{ id: string }>('SELECT id FROM playlists WHERE source = ?', [source])
    : null;
  const hit =
    bySource ??
    (await d.getFirstAsync<{ id: string }>('SELECT id FROM playlists WHERE lower(name) = lower(?)', [
      name,
    ]));

  if (hit) {
    // COALESCE keeps the reserved 'liked' source when an import is also called
    // "Liked Songs" — the Spotify export is that playlist.
    await d.runAsync('UPDATE playlists SET name = ?, source = COALESCE(?, source) WHERE id = ?', [
      name,
      source || null,
      hit.id,
    ]);
    return hit.id;
  }

  const id = genId();
  await d.runAsync(
    'INSERT INTO playlists (id, name, source, position, created_at) VALUES (?, ?, ?, ?, ?)',
    [id, name, source || null, 0, Date.now()],
  );
  return id;
}

/** Replace a playlist's contents with `songIds`, in that order. */
export async function setPlaylistTracks(playlistId: string, songIds: string[]): Promise<void> {
  await initDb();
  const d = requireDb();
  const now = Date.now();
  await d.withTransactionAsync(async () => {
    await d.runAsync('DELETE FROM playlist_songs WHERE playlist_id = ?', [playlistId]);
    for (let i = 0; i < songIds.length; i++) {
      await d.runAsync(
        'INSERT OR IGNORE INTO playlist_songs (playlist_id, song_id, position, added_at) VALUES (?, ?, ?, ?)',
        [playlistId, songIds[i], i, now],
      );
    }
  });
}

/** Add one song at the end of a playlist (liking a song is this, for `liked`). */
export async function addSongToPlaylist(playlistId: string, songId: string): Promise<void> {
  await initDb();
  await requireDb().runAsync(
    `INSERT OR IGNORE INTO playlist_songs (playlist_id, song_id, position, added_at)
     VALUES (?, ?, (SELECT COALESCE(MAX(position) + 1, 0) FROM playlist_songs WHERE playlist_id = ?), ?)`,
    [playlistId, songId, playlistId, Date.now()],
  );
}

/** Removes the membership only — the song stays in the library and other playlists. */
export async function removeSongFromPlaylist(playlistId: string, songId: string): Promise<void> {
  await initDb();
  await requireDb().runAsync('DELETE FROM playlist_songs WHERE playlist_id = ? AND song_id = ?', [
    playlistId,
    songId,
  ]);
}

export async function isSongInPlaylist(playlistId: string, songId: string): Promise<boolean> {
  await initDb();
  const row = await requireDb().getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) AS c FROM playlist_songs WHERE playlist_id = ? AND song_id = ?',
    [playlistId, songId],
  );
  return (row?.c ?? 0) > 0;
}

/** The row id behind a dedupe key, so an import that skips a song can still file
 * it into the playlist it came from. */
export async function getSongIdByKey(key: string): Promise<string | null> {
  await initDb();
  const row = await requireDb().getFirstAsync<{ id: string }>(
    'SELECT id FROM songs WHERE dedupe_key = ?',
    [key],
  );
  return row?.id ?? null;
}

/** Most recently played songs, newest first, without repeats. */
export async function getRecentlyPlayed(limit = 12): Promise<Song[]> {
  await initDb();
  const rows = await requireDb().getAllAsync<SongRow>(
    `SELECT ${SONG_COLUMNS.split(', ')
      .map((c) => 's.' + c)
      .join(', ')}
     FROM songs s
     JOIN (
       SELECT song_id, MAX(played_at) AS last_played
       FROM plays GROUP BY song_id
     ) p ON p.song_id = s.id
     ORDER BY p.last_played DESC
     LIMIT ?`,
    [limit],
  );
  return rows.map(rowToSong);
}
