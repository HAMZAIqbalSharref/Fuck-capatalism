/** A resolved media source (provider-agnostic). */
export interface MediaSource {
  provider: string;   // e.g. 'youtube', 'soundcloud' (extensible)
  id: string;         // the provider's track/video ID
  title?: string;     // human-readable title from the provider
  streamUrl?: string; // optional cached stream URL
}

/** Result of a media resolver lookup. */
export interface ResolvedSource {
  provider: string;
  id: string;
  title?: string;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  album: string;
  albumArt: string;
  duration: number; // ms
  spotifyUri?: string;
  youtubeVideoId: string | null;
  sources?: MediaSource[];   // NEW: provider-agnostic source list
  status: 'available' | 'unavailable' | 'stream_error';
}

/** Get the primary (first preferred) source ID for a song. */
export function getPrimarySourceId(song: Song): string | null {
  if (song.youtubeVideoId) return song.youtubeVideoId;
  if (song.sources && song.sources.length > 0) return song.sources[0].id;
  return null;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  songs: Song[];
  createdAt: number;
  updatedAt: number;
}

export interface PlayerState {
  queue: Song[];
  queueIndex: number;
  originalQueue: Song[];
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffleMode: boolean;
  repeatMode: 'none' | 'all' | 'one';
  currentStreamUrl: string | null;
  isLoading: boolean;
  error: string | null;
  isFullPlayerOpen: boolean;
  isQueueOpen: boolean;
}

export interface User {
  displayName: string;
  email: string;
  avatarUrl: string;
}

export type PlayerAction =
  | { type: 'SET_QUEUE'; queue: Song[]; startIndex: number }
  | { type: 'PLAY_SONG_NOW'; song: Song; queue?: Song[] }
  | { type: 'TOGGLE_PLAY' }
  | { type: 'PLAY' }
  | { type: 'PAUSE' }
  | { type: 'NEXT' }
  | { type: 'PREVIOUS' }
  | { type: 'SEEK'; time: number }
  | { type: 'SET_VOLUME'; volume: number }
  | { type: 'TOGGLE_MUTE' }
  | { type: 'SET_SHUFFLE'; shuffle: boolean }
  | { type: 'SET_REPEAT'; repeat: 'none' | 'all' | 'one' }
  | { type: 'ADD_TO_QUEUE'; song: Song }
  | { type: 'PLAY_NEXT'; song: Song }
  | { type: 'REMOVE_FROM_QUEUE'; index: number }
  | { type: 'CLEAR_QUEUE' }
  | { type: 'SET_STREAM_URL'; url: string }
  | { type: 'SET_DURATION'; duration: number }
  | { type: 'UPDATE_TIME'; time: number }
  | { type: 'SET_LOADING'; loading: boolean }
  | { type: 'SET_ERROR'; error: string | null }
  | { type: 'SET_FULL_PLAYER'; open: boolean }
  | { type: 'SET_QUEUE_OPEN'; open: boolean };