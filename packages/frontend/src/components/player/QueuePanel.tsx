import { usePlayer } from '../../context/PlayerContext';

export default function QueuePanel() {
  const { state, dispatch, removeFromQueue } = usePlayer();

  if (!state.isQueueOpen) return null;

  return (
    <div className="queue-overlay" onClick={() => dispatch({ type: 'SET_QUEUE_OPEN', open: false })}>
      <div className="queue-panel" onClick={e => e.stopPropagation()}>
        <div className="queue-header">
          <h3>Queue</h3>
          <button
            className="player-util-btn"
            onClick={() => dispatch({ type: 'SET_QUEUE_OPEN', open: false })}
            style={{ color: 'var(--text-secondary)' }}
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {state.queue.length === 0 ? (
          <div className="queue-empty">Queue is empty</div>
        ) : (
          <div className="queue-list">
            {state.queue.map((song, i) => (
              <div
                key={`${song.id}-${i}`}
                className={`queue-item ${i === state.queueIndex ? 'queue-item--current' : ''}`}
              >
                <span className="queue-item-index">{i + 1}</span>
                <div className="queue-item-info">
                  <div className="queue-item-title">{song.title}</div>
                  <div className="queue-item-artist">{song.artist}</div>
                </div>
                <button
                  className="queue-item-remove"
                  onClick={() => removeFromQueue(i)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>close</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
