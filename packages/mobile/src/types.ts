/** A song in the offline library. */
export interface Song {
  id: string;
  title: string;
  artist: string;
  album: string;
  /** Duration in seconds. 0 until the file is played once (the player reports it). */
  duration: number;
  /** file:// URI of the embedded album art, or null when the file has none. */
  albumArt: string | null;
  /** file:// URI of the copied audio file inside app storage. */
  uri: string;
  fileName: string;
  /** Streamed from the internet instead of living on the device. */
  online?: boolean;
}

/** A candidate file discovered during a folder scan (still in the source folder). */
export interface PendingSong {
  uri: string;
  fileName: string;
  size: number;
}

export interface ImportResult {
  imported: number;
  skipped: number;
  failed: number;
}
