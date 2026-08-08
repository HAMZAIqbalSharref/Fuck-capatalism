import client from './client';

export interface SpotifyTrackInfo {
  id: string;
  title: string;
  artist: string;
  album: string;
  albumArt: string;
}

/**
 * Resolve Spotify track IDs to song info using the backend.
 * The backend uses Client Credentials (no user login needed).
 */
export async function resolveSpotifyTracks(
  trackIds: string[]
): Promise<SpotifyTrackInfo[]> {
  if (trackIds.length === 0) return [];

  const res = await client.post('/spotify/resolve-tracks', { trackIds });
  return res.data.tracks;
}
