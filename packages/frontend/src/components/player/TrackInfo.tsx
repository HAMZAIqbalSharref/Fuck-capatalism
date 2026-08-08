import { Song } from '../../utils/types';

interface TrackInfoProps {
  song: Song | null;
  onClick?: () => void;
}

export default function TrackInfo({ song, onClick }: TrackInfoProps) {
  if (!song) {
    return (
      <div className="track-info" onClick={onClick}>
        <div className="track-info-art track-info-art--empty">
          <span className="material-symbols-outlined" style={{ fontSize: 20 }}>music_note</span>
        </div>
        <div className="track-info-text">
          <div className="track-info-title">No song playing</div>
          <div className="track-info-artist">Select a song</div>
        </div>
      </div>
    );
  }

  return (
    <div className="track-info" onClick={onClick}>
      <div className="track-info-art">
        {song.albumArt ? (
          <img src={song.albumArt} alt={song.album} />
        ) : (
          <span className="material-symbols-outlined" style={{ fontSize: 20 }}>music_note</span>
        )}
      </div>
      <div className="track-info-text">
        <div className="track-info-title">{song.title}</div>
        <div className="track-info-artist">{song.artist}</div>
      </div>
    </div>
  );
}
