import { useState } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { Playlist } from '../../utils/types';

interface AddToPlaylistModalProps {
  isOpen: boolean;
  onClose: () => void;
  playlists: Playlist[];
  onSelect: (playlistId: string) => void;
}

export default function AddToPlaylistModal({
  isOpen,
  onClose,
  playlists,
  onSelect,
}: AddToPlaylistModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const handleAdd = () => {
    if (selectedId) {
      onSelect(selectedId);
      setSelectedId(null);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Add to Playlist">
      <div className="add-to-playlist">
        {playlists.length === 0 ? (
          <p className="add-to-playlist-empty">
            No playlists yet. Create one first.
          </p>
        ) : (
          <div className="add-to-playlist-list">
            {playlists.map(p => (
              <div
                key={p.id}
                className={`add-to-playlist-item ${selectedId === p.id ? 'add-to-playlist-item--selected' : ''}`}
                onClick={() => setSelectedId(p.id)}
              >
                <span>{p.name}</span>
                <span className="add-to-playlist-count">{p.songs.length}</span>
              </div>
            ))}
          </div>
        )}
        <div className="add-to-playlist-actions">
          <Button onClick={onClose} variant="secondary">
            Cancel
          </Button>
          <Button onClick={handleAdd} variant="primary" disabled={!selectedId}>
            Add
          </Button>
        </div>
      </div>
    </Modal>
  );
}