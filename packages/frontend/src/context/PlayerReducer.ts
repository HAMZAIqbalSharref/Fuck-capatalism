import { PlayerState, PlayerAction } from '../utils/types';
import { shuffleArray } from '../utils/helpers';

export const initialPlayerState: PlayerState = {
  queue: [],
  queueIndex: -1,
  originalQueue: [],
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  volume: parseFloat(localStorage.getItem('player_volume') || '0.7'),
  isMuted: false,
  shuffleMode: localStorage.getItem('player_shuffle') === 'true',
  repeatMode: (localStorage.getItem('player_repeat') as 'none' | 'all' | 'one') || 'none',
  currentStreamUrl: null,
  isLoading: false,
  error: null,
  isFullPlayerOpen: false,
  isQueueOpen: false,
};

export function playerReducer(state: PlayerState, action: PlayerAction): PlayerState {
  switch (action.type) {
    case 'SET_QUEUE': {
      const queue = action.queue;
      const shuffled = state.shuffleMode ? shuffleArray(queue) : [...queue];
      return {
        ...state,
        queue: shuffled,
        originalQueue: [...queue],
        queueIndex: state.shuffleMode
          ? shuffled.findIndex(s => s.id === queue[action.startIndex]?.id)
          : action.startIndex,
        currentTime: 0,
        duration: 0,
        currentStreamUrl: null,
        error: null,
      };
    }

    case 'PLAY_SONG_NOW': {
      const song = action.song;
      const queue = action.queue || [song];
      const startIndex = queue.findIndex(s => s.id === song.id);
      const shuffled = state.shuffleMode ? shuffleArray(queue) : [...queue];
      return {
        ...state,
        queue: shuffled,
        originalQueue: [...queue],
        queueIndex: state.shuffleMode
          ? shuffled.findIndex(s => s.id === song.id)
          : startIndex,
        isPlaying: true,
        currentTime: 0,
        duration: 0,
        currentStreamUrl: null,
        error: null,
        isLoading: true,
      };
    }

    case 'TOGGLE_PLAY':
      return { ...state, isPlaying: !state.isPlaying };

    case 'PLAY':
      return { ...state, isPlaying: true };

    case 'PAUSE':
      return { ...state, isPlaying: false };

    case 'NEXT': {
      if (state.repeatMode === 'one') {
        // Replay same song
        return { ...state, currentTime: 0, isPlaying: true, isLoading: true };
      }

      if (state.queueIndex < state.queue.length - 1) {
        return {
          ...state,
          queueIndex: state.queueIndex + 1,
          currentTime: 0,
          duration: 0,
          currentStreamUrl: null,
          isPlaying: true,
          isLoading: true,
          error: null,
        };
      }

      // End of queue
      if (state.repeatMode === 'all') {
        return {
          ...state,
          queueIndex: 0,
          currentTime: 0,
          duration: 0,
          currentStreamUrl: null,
          isPlaying: true,
          isLoading: true,
          error: null,
        };
      }

      return { ...state, isPlaying: false, error: null };
    }

    case 'PREVIOUS': {
      if (state.currentTime > 3) {
        // Restart current song if >3 seconds in
        return { ...state, currentTime: 0 };
      }

      if (state.queueIndex > 0) {
        return {
          ...state,
          queueIndex: state.queueIndex - 1,
          currentTime: 0,
          duration: 0,
          currentStreamUrl: null,
          isPlaying: true,
          isLoading: true,
          error: null,
        };
      }

      return { ...state, currentTime: 0 };
    }

    case 'SEEK':
      return { ...state, currentTime: action.time };

    case 'SET_VOLUME': {
      const volume = Math.max(0, Math.min(1, action.volume));
      localStorage.setItem('player_volume', String(volume));
      return { ...state, volume, isMuted: volume === 0 };
    }

    case 'TOGGLE_MUTE':
      return { ...state, isMuted: !state.isMuted };

    case 'SET_SHUFFLE': {
      const shuffle = action.shuffle;
      localStorage.setItem('player_shuffle', String(shuffle));
      if (shuffle) {
        // Shuffle all songs except the current one
        const current = state.queue[state.queueIndex];
        const rest = state.queue.filter((_, i) => i !== state.queueIndex);
        const shuffled = shuffleArray(rest);
        shuffled.unshift(current);
        return {
          ...state,
          shuffleMode: true,
          queue: shuffled,
          queueIndex: 0,
          originalQueue: state.queue,
        };
      }
      // Restore original order
      const currentId = state.queue[state.queueIndex]?.id;
      const origIndex = state.originalQueue.findIndex(s => s.id === currentId);
      return {
        ...state,
        shuffleMode: false,
        queue: [...state.originalQueue],
        queueIndex: Math.max(0, origIndex),
      };
    }

    case 'SET_REPEAT': {
      localStorage.setItem('player_repeat', action.repeat);
      return { ...state, repeatMode: action.repeat };
    }

    case 'ADD_TO_QUEUE':
      return { ...state, queue: [...state.queue, action.song] };

    case 'PLAY_NEXT': {
      const newQueue = [...state.queue];
      newQueue.splice(state.queueIndex + 1, 0, action.song);
      return { ...state, queue: newQueue };
    }

    case 'REMOVE_FROM_QUEUE': {
      const q = state.queue.filter((_, i) => i !== action.index);
      let idx = state.queueIndex;
      if (action.index < state.queueIndex) idx--;
      return { ...state, queue: q, queueIndex: idx };
    }

    case 'CLEAR_QUEUE':
      return { ...state, queue: [], queueIndex: -1, isPlaying: false };

    case 'SET_STREAM_URL':
      return { ...state, currentStreamUrl: action.url, isLoading: false };

    case 'SET_DURATION':
      return { ...state, duration: action.duration };

    case 'UPDATE_TIME':
      return { ...state, currentTime: action.time };

    case 'SET_LOADING':
      return { ...state, isLoading: action.loading };

    case 'SET_ERROR':
      return { ...state, error: action.error, isLoading: false };

    case 'SET_FULL_PLAYER':
      return { ...state, isFullPlayerOpen: action.open };

    case 'SET_QUEUE_OPEN':
      return { ...state, isQueueOpen: action.open };

    default:
      return state;
  }
}