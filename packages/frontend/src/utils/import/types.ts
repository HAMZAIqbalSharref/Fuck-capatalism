/** A song waiting to be processed through the import pipeline */
export interface ImportSong {
  artist: string;
  title: string;
  /** Optional — set if the song came from a Spotify URL */
  spotifyId?: string;
}

/** What one song produced after going through the pipeline */
export interface SongResult {
  /** Only present if resolution + save succeeded */
  ok: true;
  artist: string;
  title: string;
  youtubeVideoId: string;
  youtubeTitle: string;
}

export interface SongFailure {
  ok: false;
  artist: string;
  title: string;
  error: string;
  /** Number of times we retried before giving up */
  retries?: number;
}

export type SongOutcome = SongResult | SongFailure;

/** Stages the pipeline reports to the UI */
export type PipelineStage =
  | 'idle'
  | 'parsing'
  | 'spotify'
  | 'youtube'
  | 'saving'
  | 'finished'
  | 'error';

export interface PipelineProgress {
  stage: PipelineStage;
  total: number;
  completed: number;
  failed: number;
  skipped: number;
  currentSong: string;
  /** ms since pipeline started */
  elapsed: number;
}

/** Full state persisted for resumability */
export interface ImportState {
  importId: string;
  timestamp: number;
  /** The raw pasted text so we can re-parse on resume */
  originalText: string;
  /** The full song list after Spotify resolution, in original order */
  songs: ImportSong[];
  /** Keys of songs that are known to have failed (artist|title) */
  failedKeys: string[];
  /** Full details of failed songs (for retry display) */
  failedSongs: { artist: string; title: string; error: string }[];
  /** Number of songs that were skipped (already in library) */
  skippedCount: number;
  /** Whether all songs have been processed */
  isComplete: boolean;
}

/** Session state persisted for ImportPage UI restoration */
export interface ImportSessionState {
  screen: 'idle' | 'importing' | 'complete';
  progress: PipelineProgress;
  logs: string[];
  result: {
    totalNew: number;
    skipped: number;
    imported: number;
    failed: { artist: string; title: string; error: string }[];
    allSongsCount: number;
  } | null;
  /** Textarea content — restored so the page looks exactly as it was left */
  text?: string;
}

/** Configuration for the pipeline */
export interface PipelineConfig {
  /** How many songs resolve concurrently (default 5) */
  concurrency: number;
  /** Delay (ms) between batches to avoid rate limits (default 400) */
  batchDelayMs: number;
  /** Max retries per song (default 3) */
  maxRetries: number;
  /** Base delay for exponential backoff in ms (default 1000) */
  retryBaseDelayMs: number;
}

export const DEFAULT_PIPELINE_CONFIG: PipelineConfig = {
  concurrency: 5,
  batchDelayMs: 400,
  maxRetries: 3,
  retryBaseDelayMs: 1000,
};

/** Callbacks the pipeline fires as it processes */
export interface PipelineCallbacks {
  onProgress: (progress: PipelineProgress) => void;
  onSongComplete: (song: SongResult) => void;
  onSongFailed: (failure: SongFailure) => void;
  onLog: (message: string) => void;
}

// ── Provider-agnostic resolver ─────────────────────────────────────────────

import { ResolvedSource } from '../types';

/**
 * A media resolver knows how to look up a song on a specific provider
 * (YouTube, SoundCloud, etc.) and optionally retrieve a stream URL.
 */
export interface MediaResolver {
  /** Short provider name, e.g. "youtube" */
  readonly name: string;
  /** Resolve a song to a provider-specific ID. Returns null if not found. */
  resolve(artist: string, title: string): Promise<ResolvedSource | null>;
  /**
   * Optional: get a playable stream URL for a previously-resolved source ID.
   * If not implemented, the caller falls back to its default streaming strategy.
   */
  getStreamUrl?(sourceId: string, refresh?: boolean): Promise<string | null>;
}
