import type { NotificationLogEntry } from '../types';

interface NotificationLogProps {
  entries: NotificationLogEntry[];
  onClear: () => void;
}

export function NotificationLog({ entries, onClear }: NotificationLogProps) {
  return (
    <section className="panel">
      <div className="panel-header">
        <span className="panel-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 4h16v12H5.17L4 17.17V4Z" />
            <path d="m8 9 2 2 4-4" />
          </svg>
        </span>
        <h2 className="panel-title">Notifications log</h2>
        <span className="panel-count">{entries.length}</span>
        <span className="spacer" />
        {entries.length > 0 && (
          <button type="button" className="secondary small" onClick={onClear}>
            Clear
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="empty">
          <span className="empty-sub">
            Enable mock channels (email, Slack, webhook) to see outbound
            notifications here.
          </span>
        </div>
      ) : (
        <ul className="notification-log">
          {entries.map((entry) => (
            <li key={entry.id} className="notification-log-item">
              <div className="notification-log-top">
                <span className={`tag tag-channel tag-${entry.channel}`}>
                  {entry.channel}
                </span>
                <span className="notification-log-rule">{entry.ruleName}</span>
                <span className="notification-log-time">
                  {formatTime(entry.timestamp)}
                </span>
              </div>
              <code className="notification-log-msg">{entry.message}</code>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString();
}
