import SpotifyWebApi from 'spotify-web-api-node';
import { SpotifyTrack } from '../types';
import logger from '../utils/logger';

/**
 * Fetch ALL liked songs from Spotify (handles pagination).
 * Automatically refreshes token if expired.
 */
export async function getAllLikedSongs(
  accessToken: string,
  refreshToken: string
): Promise<SpotifyTrack[]> {
  const spotifyApi = new SpotifyWebApi({
    accessToken,
    refreshToken,
  });

  const tracks: SpotifyTrack[] = [];
  let offset = 0;
  const limit = 50;
  let hasMore = true;

  while (hasMore) {
    try {
      const response = await spotifyApi.getMySavedTracks({ limit, offset });

      const items = response.body.items;
      for (const item of items) {
        const tr = item.track;
        if (!tr) continue;

        tracks.push({
          id: tr.id,
          title: tr.name,
          artist: tr.artists.map((a: any) => a.name).join(', '),
          album: tr.album?.name || 'Unknown',
          albumArt: tr.album?.images?.[0]?.url || '',
          duration: tr.duration_ms || 0,
          spotifyUri: tr.uri || '',
        });
      }

      offset += limit;
      hasMore = response.body.next !== null;

      logger.debug(`Fetched ${tracks.length} liked songs so far...`);
    } catch (err: any) {
      // Try token refresh on 401
      if (err.statusCode === 401) {
        logger.info('Access token expired, refreshing...');
        try {
          const refreshed = await spotifyApi.refreshAccessToken();
          spotifyApi.setAccessToken(refreshed.body.access_token);
          continue; // Retry current page
        } catch (refreshErr: any) {
          logger.error('Token refresh failed:', refreshErr.message);
          throw new Error('Spotify session expired. Please reconnect.');
        }
      }

      // Handle rate limiting
      if (err.statusCode === 429) {
        const retryAfter = parseInt(err.headers?.['retry-after'] || '5', 10);
        logger.warn(`Rate limited. Waiting ${retryAfter} seconds...`);
        await new Promise(r => setTimeout(r, retryAfter * 1000));
        continue;
      }

      throw err;
    }
  }

  logger.info(`Total liked songs fetched: ${tracks.length}`);
  return tracks;
}