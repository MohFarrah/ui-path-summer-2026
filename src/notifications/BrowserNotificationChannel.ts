import type { TriggeredAlert } from '../types';
import type { NotificationChannel } from './types';

export type BrowserNotificationPermission = NotificationPermission | 'unsupported';

export function getBrowserNotificationPermission(): BrowserNotificationPermission {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

export function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
  if (typeof Notification === 'undefined') return Promise.resolve('unsupported');
  return Notification.requestPermission();
}

function severityEmoji(severity?: TriggeredAlert['severity']): string {
  switch (severity) {
    case 'critical':
      return '🔴';
    case 'high':
      return '🟠';
    case 'medium':
      return '🟡';
    case 'low':
      return '🔵';
    default:
      return '⚠️';
  }
}

export const BrowserNotificationChannel: NotificationChannel = {
  id: 'browser',
  name: 'Browser notifications',
  notify(alert: TriggeredAlert) {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission !== 'granted') return;

    const title = `${severityEmoji(alert.severity)} ${alert.ruleName}`;
    const body = `${alert.source} · ${alert.metric} = ${alert.value} (${alert.operator} ${alert.threshold})`;

    try {
      new Notification(title, {
        body,
        tag: alert.ruleId,
        silent: false,
      });
    } catch {
      // Best-effort; ignore if the browser blocks notifications.
    }
  },
};
