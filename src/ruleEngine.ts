import type {
  AlertRule,
  CooldownState,
  EventHistoryBuffer,
  EventHistoryEntry,
  MetricEvent,
  Operator,
  TriggeredAlert,
  WindowOperator,
} from './types';

export type ParseFailureReason =
  | 'malformed-json'
  | 'missing-field'
  | 'non-numeric-value';

export type ParseResult =
  | { ok: true; event: MetricEvent }
  | { ok: false; reason: ParseFailureReason };

// Turn a raw SSE payload into a MetricEvent, or report why it was rejected.
// Accepts a JSON string or an already-parsed object. Note that 0 and negative
// numbers are valid values; only missing fields and non-finite numbers fail.
export function parseEvent(raw: unknown): ParseResult {
  let data: unknown = raw;

  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return { ok: false, reason: 'malformed-json' };
    }
  }

  if (typeof data !== 'object' || data === null) {
    return { ok: false, reason: 'missing-field' };
  }

  const obj = data as Record<string, unknown>;

  if (!isNonEmptyString(obj.id)) return { ok: false, reason: 'missing-field' };
  if (!isNonEmptyString(obj.source)) return { ok: false, reason: 'missing-field' };
  if (!isNonEmptyString(obj.metric)) return { ok: false, reason: 'missing-field' };
  if (!isNonEmptyString(obj.timestamp)) return { ok: false, reason: 'missing-field' };
  if (!('value' in obj)) return { ok: false, reason: 'missing-field' };

  if (typeof obj.value !== 'number' || !Number.isFinite(obj.value)) {
    return { ok: false, reason: 'non-numeric-value' };
  }

  return {
    ok: true,
    event: {
      id: obj.id,
      source: obj.source,
      metric: obj.metric,
      value: obj.value,
      timestamp: obj.timestamp,
    },
  };
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0;
}

// Compare a value against a threshold. `=` is strict numeric equality.
export function compare(
  value: number,
  operator: Operator,
  threshold: number,
): boolean {
  switch (operator) {
    case '>':
      return value > threshold;
    case '>=':
      return value >= threshold;
    case '<':
      return value < threshold;
    case '<=':
      return value <= threshold;
    case '=':
      return value === threshold;
    default:
      return false;
  }
}

// A rule applies when it's enabled, the metric matches, and the source matches.
// A rule with no source (undefined or empty) matches every source.
export function ruleMatches(rule: AlertRule, event: MetricEvent): boolean {
  if (!rule.enabled) return false;
  if (rule.metric !== event.metric) return false;
  if (rule.source !== undefined && rule.source !== '') {
    if (rule.source !== event.source) return false;
  }
  return true;
}

export function historyKey(source: string, metric: string): string {
  return `${source}|${metric}`;
}

export function appendEventToHistory(
  buffer: EventHistoryBuffer,
  event: MetricEvent,
  nowMs: number,
): EventHistoryBuffer {
  const key = historyKey(event.source, event.metric);
  const entry: EventHistoryEntry = {
    timestamp: nowMs,
    value: event.value,
    source: event.source,
    metric: event.metric,
  };
  return {
    ...buffer,
    [key]: [...(buffer[key] ?? []), entry],
  };
}

/** Drop entries older than maxAgeMs across all keys. */
export function pruneHistory(
  buffer: EventHistoryBuffer,
  maxAgeMs: number,
  nowMs: number,
): EventHistoryBuffer {
  const cutoff = nowMs - maxAgeMs;
  const next: EventHistoryBuffer = {};
  for (const [key, entries] of Object.entries(buffer)) {
    const pruned = entries.filter((e) => e.timestamp >= cutoff);
    if (pruned.length > 0) next[key] = pruned;
  }
  return next;
}

