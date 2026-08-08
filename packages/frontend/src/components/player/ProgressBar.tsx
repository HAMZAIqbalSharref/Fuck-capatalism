import { useRef, useCallback, useState } from 'react';
import { formatTime } from '../../utils/helpers';

interface ProgressBarProps {
  currentTime: number;
  duration: number;
  onSeek: (time: number) => void;
}

export default function ProgressBar({ currentTime, duration, onSeek }: ProgressBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverX, setHoverX] = useState(0);

  const getTimeFromPosition = useCallback(
    (clientX: number) => {
      if (!barRef.current || !isFinite(duration) || duration <= 0) return 0;
      const rect = barRef.current.getBoundingClientRect();
      const fraction = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return fraction * duration;
    },
    [duration]
  );

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    const time = getTimeFromPosition(e.clientX);
    onSeek(time);

    const handleMouseMove = (e: MouseEvent) => {
      const t = getTimeFromPosition(e.clientX);
      onSeek(t);
    };
    const handleMouseUp = () => {
      setIsDragging(false);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    const time = getTimeFromPosition(touch.clientX);
    onSeek(time);

    const handleTouchMove = (e: TouchEvent) => {
      const t = getTimeFromPosition(e.touches[0].clientX);
      onSeek(t);
    };
    const handleTouchEnd = () => {
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
    };
    document.addEventListener('touchmove', handleTouchMove);
    document.addEventListener('touchend', handleTouchEnd);
  };

  const handleHover = (e: React.MouseEvent) => {
    if (!barRef.current || !isFinite(duration) || duration <= 0) return;
    const rect = barRef.current.getBoundingClientRect();
    const fraction = (e.clientX - rect.left) / rect.width;
    setHoverX(e.clientX - rect.left);
    setHoverTime(fraction * duration);
  };

  const safeDuration = isFinite(duration) && duration > 0 ? duration : 0;
  const progress = safeDuration > 0 ? (currentTime / safeDuration) * 100 : 0;
  const hasSong = safeDuration > 0;

  return (
    <div className="player-progress">
      <span className="player-progress-time">{formatTime(currentTime)}</span>
      <div
        className="player-progress-bar"
        ref={barRef}
        onMouseDown={handleMouseDown}
        onTouchStart={handleTouchStart}
        onMouseMove={handleHover}
        onMouseLeave={() => setHoverTime(null)}
      >
        <div className="player-progress-track">
          <div className="player-progress-fill" style={{ width: `${progress}%` }} />
          <div
            className={`player-progress-thumb ${isDragging ? 'player-progress-thumb--active' : ''} ${hasSong ? 'player-progress-thumb--visible' : ''}`}
            style={{ left: `${progress}%` }}
          />
        </div>
        {hoverTime !== null && (
          <div className="player-progress-tooltip" style={{ left: hoverX }}>
            {formatTime(hoverTime)}
          </div>
        )}
      </div>
      <span className="player-progress-time">{formatTime(duration)}</span>
    </div>
  );
}
