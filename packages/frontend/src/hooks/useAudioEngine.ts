import { useRef, useCallback, useEffect } from 'react';
import { PlayerState, PlayerAction } from '../utils/types';
import { logger } from '../utils/logger';

const log = logger.child('AudioEngine');

// ── Stream URL cache (frontend) ──────────────────────────────────────────
// YouTube CDN proxy URLs are cached for a short time to avoid redundant
// backend calls and speed up repeated plays.
const streamUrlCache = new Map<string, { url: string; ts: number }>();
const STREAM_URL_TTL = 30 * 60 * 1000; // 30 min

function getCachedUrl(videoId: string): string | null {
  const entry = streamUrlCache.get(videoId);
  if (entry && Date.now() - entry.ts < STREAM_URL_TTL) {
    return entry.url;
  }
  streamUrlCache.delete(videoId);
  return null;
}

function setCachedUrl(videoId: string, url: string): void {
  streamUrlCache.set(videoId, { url, ts: Date.now() });
}

function getAudioUrl(videoId: string, refresh = false): string {
  // Check cache first (unless forced refresh)
  if (!refresh) {
    const cached = getCachedUrl(videoId);
    if (cached) return cached;
  }

  const url = `/api/audio/proxy/${videoId}${refresh ? '?refresh=true' : ''}`;
  setCachedUrl(videoId, url);
  return url;
}

// ── Retry constants ──────────────────────────────────────────────────────
const MAX_MEDIA_RETRIES = 3;
const RETRY_DELAY_MS = 1500;
const AUTO_SKIP_DELAY_MS = 5000;

interface UseAudioEngineProps {
  state: PlayerState;
  dispatch: React.Dispatch<PlayerAction>;
}

