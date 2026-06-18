import type { TriggeredAlert } from '../types';
import type { NotificationChannel } from './types';

export type LogCallback = (channel: string, alert: TriggeredAlert, message: string) => void;

export function createMockEmailChannel(onLog: LogCallback): NotificationChannel {
  return {
    id: 'email',
    name: 'Email (mock)',
    notify(alert) {
      const message = `[EMAIL] To: oncall@example.com — Alert "${alert.ruleName}": ${alert.metric} ${alert.operator} ${alert.threshold} (value=${alert.value}, source=${alert.source})`;
      console.info(message);
      onLog('email', alert, message);
    },
  };
}

export function createMockSmsChannel(onLog: LogCallback): NotificationChannel {
  return {
    id: 'sms',
    name: 'SMS (mock)',
    notify(alert) {
      const message = `[SMS] To: +1-555-0100 — ALERT: ${alert.ruleName} — ${alert.source}/${alert.metric}=${alert.value} (threshold ${alert.operator} ${alert.threshold})`;
      console.info(message);
      onLog('sms', alert, message);
    },
  };
}

export function createMockSlackChannel(onLog: LogCallback): NotificationChannel {
  return {
    id: 'slack',
    name: 'Slack (mock)',
    notify(alert) {
      const severity = alert.severity ?? 'medium';
      const message = `[SLACK] #alerts — :warning: *${alert.ruleName}* [${severity}] ${alert.source}/${alert.metric} = ${alert.value}`;
      console.info(message);
      onLog('slack', alert, message);
    },
  };
}

export function createMockWebhookChannel(onLog: LogCallback): NotificationChannel {
  return {
    id: 'webhook',
    name: 'Webhook (mock)',
    notify(alert) {
      const payload = JSON.stringify({
        ruleId: alert.ruleId,
        ruleName: alert.ruleName,
        source: alert.source,
        metric: alert.metric,
        value: alert.value,
        threshold: alert.threshold,
        operator: alert.operator,
        severity: alert.severity,
        triggeredAt: alert.triggeredAt,
      });
      const message = `[WEBHOOK] POST https://hooks.example.com/alerts — ${payload}`;
      console.info(message);
      onLog('webhook', alert, message);
    },
  };
}
