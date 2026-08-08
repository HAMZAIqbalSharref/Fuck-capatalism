import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import axios from 'axios';
import SpotifyWebApi from 'spotify-web-api-node';
import config from '../config';
import sessionStore from '../sessionStore';
import logger from '../utils/logger';

const router = Router();

// Create a Spotify API instance for auth helpers
function createSpotifyApi(): any {
  return new SpotifyWebApi({
    clientId: config.spotify.clientId,
    clientSecret: config.spotify.clientSecret,
    redirectUri: config.spotify.redirectUri,
  });
}

// Redirect user to Spotify login
router.get('/spotify', (_req: Request, res: Response) => {
  const spotifyApi = createSpotifyApi();
  const state = crypto.randomUUID();

  // Store state for CSRF verification (expires in 10 min)
  sessionStore.set(`oauth_state_${state}`, {
    accessToken: '',
    refreshToken: '',
    expiresAt: Date.now() + 10 * 60 * 1000,
  });

  const authorizeURL = spotifyApi.createAuthorizeURL(
    ['user-library-read', 'user-read-email'],
    state
  );

  logger.debug('Redirecting to Spotify OAuth');
  res.redirect(authorizeURL);
});

// Spotify OAuth callback
router.get('/spotify/callback', async (req: Request, res: Response) => {
  const { code, state, error: oauthError } = req.query;

  if (oauthError) {
    logger.error('Spotify OAuth error:', oauthError);
    return res.redirect(`${config.frontendUrl}/login?error=${oauthError}`);
  }

  if (!state || typeof state !== 'string') {
    return res.redirect(`${config.frontendUrl}/login?error=missing_state`);
  }

  // Verify state (CSRF check)
  const storedState = sessionStore.get(`oauth_state_${state}`);
  if (!storedState) {
    return res.redirect(`${config.frontendUrl}/login?error=invalid_state`);
  }
  sessionStore.delete(`oauth_state_${state}`);

  if (!code || typeof code !== 'string') {
    return res.redirect(`${config.frontendUrl}/login?error=missing_code`);
  }

  try {
    // Direct API call to exchange code for tokens (bypasses library issues)
    const tokenResponse = await axios.post('https://accounts.spotify.com/api/token',
      new URLSearchParams({
        grant_type: 'authorization_code',
        code: code,
        redirect_uri: config.spotify.redirectUri,
      }).toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Authorization': 'Basic ' + Buffer.from(
            config.spotify.clientId + ':' + config.spotify.clientSecret
          ).toString('base64'),
        },
      }
    );

    const accessToken = tokenResponse.data.access_token;
    const refreshToken = tokenResponse.data.refresh_token;
    const expiresIn = tokenResponse.data.expires_in;

    // Fetch user info
    const meResponse = await axios.get('https://api.spotify.com/v1/me', {
      headers: { 'Authorization': `Bearer ${accessToken}` },
    });

    // Generate a session ID
    const sessionId = crypto.randomUUID();
    sessionStore.set(sessionId, {
      accessToken,
      refreshToken,
      expiresAt: Date.now() + expiresIn * 1000,
      user: {
        displayName: meResponse.data.display_name || 'Unknown',
        email: meResponse.data.email || '',
        avatarUrl: meResponse.data.images?.[0]?.url || '',
      },
    });

    // Redirect to frontend with session ID
    res.redirect(`${config.frontendUrl}/login?session=${sessionId}`);
  } catch (err: any) {
    logger.error('OAuth callback error:', err.message || err);
    if (err.response?.data) {
      logger.error('Spotify API error details:', JSON.stringify(err.response.data));
    }
    if (err.response?.status) {
      logger.error('Spotify HTTP status:', err.response.status);
    }
    res.redirect(`${config.frontendUrl}/login?error=auth_failed`);
  }
});

// Get current session info
router.get('/session', (req: Request, res: Response) => {
  const sessionId = req.headers.authorization?.replace('Bearer ', '');
  if (!sessionId) {
    return res.status(401).json({ error: 'No session' });
  }

  const session = sessionStore.get(sessionId);
  if (!session) {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }

  res.json({
    authenticated: true,
    user: session.user,
  });
});

export default router;