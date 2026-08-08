import { useState } from 'react';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import SongRow from '../components/library/SongRow';
import AddToPlaylistModal from '../components/playlists/AddToPlaylistModal';
import { useToast } from '../components/ui/Toast';
import { Song } from '../utils/types';

export default function LibraryPage() {
  const { songs, playlists, removeSong, addSongToPlaylist } = useLibrary();
  const { playPlaylist } = usePlayer();
  const { showToast } = useToast();
  const [sortBy, setSortBy] = useState<'title' | 'artist' | 'recent'>('recent');
  const [modalSong, setModalSong] = useState<Song | null>(null);

  const sortedSongs = [...songs].sort((a, b) => {
    if (sortBy === 'title') return a.title.localeCompare(b.title);
    if (sortBy === 'artist') return a.artist.localeCompare(b.artist);
    return 0;
  });

  const handleAddToPlaylist = async (playlistId: string) => {
    if (modalSong) {
      await addSongToPlaylist(playlistId, modalSong);
      setModalSong(null);
      showToast(`Added "${modalSong.title}" to playlist`, 'success');
    }
  };

  const handleRemoveSong = async (song: Song) => {
    await removeSong(song.id);
    showToast(`Removed "${song.title}" from library`, 'info');
  };

  const artistCount = new Set(songs.map(s => s.artist)).size;

  return (
    <div className="page">
      {/* Page Header */}
      <div className="page-header">
        <div className="page-header-left">
          <h1>Library</h1>
          <div className="page-header-meta">
            <span>{songs.length.toLocaleString()} TRACKS</span>
            <span className="page-header-meta-dot" />
            <span>{artistCount} ARTISTS</span>
          </div>
        </div>
        <div className="page-header-actions">
          <button
            className="btn-secondary"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 16px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid rgba(39,39,42,0.2)',
              background: 'transparent',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              fontFamily: '"JetBrains Mono", monospace',
              fontSize: 11,
              fontWeight: 500,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>filter_list</span>
            Filter
          </button>
          <button
            className="btn-primary"
            onClick={() => sortedSongs.length > 0 && playPlaylist(sortedSongs, 0)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 16px',
              borderRadius: 'var(--radius-md)',
              border: 'none',
              background: 'var(--accent)',
              color: '#000',
              cursor: 'pointer',
              fontFamily: '"JetBrains Mono", monospace',
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18, fontVariationSettings: "'FILL' 1" }}>
              play_arrow
            </span>
            Shuffle All
          </button>
        </div>
      </div>

      {/* Empty State */}
      {sortedSongs.length === 0 ? (
        <div className="empty-state">
          <div
            style={{
              width: 80,
              height: 80,
              borderRadius: '50%',
              background: 'var(--bg-card)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 16,
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 36, color: 'var(--text-muted)' }}>
              library_music
            </span>
          </div>
          <h2>No songs yet</h2>
          <p>Your library is empty. Import songs or search YouTube to add music.</p>
          <a href="/import" className="btn btn-primary" style={{ marginTop: 16 }}>
            Import Songs
          </a>
        </div>
      ) : (
        <>
          {/* Table */}
          <div className="library-table">
            {/* Table Header */}
            <div className="library-table-header">
              <div className="col-num">#</div>
              <div>Song Title</div>
              <div>Artist</div>
              <div className="col-duration">
                <span className="material-symbols-outlined" style={{ fontSize: 16, verticalAlign: 'middle' }}>
                  schedule
                </span>
              </div>
              <div className="col-status">Status</div>
            </div>

            {/* Table Body */}
            <div className="library-table-body">
              {sortedSongs.map((song, i) => (
                <SongRow
                  key={song.id}
                  song={song}
                  index={i}
                  queue={sortedSongs}
                  onAddToPlaylist={song => setModalSong(song)}
                  onRemove={handleRemoveSong}
                />
              ))}
            </div>
          </div>
        </>
      )}

      <AddToPlaylistModal
        isOpen={!!modalSong}
        onClose={() => setModalSong(null)}
        playlists={playlists}
        onSelect={handleAddToPlaylist}
      />
    </div>
  );
}
