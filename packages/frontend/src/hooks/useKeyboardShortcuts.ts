import { useEffect, useRef } from 'react';
import { usePlayer } from '../context/PlayerContext';

/**
 * Global keyboard shortcuts for the music player.
 *
 * Space        — play / pause
 * Left arrow   — seek backward 5s
 * Right arrow  — seek forward 5s
 * Up arrow     — volume up 10%
 * Down arrow   — volume down 10%
 * M            — toggle mute
 * S            — toggle shuffle
 * R            — cycle repeat mode
 * Q            — toggle queue panel
 */
export function useKeyboardShortcuts() {
  const { state, dispatch } = usePlayer();

  // Keep a ref to the latest state so the listener doesn't close over stale values
  // but we don't need to re-register the listener every render.
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't capture when user is typing in an input/textarea
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const s = stateRef.current;

      switch (e.code) {
        case 'Space':
          e.preventDefault();
          if (s.queue.length > 0) {
            dispatch({ type: 'TOGGLE_PLAY' });
          }
          break;

        case 'ArrowLeft':
          e.preventDefault();
          dispatch({ type: 'SEEK', time: Math.max(0, s.currentTime - 5) });
          break;

        case 'ArrowRight':
          e.preventDefault();
          dispatch({ type: 'SEEK', time: Math.min(s.duration, s.currentTime + 5) });
          break;

        case 'ArrowUp':
          e.preventDefault();
          dispatch({ type: 'SET_VOLUME', volume: Math.min(1, s.volume + 0.1) });
          break;

        case 'ArrowDown':
          e.preventDefault();
          dispatch({ type: 'SET_VOLUME', volume: Math.max(0, s.volume - 0.1) });
          break;

        case 'KeyM':
          if (!e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            dispatch({ type: 'TOGGLE_MUTE' });
          }
          break;

        case 'KeyS':
          if (!e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            dispatch({ type: 'SET_SHUFFLE', shuffle: !s.shuffleMode });
          }
          break;

        case 'KeyR':
          if (!e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            const modes: ('none' | 'all' | 'one')[] = ['none', 'all', 'one'];
            const idx = modes.indexOf(s.repeatMode);
            const nextMode = modes[(idx + 1) % modes.length];
            dispatch({ type: 'SET_REPEAT', repeat: nextMode });
          }
          break;

        case 'KeyQ':
          if (!e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            dispatch({ type: 'SET_QUEUE_OPEN', open: !s.isQueueOpen });
          }
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [dispatch]); // dispatch is stable from useReducer
}
