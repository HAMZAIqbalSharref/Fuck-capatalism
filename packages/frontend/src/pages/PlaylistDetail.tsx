import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import SongRow from '../components/library/SongRow';
import Button from '../components/ui/Button';
import { useToast } from '../components/ui/Toast';

export default function PlaylistDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { playlists, deletePlaylist, removeSongFromPlaylist } = useLibrary();
  const { playPlaylist } = usePlayer();
  const { showToast } = useToast();

  const playlist = playlists.find(p => p.id === id);

  if (!playlist) {
    return (
      <div className="page">
        <div className="empty-state">
          <h2>Playlist not found</h2>
          <a href="/playlists" className="btn btn-primary">Back to Playlists</a>
        </div>
      </div>
    );
  }

  const handleDelete = async () => {
    await deletePlaylist(playlist.id);
    showToast('Playlist deleted', 'info');
    navigate('/playlists');
  };

  const handleRemoveSong = async (songId: string) => {
    await removeSongFromPlaylist(playlist.id, songId);
  };

  return (
    <div className="page playlist-detail">
      <div className="playlist-detail-header">
        <div className="playlist-detail-art">
          {playlist.songs[0]?.albumArt ? (
            <img src={playlist.songs[0].albumArt} alt={playlist.name} />
          ) : (
            <div className="playlist-detail-art-placeholder">♪</div>
          )}
        </div>
        <div className="playlist-detail-info">
          <span className="playlist-detail-label">Playlist</span>
          <h1>{playlist.name}</h1>
          {playlist.description && <p>{playlist.description}</p>}
          <span className="playlist-detail-count">
            {playlist.songs.length} songs
          </span>
        </div>
      </div>

      <div className="playlist-detail-actions">
        {playlist.songs.length > 0 && (
          <Button onClick={() => playPlaylist(playlist.songs, 0)} variant="primary">
            ▶ Play All
          </Button>
        )}
        <Button onClick={() => playPlaylist([...playlist.songs].sort(() => Math.random() - 0.5), 0)} variant="secondary">
            🔀 Shuffle
        </Button>
        <Button onClick={handleDelete} variant="secondary">
          🗑 Delete
        </Button>
      </div>

      {playlist.songs.length === 0 ? (
        <div className="empty-state">
          <h2>This playlist is empty</h2>
          <p>Add songs from your library.</p>
        </div>
      ) : (
        <div className="song-list">
          {playlist.songs.map((song, i) => (
            <SongRow
              key={`${song.id}-${i}`}
              song={song}
              index={i}
              queue={playlist.songs}
            />
          ))}
        </div>
      )}
    </div>
  );
}