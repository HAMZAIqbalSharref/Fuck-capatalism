import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import type { AudioPlayer, AudioStatus } from 'expo-audio';
import type { Song } from '../types';
import { recordPlay, updateSongDuration } from '../db';

/**
 * The single source of truth for playback.
 *
 * expo-audio's playlist type has no lock-screen support on SDK 57, and without
 * lock-screen controls Android kills background audio after ~3 minutes. So we
 * use one `AudioPlayer` for the actual sound and keep the queue ourselves: the
 * player only ever knows about the current file, and we advance it when a track
 * finishes. That keeps notification/lock-screen controls working while still
 * giving us shuffle, repeat and a real queue.
 */

export type RepeatMode = 'off' | 'queue' | 'track';

export interface PlayerSnapshot {
  queue: Song[];
  index: number;
  currentSong: Song | null;
  isPlaying: boolean;
  position: number;
  duration: number;
  shuffle: boolean;
  repeat: RepeatMode;
}

const STORAGE_KEY = '@fuck-capitalism/player-modes';
/** The queue (plus its pointer) is only written when it actually changes. */
const QUEUE_KEY = '@fuck-capitalism/player-queue';
/** Position ticks twice a second, so it is written separately and throttled. */
const POSITION_KEY = '@fuck-capitalism/player-position';
const POSITION_SAVE_MS = 4000;
/** A track saved this close to its end is treated as finished, so it restarts. */
const RESTART_WINDOW_S = 5;
const EMPTY: PlayerSnapshot = {
  queue: [],
  index: -1,
  currentSong: null,
  isPlaying: false,
  position: 0,
  duration: 0,
  shuffle: false,
  repeat: 'off',
};

let player: AudioPlayer | null = null;
let snapshot: PlayerSnapshot = EMPTY;
let initPromise: Promise<void> | null = null;

let shuffle = false;
let repeat: RepeatMode = 'off';
/** Library order, so turning shuffle off can restore it. */
let baseOrder: Song[] = [];

let queueSaveTimer: ReturnType<typeof setTimeout> | null = null;
let lastPositionSave = 0;
/** Set by a restored session; applied once the file has loaded. */
let pendingSeek: number | null = null;

const listeners = new Set<() => void>();

export function subscribePlayer(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPlayerSnapshot(): PlayerSnapshot {
  return snapshot;
}

function update(patch: Partial<PlayerSnapshot>): void {
  const previous = snapshot;
  snapshot = { ...snapshot, ...patch };
  for (const listener of listeners) listener();

  // Central place to notice session changes, so every caller (play, drag
  // reorder, shuffle, repeat, auto-advance) saves without remembering to.
  if (
    snapshot.queue !== previous.queue ||
    snapshot.index !== previous.index ||
    snapshot.shuffle !== previous.shuffle ||
    snapshot.repeat !== previous.repeat
  ) {
    scheduleSaveQueue();
  }
}

function shuffled<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const swap = items[i];
    items[i] = items[j];
    items[j] = swap;
  }
  return items;
}

function applyLockScreen(song: Song): void {
  try {
    player?.setActiveForLockScreen(true, {
      title: song.title,
      artist: song.artist,
      albumTitle: song.album || undefined,
      artworkUrl: song.albumArt ?? undefined,
    });
  } catch {
    // lock-screen metadata is a nicety; playback must not depend on it
  }
}

function onStatus(status: AudioStatus): void {
  const song = snapshot.currentSong;
  let currentTime = status.currentTime;
  if (pendingSeek !== null && status.duration > 0) {
    const target = Math.min(pendingSeek, Math.max(0, status.duration - 1));
    pendingSeek = null;
    try {
      player?.seekTo(target);
      // The status in hand was measured before the seek; publish the target so
      // the restored position doesn't flash back to 0:00.
      currentTime = target;
    } catch {
      // if the seek is refused we simply start the track from the top
    }
  }
  if (song && !song.online && status.duration > 0 && song.duration === 0) {
    // Backfill once, so future lists and the queue show a real duration.
    // Streamed tracks have no library row, so they're skipped.
    updateSongDuration(song.id, status.duration).catch(() => undefined);
    update({ currentSong: { ...song, duration: status.duration }, duration: status.duration });
  }
  update({
    position: currentTime,
    duration: status.duration || song?.duration || 0,
    isPlaying: status.playing,
  });
  const now = Date.now();
  if (now - lastPositionSave >= POSITION_SAVE_MS) {
    lastPositionSave = now;
    savePosition();
  }
  if (status.didJustFinish) handleFinished();
}

