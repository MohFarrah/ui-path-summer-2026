import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  appendEventToHistory,
  evaluateEvent,
  parseEvent,
  pruneHistory,
} from './ruleEngine';
import type { ParseFailureReason } from './ruleEngine';
import {
  createNotificationChannels,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  type NotificationChannel,
} from './notifications';
import { getDefaultSseUrl } from './demoEvents';
import { useSSE } from './useSSE';
import type {
  AlertRule,
  ChannelId,
  ChannelSettings,
  CooldownState,
  ConnectionStatus,
  EventHistoryBuffer,
  MetricEvent,
  NotificationLogEntry,
  TriggeredAlert,
} from './types';

const RULES_STORAGE_KEY = 'alert-system.rules.v1';
const ACK_STORAGE_KEY = 'alert-system.acknowledged.v1';
const CHANNELS_STORAGE_KEY = 'alert-system.channels.v1';
const MAX_EVENTS = 40;
const MAX_ALERTS = 200;
const MAX_NOTIFICATION_LOG = 100;
const MAX_HISTORY_AGE_MS = 30 * 60 * 1000; // 30 minutes

const DEFAULT_CHANNEL_SETTINGS: ChannelSettings = {
  'in-app': true,
  browser: false,
  email: false,
  sms: false,
  slack: false,
  webhook: false,
};

export interface LoggedEvent {
  logId: string;
  valid: boolean;
  reason?: ParseFailureReason;
  raw: string;
  event?: MetricEvent;
  receivedAt: string;
}

export type NewRuleInput = Omit<AlertRule, 'id'>;

interface UseAlertSystemResult {
  rules: AlertRule[];
  alerts: TriggeredAlert[];
  events: LoggedEvent[];
  status: ConnectionStatus;
  lastError: string | null;
  defaultUrl: string;
  notificationLog: NotificationLogEntry[];
  channelSettings: ChannelSettings;
  browserNotificationPermission: NotificationPermission | 'unsupported';
  connect: (url: string) => void;
  connectDemo: () => void;
  disconnect: () => void;
  streamMode: 'none' | 'sse' | 'demo';
  addRule: (rule: NewRuleInput) => void;
  addRules: (rules: NewRuleInput[]) => void;
  updateRule: (id: string, changes: Partial<NewRuleInput>) => void;
  deleteRule: (id: string) => void;
  toggleRule: (id: string) => void;
  exportRules: () => string;
  clearAlerts: () => void;
  acknowledgeAlert: (id: string) => void;
  acknowledgeAllAlerts: () => void;
  toggleChannel: (id: ChannelId) => void;
  requestBrowserNotifications: () => Promise<void>;
  clearNotificationLog: () => void;
}

function loadRules(): AlertRule[] {
  try {
    const raw = localStorage.getItem(RULES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as AlertRule[];
  } catch {
    return [];
  }
}

function loadAcknowledgedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(ACK_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed as string[]) : new Set();
  } catch {
    return new Set();
  }
}

