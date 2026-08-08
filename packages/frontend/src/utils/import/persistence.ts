/**
 * Import-state persistence.
 *
 * Saves/loads the current import state to localStorage so it survives page
 * reloads, tab crashes, or accidental navigation. On resume the pipeline can
 * continue from where it left off instead of starting over.
 */

import { ImportState, ImportSessionState } from './types';

const STATE_KEY = 'import_state';
const SESSION_KEY = 'import_session';

export class ImportPersistence {
  // ── Pipeline state (for resume) ────────────────────────────────────────

  /**
   * Persist the current import state.
   * Call after every completed or failed song, plus the skipped count.
   */
  save(state: ImportState): void {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch {
      // localStorage may be full or disabled in private mode
      console.warn('[import] Failed to persist import state');
    }
  }

  /** Retrieve any saved import state, or `null` if none exists. */
  load(): ImportState | null {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return null;
      const state = JSON.parse(raw) as ImportState;
      // Validate shape
      if (!state.importId || !state.songs || !Array.isArray(state.songs)) {
        this.clear();
        return null;
      }
      return state;
    } catch {
      this.clear();
      return null;
    }
  }

  /** Remove persisted state — call when import finishes or is cancelled. */
  clear(): void {
    try {
      localStorage.removeItem(STATE_KEY);
    } catch {
      // ignore
    }
  }

  /** Quick check without deserialising the full state. */
  hasPending(): boolean {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return false;
      const state = JSON.parse(raw) as ImportState;
      return !state.isComplete;
    } catch {
      return false;
    }
  }

  // ── Session state (for ImportPage UI restoration) ──────────────────────

  /**
   * Save the current import page session (screen, progress, logs, result).
   * This lets the ImportPage look exactly as it was when the user
   * navigates back to it.
   */
  saveSession(session: ImportSessionState): void {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      console.warn('[import] Failed to persist session');
    }
  }

  /** Load a previously saved import session, or null. */
  loadSession(): ImportSessionState | null {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as ImportSessionState;
    } catch {
      this.clearSession();
      return null;
    }
  }

  /** Clear the saved session — call when starting a new import or dismissing. */
  clearSession(): void {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  }
}

export const importPersistence = new ImportPersistence();
