import { useRef, useCallback } from 'react';

interface VolumeControlProps {
  volume: number;
  isMuted: boolean;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
}

export default function VolumeControl({ volume, isMuted, onVolumeChange, onToggleMute }: VolumeControlProps) {
  const trackRef = useRef<HTMLDivElement>(null);

  const getVolumeFromPosition = useCallback((clientX: number) => {
    if (!trackRef.current) return 0;
    const rect = trackRef.current.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  }, []);

  const handleClick = (e: React.MouseEvent) => {
    const vol = getVolumeFromPosition(e.clientX);
    onVolumeChange(vol);
  };

  const effectiveVolume = isMuted ? 0 : volume;
  const icon = isMuted || volume === 0 ? 'volume_off' : volume < 0.5 ? 'volume_down' : 'volume_up';

  return (
    <div className="volume-control">
      <span
        className="material-symbols-outlined"
        onClick={onToggleMute}
        style={{ cursor: 'pointer' }}
        title={isMuted ? 'Unmute' : 'Mute'}
      >
        {icon}
      </span>
      <div className="volume-slider-track" ref={trackRef} onClick={handleClick}>
        <div className="volume-slider-fill" style={{ width: `${effectiveVolume * 100}%` }} />
      </div>
    </div>
  );
}
