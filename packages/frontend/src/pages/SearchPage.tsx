import { useState, useEffect, useRef } from 'react';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import { useToast } from '../components/ui/Toast';
import SongRow from '../components/library/SongRow';
import Button from '../components/ui/Button';
import Spinner from '../components/ui/Spinner';
import { Song } from '../utils/types';
import { searchYouTube } from '../api/audio';
import AddToPlaylistModal from '../components/playlists/AddToPlaylistModal';

type SearchMode = 'library' | 'youtube';

interface YouTubeResult {
  videoId: string;
  title: string;
  channelTitle: string;
}

function generateId(): string {
  return 'song_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
}

function getThumbnail(videoId: string): string {
  return `https://img.youtube.com/vi/${videoId}/default.jpg`;
}

export default function SearchPage() {
  const { songs, setSearchQuery, searchQuery, playlists, addSongToPlaylist, addSongs } = useLibrary();
  const { playSong } = usePlayer();
  const { showToast } = useToast();
  const [mode, setMode] = useState<SearchMode>('library');
  const [modalSong, setModalSong] = useState<Song | null>(null);
  const [inputValue, setInputValue] = useState(searchQuery);

  // YouTube search state
  const [ytResults, setYtResults] = useState<YouTubeResult[]>([]);
  const [ytLoading, setYtLoading] = useState(false);
  const [ytSearched, setYtSearched] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  // Local library search filter
  const filtered = songs.filter(
    s =>
      s.title.toLowerCase().includes(inputValue.toLowerCase()) ||
      s.artist.toLowerCase().includes(inputValue.toLowerCase()) ||
      s.album.toLowerCase().includes(inputValue.toLowerCase())
  );

  // Debounced YouTube search
  useEffect(() => {
    if (mode !== 'youtube' || !inputValue.trim()) {
      setYtResults([]);
      setYtSearched(false);
      return;
    }

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    debounceRef.current = setTimeout(async () => {
      setYtLoading(true);
      setYtSearched(true);
      try {
        const results = await searchYouTube(inputValue.trim());
        setYtResults(results || []);
      } catch (err: any) {
        console.error('YouTube search failed:', err);
        showToast('YouTube search failed. Check your connection and try again.', 'error');
        setYtResults([]);
      } finally {
        setYtLoading(false);
      }
    }, 400);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [inputValue, mode, showToast]);

  const handleAddToPlaylist = async (playlistId: string) => {
    if (modalSong) {
      await addSongToPlaylist(playlistId, modalSong);
      setModalSong(null);
    }
  };

  const handleAddToLibrary = async (result: YouTubeResult) => {
    const song: Song = {
      id: generateId(),
      title: result.title,
      artist: result.channelTitle,
      album: '',
      albumArt: getThumbnail(result.videoId),
      duration: 0,
      youtubeVideoId: result.videoId,
      status: 'available',
    };

    await addSongs([song]);
    showToast(`Added "${result.title}" to library`, 'success');
  };

  const handlePlayNow = async (result: YouTubeResult) => {
    const song: Song = {
      id: generateId(),
      title: result.title,
      artist: result.channelTitle,
      album: '',
      albumArt: getThumbnail(result.videoId),
      duration: 0,
      youtubeVideoId: result.videoId,
      status: 'available',
    };

    // Add to library first (fire and forget)
    addSongs([song]);
    // Play immediately
    playSong(song);
  };

  // Sync input to library context only in library mode
  const handleInputChange = (value: string) => {
    setInputValue(value);
    if (mode === 'library') {
      setSearchQuery(value);
    }
  };

  const handleModeChange = (newMode: SearchMode) => {
    setMode(newMode);
    if (newMode === 'library') {
      setSearchQuery(inputValue);
    }
  };

  return (
    <div className="page search-page">
      <div className="page-header">
        <h1>Search</h1>

        {/* Mode toggle */}
        <div className="page-header-controls" style={{ gap: '8px' }}>
          <Button
            variant={mode === 'library' ? 'primary' : 'secondary'}
            onClick={() => handleModeChange('library')}
          >
            Library
          </Button>
          <Button
            variant={mode === 'youtube' ? 'primary' : 'secondary'}
            onClick={() => handleModeChange('youtube')}
          >
            YouTube
          </Button>
        </div>
      </div>

      {/* Search input */}
      <input
        className="input search-input"
        type="text"
        placeholder={mode === 'library' ? 'Search your library...' : 'Search YouTube for songs...'}
        value={inputValue}
        onChange={e => handleInputChange(e.target.value)}
        autoFocus
      />

      {/* Library Mode */}
      {mode === 'library' && (
        <>
          {!inputValue ? (
            <div className="empty-state">
              <div className="empty-state-icon">⌕</div>
              <h2>Search your library</h2>
              <p>Find songs by title, artist, or album.</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty-state">
              <h2>No results</h2>
              <p>Try a different search term, or switch to YouTube to find new music.</p>
            </div>
          ) : (
            <div className="song-list">
              {filtered.map((song, i) => (
                <SongRow
                  key={song.id}
                  song={song}
                  index={i}
                  queue={filtered}
                  onAddToPlaylist={song => setModalSong(song)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* YouTube Mode */}
      {mode === 'youtube' && (
        <>
          {!inputValue ? (
            <div className="empty-state">
              <div className="empty-state-icon">⌕</div>
              <h2>Search YouTube</h2>
              <p>Find any song on YouTube and add it to your library.</p>
            </div>
          ) : ytLoading ? (
            <div className="empty-state">
              <Spinner size="md" />
              <p>Searching YouTube...</p>
            </div>
          ) : !ytSearched ? null : ytResults.length === 0 ? (
            <div className="empty-state">
              <h2>No results on YouTube</h2>
              <p>Try a different search term.</p>
            </div>
          ) : (
            <div className="song-list" style={{ marginTop: '12px' }}>
              {ytResults.map((result, i) => (
                <div className="song-row" key={result.videoId} style={{ cursor: 'default' }}>
                  <span className="song-row-index">{i + 1}</span>
                  <div className="song-row-art">
                    <img
                      src={getThumbnail(result.videoId)}
                      alt={result.title}
                      loading="lazy"
                      onError={e => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  </div>
                  <div className="song-row-info">
                    <div className="song-row-title">{result.title}</div>
                    <div className="song-row-artist">{result.channelTitle}</div>
                  </div>
                  <div className="song-row-album" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    YouTube
                  </div>
                  <div className="song-row-actions" style={{ opacity: 1 }}>
                    <button
                      className="btn-ghost song-row-play"
                      onClick={() => handlePlayNow(result)}
                      title="Play now"
                      style={{ fontSize: '0.85rem', padding: '4px 8px' }}
                    >
                      ▶
                    </button>
                    <button
                      className="btn-ghost"
                      onClick={() => handleAddToLibrary(result)}
                      title="Add to library"
                      style={{ fontSize: '0.72rem', padding: '4px 6px' }}
                    >
                      + Add
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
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
