import { useState, useCallback, useEffect, useRef } from 'react';
import { useLibrary } from '../context/LibraryContext';
import { useToast } from '../components/ui/Toast';
import { parseSongText } from '../utils/parsers';
import { runImportPipeline, retryFailedSongs, PipelineResult } from '../utils/import/pipeline';
import { youtubeCache } from '../utils/import/cache';
import { importPersistence } from '../utils/import/persistence';
import { DEFAULT_PIPELINE_CONFIG, ImportSessionState, PipelineProgress } from '../utils/import/types';
import ImportProgress from '../components/import/ImportProgress';
import Button from '../components/ui/Button';
import {
  useImportUI,
  setImportUI,
  resetImportUI,
  appendImportLog,
  isImportUIHydrated,
  markImportUIHydrated,
  hydrateImportUIFromSession,
  INITIAL_PROGRESS,
} from '../utils/import/uiStore';

const CONFIG = {
  ...DEFAULT_PIPELINE_CONFIG,
  concurrency: 5,
  batchDelayMs: 400,
  maxRetries: 3,
  retryBaseDelayMs: 1000,
};

export default function ImportPage() {
  const { addSongs } = useLibrary();
  const { showToast } = useToast();

  // All page state lives in the external store so it survives navigating
  // away to Library / Home / etc. and coming back.
  const { screen, progress, logs, result, hasSession, spotifyUrlCount, text } = useImportUI();

  const [hasPendingImport, setHasPendingImport] = useState(false);

  const abortRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // ── On a fresh mount, restore from the persisted session (full reload).
  //    For SPA navigation the store already holds the live state, so we skip. ──
  useEffect(() => {
    if (isImportUIHydrated()) return;

    if (importPersistence.hasPending()) {
      setHasPendingImport(true);
    }

    const session = importPersistence.loadSession();
    if (session) {
      hydrateImportUIFromSession(session);
      // A reload can't resume a live pipeline — fall back to the idle screen
      // (the "unfinished import" banner handles resuming from disk).
      if (session.screen === 'importing') {
        setImportUI({ screen: 'idle' });
        importPersistence.clearSession();
      }
    }
    markImportUIHydrated();
  }, []);

  // ── Persist session whenever the store state changes ────────────────────
  useEffect(() => {
    const timer = setTimeout(() => {
      const session: ImportSessionState = {
        screen,
        progress,
        logs,
        result: result
          ? {
              totalNew: result.totalNew,
              skipped: result.skipped,
              imported: result.imported.length,
              failed: result.failed,
              allSongsCount: result.allSongs.length,
            }
          : null,
        text,
      };
      importPersistence.saveSession(session);
    }, 200);
    return () => clearTimeout(timer);
  }, [screen, progress, logs, result, text]);

  const onProgressCallback = useCallback((p: PipelineProgress) => {
    setImportUI({ progress: { ...p } });
  }, []);

  const onLogCallback = useCallback((msg: string) => {
    appendImportLog(msg);
  }, []);

  const handleImport = useCallback(async (isRetry = false, retrySongs?: { artist: string; title: string }[]) => {
    if (abortRef.current) return;

    // Resolve the text: either from the store (live textarea) or the retry list
    let textToImport = '';
    if (isRetry) {
      if (retrySongs && retrySongs.length > 0) {
        textToImport = retrySongs.map(s => `${s.artist} - ${s.title}`).join('\n');
      } else {
        showToast('No songs to retry', 'info');
        return;
      }
    } else {
      textToImport = text.trim();
      if (!textToImport) {
        showToast('Paste some songs or Spotify URLs first!', 'error');
        return;
      }
    }

    // Clear any stale session when starting fresh
    importPersistence.clearSession();

    abortRef.current = false;
    setImportUI({
      screen: 'importing',
      progress: INITIAL_PROGRESS,
      logs: [],
      result: null,
      hasSession: false,
    });

    try {
      let pipelineResult: PipelineResult;
      if (isRetry && retrySongs && retrySongs.length > 0) {
        pipelineResult = await retryFailedSongs(
          textToImport,
          retrySongs,
          addSongs,
          youtubeCache,
          {
            onProgress: onProgressCallback,
            onSongComplete: () => {},
            onSongFailed: () => {},
            onLog: onLogCallback,
          },
          CONFIG
        );
      } else {
        pipelineResult = await runImportPipeline(
          textToImport,
          addSongs,
          youtubeCache,
          {
            onProgress: onProgressCallback,
            onSongComplete: () => {},
            onSongFailed: () => {},
            onLog: onLogCallback,
          },
          CONFIG
        );
      }
      setImportUI({ screen: 'complete', result: pipelineResult });
    } catch (err: any) {
      showToast(`Import failed: ${err.message || 'unknown error'}`, 'error');
      setImportUI({ screen: 'idle' });
    }
  }, [addSongs, onProgressCallback, onLogCallback, showToast, text]);

  const handleResume = useCallback(async () => {
    const state = importPersistence.load();
    if (!state || state.isComplete) {
      setHasPendingImport(false);
      return;
    }
    // Restore the original text so the import continues from where it stopped
    setImportUI({ text: state.originalText });

    // Filter out failed songs — only process remaining
    const failedSet = new Set(state.failedKeys);
    const remainingSongs = state.songs.filter(
      s => !failedSet.has(`${s.artist.toLowerCase()}|${s.title.toLowerCase()}`)
    );

    if (remainingSongs.length === 0) {
      showToast('All songs were already processed', 'info');
      setHasPendingImport(false);
      importPersistence.clear();
      return;
    }

    setHasPendingImport(false);
    await handleImport(false);
  }, [handleImport, showToast]);

  const handleRetry = useCallback(() => {
    const failedSongs = result?.failed || [];
    if (failedSongs.length === 0) return;
    handleImport(true, failedSongs);
  }, [result, handleImport]);

  const handleReset = useCallback(() => {
    abortRef.current = false;
    setHasPendingImport(false);
    importPersistence.clear();
    importPersistence.clearSession();
    resetImportUI();
  }, []);

  const handleTextChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    const parsed = parseSongText(value);
    setImportUI({ text: value, spotifyUrlCount: parsed.spotifyTrackIds.length });
    // Clear any pending import flag if user modifies the text
    if (hasPendingImport) {
      setHasPendingImport(false);
    }
  }, [hasPendingImport]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      handleImport(false);
    }
  };

  return (
    <div className="page import-page">
      <div className="page-header">
        <h1>Import Songs</h1>
      </div>

      {/* Restore previous complete session banner */}
      {screen === 'idle' && hasSession && (
        <div className="import-resume-banner">
          <span>📋 Previous import session found.</span>
          <Button onClick={() => setImportUI({ hasSession: false })} variant="ghost">
            Dismiss
          </Button>
        </div>
      )}

      {screen === 'idle' && (
        <div className="import-idle">
          <div className="import-icon">↓</div>
          <h2>Import your music</h2>
          <p>
            Paste your songs below — one per line. Works great with Spotify's copy
            (select all in Liked Songs → Copy → Paste here).
          </p>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '-8px' }}>
            Formats: <code>Artist - Title</code>, tab-separated, or Spotify URLs
          </p>

          {hasPendingImport && (
            <div className="import-resume-banner">
              <span>⏸ You have an unfinished import.</span>
              <Button onClick={handleResume} variant="primary">
                Resume Import
              </Button>
              <Button onClick={() => { setHasPendingImport(false); importPersistence.clear(); }} variant="ghost">
                Dismiss
              </Button>
            </div>
          )}

          <textarea
            ref={textareaRef}
            id="import-textarea"
            className="input"
            value={text}
            onChange={handleTextChange}
            style={{
              width: '100%',
              minHeight: '200px',
              resize: 'vertical',
              fontFamily: 'monospace',
              fontSize: '0.9rem',
              lineHeight: '1.6',
              marginTop: '16px',
            }}
            placeholder={`Daft Punk - Get Lucky\nQueen - Bohemian Rhapsody\nhttps://open.spotify.com/track/...`}
            onKeyDown={handleKeyDown}
          />

          {spotifyUrlCount > 0 && (
            <p style={{ color: 'var(--accent)', fontSize: '0.82rem', marginTop: '8px', alignSelf: 'flex-start' }}>
              Detected {spotifyUrlCount} Spotify track{spotifyUrlCount > 1 ? 's' : ''}
            </p>
          )}

          <div style={{ marginTop: '16px', display: 'flex', gap: '8px' }}>
            <Button onClick={() => handleImport(false)} variant="primary" className="import-start-btn">
              Parse & Import
            </Button>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem', alignSelf: 'center' }}>
              or Ctrl+Enter
            </span>
          </div>

          <div className="import-stats">
            <div className="import-stat">
              <span className="import-stat-value">
                {importPersistence.hasPending() ? '?' : '0'}
              </span>
              <span className="import-stat-label">In your library</span>
            </div>
          </div>
        </div>
      )}

      {screen === 'importing' && (
        <div className="import-progress-wrapper">
          <ImportProgress progress={progress} logs={logs} />
        </div>
      )}

      {screen === 'complete' && result && (
        <div className="import-complete">
          <div className={`import-complete-icon ${result.failed.length > 0 ? 'import-complete-icon--warn' : ''}`}>
            {result.failed.length > 0 ? '⚠' : '✓'}
          </div>
          <h2>Import {result.failed.length > 0 ? 'Complete with Errors' : 'Complete!'}</h2>

          <div className="import-summary-grid">
            <div className="import-summary-item">
              <span className="import-summary-value">{result.imported.length}</span>
              <span className="import-summary-label">Imported</span>
            </div>
            <div className="import-summary-item">
              <span className="import-summary-value">{result.skipped}</span>
              <span className="import-summary-label">Already in library</span>
            </div>
            <div className="import-summary-item">
              <span className="import-summary-value">{result.failed.length}</span>
              <span className="import-summary-label">Failed</span>
            </div>
          </div>

          {result.failed.length > 0 && (
            <details className="import-failed-details" style={{ marginTop: '16px', textAlign: 'left' }}>
              <summary style={{ cursor: 'pointer', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Show failed songs ({result.failed.length})
              </summary>
              <ul style={{ marginTop: '8px', fontSize: '0.82rem', color: 'var(--danger)', listStyle: 'none', padding: 0 }}>
                {result.failed.map((f, i) => (
                  <li key={i} style={{ padding: '4px 0' }}>
                    {f.artist} - {f.title}
                    <span style={{ color: 'var(--text-muted)', marginLeft: '8px', fontSize: '0.78rem' }}>
                      ({f.error})
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}

          <div style={{ marginTop: '20px', display: 'flex', gap: '8px', justifyContent: 'center' }}>
            {result.imported.length > 0 && (
              <a href="/library" className="btn btn-primary" style={{ padding: '10px 20px', borderRadius: '8px', background: 'var(--accent)', color: '#000', textDecoration: 'none' }}>
                Go to Library
              </a>
            )}
            {result.failed.length > 0 && (
              <Button onClick={handleRetry} variant="primary">
                Retry Failed ({result.failed.length})
              </Button>
            )}
            <Button onClick={handleReset} variant="secondary">
              Import More
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
