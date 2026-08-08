import { registerRootComponent } from 'expo';
import TrackPlayer from 'react-native-track-player';
import App from './App';
import { PlaybackService } from './src/services/playbackService';

// The playback service must be registered before the root component so that
// lockscreen/notification controls keep working while the app is backgrounded.
TrackPlayer.registerPlaybackService(() => PlaybackService);

registerRootComponent(App);
