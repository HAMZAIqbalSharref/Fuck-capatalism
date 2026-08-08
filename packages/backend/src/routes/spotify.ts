import { Router, Request, Response } from 'express';
import { getAllLikedSongs } from '../services/spotifyApi';
import { resolveSpotifyTracks } from '../services/spotifyClient';
import sessionStore from '../sessionStore';
import logger from '../utils/logger';

const router = Router();

// Middleware to authenticate requests
function requireAuth(req: Request, res: Response, next: Function) {
  const sessionId = req.headers.authorization?.replace('Bearer ', '');
  if (!sessionId) {
    return res.status(401).json({ error: 'No session' });
  }

  const session = sessionStore.get(sessionId);
  if (!session) {
    return res.status(401).json({ error: 'Session expired' });
  }

  (req as any).session = session;
  (req as any).sessionId = sessionId;
  next();
}

// Get all liked songs from Spotify
router.get('/liked-songs', requireAuth, async (req: Request, res: Response) => {
  try {
    const session = (req as any).session;
    const songs = await getAllLikedSongs(session.accessToken, session.refreshToken);

    res.json({
      total: songs.length,
      songs,
    });
  } catch (err: any) {
    logger.error('Failed to fetch liked songs:', err.message);
    res.status(500).json({
      error: 'Failed to fetch liked songs',
      message: err.message,
    });
  }
});

/**
 * Resolve Spotify track IDs to song info.
 * Uses Client Credentials — no user login or Premium required.
 * Accepts: { trackIds: string[] }
 */
router.post('/resolve-tracks', async (req: Request, res: Response) => {
  const { trackIds } = req.body;

  if (!Array.isArray(trackIds) || trackIds.length === 0) {
    return res.status(400).json({ error: 'Array of trackIds is required' });
  }

  try {
    const tracks = await resolveSpotifyTracks(trackIds);
    res.json({ tracks });
  } catch (err: any) {
    logger.error('Spotify resolve error:', err.message);

    // Check if credentials are the issue
    if (err.message.includes('not configured')) {
      return res.status(400).json({
        error: 'Spotify API not configured',
        message: 'Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in .env to enable Spotify URL import.',
      });
    }

    res.status(500).json({ error: 'Failed to resolve tracks', message: err.message });
  }
});

export default router;