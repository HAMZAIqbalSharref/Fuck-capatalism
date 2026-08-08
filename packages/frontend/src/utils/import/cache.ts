/**
 * YouTube resolution cache.
 *
 * Persisted to localStorage so resolved artist|title pairs survive page reloads
 * and are reused across import sessions. This avoids redundant YouTube API calls
 * when re-importing the same songs.
 */

const CACHE_KEY = 'yt_cache';
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

interface CacheEntry {
  videoId: string;
  title: string;
  cachedAt: number;
}

function storageKey(artist: string, title: string): string {
  return `${artist.toLowerCase()}|${title.toLowerCase()}`;
}

function loadPersisted(): Record<string, CacheEntry> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CacheEntry>;
    // Evict stale entries
    const now = Date.now();
    return Object.fromEntries(
      Object.entries(parsed).filter(([, v]) => now - v.cachedAt < MAX_AGE_MS)
    );
  } catch {
    return {};
  }
}

function persist(data: Record<string, CacheEntry>): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch {
    // localStorage full or unavailable — silently degrade
  }
}

export class YouTubeCache {
  private data: Record<string, CacheEntry>;

  constructor() {
    this.data = loadPersisted();
  }

  /** Look up a cached resolution. Returns `null` on miss. */
  get(artist: string, title: string): { videoId: string; title: string } | null {
    const entry = this.data[storageKey(artist, title)];
    if (!entry) return null;
    if (Date.now() - entry.cachedAt >= MAX_AGE_MS) {
      delete this.data[storageKey(artist, title)];
      persist(this.data);
      return null;
    }
    return { videoId: entry.videoId, title: entry.title };
  }

  /** Store a resolution. */
  set(artist: string, title: string, videoId: string, youtubeTitle: string): void {
    this.data[storageKey(artist, title)] = {
      videoId,
      title: youtubeTitle,
      cachedAt: Date.now(),
    };
    persist(this.data);
  }

  /** Number of entries currently in cache. */
  get size(): number {
    return Object.keys(this.data).length;
  }

  /** Remove all entries. */
  clear(): void {
    this.data = {};
    persist(this.data);
  }
}

/** Singleton — same cache shared across the whole app. */
export const youtubeCache = new YouTubeCache();
