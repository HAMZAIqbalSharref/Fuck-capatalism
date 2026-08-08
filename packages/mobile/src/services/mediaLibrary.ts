import * as FileSystem from 'expo-file-system/legacy';
import type { ImportResult, PendingSong, Song } from '../types';
import { insertSongs, songExists } from '../db';
import { parseId3 } from '../utils/id3';
import type { Id3Tags } from '../utils/id3';
import { base64ToBytes, bytesToBase64 } from '../utils/base64';
import { isAudioFile, parseSongFileName } from '../utils/filename';
import { genId } from '../utils/id';

const COVERS_DIR = 'covers';

/**
 * Extract a human file name from a SAF URI. SAF document ids look like
 * `primary:Music/Artist - Title.mp3` (URL-encoded), so we decode then take
 * the last path segment.
 */
function nameFromUri(uri: string): string {
  const decoded = decodeURIComponent(uri);
  const afterSlash = decoded.split('/').pop() ?? decoded;
  const idx = afterSlash.lastIndexOf(':');
  return idx >= 0 ? afterSlash.slice(idx + 1) : afterSlash;
}

/** Launch the Android folder picker. Returns a tree URI when granted. */
export async function pickMusicDirectory(): Promise<string | null> {
  const perm = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
  return perm.granted ? perm.directoryUri : null;
}

async function walk(dirUri: string, depth: number, out: string[]): Promise<void> {
  if (depth > 4) return;
  let entries: string[];
  try {
    entries = await FileSystem.StorageAccessFramework.readDirectoryAsync(dirUri);
  } catch {
    return; // unreadable folder — skip
  }
  for (const entry of entries) {
    const name = nameFromUri(entry);
    try {
      const info = await FileSystem.getInfoAsync(entry);
      if (info.isDirectory) {
        await walk(entry, depth + 1, out);
      } else if (isAudioFile(name)) {
        out.push(entry);
      }
    } catch {
      // unreadable entry — skip
    }
  }
}

/** Recursively list every audio file under the granted folder. */
export async function listAudioUris(dirUri: string): Promise<string[]> {
  const out: string[] = [];
  await walk(dirUri, 0, out);
  return out;
}

/** List audio files with display info for the import screen checklist. */
export async function scanPending(dirUri: string): Promise<PendingSong[]> {
  const uris = await listAudioUris(dirUri);
  const pending: PendingSong[] = [];
  for (const uri of uris) {
    let size = 0;
    try {
      const info = await FileSystem.getInfoAsync(uri);
      size = info.exists ? info.size : 0;
    } catch {
      // size stays 0
    }
    pending.push({ uri, fileName: nameFromUri(uri), size });
  }
  return pending;
}

/**
 * Copy each selected file into app storage, parse its tags, and persist to the
 * library DB. Runs sequentially — one file fully in memory at a time.
 */
export async function importUris(
  pending: PendingSong[],
  onProgress?: (done: number, total: number, fileName: string) => void,
): Promise<ImportResult> {
  const root = FileSystem.documentDirectory;
  if (!root) throw new Error('App storage is unavailable');

  const coversDir = root + COVERS_DIR + '/';
  try {
    await FileSystem.makeDirectoryAsync(coversDir, { intermediates: true });
  } catch {
    // already exists
  }

  const result: ImportResult = { imported: 0, skipped: 0, failed: 0 };

  for (let i = 0; i < pending.length; i++) {
    const item = pending[i];
    onProgress?.(i, pending.length, item.fileName);
    try {
      const parsed = parseSongFileName(item.fileName);
      if (await songExists(parsed.artist, parsed.title)) {
        result.skipped++;
        continue;
      }
      const dest = await uniqueDest(root, item.fileName);
      await FileSystem.StorageAccessFramework.copyAsync({ from: item.uri, to: dest });
      const song = await buildSong(dest, item.fileName, coversDir);
      await insertSongs([song]);
      result.imported++;
    } catch {
      result.failed++;
    }
  }

  onProgress?.(pending.length, pending.length, '');
  return result;
}

async function uniqueDest(dir: string, fileName: string): Promise<string> {
  const dot = fileName.lastIndexOf('.');
  const base = dot > 0 ? fileName.slice(0, dot) : fileName;
  const ext = dot > 0 ? fileName.slice(dot) : '';
  let dest = dir + fileName;
  let n = 1;
  while (await fileExists(dest)) {
    dest = dir + base + ' (' + n++ + ')' + ext;
  }
  return dest;
}

async function fileExists(uri: string): Promise<boolean> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    return info.exists;
  } catch {
    return false;
  }
}

async function buildSong(destUri: string, fileName: string, coversDir: string): Promise<Song> {
  const id = genId();
  const fallback = parseSongFileName(fileName);

  let tags: Id3Tags | undefined;
  try {
    const b64 = await FileSystem.readAsStringAsync(destUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    tags = parseId3(base64ToBytes(b64));
  } catch {
    tags = undefined;
  }

  const clean = (s: string | undefined): string => (s ? s.trim() : '');
  const title = clean(tags?.title) || fallback.title;
  const artist = clean(tags?.artist) || fallback.artist;
  const album = clean(tags?.album);

  // Persist embedded art as its own file so both Image and track-player can
  // consume a plain file:// URI (no giant base64 rows in the DB).
  let albumArt: string | null = null;
  const artwork = tags?.artwork;
  if (artwork && artwork.bytes.length > 0) {
    try {
      const mime = artwork.mime || 'image/jpeg';
      const ext = mime.endsWith('png')
        ? 'png'
        : mime.endsWith('webp')
          ? 'webp'
          : mime.endsWith('gif')
            ? 'gif'
            : 'jpg';
      const coverUri = coversDir + id + '.' + ext;
      await FileSystem.writeAsStringAsync(
        coverUri,
        bytesToBase64(artwork.bytes),
        { encoding: FileSystem.EncodingType.Base64 },
      );
      albumArt = coverUri;
    } catch {
      albumArt = null;
    }
  }

  return { id, title, artist, album, duration: 0, albumArt, uri: destUri, fileName };
}
