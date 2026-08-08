import axios from 'axios';
import config from '../config';
import logger from '../utils/logger';

export interface SpotifyTrackInfo {
  id: string;
  title: string;
  artist: string;
  album: string;
  albumArt: string;
}

// In-memory token cache for Client Credentials flow
let cachedToken: { token: string; expiresAt: number } | null = null;

// In-memory cache for embed-scraped results (avoids re-fetching on re-import)
const scrapedCache = new Map<string, SpotifyTrackInfo>();

const SPOTIFY_API_TOKEN = 'https://accounts.spotify.com/api/token';
const SPOTIFY_API_TRACKS = 'https://api.spotify.com/v1/tracks';
const SPOTIFY_EMBED_TRACK = 'https://open.spotify.com/embed/track/';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

// ─── Client Credentials (Premium required for app owner) ────────────────────

async function getClientToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) {
    return cachedToken.token;
  }

  if (!config.spotify.clientId || !config.spotify.clientSecret) {
    throw new Error('not configured');
  }

  try {
    const res = await axios.post(
      SPOTIFY_API_TOKEN,
      new URLSearchParams({ grant_type: 'client_credentials' }).toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization:
            'Basic ' +
            Buffer.from(config.spotify.clientId + ':' + config.spotify.clientSecret).toString(
              'base64'
            ),
        },
      }
    );

    cachedToken = {
      token: res.data.access_token,
      expiresAt: Date.now() + res.data.expires_in * 1000 - 60_000, // 1 min safety margin
    };

    return cachedToken.token;
  } catch (err: any) {
    logger.error('Spotify client credentials error:', err.response?.data || err.message);
    throw new Error('not configured');
  }
}

// ─── Embed page parsing (no Premium needed) ────────────────────────────────

interface EmbedTrackData {
  name: string;
  artists: { name: string; uri: string }[];
  title?: string;
  releaseDate?: { isoString: string };
  duration?: number;
  visualIdentity?: {
    image?: { url: string; maxHeight: number; maxWidth: number }[];
  };
}

/**
 * Extract track metadata from Spotify's embed page (server-rendered Next.js).
 * The page contains a __NEXT_DATA__ script with all track info.
 * This works without any authentication.
 */
async function resolveViaEmbed(trackId: string): Promise<SpotifyTrackInfo | null> {
  // Check in-memory cache
  const cached = scrapedCache.get(trackId);
  if (cached) return cached;

  try {
    const res = await axios.get(`${SPOTIFY_EMBED_TRACK}${trackId}`, {
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'text/html',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      timeout: 12000,
    });

    const html: string = res.data;

    // Extract __NEXT_DATA__ JSON
    const match = html.match(
      /<script\s+id="__NEXT_DATA__"\s+type="application\/json">([\s\S]*?)<\/script>/
    );
    if (!match) {
      logger.warn(`Embed ${trackId}: no __NEXT_DATA__ found`);
      return null;
    }

    let data: any;
    try {
      data = JSON.parse(match[1]);
    } catch {
      logger.warn(`Embed ${trackId}: failed to parse __NEXT_DATA__ JSON`);
      return null;
    }

    // Navigate to the entity data
    const entity: EmbedTrackData | undefined =
      data?.props?.pageProps?.state?.data?.entity;
    if (!entity) {
      logger.warn(`Embed ${trackId}: no entity in page data`);
      return null;
    }

    const title = entity.name || entity.title || '';
    if (!title) {
      logger.warn(`Embed ${trackId}: no track name found`);
      return null;
    }

    const artist = entity.artists?.map((a: any) => a.name).join(', ') || '';
    const album = ''; // Album name is not in the embed page data
    const albumArt =
      entity.visualIdentity?.image?.[0]?.url || '';

    const info: SpotifyTrackInfo = { id: trackId, title, artist, album, albumArt };
    scrapedCache.set(trackId, info);
    return info;
  } catch (err: any) {
    if (err.code === 'ECONNABORTED') {
      logger.warn(`Embed ${trackId}: timeout`);
    } else {
      logger.warn(`Embed ${trackId}: ${err.response?.status || err.message}`);
    }
    return null;
  }
}

// ─── Main resolver ──────────────────────────────────────────────────────────

/**
 * Resolve Spotify track IDs to track metadata.
 *
 * Strategy:
 *   1. Try Spotify Web API via Client Credentials flow
 *      (requires the Spotify app owner to have a Premium subscription)
 *   2. If API fails (403, no credentials, etc.), fall back to parsing
 *      the Spotify embed page's server-rendered __NEXT_DATA__
 *      (works without any authentication)
 *
 * @param trackIds - Array of Spotify track IDs
 * @returns Array of resolved track info (failed tracks are omitted)
 */
export async function resolveSpotifyTracks(trackIds: string[]): Promise<SpotifyTrackInfo[]> {
  if (trackIds.length === 0) return [];

  // ── Attempt 1: Spotify Web API ────────────────────────────────────────
  const hasCredentials = !!(config.spotify.clientId && config.spotify.clientSecret);
  let shouldScrape = false;

  if (hasCredentials) {
    try {
      const token = await getClientToken();
      const results: SpotifyTrackInfo[] = [];

      for (let i = 0; i < trackIds.length; i += 50) {
        const batch = trackIds.slice(i, i + 50);
        const res = await axios.get(SPOTIFY_API_TRACKS, {
          headers: { Authorization: `Bearer ${token}` },
          params: { ids: batch.join(',') },
        });

        for (const track of res.data.tracks) {
          if (!track) continue;
          results.push({
            id: track.id,
            title: track.name,
            artist: track.artists.map((a: any) => a.name).join(', '),
            album: track.album?.name || '',
            albumArt: track.album?.images?.[0]?.url || '',
          });
        }
      }

      logger.info(`Spotify API: resolved ${results.length}/${trackIds.length} tracks`);
      return results;
    } catch (err: any) {
      // Invalidate token cache on any error
      cachedToken = null;

      if (err.response?.status === 403 || err.message === 'not configured') {
        logger.warn(
          `Spotify API unavailable (${err.response?.status || 'no credentials'}). ` +
            `Falling back to embed scraping for ${trackIds.length} tracks.`
        );
        shouldScrape = true;
      } else {
        // Unexpected error — re-throw
        logger.error('Spotify API error:', err.response?.data || err.message);
        throw err;
      }
    }
  } else {
    logger.info('Spotify credentials not configured — using embed scraping.');
    shouldScrape = true;
  }

  if (!shouldScrape) {
    return [];
  }

  // ── Attempt 2: Embed page scraping ────────────────────────────────────
  const results: SpotifyTrackInfo[] = [];
  let failed = 0;

  // Parallel with concurrency limit of 8
  const CONCURRENCY = 8;
  for (let i = 0; i < trackIds.length; i += CONCURRENCY) {
    const batch = trackIds.slice(i, i + CONCURRENCY);
    const batchResults = await Promise.all(batch.map(id => resolveViaEmbed(id)));
    for (const info of batchResults) {
      if (info) {
        results.push(info);
      } else {
        failed++;
      }
    }
    // Brief pause between batches to avoid rate limiting
    if (i + CONCURRENCY < trackIds.length) {
      await new Promise(r => setTimeout(r, 200));
    }
  }

  logger.info(`Embed scrape: resolved ${results.length}/${trackIds.length} tracks (${failed} failed)`);
  return results;
}