/** Entries within the rule's window that match the rule's source filter. */
export function getWindowEntries(
  buffer: EventHistoryBuffer,
  rule: AlertRule,
  nowMs: number,
): EventHistoryEntry[] {
  if (!rule.windowSeconds || rule.windowSeconds <= 0) return [];
  const cutoff = nowMs - rule.windowSeconds * 1000;
  const entries: EventHistoryEntry[] = [];

  for (const [key, list] of Object.entries(buffer)) {
    const [source, metric] = key.split('|');
    if (metric !== rule.metric) continue;
    if (rule.source !== undefined && rule.source !== '' && rule.source !== source) {
      continue;
    }
    for (const e of list) {
      if (e.timestamp >= cutoff) entries.push(e);
    }
  }
  return entries;
}

export function computeWindowAggregate(
  entries: EventHistoryEntry[],
  operator: WindowOperator,
): number {
  if (entries.length === 0) return 0;
  switch (operator) {
    case 'count':
      return entries.length;
    case 'sum':
      return entries.reduce((sum, e) => sum + e.value, 0);
    case 'avg':
      return entries.reduce((sum, e) => sum + e.value, 0) / entries.length;
    case 'max':
      return Math.max(...entries.map((e) => e.value));
    default:
      return 0;
  }
}

export function hasRollingWindow(rule: AlertRule): boolean {
  return (
    rule.windowSeconds !== undefined &&
    rule.windowSeconds > 0 &&
    rule.windowOperator !== undefined
  );
}

function evaluateValueForRule(
  rule: AlertRule,
  event: MetricEvent,
  buffer: EventHistoryBuffer,
  nowMs: number,
): number | null {
  if (hasRollingWindow(rule)) {
    const entries = getWindowEntries(buffer, rule, nowMs);
    if (entries.length === 0) return null;
    return computeWindowAggregate(entries, rule.windowOperator!);
  }
  return event.value;
}

// Run one event past every rule and return the alerts it triggers plus an
// updated cooldown map. A rule fires only when it isn't currently cooling down,
// i.e. it has never fired or its cooldown window has elapsed. The map passed in
// is copied, not mutated, so callers can keep the previous one if they want.
export function evaluateEvent(
  event: MetricEvent,
  rules: AlertRule[],
  cooldown: CooldownState,
  nowMs: number,
  history: EventHistoryBuffer = {},
): { alerts: TriggeredAlert[]; cooldown: CooldownState } {
  const nextCooldown: CooldownState = { ...cooldown };
  const alerts: TriggeredAlert[] = [];

  for (const rule of rules) {
    if (!ruleMatches(rule, event)) continue;

    const evalValue = evaluateValueForRule(rule, event, history, nowMs);
    if (evalValue === null) continue;
    if (!compare(evalValue, rule.operator, rule.threshold)) continue;

    const lastFired = nextCooldown[rule.id];
    const cooledDown =
      lastFired === undefined ||
      nowMs - lastFired >= rule.cooldownSeconds * 1000;

    if (!cooledDown) continue;

    nextCooldown[rule.id] = nowMs;
    alerts.push({
      id: `alert-${rule.id}-${nowMs}-${event.id}`,
      ruleId: rule.id,
      ruleName: rule.name,
      source: event.source,
      metric: event.metric,
      value: evalValue,
      operator: rule.operator,
      threshold: rule.threshold,
      eventTimestamp: event.timestamp,
      triggeredAt: new Date(nowMs).toISOString(),
      severity: rule.severity,
      acknowledged: false,
      ...(hasRollingWindow(rule)
        ? {
            windowSeconds: rule.windowSeconds,
            windowOperator: rule.windowOperator,
          }
        : {}),
    });
  }

  return { alerts, cooldown: nextCooldown };
}

// e.g. "error_rate > 5" or "error_count count > 10 in 300s"
export function conditionString(rule: AlertRule): string {
  if (hasRollingWindow(rule)) {
    return `${rule.metric} ${rule.windowOperator} ${rule.operator} ${rule.threshold} in ${rule.windowSeconds}s`;
  }
  return `${rule.metric} ${rule.operator} ${rule.threshold}`;
}
