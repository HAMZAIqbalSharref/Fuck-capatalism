import { Song } from '../../utils/types';
import { usePlayer } from '../../context/PlayerContext';

interface SongRowProps {
  song: Song;
  index: number;
  queue?: Song[];
  onAddToPlaylist?: (song: Song) => void;
  onRemove?: (song: Song) => void;
}

export default function SongRow({ song, index, queue, onAddToPlaylist, onRemove }: SongRowProps) {
  const { playSong, state } = usePlayer();
  const isCurrentSong = state.queue[state.queueIndex]?.id === song.id && state.isPlaying;
  const isCurrentButPaused = state.queue[state.queueIndex]?.id === song.id && !state.isPlaying;
  const isUnavailable = song.status !== 'available';

  const statusIcon = isUnavailable ? 'cloud_download' : 'check_circle';
  const statusClass = isUnavailable ? 'downloading' : 'available';

  return (
    <div
      className={`song-row ${isCurrentSong ? 'song-row--playing' : ''} ${isCurrentButPaused ? 'song-row--current' : ''} ${isUnavailable ? 'song-row--unavailable' : ''}`}
      onDoubleClick={() => !isUnavailable && playSong(song, queue)}
      onClick={(e) => {
        if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) {
          const target = e.target as HTMLElement;
          if (!target.closest('button') && !isUnavailable) {
            playSong(song, queue);
          }
        }
      }}
    >
      {/* # Column */}
      <div className="song-row-index">{index + 1}</div>
      <div className="song-row-play-icon">
        <span className="material-symbols-outlined">play_arrow</span>
      </div>

      {/* Title + Artist Column */}
      <div className="song-row-main">
        <div className="song-row-art">
          {song.albumArt ? (
            <img src={song.albumArt} alt={song.album} />
          ) : (
            <div className="song-row-art-placeholder">
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>music_note</span>
            </div>
          )}
        </div>
        <div className="song-row-info">
          <div className="song-row-title">{song.title}</div>
          <div className="song-row-artist">{song.artist}</div>
        </div>
      </div>

      {/* Album/Artist Column */}
      <div className="song-row-album-col">{song.album}</div>

      {/* Duration Column */}
      <div className="song-row-duration">
        {isUnavailable ? '—' : formatDuration(song.duration)}
      </div>

      {/* Status Column */}
      <div className="song-row-status">
        <span className={`material-symbols-outlined ${statusClass}`}>{statusIcon}</span>
      </div>
    </div>
  );
}

function formatDuration(ms: number): string {
  if (!ms) return '0:00';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
