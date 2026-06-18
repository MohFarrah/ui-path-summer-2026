import { BrowserNotificationChannel } from './BrowserNotificationChannel';
import { InAppChannel } from './InAppChannel';
import {
  createMockEmailChannel,
  createMockSlackChannel,
  createMockSmsChannel,
  createMockWebhookChannel,
  type LogCallback,
} from './mockChannels';
import type { NotificationChannel } from './types';

export type { NotificationChannel } from './types';
export {
  BrowserNotificationChannel,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from './BrowserNotificationChannel';
export { InAppChannel } from './InAppChannel';

export function createNotificationChannels(onLog: LogCallback): NotificationChannel[] {
  return [
    InAppChannel,
    BrowserNotificationChannel,
    createMockEmailChannel(onLog),
    createMockSmsChannel(onLog),
    createMockSlackChannel(onLog),
    createMockWebhookChannel(onLog),
  ];
}
