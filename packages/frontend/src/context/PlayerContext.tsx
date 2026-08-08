import { createContext, useContext, useReducer, ReactNode } from 'react';
import { PlayerState, Song } from '../utils/types';
import { playerReducer, initialPlayerState } from './PlayerReducer';
import { useAudioEngine } from '../hooks/useAudioEngine';

interface PlayerContextType {
  state: PlayerState;
  dispatch: React.Dispatch<any>;
  // Convenience methods
  playSong(song: Song, queue?: Song[]): void;
  playPlaylist(songs: Song[], startIndex?: number): void;
  togglePlay(): void;
  next(): void;
  previous(): void;
  seek(time: number): void;
  setVolume(volume: number): void;
  toggleMute(): void;
  toggleShuffle(): void;
  cycleRepeat(): void;
  addToQueue(song: Song): void;
  playNext(song: Song): void;
  removeFromQueue(index: number): void;
  clearQueue(): void;
  enableAudio(): void;
  currentSong: Song | null;
}

const PlayerContext = createContext<PlayerContextType>(null!);

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(playerReducer, initialPlayerState);
  const { seek, enableAudio } = useAudioEngine({ state, dispatch });

  const currentSong = state.queue[state.queueIndex] || null;

  const playSong = (song: Song, queue?: Song[]) => {
    dispatch({ type: 'PLAY_SONG_NOW', song, queue });
  };

  const playPlaylist = (songs: Song[], startIndex = 0) => {
    dispatch({ type: 'SET_QUEUE', queue: songs, startIndex });
  };

  const togglePlay = () => dispatch({ type: 'TOGGLE_PLAY' });
  const next = () => dispatch({ type: 'NEXT' });
  const previous = () => dispatch({ type: 'PREVIOUS' });

  const setVolume = (volume: number) => dispatch({ type: 'SET_VOLUME', volume });
  const toggleMute = () => dispatch({ type: 'TOGGLE_MUTE' });

  const toggleShuffle = () => dispatch({ type: 'SET_SHUFFLE', shuffle: !state.shuffleMode });

  const cycleRepeat = () => {
    const modes: ('none' | 'all' | 'one')[] = ['none', 'all', 'one'];
    const idx = modes.indexOf(state.repeatMode);
    const nextMode = modes[(idx + 1) % modes.length];
    dispatch({ type: 'SET_REPEAT', repeat: nextMode });
  };

  const addToQueue = (song: Song) => dispatch({ type: 'ADD_TO_QUEUE', song });
  const playNext = (song: Song) => dispatch({ type: 'PLAY_NEXT', song });
  const removeFromQueue = (index: number) => dispatch({ type: 'REMOVE_FROM_QUEUE', index });
  const clearQueue = () => dispatch({ type: 'CLEAR_QUEUE' });

  return (
    <PlayerContext.Provider
      value={{
        state,
        dispatch,
        playSong,
        playPlaylist,
        togglePlay,
        next,
        previous,
        seek,
        setVolume,
        toggleMute,
        toggleShuffle,
        cycleRepeat,
        addToQueue,
        playNext,
        removeFromQueue,
        clearQueue,
        enableAudio,
        currentSong,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export const usePlayer = () => useContext(PlayerContext);