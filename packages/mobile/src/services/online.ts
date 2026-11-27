import type { Song } from '../types';

/**
 * Internet search via Audius (https://audius.co).
 *
 * Free, open source, no account and no API key: every request just has to carry
 * an `app_name`, and `/tracks/{id}/stream` answers with a redirect to a real MP3.
 * That means the same player, queue and lock-screen controls work for these
 * tracks — they're only different in that they aren't files on the device.
 *
 * Only `is_streamable` tracks are kept, so nothing we show can fail to play.
 */

const API_BASE = 'https://api.audius.co/v1';
const APP_NAME = 'fuck-capitalism-music';
const SEARCH_LIMIT = 30;

interface AudiusUser {
  name?: string;
  handle?: string;
}

interface AudiusArtwork {
  '150x150'?: string;
  '480x480'?: string;
  '1000x1000'?: string;
}

interface AudiusTrack {
  id: string;
  title?: string;
  duration?: number;
  is_streamable?: boolean;
  artwork?: AudiusArtwork;
  user?: AudiusUser;
  album_backlink?: { playlist_name?: string };
  genre?: string;
}

function artworkUrl(art: AudiusArtwork | undefined): string | null {
  if (!art) return null;
  return art['480x480'] ?? art['1000x1000'] ?? art['150x150'] ?? null;
}

function toSong(track: AudiusTrack): Song {
  return {
    id: `online:${track.id}`,
    title: track.title || 'Untitled',
    artist: track.user?.name || track.user?.handle || 'Unknown artist',
    album: track.album_backlink?.playlist_name || track.genre || 'Audius',
    duration: track.duration ?? 0,
    albumArt: artworkUrl(track.artwork),
    uri: `${API_BASE}/tracks/${track.id}/stream?app_name=${APP_NAME}`,
    fileName: '',
    online: true,
  };
}

export async function searchOnline(query: string): Promise<Song[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const url =
    `${API_BASE}/tracks/search?query=${encodeURIComponent(trimmed)}` +
    `&limit=${SEARCH_LIMIT}&app_name=${APP_NAME}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Search failed (${response.status})`);
    const body = (await response.json()) as { data?: AudiusTrack[] };
    return (body.data ?? []).filter((track) => track.is_streamable !== false).map(toSong);
  } finally {
    clearTimeout(timeout);
  }
}