export function useAudioEngine({ state, dispatch }: UseAudioEngineProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadRef = useRef<HTMLAudioElement | null>(null);
  const lastTimeUpdateRef = useRef<number>(0);
  const mediaRetryCountRef = useRef<number>(0);
  const currentVideoIdRef = useRef<string>('');
  const skipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Helper: force-refresh the stream URL and reload ───────────────────
  const forceRefreshAudio = useCallback((audio: HTMLAudioElement, videoId: string) => {
    const freshUrl = getAudioUrl(videoId, true);
    log.info(`Refreshing stream URL for ${videoId}`);
    audio.src = freshUrl;
    audio.load();
  }, []);

  // ── Helper: skip to next song after a delay ───────────────────────────
  const scheduleSkip = useCallback(() => {
    if (skipTimerRef.current) clearTimeout(skipTimerRef.current);
    skipTimerRef.current = setTimeout(() => {
      log.info('Auto-skipping to next song after playback failure');
      dispatch({ type: 'NEXT' });
    }, AUTO_SKIP_DELAY_MS);
  }, [dispatch]);

  // ── Create audio elements once ────────────────────────────────────────
  useEffect(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.preload = 'auto';
      log.debug('Created primary audio element');
    }
    if (!preloadRef.current) {
      preloadRef.current = new Audio();
      preloadRef.current.preload = 'auto';
      log.debug('Created preload audio element');
    }

    const audio = audioRef.current;
    const preload = preloadRef.current;

    // ── Event handlers ──────────────────────────────────────────────────

    const onTimeUpdate = () => {
      const now = Date.now();
      if (now - lastTimeUpdateRef.current > 100) {
        lastTimeUpdateRef.current = now;
        dispatch({ type: 'UPDATE_TIME', time: audio.currentTime });
      }
    };

    const onLoadedMetadata = () => {
      if (isFinite(audio.duration) && audio.duration > 0) {
        log.debug(`Loaded metadata: duration=${audio.duration.toFixed(1)}s`);
        dispatch({ type: 'SET_DURATION', duration: audio.duration });
      }
    };

    const onDurationChange = () => {
      if (isFinite(audio.duration) && audio.duration > 0) {
        dispatch({ type: 'SET_DURATION', duration: audio.duration });
      }
    };

    const onEnded = () => {
      log.debug('Song ended');
      dispatch({ type: 'NEXT' });
    };

    const onWaiting = () => {
      log.debug('Audio buffering...');
      dispatch({ type: 'SET_LOADING', loading: true });
    };

    const onPlaying = () => {
      dispatch({ type: 'SET_LOADING', loading: false });
    };

    const onCanPlay = () => {
      log.debug('Can play');
      dispatch({ type: 'SET_LOADING', loading: false });
      if (state.isPlaying && audio.paused) {
        audio.play().catch(e => {
          if (e.name === 'NotAllowedError') {
            dispatch({ type: 'SET_ERROR', error: 'Click anywhere to enable audio' });
          }
        });
      }
    };

    const onError = (e: Event) => {
      const mediaError = (e.target as HTMLAudioElement)?.error;
      const code = mediaError?.code || 0;
      const msg = mediaError?.message || '';
      const videoId = currentVideoIdRef.current;
      const retryCount = mediaRetryCountRef.current;

      log.error(`MediaError for ${videoId || 'unknown'}`, {
        code,
        MEDIA_ERR_ABORTED: code === 1,
        MEDIA_ERR_NETWORK: code === 2,
        MEDIA_ERR_DECODE: code === 3,
        MEDIA_ERR_SRC_NOT_SUPPORTED: code === 4,
        message: msg,
        retryCount,
        src: audio.src?.slice(0, 100),
      });

      // MEDIA_ERR_ABORTED (1) is usually from seeking — don't retry
      if (code === 1) return;

      // ── Automatic retry ──────────────────────────────────────────────
      // Retry on MEDIA_ERR_NETWORK (2), MEDIA_ERR_DECODE (3),
      // or MEDIA_ERR_SRC_NOT_SUPPORTED (4)
      if (retryCount < MAX_MEDIA_RETRIES) {
        mediaRetryCountRef.current = retryCount + 1;
        const delay = RETRY_DELAY_MS * (retryCount + 1);
        log.info(`Retry ${retryCount + 1}/${MAX_MEDIA_RETRIES} for ${videoId} in ${delay}ms`);

        setTimeout(() => {
          if (videoId) {
            forceRefreshAudio(audio, videoId);
          }
        }, delay);
        return;
      }

      // ── Give up ──────────────────────────────────────────────────────
      let friendlyMsg = 'Failed to play audio';
      if (code === 2) friendlyMsg = 'Audio decoding error — unsupported format';
      else if (code === 3) friendlyMsg = 'Audio could not be downloaded — check connection';
      else if (code === 4) friendlyMsg = 'Audio source not supported by this browser';
      dispatch({ type: 'SET_ERROR', error: `${friendlyMsg} (tried ${MAX_MEDIA_RETRIES + 1}x)` });
      dispatch({ type: 'SET_LOADING', loading: false });

      // Auto-skip after a delay
      scheduleSkip();
    };

    const onLoadStart = () => {
      log.debug(`loadstart: ${audio.src?.slice(0, 80)}`);
      dispatch({ type: 'SET_LOADING', loading: true });
    };

    const onStalled = () => {
      log.warn('Audio stalled during loading');
    };

    // Attach event listeners
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('durationchange', onDurationChange);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('loadstart', onLoadStart);
    audio.addEventListener('stalled', onStalled);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('durationchange', onDurationChange);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('loadstart', onLoadStart);
      audio.removeEventListener('stalled', onStalled);

      if (skipTimerRef.current) clearTimeout(skipTimerRef.current);
    };
  }, [dispatch, state.isPlaying, forceRefreshAudio, scheduleSkip]);

  // ── Preload next song ─────────────────────────────────────────────────
  useEffect(() => {
    const preload = preloadRef.current;
    if (!preload) return;

    const queue = state.queue;
    const currentIdx = state.queueIndex;

    // Check if there's a next song
    if (currentIdx >= 0 && currentIdx < queue.length - 1) {
      const nextSong = queue[currentIdx + 1];
      const nextVideoId = nextSong.youtubeVideoId;
      if (nextVideoId) {
        const nextUrl = getAudioUrl(nextVideoId);
        if (!preload.src.includes(nextVideoId)) {
          log.debug(`Preloading next: "${nextSong.title}" (${nextVideoId})`);
          preload.src = nextUrl;
          preload.load();
        }
      }
    }
  }, [state.queue, state.queueIndex]);

  // ── When song changes, load audio ─────────────────────────────────────
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const currentSong = state.queue[state.queueIndex];
    if (!currentSong) return;

    const videoId = currentSong.youtubeVideoId;
    if (!videoId) {
      dispatch({ type: 'SET_ERROR', error: 'No YouTube video found for this song' });
      setTimeout(() => dispatch({ type: 'NEXT' }), 3000);
      return;
    }

    // Track current video ID for error handler
    currentVideoIdRef.current = videoId;
    // Reset retry counter for new song
    mediaRetryCountRef.current = 0;
    // Clear any pending skip timer
    if (skipTimerRef.current) clearTimeout(skipTimerRef.current);

    const audioUrl = getAudioUrl(videoId);

    log.info(`Loading song: "${currentSong.title}" (${videoId})`);

    // If we're already playing this URL, just ensure playback
    if (audio.src.includes(audioUrl) && audio.src !== '') {
      log.debug('Same URL, ensuring playback');
      if (state.isPlaying && audio.paused) {
        audio.play().catch(() => {});
      }
      return;
    }

    // Check if preloaded element has this song ready
    const preload = preloadRef.current;
    let usePreloaded = false;
    if (preload && preload.src.includes(videoId)) {
      log.debug('Using preloaded audio element');
      // Move the preloaded source to the active element
      audio.src = preload.src;
      // Reset preload element
      preload.src = '';
      usePreloaded = true;
    }

    if (!usePreloaded) {
      // Load new audio source via proxy
      dispatch({ type: 'SET_LOADING', loading: true });
      dispatch({ type: 'SET_STREAM_URL', url: audioUrl });

      audio.src = audioUrl;
      audio.load();
    }

    if (state.isPlaying) {
      setTimeout(() => {
        if (audio.paused && state.isPlaying) {
          audio.play().catch(() => {});
        }
      }, 500);
    }
  }, [state.queueIndex, state.queue, dispatch, state.isPlaying]);

  // ── Sync volume ───────────────────────────────────────────────────────
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = state.isMuted ? 0 : state.volume;
  }, [state.volume, state.isMuted]);

  // ── Sync play/pause ───────────────────────────────────────────────────
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (state.isPlaying && audio.paused && audio.src) {
      audio.play().catch(e => {
        if (e.name === 'NotAllowedError') {
          dispatch({ type: 'SET_ERROR', error: 'Click anywhere to enable audio' });
        }
      });
    } else if (!state.isPlaying && !audio.paused) {
      audio.pause();
    }
  }, [state.isPlaying, dispatch]);

  // ── Seek ──────────────────────────────────────────────────────────────
  const seek = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const safeTime = isFinite(time) ? Math.max(0, time) : 0;
    audio.currentTime = safeTime;
    dispatch({ type: 'SEEK', time: safeTime });
  }, [dispatch]);

  // ── Click-to-play (for autoplay policy) ──────────────────────────────
  const enableAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio && state.isPlaying && audio.paused) {
      audio.play().catch(() => {});
    }
    dispatch({ type: 'SET_ERROR', error: null });
  }, [state.isPlaying, dispatch]);

  // ── Cleanup on unmount ────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      const audio = audioRef.current;
      const preload = preloadRef.current;
      if (audio) {
        audio.pause();
        audio.src = '';
      }
      if (preload) {
        preload.pause();
        preload.src = '';
      }
      if (skipTimerRef.current) clearTimeout(skipTimerRef.current);
    };
  }, []);

  return { seek, enableAudio, audioRef };
}
