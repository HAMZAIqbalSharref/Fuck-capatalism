/**
 * Import pipeline — the main entry point.
 *
 * Orchestrates:
 *   1. Parse pasted text
 *   2. Resolve Spotify track IDs
 *   3. Deduplicate against existing library
 *   4. Concurrent YouTube resolution with cache + retry
 *   5. Incremental save to IndexedDB (every song persisted immediately)
 *   6. Progress/state persistence for resumability
 *
 * The pipeline NEVER aborts on a single song failure. Failed songs are
 * collected and a "Retry Failed" button is surfaced at the end.
 */

import { Song, ResolvedSource } from '../types';
import { parseSongText } from '../parsers';
import { resolveSpotifyTracks } from '../../api/spotify';
import { songRepository } from '../../db/songRepository';
import { YouTubeCache } from './cache';
import { YouTubeResolver } from './youtubeResolver';
import { ResolverRegistry } from './resolverRegistry';
import { QueueManager } from './queueManager';
import { ProgressTracker } from './progressTracker';
import { ImportPersistence } from './persistence';
import { logger as appLogger } from '../logger';
import {
  ImportSong,
  SongOutcome,
  PipelineConfig,
  DEFAULT_PIPELINE_CONFIG,
  PipelineCallbacks,
  PipelineProgress,
  ImportState,
} from './types';

// ── Helpers ─────────────────────────────────────────────────────────────────

function generateId(): string {
  return 'song_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
}

function songKey(artist: string, title: string): string {
  return `${artist.toLowerCase()}|${title.toLowerCase()}`;
}

function elapsedStr(ms: number): string {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}

// ── Logging helper ─────────────────────────────────────────────────────────

function makeLogger(onLog: (msg: string) => void) {
  const _fmt = () => new Date().toISOString().slice(11, 23);
  const log = (msg: string) => {
    const line = `[import] ${msg}`;
    console.log(`[${_fmt()}] [INFO] ${line}`);
    onLog(msg);
  };
  log.warn = (msg: string) => {
    const line = `[import] ${msg}`;
    console.warn(`[${_fmt()}] [WARN] ${line}`);
    onLog(`⚠ ${msg}`);
  };
  return log;
}

// ── Pipeline result ─────────────────────────────────────────────────────────

export interface PipelineResult {
  /** Total songs after Spotify resolution and dedup (the "new" songs) */
  totalNew: number;
  /** How many were already in the library */
  skipped: number;
  /** Successfully imported songs */
  imported: Song[];
  /** Songs that failed (for retry) */
  failed: { artist: string; title: string; error: string }[];
  /** The full list of songs in original order (needed for retry) */
  allSongs: ImportSong[];
}

// ── Main pipeline ───────────────────────────────────────────────────────────

/**
 * Run the full import pipeline.
 *
 * @param text        Raw pasted text
 * @param addSongsFn  Function to persist songs to the library
 * @param cache       YouTube resolution cache
 * @param callbacks   UI hooks (progress, logging, etc.)
 * @param config      Pipeline configuration (optional)
 * @returns           Summary of what happened
 */
/**
 * Build the default resolver registry (YouTube only, for now).
 */
export function createDefaultRegistry(cache: YouTubeCache, config: PipelineConfig): ResolverRegistry {
  const registry = new ResolverRegistry();
  const ytResolver = new YouTubeResolver(cache, config);
  registry.register(ytResolver);
  return registry;
}

