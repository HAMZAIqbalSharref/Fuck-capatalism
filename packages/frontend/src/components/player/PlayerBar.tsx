import { usePlayer } from '../../context/PlayerContext';
import TrackInfo from './TrackInfo';
import PlayPauseButton from './PlayPauseButton';
import NextPrevButton from './NextPrevButton';
import ProgressBar from './ProgressBar';
import VolumeControl from './VolumeControl';
import ShuffleRepeatControls from './ShuffleRepeatControls';
import QueuePanel from './QueuePanel';

export default function PlayerBar() {
  const {
    state,
    currentSong,
    togglePlay,
    next,
    previous,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    dispatch,
    enableAudio,
  } = usePlayer();

  return (
    <>
      {/* Error toast */}
      {state.error && (
        <div className="player-error" onClick={enableAudio}>
          {state.error}
        </div>
      )}

      <div className="player-bar">
        {/* Loading indicator bar */}
        {state.isLoading && <div className="player-bar-loading" />}

        {/* Left: Track info */}
        <div className="player-bar-left">
          <TrackInfo song={currentSong} />
          {currentSong && (
            <button className="track-info-fav" title="Like">
              <span className="material-symbols-outlined">favorite</span>
            </button>
          )}
        </div>

        {/* Center: Controls + Progress */}
        <div className="player-bar-center">
          <div className="player-controls">
            <ShuffleRepeatControls
              shuffleMode={state.shuffleMode}
              repeatMode={state.repeatMode}
              onToggleShuffle={toggleShuffle}
              onCycleRepeat={cycleRepeat}
            />
            <NextPrevButton direction="prev" onClick={previous} />
            <PlayPauseButton isPlaying={state.isPlaying} onClick={togglePlay} />
            <NextPrevButton direction="next" onClick={next} />
          </div>
          <ProgressBar
            currentTime={state.currentTime}
            duration={state.duration}
            onSeek={seek}
          />
        </div>

        {/* Right: Volume + Utilities */}
        <div className="player-bar-right">
          <button
            className="player-util-btn"
            title="Now playing view"
          >
            <span className="material-symbols-outlined">notes</span>
          </button>
          <button
            className="player-util-btn"
            onClick={() => dispatch({ type: 'SET_QUEUE_OPEN', open: !state.isQueueOpen })}
            title="Queue"
          >
            <span className="material-symbols-outlined">queue_music</span>
          </button>
          <VolumeControl
            volume={state.volume}
            isMuted={state.isMuted}
            onVolumeChange={setVolume}
            onToggleMute={toggleMute}
          />
        </div>
      </div>

      <QueuePanel />
    </>
  );
}
