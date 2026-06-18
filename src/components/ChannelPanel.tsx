import type { ChannelId, ChannelSettings } from '../types';

interface ChannelPanelProps {
  channelSettings: ChannelSettings;
  browserNotificationPermission: NotificationPermission | 'unsupported';
  onToggleChannel: (id: ChannelId) => void;
  onRequestBrowserNotifications: () => void;
}

const CHANNELS: { id: ChannelId; label: string; description: string }[] = [
  { id: 'in-app', label: 'In-app', description: 'Show alerts in the alert list' },
  { id: 'browser', label: 'Browser', description: 'Desktop notifications via Notification API' },
  { id: 'email', label: 'Email (mock)', description: 'Log to console and notifications panel' },
  { id: 'sms', label: 'SMS (mock)', description: 'Simulated text message to on-call' },
  { id: 'slack', label: 'Slack (mock)', description: 'Simulated Slack post' },
  { id: 'webhook', label: 'Webhook (mock)', description: 'Simulated HTTP webhook payload' },
];

export function ChannelPanel({
  channelSettings,
  browserNotificationPermission,
  onToggleChannel,
  onRequestBrowserNotifications,
}: ChannelPanelProps) {
  const browserBlocked =
    browserNotificationPermission === 'denied' ||
    browserNotificationPermission === 'unsupported';

  return (
    <section className="panel">
      <div className="panel-header">
        <span className="panel-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
        </span>
        <h2 className="panel-title">Notification channels</h2>
      </div>

      <ul className="channel-list">
        {CHANNELS.map((ch) => (
          <li key={ch.id} className="channel-item">
            <div className="channel-info">
              <span className="channel-label">{ch.label}</span>
              <span className="channel-desc">{ch.description}</span>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={channelSettings[ch.id]}
                onChange={() => onToggleChannel(ch.id)}
                disabled={ch.id === 'browser' && browserBlocked}
              />
              {channelSettings[ch.id] ? 'On' : 'Off'}
            </label>
          </li>
        ))}
      </ul>

      {browserNotificationPermission === 'default' && (
        <button
          type="button"
          className="secondary small channel-perm-btn"
          onClick={onRequestBrowserNotifications}
        >
          Request browser notification permission
        </button>
      )}
      {browserNotificationPermission === 'denied' && (
        <p className="hint channel-hint">
          Browser notifications are blocked. Enable them in your browser settings.
        </p>
      )}
      {browserNotificationPermission === 'unsupported' && (
        <p className="hint channel-hint">Browser notifications are not supported here.</p>
      )}
    </section>
  );
}
