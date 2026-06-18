import type { TriggeredAlert } from '../types';

interface AlertListProps {
  alerts: TriggeredAlert[];
  onClear: () => void;
  onAcknowledge: (id: string) => void;
  onAcknowledgeAll: () => void;
}

// Triggered alerts, newest first, with severity badges and acknowledgment.
export function AlertList({
  alerts,
  onClear,
  onAcknowledge,
  onAcknowledgeAll,
}: AlertListProps) {
  const unackedCount = alerts.filter((a) => !a.acknowledged).length;

  return (
    <section className="panel">
      <div className="panel-header">
        <span className="panel-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.3 3.9 1.8 18a1.5 1.5 0 0 0 1.3 2.3h17.8a1.5 1.5 0 0 0 1.3-2.3L13.7 3.9a1.5 1.5 0 0 0-2.6 0Z" />
            <path d="M12 9v4" />
            <path d="M12 17h.01" />
          </svg>
        </span>
        <h2 className="panel-title">Triggered alerts</h2>
        <span className="panel-count">{alerts.length}</span>
        {unackedCount > 0 && (
          <span className="panel-count unacked-count">{unackedCount} new</span>
        )}
        <span className="spacer" />
        {unackedCount > 0 && (
          <button type="button" className="secondary small" onClick={onAcknowledgeAll}>
            Ack all
          </button>
        )}
        {alerts.length > 0 && (
          <button type="button" className="secondary small" onClick={onClear}>
            Clear
          </button>
        )}
      </div>
      {alerts.length === 0 ? (
        <div className="empty">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 7 9 18l-5-5" />
          </svg>
          <span className="empty-title">All quiet</span>
          <span className="empty-sub">
            Nothing has crossed a threshold yet. Triggered alerts land here,
            newest first.
          </span>
        </div>
      ) : (
        <ul className="alert-list">
          {alerts.map((alert) => (
            <li
              key={alert.id}
              className={`alert-item${alert.acknowledged ? ' acknowledged' : ''}${alert.severity ? ` severity-border-${alert.severity}` : ''}`}
            >
              <div className="alert-top">
                <span className="alert-name">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M10.3 3.9 1.8 18a1.5 1.5 0 0 0 1.3 2.3h17.8a1.5 1.5 0 0 0 1.3-2.3L13.7 3.9a1.5 1.5 0 0 0-2.6 0Z" />
                    <path d="M12 9v4" />
                    <path d="M12 17h.01" />
                  </svg>
                  {alert.ruleName}
                  {alert.severity && (
                    <span className={`severity-badge severity-${alert.severity}`}>
                      {alert.severity}
                    </span>
                  )}
                  {alert.acknowledged && (
                    <span className="ack-badge">acked</span>
                  )}
                </span>
                <span className="alert-value">
                  <span className="value-label">value</span>
                  {alert.value}
                </span>
              </div>
              <div className="alert-row">
                <span className="tag tag-source">{alert.source}</span>
                <span className="tag">{alert.metric}</span>
                <code>
                  {alert.windowOperator ? (
                    <>
                      {alert.metric} {alert.windowOperator}{' '}
                      <span className="op">{alert.operator}</span> {alert.threshold}
                      {alert.windowSeconds ? ` in ${alert.windowSeconds}s` : ''}
                    </>
                  ) : (
                    <>
                      {alert.metric} <span className="op">{alert.operator}</span>{' '}
                      {alert.threshold}
                    </>
                  )}
                </code>
              </div>
              <div className="alert-times">
                <span>
                  <span className="t-label">event</span>
                  {formatTime(alert.eventTimestamp)}
                </span>
                <span>
                  <span className="t-label">triggered</span>
                  {formatTime(alert.triggeredAt)}
                </span>
                {!alert.acknowledged && (
                  <button
                    type="button"
                    className="secondary small ack-btn"
                    onClick={() => onAcknowledge(alert.id)}
                  >
                    Acknowledge
                  </button>
                )}
              </div>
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
