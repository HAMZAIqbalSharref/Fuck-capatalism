import axios from 'axios';
import config from '../config';
import { YoutubeSearchResult } from '../types';
import logger from '../utils/logger';

// Simple in-memory cache
const searchCache = new Map<string, { results: YoutubeSearchResult[]; timestamp: number }>();
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Search YouTube using the YouTube Data API v3.
 * Returns the best matching video results.
 *
 * @param query     The search query
 * @param maxResults Max results to return (default 5, max 50)
 */
export async function searchYouTube(query: string, maxResults: number = 5): Promise<YoutubeSearchResult[]> {
  // Check cache first
  const cached = searchCache.get(query);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    logger.debug(`YouTube search cache hit: "${query}"`);
    return cached.results;
  }

  try {
    logger.debug(`Searching YouTube: "${query}"`);

    const response = await axios.get('https://www.googleapis.com/youtube/v3/search', {
      params: {
        part: 'snippet',
        q: query,
        type: 'video',
        videoCategoryId: '10', // Music
        maxResults: maxResults,
        key: config.youtube.apiKey,
      },
    });

    const results: YoutubeSearchResult[] = response.data.items.map((item: any) => ({
      videoId: item.id.videoId,
      title: item.snippet.title,
      channelTitle: item.snippet.channelTitle,
    }));

    // Cache results
    searchCache.set(query, { results, timestamp: Date.now() });

    return results;
  } catch (err: any) {
    // If quota exceeded, fall back to yt-dlp search
    if (err.response?.status === 403 || err.response?.status === 429) {
      logger.warn('YouTube API quota exceeded, falling back to yt-dlp search');
      return searchYouTubeFallback(query);
    }

    logger.error('YouTube search error:', err.message);
    throw err;
  }
}

/**
 * Fallback search using yt-dlp when YouTube API quota is exhausted.
 */
async function searchYouTubeFallback(query: string): Promise<YoutubeSearchResult[]> {
  const { execFile } = await import('child_process');
  const { promisify } = await import('util');
  const execFileAsync = promisify(execFile);

  try {
    const { stdout } = await execFileAsync('yt-dlp', [
      `ytsearch5:${query}`,
      '--print', '%(id)s|%(title)s|%(channel)s',
      '--no-warnings',
    ]);

    const lines = stdout.trim().split('\n').filter(Boolean);
    const results: YoutubeSearchResult[] = lines.map(line => {
      const [videoId, title, channelTitle] = line.split('|');
      return { videoId, title, channelTitle };
    });

    searchCache.set(query, { results, timestamp: Date.now() });
    return results;
  } catch (err: any) {
    logger.error('yt-dlp search fallback failed:', err.message);
    return [];
  }
}