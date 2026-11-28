import * as FileSystem from 'expo-file-system/legacy';
import type { ImportResult, PendingSong, Song } from '../types';
import {
  dedupeKeyOf,
  dedupeLibrary,
  getSongIdByKey,
  getSongsForRepair,
  insertSongs,
  songExists,
  updateSongMetadata,
} from '../db';
import { parseId3 } from '../utils/id3';
import type { Id3Artwork, Id3Tags } from '../utils/id3';
import { base64ToBytes, bytesToBase64 } from '../utils/base64';
import { isAudioFile, parseSongFileName } from '../utils/filename';
import { genId } from '../utils/id';

const COVERS_DIR = 'covers';

/**
 * ID3 tags (including artwork) live at the very start of the file — the largest
 * tag in a normal library is a few hundred KB. Reading the whole 10 MB file as
 * base64 just to parse tags was the main reason importing felt endless.
 */
const HEAD_BYTES = 512 * 1024;
/** Commit to SQLite every N songs instead of one transaction per file. */
const INSERT_BATCH = 25;
/** Files probed in parallel while listing a folder. */
const SCAN_CONCURRENCY = 16;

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

async function fileSize(uri: string): Promise<number> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    return info.exists ? info.size : 0;
  } catch {
    return 0;
  }
}

/** List audio files with display info for the import screen checklist. */
export async function scanPending(dirUri: string): Promise<PendingSong[]> {
  const uris = await listAudioUris(dirUri);
  const pending: PendingSong[] = [];
  for (let i = 0; i < uris.length; i += SCAN_CONCURRENCY) {
    const chunk = uris.slice(i, i + SCAN_CONCURRENCY);
    const sizes = await Promise.all(chunk.map(fileSize));
    chunk.forEach((uri, index) => {
      pending.push({ uri, fileName: nameFromUri(uri), size: sizes[index] });
    });
  }
  return pending;
}

function readBytes(uri: string, length?: number): Promise<Uint8Array | null> {
  const options: { encoding: FileSystem.EncodingType; position?: number; length?: number } = {
    encoding: FileSystem.EncodingType.Base64,
  };
  if (length) {
    options.position = 0;
    options.length = length;
  }
  return FileSystem.readAsStringAsync(uri, options)
    .then(base64ToBytes)
    .catch(() => null);
}

/** Did we read the whole image, or was it cut off by the partial read? */
function artworkComplete(art: Id3Artwork): boolean {
  const b = art.bytes;
  if (b.length < 4) return false;
  const isJpeg = b[0] === 0xff && b[1] === 0xd8;
  if (isJpeg) return b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9;
  const isPng = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (isPng) return b[b.length - 4] === 0x49 && b[b.length - 3] === 0x45;
  return true; // unknown format — trust it
}

/**
 * Read tags from as little of the file as possible. Falls back to the whole
 * file only when the tag block clearly extends past the header window.
 */
async function readTags(uri: string): Promise<Id3Tags | undefined> {
  const head = await readBytes(uri, HEAD_BYTES);
  const tags = head ? parseId3(head) : undefined;
  if (tags && (!tags.artwork || artworkComplete(tags.artwork))) return tags;
  const full = head && head.length < HEAD_BYTES ? head : await readBytes(uri);
  return full ? parseId3(full) : tags;
}

function cleaned(value: string | undefined): string {
  return value ? value.trim() : '';
}

async function writeCover(
  coversDir: string,
  id: string,
  art: Id3Artwork | undefined,
): Promise<string | null> {
  if (!art || art.bytes.length === 0) return null;
  const mime = art.mime || 'image/jpeg';
  const ext = mime.endsWith('png')
    ? 'png'
    : mime.endsWith('webp')
      ? 'webp'
      : mime.endsWith('gif')
        ? 'gif'
        : 'jpg';
  const coverUri = coversDir + id + '.' + ext;
  try {
    await FileSystem.writeAsStringAsync(coverUri, bytesToBase64(art.bytes), {
      encoding: FileSystem.EncodingType.Base64,
    });
    return coverUri;
  } catch {
    return null;
  }
}

interface FileMetadata {
  title: string;
  artist: string;
  album: string;
  tags?: Id3Tags;
}

/** Tags when the file has them, otherwise "Artist - Title.mp3". */
async function metadataFor(uri: string, fileName: string): Promise<FileMetadata> {
  const tags = await readTags(uri);
  const fallback = parseSongFileName(fileName);
  return {
    title: cleaned(tags?.title) || fallback.title,
    artist: cleaned(tags?.artist) || fallback.artist,
    album: cleaned(tags?.album),
    tags,
  };
}