export async function runImportPipeline(
  text: string,
  addSongsFn: (songs: Song[]) => Promise<number>,
  cache: YouTubeCache,
  callbacks: PipelineCallbacks,
  config: PipelineConfig = DEFAULT_PIPELINE_CONFIG,
  registry?: ResolverRegistry
): Promise<PipelineResult> {
  const persistence = new ImportPersistence();
  const log = makeLogger(callbacks.onLog);
  const totalStart = Date.now();

  // Set up resolver registry
  const resolverRegistry = registry ?? createDefaultRegistry(cache, config);

  // ── Step 0: Check for resumable state ─────────────────────────────────
  const savedState = persistence.load();
  let resumeMode = false;

  if (savedState && !savedState.isComplete && savedState.originalText === text) {
    resumeMode = true;
    log(`Resuming import #${savedState.importId.slice(0, 8)} ` +
      `(${savedState.songs.length} total, ${savedState.failedKeys.length} previously failed)`);
  }

  // ── Step 1: Parse ─────────────────────────────────────────────────────
  callbacks.onProgress({ stage: 'parsing', total: 0, completed: 0, failed: 0, skipped: 0, currentSong: '', elapsed: 0 });

  let allSongs: ImportSong[];
  let skippedCount = 0;

  if (resumeMode && savedState) {
    // Re-use the already-resolved song list
    allSongs = savedState.songs;
    skippedCount = savedState.skippedCount;
    log(`Reusing ${allSongs.length} previously resolved songs`);
  } else {
    const parsed = parseSongText(text);
    log(`Parsed: ${parsed.songs.length} text songs, ${parsed.spotifyTrackIds.length} Spotify URLs`);

    // Resolve Spotify track IDs
    if (parsed.spotifyTrackIds.length > 0) {
      callbacks.onProgress({ stage: 'spotify', total: 0, completed: 0, failed: 0, skipped: 0, currentSong: '', elapsed: 0 });
      log(`Resolving ${parsed.spotifyTrackIds.length} Spotify tracks...`);
      try {
        const spotifyTracks = await resolveSpotifyTracks(parsed.spotifyTrackIds);
        log(`Resolved ${spotifyTracks.length}/${parsed.spotifyTrackIds.length} Spotify tracks`);
        // Merge parsed songs + Spotify-resolved songs
        allSongs = [
          ...parsed.songs.map(s => ({ artist: s.artist, title: s.title })),
          ...spotifyTracks.map(t => ({ artist: t.artist, title: t.title })),
        ];
      } catch (err: any) {
        log.warn(`Spotify resolution failed: ${err.message || 'unknown error'}. Proceeding with text-parsed songs only.`);
        allSongs = parsed.songs.map(s => ({ artist: s.artist, title: s.title }));
      }
    } else {
      allSongs = parsed.songs.map(s => ({ artist: s.artist, title: s.title }));
    }

    // Deduplicate against existing library
    const existingKeys = new Set(
      (await songRepository.getAllSongs()).map(s => songKey(s.artist, s.title))
    );
    const before = allSongs.length;
    allSongs = allSongs.filter(s => !existingKeys.has(songKey(s.artist, s.title)));
    skippedCount = before - allSongs.length;
    log(`Dedup: ${skippedCount} already in library, ${allSongs.length} to process`);
  }

  if (allSongs.length === 0) {
    log('No new songs to import');
    callbacks.onProgress({
      stage: 'finished', total: 0, completed: 0, failed: 0,
      skipped: skippedCount, currentSong: '', elapsed: Date.now() - totalStart,
    });
    persistence.clear();
    return { totalNew: 0, skipped: skippedCount, imported: [], failed: [], allSongs: [] };
  }

  // ── Step 2: Set up pipeline components ────────────────────────────────
  const tracker = new ProgressTracker({
    onProgress: (p) => callbacks.onProgress(p),
  });
  tracker.start(allSongs.length);
  tracker.setSkipped(skippedCount);
  tracker.setStage('youtube');

  const imported: Song[] = [];
  const failed: { artist: string; title: string; error: string }[] = [];
  let processedCount = 0;

  // Skip previously failed songs
  const failedKeys = resumeMode && savedState
    ? new Set(savedState.failedKeys)
    : new Set<string>();

  const songsToProcess = resumeMode && savedState
    ? allSongs.filter(s => !failedKeys.has(songKey(s.artist, s.title)))
    : allSongs;

  if (resumeMode) {
    const skipped = allSongs.length - songsToProcess.length;
    log(`Resume: skipping ${skipped} previously failed songs`);
    tracker.setTotal(songsToProcess.length);
  }

  const queueManager = new QueueManager(config, tracker, callbacks);

  // ── Step 3: Process songs through the queue ───────────────────────────
  log(`Starting YouTube resolution: ${songsToProcess.length} songs`);
  log(`Config: concurrency=${config.concurrency}, delay=${config.batchDelayMs}ms, maxRetries=${config.maxRetries}`);

  const { successes: resolvedSongs, failures: queueFailures } = await queueManager.process(
    songsToProcess,
    async (item) => {
      // Step 3a: Resolve via resolver registry
      const source = await resolverRegistry.resolvePreferred(item.artist, item.title);
      if (!source) {
        log.warn(`Not found: "${item.artist} - ${item.title}"`);
        throw new Error('Not found');
      }

      // Step 3b: Create Song object
      const song: Song = {
        id: generateId(),
        title: item.title,
        artist: item.artist,
        album: source.title || '',
        albumArt: '',
        duration: 0,
        youtubeVideoId: source.provider === 'youtube' ? source.id : null,
        sources: [source],
        status: 'available',
      };

      // Step 3c: Save to IndexedDB immediately
      await addSongsFn([song]);

      return { song, artist: item.artist, title: item.title };
    },
    (item) => `${item.artist} - ${item.title}`
  );

  // ── Step 4: Collect results ───────────────────────────────────────────
  for (const s of resolvedSongs) {
    imported.push(s.song);
    processedCount++;
    tracker.incrementCompleted();

    // Persist state after each song
    persistence.save({
      importId: `import_${totalStart}`,
      timestamp: totalStart,
      originalText: text,
      songs: allSongs,
      failedKeys: failed.map(f => songKey(f.artist, f.title)),
      failedSongs: failed,
      skippedCount,
      isComplete: false,
    });
  }

  for (const f of queueFailures) {
    const item = f.item as ImportSong;
    const errMsg = f.error instanceof Error ? f.error.message : String(f.error);
    failed.push({ artist: item.artist, title: item.title, error: errMsg });
    processedCount++;
    tracker.incrementFailed();

    // Persist state after each failure too
    persistence.save({
      importId: `import_${totalStart}`,
      timestamp: totalStart,
      originalText: text,
      songs: allSongs,
      failedKeys: failed.map(f => songKey(f.artist, f.title)),
      failedSongs: failed,
      skippedCount,
      isComplete: false,
    });
  }

  // ── Step 5: Finish ────────────────────────────────────────────────────
  const totalElapsed = Date.now() - totalStart;

  log(`===== Import Complete =====`);
  log(`Total time: ${elapsedStr(totalElapsed)}`);
  log(`Imported: ${imported.length}`);
  log(`Skipped (duplicates): ${skippedCount}`);
  log(`Failed: ${failed.length}`);

  if (failed.length > 0) {
    log.warn(`Failed songs:`);
    for (const f of failed) {
      log.warn(`  ${f.artist} - ${f.title}: ${f.error}`);
    }
  }

  tracker.setStage('finished');

  // Clear persisted state only if everything succeeded
  if (failed.length === 0) {
    persistence.clear();
  } else {
    // Mark as complete — failed songs are persisted so "Retry Failed" can work
    persistence.save({
      importId: `import_${totalStart}`,
      timestamp: totalStart,
      originalText: text,
      songs: allSongs,
      failedKeys: failed.map(f => songKey(f.artist, f.title)),
      failedSongs: failed,
      skippedCount,
      isComplete: true,
    });
  }

  return {
    totalNew: allSongs.length,
    skipped: skippedCount,
    imported,
    failed,
    allSongs,
  };
}

