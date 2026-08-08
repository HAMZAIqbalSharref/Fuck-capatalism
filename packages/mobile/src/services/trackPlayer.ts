import TrackPlayer, {
  AppKilledPlaybackBehavior,
  Capability,
} from 'react-native-track-player';
import type { Track } from 'react-native-track-player';
import type { Song } from '../types';

let setupPromise: Promise<void> | null = null;

/** Idempotent player init. Only safe while the app is in the foreground. */
export function setupPlayer(): Promise<void> {
  if (!setupPromise) {
    setupPromise = initPlayer().catch((err) => {
      // don't cache a failure — the next caller can retry
      setupPromise = null;
      throw err;
    });
  }
  return setupPromise;
}

async function initPlayer(): Promise<void> {
  const running = await TrackPlayer.isServiceRunning().catch(() => false);
  if (running) return;
  await TrackPlayer.setupPlayer();
  await TrackPlayer.updateOptions({
    android: {
      appKilledPlaybackBehavior: AppKilledPlaybackBehavior.StopPlaybackAndRemoveNotification,
    },
    capabilities: [
      Capability.Play,
      Capability.Pause,
      Capability.SkipToNext,
      Capability.SkipToPrevious,
      Capability.SeekTo,
      Capability.Stop,
    ],
    compactCapabilities: [Capability.Play, Capability.Pause, Capability.SkipToNext, Capability.SkipToPrevious],
    progressUpdateEventInterval: 1,
  });
}

/** Map a library song to a track-player Track. Extra fields ride along on the
 * `[key: string]: any` index so the queue screen can display file info. */
export function toTrack(song: Song, queueIndex: number): Track {
  return {
    id: song.id,
    url: song.uri,
    title: song.title,
    artist: song.artist,
    album: song.album || undefined,
    artwork: song.albumArt ?? undefined,
    duration: song.duration || undefined,
    queueIndex,
    fileName: song.fileName,
  };
}

/** Load a library into the player and start at `startIndex`. */
export async function playLibrary(songs: Song[], startIndex = 0): Promise<void> {
  await TrackPlayer.reset();
  await TrackPlayer.add(songs.map((s, i) => toTrack(s, i)));
  await TrackPlayer.skip(startIndex);
  await TrackPlayer.play();
}

export async function togglePlayPause(isPlaying: boolean): Promise<void> {
  if (isPlaying) await TrackPlayer.pause();
  else await TrackPlayer.play();
}
