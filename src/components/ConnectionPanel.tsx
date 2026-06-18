import { useEffect, useState } from 'react';
import type { ConnectionStatus } from '../types';

interface ConnectionPanelProps {
  status: ConnectionStatus;
  lastError: string | null;
  defaultUrl: string;
  streamMode: 'none' | 'sse' | 'demo';
  onConnect: (url: string) => void;
  onConnectDemo: () => void;
  onDisconnect: () => void;
}

const STATUS_LABEL: Record<ConnectionStatus, string> = {
  idle: 'Idle',
  connecting: 'Connecting…',
  connected: 'Connected',
  disconnected: 'Disconnected',
  error: 'Error',
};

export function ConnectionPanel({
  status,
  lastError,
  defaultUrl,
  streamMode,
  onConnect,
  onConnectDemo,
  onDisconnect,
}: ConnectionPanelProps) {
  const [url, setUrl] = useState(defaultUrl);
  const isActive = status === 'connected' || status === 'connecting';

  useEffect(() => {
    setUrl(defaultUrl);
  }, [defaultUrl]);

  const modeHint =
    streamMode === 'demo'
      ? 'In-browser demo stream (same events as the mock server).'
      : streamMode === 'sse'
        ? 'Connected via Server-Sent Events.'
        : null;

  return (
    <section className="panel">
      <div className="panel-header">
        <span className="panel-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5a10 10 0 0 1 14 0" />
            <path d="M8.5 16a5 5 0 0 1 7 0" />
            <circle cx="12" cy="19" r="1" fill="currentColor" stroke="none" />
          </svg>
        </span>
        <h2 className="panel-title">Stream</h2>
        <span
          className={`status status-${status}`}
          role="status"
          aria-live="polite"
        >
          <span className="dot" aria-hidden="true" />
          {STATUS_LABEL[status]}
          {streamMode === 'demo' && status === 'connected' ? ' · demo' : ''}
        </span>
      </div>

      <div className="field">
        <label htmlFor="sse-url">Source URL</label>
        <input
          id="sse-url"
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="http://localhost:4000/events"
        />
        <p className="hint">
          On Vercel, the default is <code>/api/events</code> on the same origin.
          Use <strong>Demo stream</strong> if the serverless SSE endpoint times out.
        </p>
      </div>

      <div className="conn-actions">
        <button
          type="button"
          onClick={() => onConnect(url)}
          disabled={isActive}
        >
          Connect
        </button>
        <button
          type="button"
          className="secondary"
          onClick={onConnectDemo}
          disabled={isActive}
        >
          Demo stream
        </button>
        <button
          type="button"
          className="secondary"
          onClick={onDisconnect}
          disabled={status === 'idle' || status === 'disconnected'}
        >
          Disconnect
        </button>
      </div>

      {modeHint && <p className="hint">{modeHint}</p>}

      {lastError && (
        <p className="notice error-text" role="alert">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v4" />
            <path d="M12 16h.01" />
          </svg>
          {lastError}
        </p>
      )}
    </section>
  );
}
