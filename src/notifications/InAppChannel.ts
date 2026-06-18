import type { NotificationChannel } from './types';

/** In-app alerts are handled by useAlertSystem state; this channel is a no-op. */
export const InAppChannel: NotificationChannel = {
  id: 'in-app',
  name: 'In-app alerts',
  notify() {
    // Alerts are already added to React state before channels are dispatched.
  },
};
