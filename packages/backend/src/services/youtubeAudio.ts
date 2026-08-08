import { execFile } from 'child_process';
import { promisify } from 'util';
import logger from '../utils/logger';

const execFileAsync = promisify(execFile);
const log = logger.child('YouTubeAudio');

// Cache for stream URLs (they expire because YouTube CDN URLs are time-limited)
const streamCache = new Map<string, { streamUrl: string; timestamp: number }>();
const CACHE_TTL = 1 * 60 * 60 * 1000; // 1 hour (was 6h — URLs expire unpredictably)

/**
 * Get a direct audio stream URL for a YouTube video using yt-dlp.
 * Returns the direct CDN URL (no download, just URL extraction).
 *
 * @param videoId  YouTube video ID
 * @param refresh  When true, bypasses the cache and re-fetches from yt-dlp
 */
export async function getAudioStream(videoId: string, refresh = false): Promise<string | null> {
  const start = Date.now();

  // Check cache (unless refresh is requested)
  if (!refresh) {
    const cached = streamCache.get(videoId);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      log.debug(`Cache hit ${videoId} (age=${Math.round((Date.now() - cached.timestamp) / 1000)}s)`);
      return cached.streamUrl;
    }
  }

  try {
    log.debug(`Extracting stream ${videoId}${refresh ? ' (forced)' : ''}`);

    // yt-dlp -g prints the direct stream URL to stdout
    const { stdout } = await execFileAsync('yt-dlp', [
      '-g',
      '-f', 'bestaudio[ext=m4a]/bestaudio/best',
      `https://www.youtube.com/watch?v=${videoId}`,
      '--no-warnings',
    ]);

    const streamUrl = stdout.trim();
    if (!streamUrl) {
      log.warn(`No stream URL returned for ${videoId}`);
      return null;
    }

    // Cache it (even on refresh — always store the freshest URL)
    streamCache.set(videoId, { streamUrl, timestamp: Date.now() });
    log.info(`Extracted ${videoId} (${Date.now() - start}ms)`);
    return streamUrl;
  } catch (err: any) {
    log.error(`yt-dlp failed for ${videoId}: ${err.message}`);

    // Try with alternative format as fallback
    try {
      log.debug(`Retrying with alternative format for ${videoId}`);
      const { stdout } = await execFileAsync('yt-dlp', [
        '-g',
        '-f', 'bestaudio/best',
        `https://www.youtube.com/watch?v=${videoId}`,
        '--no-warnings',
      ]);

      const streamUrl = stdout.trim();
      if (streamUrl) {
        streamCache.set(videoId, { streamUrl, timestamp: Date.now() });
        log.info(`Fallback extracted ${videoId} (${Date.now() - start}ms)`);
        return streamUrl;
      }
    } catch (fallbackErr: any) {
      log.error(`Fallback also failed for ${videoId}: ${fallbackErr.message}`);
    }

    return null;
  }
}

/**
 * Clear the stream URL cache (useful when URLs expire).
 */
export function clearStreamCache(): void {
  streamCache.clear();
  log.debug('Stream cache cleared');
}
