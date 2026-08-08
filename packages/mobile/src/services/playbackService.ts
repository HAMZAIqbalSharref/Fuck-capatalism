import TrackPlayer, { Event } from 'react-native-track-player';
import type { ServiceHandler } from 'react-native-track-player';

/**
 * Runs in the background (Headless JS) and translates lockscreen/notification
 * commands into player actions. Registered once in index.ts.
 */
export const PlaybackService: ServiceHandler = async function () {
  TrackPlayer.addEventListener(Event.RemotePlay, () => {
    TrackPlayer.play();
  });
  TrackPlayer.addEventListener(Event.RemotePause, () => {
    TrackPlayer.pause();
  });
  TrackPlayer.addEventListener(Event.RemoteStop, () => {
    TrackPlayer.reset();
  });
  TrackPlayer.addEventListener(Event.RemoteNext, () => {
    TrackPlayer.skipToNext();
  });
  TrackPlayer.addEventListener(Event.RemotePrevious, () => {
    TrackPlayer.skipToPrevious();
  });
  TrackPlayer.addEventListener(Event.RemoteSeek, ({ position }) => {
    TrackPlayer.seekTo(position);
  });
  TrackPlayer.addEventListener(Event.RemoteDuck, async ({ paused, permanent }) => {
    if (paused) {
      await TrackPlayer.pause();
    } else if (!permanent) {
      await TrackPlayer.play();
    }
  });
};
