import { useNavigate } from 'react-router-dom';
import { Playlist } from '../../utils/types';

interface PlaylistCardProps {
  playlist: Playlist;
}

export default function PlaylistCard({ playlist }: PlaylistCardProps) {
  const navigate = useNavigate();
  const firstSong = playlist.songs[0];

  return (
    <div className="playlist-card" onClick={() => navigate(`/playlists/${playlist.id}`)}>
      <div className="playlist-card-art">
        {firstSong?.albumArt ? (
          <img src={firstSong.albumArt} alt={playlist.name} />
        ) : (
          <div className="playlist-card-art-placeholder">♪</div>
        )}
      </div>
      <div className="playlist-card-body">
        <h3 className="playlist-card-title">{playlist.name}</h3>
        <p className="playlist-card-desc">{playlist.description}</p>
        <span className="playlist-card-count">
          {playlist.songs.length} song{playlist.songs.length !== 1 ? 's' : ''}
        </span>
      </div>
    </div>
  );
}