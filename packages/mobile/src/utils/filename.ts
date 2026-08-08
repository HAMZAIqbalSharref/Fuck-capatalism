const AUDIO_EXT = /\.(mp3|m4a|flac|wav|ogg|oga|opus|aac|wma|m4b)$/i;

export function isAudioFile(name: string): boolean {
  return AUDIO_EXT.test(name);
}

export function stripExtension(name: string): string {
  return name.replace(AUDIO_EXT, '').trim();
}

export interface ParsedName {
  artist: string;
  title: string;
}

/**
 * Parse a filename like `Artist - Title.mp3` into parts.
 * Handles en/em dashes. Everything after the first separator is the title,
 * so `Artist - Title (Remix)` keeps the whole `Title (Remix)`.
 */
export function parseSongFileName(name: string): ParsedName {
  const base = stripExtension(name);
  const m = base.match(/^\s*(.+?)\s*[-–—]\s*(.+?)\s*$/);
  if (m) {
    const artist = m[1].trim();
    const title = m[2].trim();
    if (artist && title) return { artist, title };
  }
  return { artist: 'Unknown Artist', title: base || name };
}
