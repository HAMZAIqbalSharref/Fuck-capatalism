import { useState } from 'react';
import { useLibrary } from '../context/LibraryContext';
import PlaylistCard from '../components/playlists/PlaylistCard';
import Modal from '../components/ui/Modal';
import Button from '../components/ui/Button';
import { useToast } from '../components/ui/Toast';

export default function PlaylistPage() {
  const { playlists, createPlaylist, deletePlaylist } = useLibrary();
  const { showToast } = useToast();
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');

  const handleCreate = async () => {
    if (!newName.trim()) return;
    await createPlaylist(newName.trim(), newDesc.trim());
    setNewName('');
    setNewDesc('');
    setShowCreate(false);
    showToast('Playlist created!', 'success');
  };

  return (
    <div className="page playlist-page">
      <div className="page-header">
        <h1>Playlists</h1>
        <Button onClick={() => setShowCreate(true)} variant="primary">
          + New Playlist
        </Button>
      </div>

      {playlists.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">☰</div>
          <h2>No playlists yet</h2>
          <p>Create a playlist to organize your music.</p>
        </div>
      ) : (
        <div className="playlist-grid">
          {playlists.map(pl => (
            <PlaylistCard key={pl.id} playlist={pl} />
          ))}
        </div>
      )}

      {/* Create modal */}
      <Modal isOpen={showCreate} onClose={() => setShowCreate(false)} title="New Playlist">
        <div className="playlist-form">
          <input
            className="input"
            type="text"
            placeholder="Playlist name"
            value={newName}
            onChange={e => setNewName(e.target.value)}
            autoFocus
          />
          <input
            className="input"
            type="text"
            placeholder="Description (optional)"
            value={newDesc}
            onChange={e => setNewDesc(e.target.value)}
          />
          <div className="playlist-form-actions">
            <Button onClick={() => setShowCreate(false)} variant="secondary">
              Cancel
            </Button>
            <Button onClick={handleCreate} variant="primary" disabled={!newName.trim()}>
              Create
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}