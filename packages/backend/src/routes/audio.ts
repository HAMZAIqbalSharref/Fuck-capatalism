import { Router, Request, Response } from 'express';
import http from 'http';
import https from 'https';
import { searchYouTube } from '../services/youtubeSearch';
import { getAudioStream, clearStreamCache } from '../services/youtubeAudio';
import { findBestMatch } from '../services/youtubeMatcher';
import { audioLimiter } from '../middleware/rateLimiter';
import logger from '../utils/logger';

const log = logger.child('AudioRoute');

const router = Router();

// Search YouTube for a song
router.get('/search', async (req: Request, res: Response) => {
  const query = req.query.q as string;
  if (!query || !query.trim()) {
    return res.status(400).json({ error: 'Query parameter "q" is required' });
  }

  const start = Date.now();
  try {
    const results = await searchYouTube(query.trim());
    log.info(`Search "${query.slice(0, 60)}" → ${results.length} results (${Date.now() - start}ms)`);
    res.json({ query, results });
  } catch (err: any) {
    log.error(`Search "${query.slice(0, 60)}" failed: ${err.message}`);
    res.status(500).json({ error: 'Search failed', message: err.message });
  }
});

// Get audio stream URL for a video (returns the direct CDN URL)
// ?refresh=true  — bypasses the server-side stream URL cache
router.get('/stream/:videoId', audioLimiter, async (req: Request, res: Response) => {
  const { videoId } = req.params;
  const refresh = req.query.refresh === 'true';
  const start = Date.now();

  if (refresh) {
    log.info(`Stream ${videoId} (refresh, bypassing cache)`);
  }

  try {
    const streamUrl = await getAudioStream(videoId, refresh);
    if (!streamUrl) {
      log.warn(`Stream ${videoId}: no URL returned`);
      return res.status(404).json({ error: 'Could not extract audio stream' });
    }
    log.info(`Stream ${videoId} → OK (${Date.now() - start}ms)`);
    res.json({ videoId, streamUrl });
  } catch (err: any) {
    log.error(`Stream ${videoId}: ${err.message}`);
    res.status(500).json({ error: 'Stream extraction failed', message: err.message });
  }
});

/**
 * Proxy endpoint: streams audio from YouTube CDN through our server.
 * This avoids CORS issues since the browser talks to our origin.
 * Frontend sets <audio src="/api/audio/proxy/:videoId">
 *
 * ?refresh=true  — bypasses the server-side stream URL cache
 */
router.get('/proxy/:videoId', audioLimiter, async (req: Request, res: Response) => {
  const { videoId } = req.params;
  const refresh = req.query.refresh === 'true';
  const start = Date.now();

  try {
    const streamUrl = await getAudioStream(videoId, refresh);
    if (!streamUrl) {
      log.warn(`Proxy ${videoId}: no stream URL`);
      return res.status(404).json({ error: 'Could not extract audio stream' });
    }

    log.debug(`Proxying ${videoId} (${Date.now() - start}ms)`);

    // Determine http vs https
    const fetcher = streamUrl.startsWith('https') ? https : http;

    // Forward the Range header to the upstream request if present
    const upstreamHeaders: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0',
    };
    if (req.headers.range) {
      upstreamHeaders['Range'] = req.headers.range as string;
    }

    // Fetch the stream from YouTube CDN and pipe it to the response
    const proxyReq = fetcher.get(streamUrl, { headers: upstreamHeaders }, (proxyRes) => {
      // Use the upstream status code (200 or 206 for ranges)
      const statusCode = proxyRes.statusCode || 200;
      res.status(statusCode);

      // Forward relevant headers
      const headersToForward: Record<string, string> = {
        'Content-Type': (proxyRes.headers['content-type'] as string) || 'audio/mp4',
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'private, max-age=3600',
      };
      if (proxyRes.headers['content-range']) {
        headersToForward['Content-Range'] = proxyRes.headers['content-range'] as string;
      }
      if (proxyRes.headers['content-length']) {
        headersToForward['Content-Length'] = proxyRes.headers['content-length'] as string;
      }
      res.set(headersToForward);

      proxyRes.pipe(res);

      proxyRes.on('error', (err) => {
        logger.error(`Proxy stream error for ${videoId}:`, err.message);
        if (!res.headersSent) {
          res.status(502).json({ error: 'Stream error' });
        }
        res.end();
      });
    }).on('error', (err: any) => {
      // Abort errors happen when the client seeks away — that's normal
      if (err.code === 'ECONNRESET' || err.code === 'ERR_STREAM_PREMATURE_CLOSE') return;
      logger.error(`Proxy fetch error for ${videoId}:`, err.message);
      if (!res.headersSent) {
        res.status(502).json({ error: 'Failed to fetch stream' });
      }
    });

    // When client aborts (seeking away), clean up the CDN request
    req.on('close', () => {
      proxyReq.destroy();
    });
  } catch (err: any) {
    logger.error('Proxy error:', err.message);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Proxy failed', message: err.message });
    }
  }
});

