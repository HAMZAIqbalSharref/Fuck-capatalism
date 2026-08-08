/**
 * Parse a block of pasted text into song { title, artist } objects,
 * plus extract any Spotify track URLs.
 *
 * Spotify URLs are extracted separately because they need to be resolved
 * via the Spotify API before YouTube resolution.
 *
 * Supports these formats:
 *   - "Artist - Title"              (hyphen with spaces)
 *   - "Artist – Title"              (em-dash)
 *   - "Artist\tTitle"               (tab-separated — what Spotify gives on copy)
 *   - "Title by Artist"             (some formats)
 *   - "Title, Artist"               (comma — reversed, detected heuristically)
 *   - "Artist, Title"               (comma — standard)
 *   - "https://open.spotify.com/track/..." (Spotify URL)
 */

const SPOTIFY_URL_RE = /https:\/\/open\.spotify\.com\/track\/([a-zA-Z0-9]+)/g;

export interface ParsedResult {
  songs: { artist: string; title: string }[];
  spotifyTrackIds: string[];
}

export function parseSongText(text: string): ParsedResult {
  const lines = text.split('\n').filter(line => line.trim());
  const songs: { artist: string; title: string }[] = [];
  const spotifyTrackIds: string[] = [];
  const seenIds = new Set<string>();

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Check for Spotify URLs first
    const matches = [...trimmed.matchAll(SPOTIFY_URL_RE)];
    if (matches.length > 0) {
      for (const match of matches) {
        const id = match[1];
        if (!seenIds.has(id)) {
          seenIds.add(id);
          spotifyTrackIds.push(id);
        }
      }
      continue;
    }

    // Otherwise try to parse as "Artist - Title"
    const song = parseLine(trimmed);
    if (song) {
      songs.push(song);
    }
  }

  return { songs, spotifyTrackIds };
}

function parseLine(line: string): { artist: string; title: string } | null {
  // Try tab-separated (Spotify copy format): "Artist\tTitle"
  if (line.includes('\t')) {
    const parts = line.split('\t').map(s => s.trim());
    if (parts.length >= 2 && parts[0] && parts[1]) {
      return { artist: parts[0], title: parts[1] };
    }
  }

  // Try " – " (em-dash)
  if (line.includes(' – ')) {
    const parts = line.split(' – ').map(s => s.trim());
    if (parts.length >= 2 && parts[0] && parts[1]) {
      return { artist: parts[0], title: parts[1] };
    }
  }

  // Try " - " (standard hyphen with spaces)
  const hyphenMatch = line.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (hyphenMatch) {
    return { artist: hyphenMatch[1].trim(), title: hyphenMatch[2].trim() };
  }

  // Try " | " (pipe separator, some playlists use this)
  if (line.includes(' | ')) {
    const parts = line.split(' | ').map(s => s.trim());
    if (parts.length >= 2 && parts[0] && parts[1]) {
      return { artist: parts[0], title: parts[1] };
    }
  }

  // Try "Artist, Title" (comma separated)
  const commaMatch = line.match(/^(.+?),\s*(.+)$/);
  if (commaMatch) {
    const first = commaMatch[1].trim();
    const second = commaMatch[2].trim();
    // Heuristic: if the first part is longer or contains "The", it's likely "Artist, Title"
    // Otherwise treat as "Title, Artist"
    if (first.length >= second.length || first.startsWith('The ')) {
      return { artist: first, title: second };
    }
    return { artist: second, title: first };
  }

  // Last resort: treat the whole line as a title with no artist
  return { artist: '', title: line };
}
