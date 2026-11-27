import type { Song } from '../types';

/**
 * Lyrics from LRCLIB (https://lrclib.net) — a free, open, key-less database.
 *
 * Two things make this less trivial than a single request:
 *
 * 1. `/api/get` returns *one* record for a track name + artist + duration. That
 *    record is often the one somebody uploaded without timings, even when
 *    three other records for the same song (same length) are fully timed. So a
 *    plain-only answer is not an answer — we search and score after it.
 * 2. Hindi/Urdu tracks are frequently filed under shorter artist credits
 *    ("Vishal Bhardwaj" vs "Vishal Bhardwaj, Usha Uthup, Rekha Bhardwaj"), a
 *    "From ..." suffix on the title, or a duration a few seconds off. The search
 *    fallback tolerates all of that.
 */

const BASE = 'https://lrclib.net/api';
const HEADERS = {
  'User-Agent': 'FuckCapitalism/0.1.0 (personal offline music player)',
};

/** A candidate must reach this score before we trust it as the same song. */
const MIN_SCORE = 8;

export interface LyricsLine {
  /** Seconds from the start of the track. */
  time: number;
  text: string;
}

export interface LyricsResult {
  synced: LyricsLine[] | null;
  plain: string | null;
  instrumental: boolean;
}

interface LrclibTrack {
  id?: number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
  hasWordSync?: boolean;
}

/** Results are immutable per song, so re-opening the screen is instant. */
const cache = new Map<string, LyricsResult | null>();

/** `[01:02.345] text` (also `[01:02]`, `[01:02:34]`, and several stamps a line). */
const STAMP = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
/** Enhanced LRC marks individual words with `<01:02.34>` — keep the words, drop the marks. */
const WORD_TAG = /<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g;

function parseLrc(raw: string): LyricsLine[] {
  const lines: LyricsLine[] = [];

  for (const row of raw.split(/\r?\n/)) {
    const timeStamps: number[] = [];
    let match = STAMP.exec(row);
    while (match) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fraction = match[3] ? Number(match[3].padEnd(3, '0')) / 1000 : 0;
      timeStamps.push(minutes * 60 + seconds + fraction);
      match = STAMP.exec(row);
    }
    STAMP.lastIndex = 0;
    if (timeStamps.length === 0) continue; // metadata tag like [ar:...]

    const text = row.replace(STAMP, '').replace(WORD_TAG, '').trim();
    STAMP.lastIndex = 0;
    for (const time of timeStamps) lines.push({ time, text });
  }

  return lines.sort((a, b) => a.time - b.time);
}

/** Lowercase, strip punctuation, collapse spaces — for comparing names only. */
function normalise(value: string | undefined): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .replace(/[‘’`´]/g, "'")
    .replace(/[^0-9a-z\u00c0-\u024f\u0400-\u04ff\u0600-\u06ff\u0900-\u097f\u0980-\u09ff\u4e00-\u9fff ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** `Darling (From "7 Khoon Maaf") [Remastered]` → `Darling`. */
function cleanTitle(value: string): string {
  return value
    .replace(/\((?:from|feat\.?|ft\.?|with|live|remaster(?:ed)?|version|soundtrack)[^)]*\)/gi, ' ')
    .replace(/\[(?:from|feat\.?|ft\.?|with|live|remaster(?:ed)?|version)[^\]]*\]/gi, ' ')
    .replace(/\s+-\s+(?:from|feat\.?|ft\.?)\b.*$/i, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "Kanye West feat. Jay-Z" → "Kanye West", for credit-tolerant matching. */
function primaryArtist(artist: string): string {
  return artist.split(/,| feat\.?| featuring | & |\/|;/i)[0].trim();
}

function words(value: string): string[] {
  return normalise(value).split(' ').filter((word) => word.length > 1);
}

function overlaps(a: string[], b: string[]): boolean {
  return a.some((word) => b.includes(word));
}

/**
 * How likely is `candidate` the same recording as `want`? 0 means "not this
 * song"; higher is better. Timed lyrics win over plain ones on purpose — that
 * is the whole point of the scoring.
 */
function scoreTrack(candidate: LrclibTrack, want: { title: string; artist: string; duration: number }): number {
  const title = normalise(cleanTitle(want.title));
  const candidateTitle = normalise(cleanTitle(candidate.trackName ?? ''));
  if (!title || !candidateTitle) return 0;
  if (title !== candidateTitle && !title.includes(candidateTitle) && !candidateTitle.includes(title)) {
    return 0;
  }

  let points = 0;

  points += title === candidateTitle ? 6 : 3;

  const candidateDuration = candidate.duration ?? 0;
  if (want.duration > 0 && candidateDuration > 0) {
    const diff = Math.abs(want.duration - candidateDuration);
    if (diff <= 2) points += 4;
    else if (diff <= 6) points += 2;
    else if (diff <= 15) points += 1;
    else if (diff > 45) points -= 8; // different edit — almost certainly wrong
  }

  const artist = normalise(want.artist);
  const primary = normalise(primaryArtist(want.artist));
  const candidateArtist = normalise(candidate.artistName ?? '');
  if (candidateArtist) {
    if (candidateArtist === artist) points += 3;
    else if (primary && candidateArtist === primary) points += 3;
    else if (primary && candidateArtist.includes(primary)) points += 2;
    else if (overlaps(words(want.artist), words(candidateArtist))) points += 1;
  }

  if (candidate.syncedLyrics) points += 4;

  return points;
}

function toResult(track: LrclibTrack): LyricsResult | null {
  const synced = track.syncedLyrics ? parseLrc(track.syncedLyrics) : [];
  const plain = track.plainLyrics?.trim() ? track.plainLyrics : null;
  const instrumental = track.instrumental === true;
  if (synced.length === 0 && !plain && !instrumental) return null;
  return {
    synced: synced.length > 0 ? synced : null,
    plain,
    instrumental,
  };
}

async function request(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { headers: HEADERS, signal: controller.signal });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Lyrics lookup failed (${response.status})`);
    return (await response.json()) as unknown;
  } finally {
    clearTimeout(timeout);
  }
}

