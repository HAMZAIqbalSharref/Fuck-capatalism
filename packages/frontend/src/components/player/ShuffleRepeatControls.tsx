import { classNames } from '../../utils/helpers';

interface ShuffleRepeatControlsProps {
  shuffleMode: boolean;
  repeatMode: 'none' | 'all' | 'one';
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
}

export default function ShuffleRepeatControls({
  shuffleMode,
  repeatMode,
  onToggleShuffle,
  onCycleRepeat,
}: ShuffleRepeatControlsProps) {
  return (
    <div style={{ display: 'flex', gap: '4px' }}>
      <button
        className={classNames('player-control-btn', shuffleMode && 'text-primary')}
        onClick={onToggleShuffle}
        title={shuffleMode ? 'Disable shuffle' : 'Enable shuffle'}
        style={shuffleMode ? { color: 'var(--text-primary)' } : undefined}
      >
        <span className="material-symbols-outlined" style={{ fontSize: 20 }}>shuffle</span>
      </button>
      <button
        className={classNames('player-control-btn', repeatMode !== 'none' && 'text-primary')}
        onClick={onCycleRepeat}
        title={
          repeatMode === 'none'
            ? 'Enable repeat all'
            : repeatMode === 'all'
              ? 'Enable repeat one'
              : 'Disable repeat'
        }
        style={repeatMode !== 'none' ? { color: 'var(--text-primary)' } : undefined}
      >
        <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
          {repeatMode === 'one' ? 'repeat_one' : 'repeat'}
        </span>
      </button>
    </div>
  );
}