// Batch resolve: accept array of { title, artist }, return YouTube video IDs
router.post('/resolve', audioLimiter, async (req: Request, res: Response) => {
  const { songs } = req.body;
  if (!Array.isArray(songs) || songs.length === 0) {
    return res.status(400).json({ error: 'Array of { title, artist } required' });
  }

  const resolveStart = Date.now();
  log.info(`Resolve: ${songs.length} songs`);

  const results = [];
  const batchSize = 5;
  let matched = 0;
  let unavailable = 0;

  for (let i = 0; i < songs.length; i += batchSize) {
    const batch = songs.slice(i, i + batchSize);
    const batchStart = Date.now();
    const batchResults = await Promise.allSettled(
      batch.map(async (song: { title: string; artist: string }) => {
        const match = await findBestMatch(song.artist, song.title);

        if (!match || !match.videoId) {
          return {
            title: song.title,
            artist: song.artist,
            youtubeVideoId: null,
            status: 'unavailable' as const,
            matchLog: match?.log || [],
          };
        }

        return {
          title: song.title,
          artist: song.artist,
          youtubeVideoId: match.videoId,
          youtubeTitle: match.videoTitle,
          status: 'available' as const,
          matchScore: match.score,
          matchLog: match.log,
        };
      })
    );

    for (const result of batchResults) {
      if (result.status === 'fulfilled') {
        results.push(result.value);
        if (result.value.youtubeVideoId) matched++;
        else unavailable++;
      } else {
        results.push({
          title: 'Unknown',
          artist: 'Unknown',
          youtubeVideoId: null,
          status: 'stream_error' as const,
          matchLog: [],
        });
        unavailable++;
      }
    }

    log.debug(`Resolve batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(songs.length / batchSize)}: ` +
      `${batch.length} songs, ${Date.now() - batchStart}ms`);

    // Small delay between batches to avoid rate limiting
    if (i + batchSize < songs.length) {
      await new Promise(r => setTimeout(r, 500));
    }
  }

  log.info(`Resolve ${songs.length} songs → ${matched} matched, ${unavailable} unavailable (${Date.now() - resolveStart}ms)`);
  res.json({ results });
});

/**
 * Pipe endpoint: runs yt-dlp and pipes audio directly to the client.
 * More reliable than CDN proxy because it doesn't rely on signed URLs.
 * Frontend sets <audio src="/api/audio/pipe/:videoId">
 */
router.get('/pipe/:videoId', audioLimiter, async (req: Request, res: Response) => {
  const { videoId } = req.params;

  try {
    logger.debug(`Piping audio for video ${videoId}`);

    const { execFile, spawn } = await import('child_process');

    // First try to get the format info to set proper Content-Type
    // Spawn yt-dlp and pipe its output directly
    const ytProcess = spawn('yt-dlp', [
      '-f', 'bestaudio',
      '-o', '-',
      `https://www.youtube.com/watch?v=${videoId}`,
      '--no-warnings',
    ], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let headersSet = false;

    ytProcess.stdout.once('data', () => {
      if (!headersSet) {
        headersSet = true;
        res.set({
          'Content-Type': 'audio/webm',
          'Cache-Control': 'no-cache',
          'Transfer-Encoding': 'chunked',
        });
      }
    });

    ytProcess.stdout.pipe(res);

    ytProcess.on('error', (err) => {
      logger.error(`yt-dlp spawn error for ${videoId}:`, err.message);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to start audio extraction' });
      }
    });

    ytProcess.on('exit', (code) => {
      if (code !== 0) {
        logger.warn(`yt-dlp exited with code ${code} for ${videoId}`);
      }
    });

    // Collect stderr for debugging
    let stderr = '';
    ytProcess.stderr?.on('data', (data) => {
      stderr += data.toString();
    });
    ytProcess.stderr?.on('end', () => {
      if (stderr && stderr.includes('ERROR')) {
        logger.error(`yt-dlp error for ${videoId}: ${stderr.slice(0, 200)}`);
      }
    });

    req.on('close', () => {
      ytProcess.kill();
    });
  } catch (err: any) {
    logger.error('Pipe error:', err.message);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Audio pipe failed', message: err.message });
    }
  }
});

export default router;