/** Advance the queue ourselves — this is what a native playlist would do. */
function handleFinished(): void {
  if (repeat === 'track' || snapshot.queue.length === 0) return;
  const nextIndex = snapshot.index + 1;
  if (nextIndex < snapshot.queue.length) {
    playAt(nextIndex, true);
    return;
  }
  if (repeat === 'queue') {
    playAt(0, true);
    return;
  }
  update({ isPlaying: false, position: snapshot.duration });
}

function playAt(index: number, autoplay: boolean): void {
  const song = snapshot.queue[index];
  if (!song || !player) return;
  update({
    index,
    currentSong: song,
    position: 0,
    duration: song.duration || 0,
    isPlaying: autoplay,
  });
  player.replace(song.uri);
  applyLockScreen(song);
  if (autoplay) player.play();
  if (!song.online) recordPlay(song.id);
}

async function loadPrefs(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as { shuffle?: boolean; repeat?: RepeatMode };
    shuffle = saved.shuffle === true;
    repeat = saved.repeat === 'track' || saved.repeat === 'queue' ? saved.repeat : 'off';
  } catch {
    // first launch or unreadable value — defaults are fine
  }
}

async function persist(): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ shuffle, repeat }));
  } catch {
    // preferences are a nicety, never a failure path
  }
}

interface SavedQueue {
  queue: Song[];
  index: number;
  savedAt: number;
}

interface SavedPosition {
  id: string;
  position: number;
  savedAt: number;
}

/**
 * Saves are deliberately fire-and-forget with a short debounce: dragging rows
 * fires `update` on every frame, and we only care about where it settles.
 */
function scheduleSaveQueue(): void {
  if (queueSaveTimer) return;
  queueSaveTimer = setTimeout(() => {
    queueSaveTimer = null;
    saveQueue();
  }, 800);
}

async function saveQueue(): Promise<void> {
  const { queue, index } = snapshot;
  if (queue.length === 0 || index < 0 || index >= queue.length) return;
  // Only local queues are resumable: Audius stream URLs are signed and expire,
  // so restoring one would leave the player pointed at a dead file.
  if (queue.some((song) => song.online)) return;
  const payload: SavedQueue = { queue, index, savedAt: Date.now() };
  try {
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(payload));
  } catch {
    // a full or unavailable disk must never break playback
  }
}

async function savePosition(): Promise<void> {
  const song = snapshot.currentSong;
  if (!song || song.online || snapshot.index < 0) return;
  const payload: SavedPosition = {
    id: song.id,
    position: snapshot.position,
    savedAt: Date.now(),
  };
  try {
    await AsyncStorage.setItem(POSITION_KEY, JSON.stringify(payload));
  } catch {
    // same as above — never a failure path
  }
}

/**
 * Put the last session back: same queue, same track, same second, paused.
 * Nothing auto-plays on launch; the user presses play when they want sound.
 */
async function restoreSession(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as SavedQueue;
    if (!Array.isArray(saved.queue) || saved.queue.length === 0) return;
    const index = typeof saved.index === 'number' ? saved.index : 0;
    const song = saved.queue[index];
    if (!song || typeof song.uri !== 'string' || !song.uri) return;
    if (saved.queue.some((entry) => entry.online)) return;

    let position = 0;
    const posRaw = await AsyncStorage.getItem(POSITION_KEY);
    if (posRaw) {
      const savedPos = JSON.parse(posRaw) as SavedPosition;
      if (savedPos.id === song.id && typeof savedPos.position === 'number') {
        position = Math.max(0, savedPos.position);
      }
    }
    if (song.duration > 0 && position > song.duration - RESTART_WINDOW_S) position = 0;

    baseOrder = saved.queue;
    update({
      queue: saved.queue,
      index,
      currentSong: song,
      position,
      duration: song.duration || 0,
      isPlaying: false,
      shuffle,
      repeat,
    });

    player?.replace(song.uri);
    applyLockScreen(song);
    if (position > 0) pendingSeek = position;
    // Don't let the pre-seek status tick overwrite the saved position with 0.
    lastPositionSave = Date.now();
  } catch {
    // a corrupt or outdated saved session must never block startup
  }
}

