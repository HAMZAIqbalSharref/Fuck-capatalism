interface PlayPauseButtonProps {
  isPlaying: boolean;
  onClick: () => void;
  size?: 'md' | 'lg';
}

export default function PlayPauseButton({ isPlaying, onClick }: PlayPauseButtonProps) {
  return (
    <button
      className="player-control-btn--primary"
      onClick={onClick}
      title={isPlaying ? 'Pause' : 'Play'}
    >
      <span className="material-symbols-outlined">
        {isPlaying ? 'pause' : 'play_arrow'}
      </span>
    </button>
  );
}
