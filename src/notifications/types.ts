import type { TriggeredAlert } from '../types';

export interface NotificationChannel {
  name: string;
  id: string;
  notify(alert: TriggeredAlert): void | Promise<void>;
}