/**
 * Retry only the failed songs from a previous import.
 */
export async function retryFailedSongs(
  text: string,
  failedSongs: { artist: string; title: string }[],
  addSongsFn: (songs: Song[]) => Promise<number>,
  cache: YouTubeCache,
  callbacks: PipelineCallbacks,
  config: PipelineConfig = DEFAULT_PIPELINE_CONFIG,
  registry?: ResolverRegistry
): Promise<PipelineResult> {
  const log = makeLogger(callbacks.onLog);
  const resolverRegistry = registry ?? createDefaultRegistry(cache, config);
  log(`Retrying ${failedSongs.length} failed songs...`);

  // Build a fake "text" that only contains the failed songs
  const retryText = failedSongs.map(s => `${s.artist} - ${s.title}`).join('\n');

  // Parse it (no Spotify URLs — these were already resolved)
  // We'll just pass through the failed songs directly
  const songs: ImportSong[] = failedSongs.map(s => ({ artist: s.artist, title: s.title }));

  // Deduplicate against current library (some might have been added manually)
  const existingKeys = new Set(
    (await songRepository.getAllSongs()).map(s => songKey(s.artist, s.title))
  );
  const filtered = songs.filter(s => !existingKeys.has(songKey(s.artist, s.title)));
  const skipped = songs.length - filtered.length;

  if (filtered.length === 0) {
    log('All retried songs are already in the library');
    callbacks.onProgress({
      stage: 'finished', total: 0, completed: 0, failed: 0,
      skipped, currentSong: '', elapsed: 0,
    });
    return { totalNew: 0, skipped, imported: [], failed: [], allSongs: [] };
  }

  // Use the same pipeline with just the filtered songs
  // Set a more conservative config for retries
  const retryConfig = { ...config, batchDelayMs: Math.max(config.batchDelayMs, 600) };

  // Run the resolution part of the pipeline only
  const tracker = new ProgressTracker({ onProgress: callbacks.onProgress });
  tracker.start(filtered.length);
  tracker.setStage('youtube');

  const queueManager = new QueueManager(retryConfig, tracker, callbacks);

  const imported: Song[] = [];
  const failed2: { artist: string; title: string; error: string }[] = [];

  const { successes, failures } = await queueManager.process(
    filtered,
    async (item) => {
      const source = await resolverRegistry.resolvePreferred(item.artist, item.title);
      if (!source) throw new Error('Not found');

      const song: Song = {
        id: generateId(),
        title: item.title,
        artist: item.artist,
        album: source.title || '',
        albumArt: '',
        duration: 0,
        youtubeVideoId: source.provider === 'youtube' ? source.id : null,
        sources: [source],
        status: 'available',
      };

      await addSongsFn([song]);
      return song;
    },
    (item) => `${item.artist} - ${item.title}`
  );

  imported.push(...successes);
  for (const f of failures) {
    const item = f.item as ImportSong;
    failed2.push({
      artist: item.artist,
      title: item.title,
      error: f.error instanceof Error ? f.error.message : String(f.error),
    });
    tracker.incrementFailed();
  }

  log(`Retry complete: ${imported.length} imported, ${failed2.length} still failed`);

  const result: PipelineResult = {
    totalNew: filtered.length,
    skipped,
    imported,
    failed: failed2,
    allSongs: filtered,
  };

  callbacks.onProgress({
    stage: 'finished',
    total: result.totalNew,
    completed: imported.length,
    failed: failed2.length,
    skipped,
    currentSong: '',
    elapsed: 0,
  });

  return result;
}
