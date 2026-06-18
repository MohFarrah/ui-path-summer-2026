import type { LoggedEvent } from '../useAlertSystem';

interface EventLogProps {
  events: LoggedEvent[];
}

// A rolling feed of the most recent events, including ones that were skipped
// (with the reason) so it's obvious when something invalid came through.
export function EventLog({ events }: EventLogProps) {
  return (
    <section className="panel">
      <div className="panel-header">
        <span className="panel-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12h4l2 7 4-14 2 7h6" />
          </svg>
        </span>
        <h2 className="panel-title">Live feed</h2>
        <span className="panel-count">{events.length}</span>
      </div>
      {events.length === 0 ? (
        <div className="empty">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 12h4l2 7 4-14 2 7h6" />
          </svg>
          <span className="empty-title">Waiting for data</span>
          <span className="empty-sub">
            Connect to a stream and incoming events (valid and skipped) show up
            here as they arrive.
          </span>
        </div>
      ) : (
        <ul className="event-log">
          {events.map((e) => (
            <li key={e.logId} className={e.valid ? 'event-valid' : 'event-invalid'}>
              {e.valid && e.event ? (
                <>
                  <span className="tag tag-source">{e.event.source}</span>
                  <span className="tag">{e.event.metric}</span>
                  <span className="event-value">{e.event.value}</span>
                  <span className="event-time">{formatTime(e.event.timestamp)}</span>
                </>
              ) : (
                <>
                  <span className="tag tag-invalid">skipped</span>
                  <span className="muted">{e.reason}</span>
                  <code className="raw">{truncate(e.raw)}</code>
                </>
              )}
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

function truncate(s: string, max = 80): string {
  return s.length > max ? `${s.slice(0, max)}…` : s;
}