/** Idempotent player init; safe to call from several places. */
export function initPlayer(): Promise<void> {
  if (!initPromise) {
    initPromise = createPlayer().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

async function createPlayer(): Promise<void> {
  await loadPrefs();
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    });
  } catch {
    // if the session can't be configured, playback still works in the foreground
  }
  player = createAudioPlayer(null, { updateInterval: 500 });
  player.loop = repeat === 'track';
  player.addListener('playbackStatusUpdate', onStatus);
  update({ shuffle, repeat });

  // Android kills the app without warning; write the session down on the way out.
  AppState.addEventListener('change', (state) => {
    if (state === 'active') return;
    if (queueSaveTimer) {
      clearTimeout(queueSaveTimer);
      queueSaveTimer = null;
    }
    saveQueue();
    savePosition();
  });

  await restoreSession();
}

/** Load a library into the queue and start at `startIndex` (shuffle aware). */
export async function playSongs(songs: Song[], startIndex = 0): Promise<void> {
  await initPlayer();
  const start = songs[startIndex] ?? songs[0];
  if (!start) return;

  baseOrder = songs;
  const useShuffle = shuffle && songs.length > 1;
  const queue = useShuffle
    ? [start, ...shuffled(songs.filter((_, i) => i !== startIndex))]
    : [...songs];
  const index = useShuffle ? 0 : Math.max(0, startIndex);

  update({
    queue,
    index,
    currentSong: start,
    isPlaying: true,
    position: 0,
    duration: start.duration || 0,
    shuffle,
    repeat,
  });
  player?.replace(start.uri);
  applyLockScreen(start);
  player?.play();
  if (!start.online) recordPlay(start.id);
}

export function togglePlayPause(): void {
  if (!player) return;
  if (snapshot.isPlaying) player.pause();
  else player.play();
}

export function next(): void {
  if (snapshot.index < 0) return;
  const nextIndex = snapshot.index + 1;
  if (nextIndex < snapshot.queue.length) {
    playAt(nextIndex, true);
    return;
  }
  if (repeat === 'queue') playAt(0, true);
}

export function previous(): void {
  if (snapshot.index < 0) return;
  // Same behaviour as every other player: restart the song unless you're near
  // its start, in which case go back one.
  if (snapshot.position > 3 || snapshot.index === 0) {
    player?.seekTo(0);
    return;
  }
  playAt(snapshot.index - 1, true);
}

export function jumpTo(index: number): void {
  if (index < 0 || index >= snapshot.queue.length) return;
  playAt(index, true);
}

/**
 * Move a queue row (drag and drop). The song that is playing keeps playing —
 * only its position in the list changes, so we re-point the index at it.
 */
export function reorderQueue(from: number, to: number): void {
  const { queue } = snapshot;
  if (from === to) return;
  if (from < 0 || from >= queue.length) return;
  if (to < 0 || to >= queue.length) return;

  const next = [...queue];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);

  const currentId = snapshot.currentSong?.id;
  const nextIndex = currentId ? next.findIndex((song) => song.id === currentId) : snapshot.index;

  update({ queue: next, index: nextIndex >= 0 ? nextIndex : snapshot.index });
}

export function seekTo(seconds: number): void {
  player?.seekTo(seconds);
}

/**
 * Turning shuffle on/off rebuilds the queue order only. Because the player
 * holds just the current file, the song keeps playing from the exact same
 * second — nothing restarts.
 */
export async function toggleShuffle(): Promise<void> {
  shuffle = !shuffle;
  const current = snapshot.currentSong;

  if (!current || snapshot.queue.length < 2) {
    update({ shuffle });
    await persist();
    return;
  }

  // A restored session has no remembered library order, so fall back to the
  // queue we have rather than un-shuffling into an empty list.
  const order = baseOrder.length >= snapshot.queue.length ? baseOrder : snapshot.queue;
  const rest = order.filter((song) => song.id !== current.id);
  const queue = shuffle ? [current, ...shuffled(rest)] : [...order];
  const index = shuffle ? 0 : Math.max(0, order.findIndex((song) => song.id === current.id));

  update({ shuffle, queue, index });
  await persist();
}

/** Off → repeat queue → repeat one → Off. */
export async function cycleRepeat(): Promise<void> {
  repeat = repeat === 'off' ? 'queue' : repeat === 'queue' ? 'track' : 'off';
  if (player) player.loop = repeat === 'track';
  update({ repeat });
  await persist();
}
