export interface SpotifyTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  albumArt: string; // URL
  duration: number; // ms
  spotifyUri: string;
}

export interface ResolvedSong extends SpotifyTrack {
  youtubeVideoId: string | null;
  status: 'available' | 'unavailable' | 'stream_error';
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  songs: ResolvedSong[];
  createdAt: number;
  updatedAt: number;
}

export interface YtDlpResult {
  videoId: string;
  title: string;
  channelTitle: string;
  duration: number;
  streamUrl: string | null;
}

export interface YoutubeSearchResult {
  videoId: string;
  title: string;
  channelTitle: string;
  duration?: string;
}

export interface SessionData {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  user?: {
    displayName: string;
    email: string;
    avatarUrl: string;
  };
}