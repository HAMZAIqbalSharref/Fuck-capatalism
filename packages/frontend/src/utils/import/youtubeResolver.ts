/**
 * Per-song YouTube resolver with caching and retry.
 *
 * Each song is resolved independently so a single 429 doesn't wipe out a batch.
 * Implements the MediaResolver interface for provider-agnostic use.
 */

import { resolveYouTubeAudio } from '../../api/audio';
import { YouTubeCache } from './cache';
import { withRetry } from './retryUtility';
import { PipelineConfig, MediaResolver } from './types';
import { ResolvedSource } from '../types';
import { logger } from '../logger';

const log = logger.child('YouTubeResolver');

export interface ResolveResult {
  youtubeVideoId: string;
  youtubeTitle: string;
}

/**
 * Frontend stream URL cache: avoids redundant backend calls for stream URLs.
 * YouTube CDN URLs are cached for 30 minutes.
 */
const streamUrlCache = new Map<string, { url: string; ts: number }>();
const STREAM_URL_TTL = 30 * 60 * 1000; // 30 min

export class YouTubeResolver implements MediaResolver {
  readonly name = 'youtube';
  private cache: YouTubeCache;
  private config: Pick<PipelineConfig, 'maxRetries' | 'retryBaseDelayMs'>;

  constructor(
    cache: YouTubeCache,
    config: Pick<PipelineConfig, 'maxRetries' | 'retryBaseDelayMs'>
  ) {
    this.cache = cache;
    this.config = config;
  }

  /**
   * Resolve a single song to a YouTube video ID.
   *
   * Checks cache first; if hit, returns immediately without API call.
   * If miss, calls the backend /api/audio/resolve endpoint with retry logic.
   *
   * Implements MediaResolver.resolve()
   */
  async resolve(artist: string, title: string): Promise<ResolvedSource | null> {
    // 1. Check cache
    const cached = this.cache.get(artist, title);
    if (cached) {
      log.debug(`Cache hit: "${artist} - ${title}" → ${cached.videoId}`);
      return { provider: 'youtube', id: cached.videoId, title: cached.title };
    }

    // 2. Resolve via API with retry
    const label = `"${artist} - ${title}"`;
    const retryHistory: { attempt: number; error: string; delayMs: number }[] = [];

    try {
      const results = await withRetry(
        () => resolveYouTubeAudio([{ artist, title }]),
        label,
        {
          maxRetries: this.config.maxRetries,
          baseDelayMs: this.config.retryBaseDelayMs,
          onRetry: (attempt, err) => {
            const errMsg = (err as any)?.response?.status || (err as any)?.code || String(err);
            retryHistory.push({
              attempt,
              error: errMsg,
              delayMs: this.config.retryBaseDelayMs * Math.pow(2, attempt - 1),
            });
            log.warn(`Retry ${attempt}/${this.config.maxRetries} for ${label}: ${errMsg}`);
          },
          onGiveUp: () => {
            log.warn(`Giving up on ${label} after ${this.config.maxRetries + 1} attempts`);
          },
        }
      );

      const result = results[0];
      if (result?.status === 'available' && result.youtubeVideoId) {
        // Cache the result
        this.cache.set(artist, title, result.youtubeVideoId, result.youtubeTitle || title);
        log.info(`Resolved ${label} → ${result.youtubeVideoId} (score: ${result.matchScore ?? 'N/A'})`);
        return {
          provider: 'youtube',
          id: result.youtubeVideoId,
          title: result.youtubeTitle || title,
        };
      }

      // YouTube returned "not available" for this song
      log.warn(`${label}: not available on YouTube`);
      return null;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      log.error(`${label}: failed after ${this.config.maxRetries + 1} attempts: ${errMsg}`);
      return null;
    }
  }

  /**
   * Get a playable stream URL for a YouTube video.
   * Caches the URL on the frontend with a 30-minute TTL.
   *
   * Implements MediaResolver.getStreamUrl()
   */
  async getStreamUrl(videoId: string, refresh = false): Promise<string | null> {
    // Check frontend cache
    if (!refresh) {
      const cached = streamUrlCache.get(videoId);
      if (cached && Date.now() - cached.ts < STREAM_URL_TTL) {
        log.debug(`Stream URL cache hit ${videoId}`);
        return cached.url;
      }
    }

    try {
      // For YouTube, we use the proxy endpoint directly (no need for a separate stream URL call)
      const proxyUrl = `/api/audio/proxy/${videoId}${refresh ? '?refresh=true' : ''}`;
      streamUrlCache.set(videoId, { url: proxyUrl, ts: Date.now() });
      log.debug(`Stream URL for ${videoId}: ${proxyUrl}`);
      return proxyUrl;
    } catch (err) {
      log.error(`Stream URL failed for ${videoId}: ${String(err)}`);
      return null;
    }
  }

  /** Clear the frontend stream URL cache. */
  clearStreamCache(): void {
    streamUrlCache.clear();
    log.debug('Stream URL cache cleared');
  }
}