function saveAcknowledgedIds(ids: Set<string>) {
  try {
    localStorage.setItem(ACK_STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    // best-effort
  }
}

function loadChannelSettings(): ChannelSettings {
  try {
    const raw = localStorage.getItem(CHANNELS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CHANNEL_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ChannelSettings>;
    return { ...DEFAULT_CHANNEL_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_CHANNEL_SETTINGS };
  }
}

export function useAlertSystem(): UseAlertSystemResult {
  const [rules, setRules] = useState<AlertRule[]>(loadRules);
  const [alerts, setAlerts] = useState<TriggeredAlert[]>([]);
  const [events, setEvents] = useState<LoggedEvent[]>([]);
  const [notificationLog, setNotificationLog] = useState<NotificationLogEntry[]>([]);
  const [channelSettings, setChannelSettings] = useState<ChannelSettings>(loadChannelSettings);
  const [browserNotificationPermission, setBrowserNotificationPermission] = useState(
    getBrowserNotificationPermission,
  );

  const cooldownRef = useRef<CooldownState>({});
  const historyRef = useRef<EventHistoryBuffer>({});
  const acknowledgedRef = useRef<Set<string>>(loadAcknowledgedIds());
  const rulesRef = useRef<AlertRule[]>(rules);
  const channelSettingsRef = useRef<ChannelSettings>(channelSettings);

  const channelsRef = useRef<NotificationChannel[]>([]);

  const appendNotificationLog = useCallback(
    (channel: string, alert: TriggeredAlert, message: string) => {
      setNotificationLog((prev) =>
        [
          {
            id: `nlog-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            channel,
            alertId: alert.id,
            ruleName: alert.ruleName,
            message,
            timestamp: new Date().toISOString(),
          },
          ...prev,
        ].slice(0, MAX_NOTIFICATION_LOG),
      );
    },
    [],
  );

  const channels = useMemo(
    () => createNotificationChannels(appendNotificationLog),
    [appendNotificationLog],
  );
  channelsRef.current = channels;

  useEffect(() => {
    rulesRef.current = rules;
    try {
      localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(rules));
    } catch {
      // Persistence is best-effort; ignore quota/availability errors.
    }
  }, [rules]);

  useEffect(() => {
    channelSettingsRef.current = channelSettings;
    try {
      localStorage.setItem(CHANNELS_STORAGE_KEY, JSON.stringify(channelSettings));
    } catch {
      // best-effort
    }
  }, [channelSettings]);

  const dispatchToChannels = useCallback((newAlerts: TriggeredAlert[]) => {
    const settings = channelSettingsRef.current;
    for (const alert of newAlerts) {
      for (const channel of channelsRef.current) {
        if (!settings[channel.id as ChannelId]) continue;
        void channel.notify(alert);
      }
    }
  }, []);

  const handleRaw = useCallback((raw: string) => {
    const result = parseEvent(raw);
    const receivedAt = new Date().toISOString();
    const nowMs = Date.now();

    if (!result.ok) {
      console.warn('[alert-system] skipping invalid event:', result.reason, raw);
      setEvents((prev) =>
        [
          {
            logId: `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            valid: false,
            reason: result.reason,
            raw,
            receivedAt,
          },
          ...prev,
        ].slice(0, MAX_EVENTS),
      );
      return;
    }

    const event = result.event;
    historyRef.current = pruneHistory(
      appendEventToHistory(historyRef.current, event, nowMs),
      MAX_HISTORY_AGE_MS,
      nowMs,
    );

    const { alerts: newAlerts, cooldown } = evaluateEvent(
      event,
      rulesRef.current,
      cooldownRef.current,
      nowMs,
      historyRef.current,
    );
    cooldownRef.current = cooldown;

    if (newAlerts.length > 0) {
      const acked = acknowledgedRef.current;
      const withAck = newAlerts.map((a) => ({
        ...a,
        acknowledged: acked.has(a.id),
      }));
      dispatchToChannels(withAck);
      setAlerts((prev) => [...withAck, ...prev].slice(0, MAX_ALERTS));
    }

    setEvents((prev) =>
      [
        {
          logId: `log-${event.id}-${Date.now()}`,
          valid: true,
          raw,
          event,
          receivedAt,
        },
        ...prev,
      ].slice(0, MAX_EVENTS),
    );
  }, [dispatchToChannels]);

  const { status, lastError, streamMode, connect, connectDemo, disconnect } =
    useSSE({ onEvent: handleRaw });

  const addRule = useCallback((rule: NewRuleInput) => {
    setRules((prev) => [...prev, { ...rule, id: crypto.randomUUID() }]);
  }, []);

  const addRules = useCallback((incoming: NewRuleInput[]) => {
    setRules((prev) => [
      ...prev,
      ...incoming.map((r) => ({ ...r, id: crypto.randomUUID() })),
    ]);
  }, []);

  const updateRule = useCallback((id: string, changes: Partial<NewRuleInput>) => {
    setRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...changes, id: r.id } : r)),
    );
  }, []);

  const deleteRule = useCallback((id: string) => {
    setRules((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const toggleRule = useCallback((id: string) => {
    setRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
    );
  }, []);

  const exportRules = useCallback(() => {
    return JSON.stringify(rules, null, 2);
  }, [rules]);

  const clearAlerts = useCallback(() => setAlerts([]), []);

  const acknowledgeAlert = useCallback((id: string) => {
    acknowledgedRef.current = new Set([...acknowledgedRef.current, id]);
    saveAcknowledgedIds(acknowledgedRef.current);
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)),
    );
  }, []);

  const acknowledgeAllAlerts = useCallback(() => {
    setAlerts((prev) => {
      const nextAck = new Set(acknowledgedRef.current);
      for (const a of prev) nextAck.add(a.id);
      acknowledgedRef.current = nextAck;
      saveAcknowledgedIds(nextAck);
      return prev.map((a) => ({ ...a, acknowledged: true }));
    });
  }, []);

  const toggleChannel = useCallback((id: ChannelId) => {
    setChannelSettings((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const requestBrowserNotifications = useCallback(async () => {
    const perm = await requestBrowserNotificationPermission();
    setBrowserNotificationPermission(perm);
    if (perm === 'granted') {
      setChannelSettings((prev) => ({ ...prev, browser: true }));
    }
  }, []);

  const clearNotificationLog = useCallback(() => setNotificationLog([]), []);

  return {
    rules,
    alerts,
    events,
    status,
    lastError,
    defaultUrl: getDefaultSseUrl(),
    streamMode,
    notificationLog,
    channelSettings,
    browserNotificationPermission,
    connect,
    connectDemo,
    disconnect,
    addRule,
    addRules,
    updateRule,
    deleteRule,
    toggleRule,
    exportRules,
    clearAlerts,
    acknowledgeAlert,
    acknowledgeAllAlerts,
    toggleChannel,
    requestBrowserNotifications,
    clearNotificationLog,
  };
}