/**
 * Copy each selected file into app storage, parse its tags, and persist to the
 * library DB. Tags are read from the source file first, so a song that is
 * already in the library never gets copied again.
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
  let batch: Song[] = [];

  const flush = async () => {
    if (batch.length === 0) return;
    await insertSongs(batch);
    batch = [];
  };

  for (let i = 0; i < pending.length; i++) {
    const item = pending[i];
    // Progress is visual sugar — 277 state updates per import is wasted work.
    if (i % 4 === 0 || i === pending.length - 1) onProgress?.(i, pending.length, item.fileName);

    try {
      let meta = await metadataFor(item.uri, item.fileName);

      if (await songExists(dedupeKeyOf(meta.title, meta.artist, meta.album))) {
        result.skipped++;
        continue;
      }

      const dest = await uniqueDest(root, item.fileName);
      await FileSystem.StorageAccessFramework.copyAsync({ from: item.uri, to: dest });

      if (!meta.tags) {
        // Some document providers refuse ranged reads; the copy is a plain file.
        meta = await metadataFor(dest, item.fileName);
        if (meta.tags) {
          if (await songExists(dedupeKeyOf(meta.title, meta.artist, meta.album))) {
            result.skipped++;
            await FileSystem.deleteAsync(dest, { idempotent: true }).catch(() => undefined);
            continue;
          }
        }
      }

      const id = genId();
      const song: Song = {
        id,
        title: meta.title,
        artist: meta.artist,
        album: meta.album,
        duration: 0,
        albumArt: await writeCover(coversDir, id, meta.tags?.artwork),
        uri: dest,
        fileName: item.fileName,
      };

      batch.push(song);
      if (batch.length >= INSERT_BATCH) await flush();
      result.imported++;
    } catch {
      result.failed++;
    }
  }

  await flush();
  onProgress?.(pending.length, pending.length, '');
  return result;
}

/**
 * Same import, for files the app downloaded itself (Wi-Fi pull): they are
 * already plain files in app storage, so there is no document provider to copy
 * from — only the move from the scratch folder into the library.
 */
/**
 * `onSong` reports the id behind every file, including the ones skipped as
 * already-imported — a playlist needs those too, not just the new files.
 */
export async function ingestLocalFiles(
  files: { uri: string; fileName: string }[],
  onProgress?: (done: number, total: number, fileName: string) => void,
  onSong?: (fileName: string, songId: string) => void,
): Promise<ImportResult> {
  const root = FileSystem.documentDirectory;
  if (!root) throw new Error('App storage is unavailable');
  const coversDir = await ensureCoversDir();

  const result: ImportResult = { imported: 0, skipped: 0, failed: 0 };
  let batch: Song[] = [];

  const flush = async () => {
    if (batch.length === 0) return;
    await insertSongs(batch);
    batch = [];
  };

  for (let i = 0; i < files.length; i++) {
    const item = files[i];
    if (i % 4 === 0 || i === files.length - 1) onProgress?.(i, files.length, item.fileName);

    try {
      const meta = await metadataFor(item.uri, item.fileName);
      const existingId = await getSongIdByKey(
        dedupeKeyOf(meta.title, meta.artist, meta.album),
      );
      if (existingId) {
        result.skipped++;
        onSong?.(item.fileName, existingId);
        await FileSystem.deleteAsync(item.uri, { idempotent: true }).catch(() => undefined);
        continue;
      }

      const dest = await uniqueDest(root, item.fileName);
      await FileSystem.moveAsync({ from: item.uri, to: dest });

      const id = genId();
      onSong?.(item.fileName, id);
      batch.push({
        id,
        title: meta.title,
        artist: meta.artist,
        album: meta.album,
        duration: 0,
        albumArt: await writeCover(coversDir, id, meta.tags?.artwork),
        uri: dest,
        fileName: item.fileName,
      });
      if (batch.length >= INSERT_BATCH) await flush();
      result.imported++;
    } catch {
      result.failed++;
    }
  }

  await flush();
  onProgress?.(files.length, files.length, '');
  return result;
}

async function ensureCoversDir(): Promise<string> {
  const root = FileSystem.documentDirectory;
  if (!root) throw new Error('App storage is unavailable');
  const coversDir = root + COVERS_DIR + '/';
  try {
    await FileSystem.makeDirectoryAsync(coversDir, { intermediates: true });
  } catch {
    // already exists
  }
  return coversDir;
}

/**
 * Re-read tags for songs already on the device and refresh title/artist/album
 * plus the cover art, then collapse duplicates. Nothing is copied, so this is
 * far cheaper than importing the folder again.
 *
 * Needed once for libraries imported by builds whose ID3 parser fell back to
 * the ID3v1 block (short names, no artwork).
 */
export async function repairLibrary(
  onProgress?: (done: number, total: number, fileName: string) => void,
): Promise<{ fixed: number; duplicates: number }> {
  const rows = await getSongsForRepair();
  const coversDir = await ensureCoversDir();
  let fixed = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (i % 4 === 0 || i === rows.length - 1) onProgress?.(i, rows.length, row.fileName);
    try {
      const tags = await readTags(row.uri);
      if (!tags) continue;
      const fallback = parseSongFileName(row.fileName);
      const title = cleaned(tags.title) || fallback.title;
      const artist = cleaned(tags.artist) || fallback.artist;
      const album = cleaned(tags.album);
      const coverUri = row.coverUri ?? (await writeCover(coversDir, row.id, tags.artwork));
      await updateSongMetadata(row.id, { title, artist, album, coverUri });
      fixed++;
    } catch {
      // one unreadable file must not stop the repair
    }
  }

  onProgress?.(rows.length, rows.length, '');
  const duplicates = await dedupeLibrary();
  return { fixed, duplicates };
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
