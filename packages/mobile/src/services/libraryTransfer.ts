import * as FileSystem from 'expo-file-system/legacy';

/**
 * Pulls a library straight from the PC over the local Wi-Fi, using
 * `tools/serve-library.mjs` on the other end.
 *
 * This exists to kill the worst step of importing: getting the files onto the
 * phone at all (USB cable, cloud drive, file manager, then finding the folder
 * again in Android's picker). Here the phone downloads them itself and hands
 * them to the normal import pipeline, tags and all.
 */

export interface RemoteSong {
  file: string;
  size: number;
}

/** One playlist the PC recorded (from the Spotify link that filled the folder). */
export interface RemotePlaylist {
  name: string;
  source?: string;
  /** File names, relative to the served folder, in the playlist's order. */
  tracks: string[];
}

export interface RemoteManifest {
  folder?: string;
  count: number;
  totalBytes: number;
  songs: RemoteSong[];
  playlists?: RemotePlaylist[];
}

export interface DownloadedFile {
  uri: string;
  fileName: string;
}

/** Leftovers of a failed pull live here until the next one clears them. */
const INCOMING_DIR = 'incoming';

/**
 * Accepts what a person actually types — `192.168.1.5`, `192.168.1.5:8090`,
 * `http://192.168.1.5:8080/` — and returns a clean base URL, or null.
 */
export function normaliseAddress(input: string): string | null {
  const raw = input.trim().replace(/\s+/g, '');
  if (!raw) return null;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
  try {
    const url = new URL(withScheme.replace(/\/+$/, ''));
    if (!url.port) url.port = '8080';
    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
}

export async function fetchRemoteManifest(base: string): Promise<RemoteManifest> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`${base}/manifest.json`, { signal: controller.signal });
    if (!response.ok) throw new Error(`it answered ${response.status}`);
    const body = (await response.json()) as RemoteManifest;
    if (!Array.isArray(body.songs)) throw new Error('that address is not the library server');
    return body;
  } finally {
    clearTimeout(timer);
  }
}

async function resetIncomingDir(): Promise<string> {
  const root = FileSystem.documentDirectory;
  if (!root) throw new Error('App storage is unavailable');
  const dir = `${root}${INCOMING_DIR}/`;
  await FileSystem.deleteAsync(dir, { idempotent: true }).catch(() => undefined);
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  return dir;
}

export function baseName(path: string): string {
  const tail = path.split('/').pop() ?? path;
  try {
    return decodeURIComponent(tail);
  } catch {
    return tail;
  }
}

/**
 * Download every song in the manifest into a scratch folder. A file that fails
 * is counted, not fatal — one bad name must not abandon a 400 song library.
 */
export async function downloadLibrary(
  base: string,
  manifest: RemoteManifest,
  onProgress?: (done: number, total: number, fileName: string) => void,
): Promise<{ files: DownloadedFile[]; failed: number }> {
  const dir = await resetIncomingDir();
  const files: DownloadedFile[] = [];
  let failed = 0;

  for (let i = 0; i < manifest.songs.length; i++) {
    const song = manifest.songs[i];
    const fileName = baseName(song.file);
    onProgress?.(i, manifest.songs.length, fileName);
    // Nested folders and odd characters are handled by the query string, so the
    // local name only has to be unique and flat.
    const dest = `${dir}${String(i).padStart(4, '0')}-${fileName.replace(/[\\/]/g, '_')}`;
    const url = `${base}/file?name=${encodeURIComponent(song.file)}`;
    try {
      const task = FileSystem.createDownloadResumable(url, dest);
      const result = await task.downloadAsync();
      if (!result || result.status !== 200) {
        failed++;
        continue;
      }
      files.push({ uri: dest, fileName });
    } catch {
      failed++;
    }
  }

  onProgress?.(manifest.songs.length, manifest.songs.length, '');
  return { files, failed };
}
