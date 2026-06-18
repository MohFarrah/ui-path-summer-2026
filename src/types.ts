export type Operator = '>' | '>=' | '<' | '<=' | '=';

export type AlertSeverity = 'low' | 'medium' | 'high' | 'critical';

export type WindowOperator = 'sum' | 'count' | 'avg' | 'max';

export interface MetricEvent {
  id: string;
  source: string;
  metric: string;
  value: number;
  timestamp: string; // ISO 8601 from stream
}

export interface AlertRule {
  id: string; // used as the cooldown key, so it must stay stable
  name: string;
  source?: string; // when omitted, the rule matches every source
  metric: string;
  operator: Operator;
  threshold: number;
  cooldownSeconds: number;
  enabled: boolean;
  severity?: AlertSeverity;
  /** Optional rolling window: aggregate over recent matching events */
  windowSeconds?: number;
  windowOperator?: WindowOperator;
}

export interface TriggeredAlert {
  id: string;
  ruleId: string;
  ruleName: string;
  source: string;
  metric: string;
  value: number;
  operator: Operator;
  threshold: number;
  eventTimestamp: string; // from event
  triggeredAt: string; // ISO when alert fired
  severity?: AlertSeverity;
  acknowledged: boolean;
  /** Present when the rule uses a rolling window */
  windowSeconds?: number;
  windowOperator?: WindowOperator;
}

export type CooldownState = Record<string, number>; // ruleId -> last fired epoch ms

export type ConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error';

export interface EventHistoryEntry {
  timestamp: number;
  value: number;
  source: string;
  metric: string;
}

/** Keyed by `${source}|${metric}` */
export type EventHistoryBuffer = Record<string, EventHistoryEntry[]>;

export interface NotificationLogEntry {
  id: string;
  channel: string;
  alertId: string;
  ruleName: string;
  message: string;
  timestamp: string;
}

export type ChannelId =
  | 'in-app'
  | 'browser'
  | 'email'
  | 'sms'
  | 'slack'
  | 'webhook';

export type ChannelSettings = Record<ChannelId, boolean>;
