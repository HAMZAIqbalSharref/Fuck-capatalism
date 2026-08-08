/**
 * Import-page UI state, held outside the component so it survives route
 * navigation.
 *
 * ImportPage unmounts when the user navigates to Library / Home / etc. Any
 * `useState` inside it is destroyed, which is why the page "reset". This store
 * lives at module scope, so:
 *   - the running import pipeline keeps writing to it even while unmounted
 *   - returning to Import shows the exact state the user left off at
 *   - only the ImportPage subscribes (via useSyncExternalStore), so nothing
 *     else re-renders on progress ticks
 */

import { useSyncExternalStore } from 'react';
import { PipelineProgress, ImportSessionState } from './types';

export type ImportScreen = 'idle' | 'importing' | 'complete';

export const INITIAL_PROGRESS: PipelineProgress = {
  stage: 'idle',
  total: 0,
  completed: 0,
  failed: 0,
  skipped: 0,
  currentSong: '',
  elapsed: 0,
};

export interface ImportUIState {
  screen: ImportScreen;
  progress: PipelineProgress;
  logs: string[];
  result: {
    totalNew: number;
    skipped: number;
    /** Successfully imported songs (length = count; entries used for display) */
    imported: unknown[];
    failed: { artist: string; title: string; error: string }[];
    /** Full song list in original order (needed for retry) */
    allSongs: unknown[];
  } | null;
  /** Whether a previous complete session banner should show */
  hasSession: boolean;
  /** Number of Spotify track URLs detected in the textarea */
  spotifyUrlCount: number;
  /** Current textarea content */
  text: string;
}

const initialState: ImportUIState = {
  screen: 'idle',
  progress: INITIAL_PROGRESS,
  logs: [],
  result: null,
  hasSession: false,
  spotifyUrlCount: 0,
  text: '',
};

let state: ImportUIState = initialState;
/** True once the store has been mounted into a page session. */
let hydrated = false;

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach(l => l());
}

/** Read the current state (stable reference until the next write). */
export function getImportUI(): ImportUIState {
  return state;
}

/** Merge a partial update into the store and notify subscribers. */
export function setImportUI(patch: Partial<ImportUIState>): void {
  state = { ...state, ...patch };
  emit();
}

/**
 * Append a log line atomically. The pipeline logs from concurrent song
 * resolutions, so a read-modify-write through setImportUI could drop lines;
 * this reads the latest state synchronously in one turn.
 */
export function appendImportLog(msg: string): void {
  state = { ...state, logs: [...state.logs.slice(-99), msg] };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** React hook — re-renders the component on store changes. */
export function useImportUI(): ImportUIState {
  return useSyncExternalStore(subscribe, getImportUI);
}

export function isImportUIHydrated(): boolean {
  return hydrated;
}

/** Mark that the store has been initialised for this page session. */
export function markImportUIHydrated(): void {
  hydrated = true;
}

/** Reset to the pristine idle screen (the "Import More" / dismiss flows). */
export function resetImportUI(): void {
  state = initialState;
  hydrated = true;
  emit();
}

/**
 * Rebuild the store from a persisted session — used only on a full page
 * reload, where the module scope (and any running pipeline) was wiped.
 */
export function hydrateImportUIFromSession(session: ImportSessionState): void {
  state = {
    screen: session.screen,
    progress: session.progress,
    logs: session.logs,
    result: session.result
      ? {
          totalNew: session.result.totalNew,
          skipped: session.result.skipped,
          imported: Array.from({ length: session.result.imported }),
          failed: session.result.failed,
          allSongs: [],
        }
      : null,
    hasSession: session.screen === 'complete',
    spotifyUrlCount: 0,
    text: session.text ?? '',
  };
  hydrated = true;
  emit();
}