/** Exact-match endpoint: cheap and right most of the time, so it goes first. */
async function exactLookup(
  title: string,
  artist: string,
  album: string,
  duration: number,
): Promise<LrclibTrack | null> {
  const params = new URLSearchParams({ track_name: title, artist_name: artist });
  if (album) params.set('album_name', album);
  if (duration >= 1 && duration <= 3600) params.set('duration', String(Math.round(duration)));
  const body = await request(`${BASE}/get?${params.toString()}`);
  return body && typeof body === 'object' && !Array.isArray(body) ? (body as LrclibTrack) : null;
}

/** Free-text search: what rescues plain-only records, credits and off durations. */
async function searchLookup(query: string): Promise<LrclibTrack[]> {
  if (!query.trim()) return [];
  const body = await request(`${BASE}/search?${new URLSearchParams({ q: query }).toString()}`);
  return Array.isArray(body) ? (body as LrclibTrack[]) : [];
}

export async function fetchLyrics(song: Song): Promise<LyricsResult | null> {
  const key = `${song.title}|${song.artist}|${Math.round(song.duration)}`;
  if (cache.has(key)) return cache.get(key) ?? null;

  const artist = song.artist.trim();
  const primary = primaryArtist(artist);
  const want = { title: song.title, artist, duration: song.duration || 0 };

  let best: LrclibTrack | null = null;
  let bestScore = 0;

  const consider = (track: LrclibTrack | null): void => {
    if (!track) return;
    const points = scoreTrack(track, want);
    if (points > bestScore) {
      best = track;
      bestScore = points;
    }
  };

  // 1. Exact match — instant when the tags are clean.
  consider(await exactLookup(song.title, artist, song.album, song.duration));

  // 2. Only pay for search when the exact record has no timings (or found none).
  const bestHasSync = (): boolean => Boolean(best && (best.syncedLyrics ?? '').length > 0);
  if (!bestHasSync()) {
    const queries = [
      `${cleanTitle(song.title)} ${primary}`,
      `${cleanTitle(song.title)} ${artist}`,
      song.album ? `${cleanTitle(song.title)} ${song.album}` : '',
    ];
    for (const query of queries) {
      if (!query.trim()) continue;
      try {
        for (const track of await searchLookup(query)) consider(track);
      } catch {
        // one dead query must not kill the whole lookup
      }
      if (bestHasSync()) break;
    }
  }

  // 3. Nothing matched well enough — better an empty screen than wrong lyrics.
  const result = best && bestScore >= MIN_SCORE ? toResult(best) : null;
  cache.set(key, result);
  return result;
}
