import { PipelineProgress } from '../../utils/import/types';
import Spinner from '../ui/Spinner';

interface ImportProgressProps {
  progress: PipelineProgress;
  logs?: string[];
}

const STAGE_LABELS: Record<string, string> = {
  idle: 'Idle',
  parsing: 'Parsing songs...',
  spotify: 'Resolving Spotify tracks...',
  youtube: 'Resolving YouTube audio...',
  saving: 'Saving songs...',
  finished: 'Complete',
  error: 'Error',
};

const STAGE_EMOJIS: Record<string, string> = {
  idle: '○',
  parsing: '●',
  spotify: '●',
  youtube: '●',
  saving: '●',
  finished: '✓',
  error: '✗',
};

function elapsedStr(ms: number): string {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}

export default function ImportProgress({ progress, logs }: ImportProgressProps) {
  const { stage, total, completed, failed, skipped, currentSong, elapsed } = progress;
  const processed = completed + failed;
  const remaining = total - processed;
  const percentage = total > 0 ? Math.round((processed / total) * 100) : 0;
  const isDone = stage === 'finished';
  const stageLabel = STAGE_LABELS[stage] || stage;
  const stageEmoji = STAGE_EMOJIS[stage] || '●';

  return (
    <div className="import-progress">
      {/* Stage badge */}
      <div className={`import-progress-stage import-progress-stage--${stage}`}>
        {isDone ? (
          <span className="import-progress-stage-icon import-progress-stage-icon--done">✓</span>
        ) : (
          <Spinner size="sm" />
        )}
        <span className="import-progress-stage-label">{stageLabel}</span>
      </div>

      {/* Progress bar */}
      <div className="import-progress-bar-container">
        <div className="import-progress-bar">
          <div
            className={`import-progress-fill ${failed > 0 ? 'import-progress-fill--partial' : ''}`}
            style={{ width: `${Math.min(percentage, 100)}%` }}
          />
        </div>
        <span className="import-progress-percent">{percentage}%</span>
      </div>

      {/* Stats grid */}
      <div className="import-progress-stats">
        <div className="import-progress-stat">
          <span className="import-progress-stat-value import-progress-stat-value--ok">{completed}</span>
          <span className="import-progress-stat-label">imported</span>
        </div>
        {failed > 0 && (
          <div className="import-progress-stat">
            <span className="import-progress-stat-value import-progress-stat-value--fail">{failed}</span>
            <span className="import-progress-stat-label">failed</span>
          </div>
        )}
        {remaining > 0 && (
          <div className="import-progress-stat">
            <span className="import-progress-stat-value import-progress-stat-value--remain">{remaining}</span>
            <span className="import-progress-stat-label">remaining</span>
          </div>
        )}
        {skipped > 0 && (
          <div className="import-progress-stat">
            <span className="import-progress-stat-value import-progress-stat-value--skip">{skipped}</span>
            <span className="import-progress-stat-label">skipped</span>
          </div>
        )}
      </div>

      {/* Current song */}
      {currentSong && !isDone && (
        <div className="import-progress-current">
          <span className="import-progress-current-label">Now:</span>
          <span className="import-progress-current-song">{currentSong}</span>
        </div>
      )}

      {/* Elapsed time */}
      <div className="import-progress-elapsed">
        Elapsed: {elapsedStr(elapsed)}
      </div>

      {/* Logs (collapsible) */}
      {logs && logs.length > 0 && (
        <details className="import-progress-logs" style={{ marginTop: '12px' }}>
          <summary style={{ cursor: 'pointer', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Show logs ({logs.length})
          </summary>
          <div
            style={{
              marginTop: '8px',
              maxHeight: '200px',
              overflowY: 'auto',
              background: 'rgba(0,0,0,0.3)',
              borderRadius: '6px',
              padding: '8px',
              fontSize: '0.75rem',
              fontFamily: 'monospace',
              lineHeight: '1.5',
              color: 'var(--text-muted)',
            }}
          >
            {logs.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
