import { describe, it, expect } from 'vitest';
import {
  compare,
  computeWindowAggregate,
  evaluateEvent,
  getWindowEntries,
  appendEventToHistory,
  parseEvent,
  ruleMatches,
} from './ruleEngine';
import type { AlertRule, MetricEvent } from './types';

function makeRule(overrides: Partial<AlertRule> = {}): AlertRule {
  return {
    id: 'rule-1',
    name: 'Test Rule',
    metric: 'error_rate',
    operator: '>',
    threshold: 5,
    cooldownSeconds: 60,
    enabled: true,
    ...overrides,
  };
}

function makeEvent(overrides: Partial<MetricEvent> = {}): MetricEvent {
  return {
    id: 'evt-001',
    source: 'checkout-api',
    metric: 'error_rate',
    value: 7.5,
    timestamp: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('compare operators', () => {
  it('> true and false', () => {
    expect(compare(6, '>', 5)).toBe(true);
    expect(compare(5, '>', 5)).toBe(false);
  });

  it('>= true and false', () => {
    expect(compare(5, '>=', 5)).toBe(true);
    expect(compare(4, '>=', 5)).toBe(false);
  });

  it('< true and false', () => {
    expect(compare(4, '<', 5)).toBe(true);
    expect(compare(5, '<', 5)).toBe(false);
  });

  it('<= true and false', () => {
    expect(compare(5, '<=', 5)).toBe(true);
    expect(compare(6, '<=', 5)).toBe(false);
  });

  it('= strict numeric equality (true and false)', () => {
    expect(compare(5, '=', 5)).toBe(true);
    expect(compare(5.0, '=', 5)).toBe(true);
    expect(compare(5.0001, '=', 5)).toBe(false);
    expect(compare(4.9999, '=', 5)).toBe(false);
  });

  it('handles value=0 and negatives', () => {
    expect(compare(0, '=', 0)).toBe(true);
    expect(compare(-3, '<', 0)).toBe(true);
    expect(compare(-3, '>', -5)).toBe(true);
  });
});

describe('ruleMatches', () => {
  it('source-less rule matches all sources', () => {
    const rule = makeRule({ source: undefined });
    expect(ruleMatches(rule, makeEvent({ source: 'checkout-api' }))).toBe(true);
    expect(ruleMatches(rule, makeEvent({ source: 'payment-worker' }))).toBe(true);
  });

  it('empty-string source rule matches all sources', () => {
    const rule = makeRule({ source: '' });
    expect(ruleMatches(rule, makeEvent({ source: 'anything' }))).toBe(true);
  });

  it('source-set rule matches only that source', () => {
    const rule = makeRule({ source: 'checkout-api' });
    expect(ruleMatches(rule, makeEvent({ source: 'checkout-api' }))).toBe(true);
    expect(ruleMatches(rule, makeEvent({ source: 'payment-worker' }))).toBe(false);
  });

  it('disabled rule never matches', () => {
    const rule = makeRule({ enabled: false });
    expect(ruleMatches(rule, makeEvent())).toBe(false);
  });

  it('wrong metric does not match', () => {
    const rule = makeRule({ metric: 'latency_ms' });
    expect(ruleMatches(rule, makeEvent({ metric: 'error_rate' }))).toBe(false);
  });
});

describe('evaluateEvent triggering', () => {
  it('fires an alert with all 7 reporting fields', () => {
    const rule = makeRule();
    const event = makeEvent({ value: 7.5 });
    const { alerts } = evaluateEvent(event, [rule], {}, 1000);
    expect(alerts).toHaveLength(1);
    const a = alerts[0];
    expect(a.ruleName).toBe('Test Rule');
    expect(a.source).toBe('checkout-api');
    expect(a.metric).toBe('error_rate');
    expect(a.value).toBe(7.5);
    expect(a.operator).toBe('>');
    expect(a.threshold).toBe(5);
    expect(a.eventTimestamp).toBe('2026-01-01T00:00:00.000Z');
    expect(typeof a.triggeredAt).toBe('string');
    expect(a.acknowledged).toBe(false);
  });

  it('disabled rule never triggers', () => {
    const rule = makeRule({ enabled: false });
    const { alerts } = evaluateEvent(makeEvent({ value: 7.5 }), [rule], {}, 1000);
    expect(alerts).toHaveLength(0);
  });

  it('wrong metric does not trigger', () => {
    const rule = makeRule({ metric: 'queue_depth' });
    const { alerts } = evaluateEvent(
      makeEvent({ metric: 'error_rate', value: 7.5 }),
      [rule],
      {},
      1000,
    );
    expect(alerts).toHaveLength(0);
  });

  it('wrong source does not trigger', () => {
    const rule = makeRule({ source: 'payment-worker' });
    const { alerts } = evaluateEvent(
      makeEvent({ source: 'checkout-api', value: 7.5 }),
      [rule],
      {},
      1000,
    );
    expect(alerts).toHaveLength(0);
  });

  it('does not mutate the passed-in cooldown map', () => {
    const rule = makeRule();
    const cooldown = {};
    evaluateEvent(makeEvent({ value: 7.5 }), [rule], cooldown, 1000);
    expect(cooldown).toEqual({});
  });
});

describe('evaluateEvent cooldown', () => {
  it('first fires, second within window suppressed, after-window fires again', () => {
    const rule = makeRule({ cooldownSeconds: 60 });
    let cooldown = {};

    // t=0: first fire
    const r1 = evaluateEvent(makeEvent({ value: 7.5 }), [rule], cooldown, 0);
    expect(r1.alerts).toHaveLength(1);
    cooldown = r1.cooldown;

    // 30s later, still inside the window
    const r2 = evaluateEvent(makeEvent({ value: 8.2 }), [rule], cooldown, 30_000);
    expect(r2.alerts).toHaveLength(0);
    cooldown = r2.cooldown;

    // at exactly 60s the >= check allows another fire
    const r3 = evaluateEvent(makeEvent({ value: 8.2 }), [rule], cooldown, 60_000);
    expect(r3.alerts).toHaveLength(1);
    cooldown = r3.cooldown;

    // 30s after that fire, suppressed again
    const r4 = evaluateEvent(makeEvent({ value: 8.2 }), [rule], cooldown, 90_000);
    expect(r4.alerts).toHaveLength(0);
  });
});

describe('parseEvent validation', () => {
  const valid = {
    id: 'evt-001',
    source: 'checkout-api',
    metric: 'error_rate',
    value: 7.5,
    timestamp: '2026-01-01T00:00:00.000Z',
  };

  it('accepts a valid event (string input)', () => {
    const r = parseEvent(JSON.stringify(valid));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.event.value).toBe(7.5);
  });

  it('accepts a valid event (object input)', () => {
    const r = parseEvent(valid);
    expect(r.ok).toBe(true);
  });

  it('rejects malformed JSON', () => {
    const r = parseEvent('{not valid json');
    expect(r).toEqual({ ok: false, reason: 'malformed-json' });
  });

  it('rejects missing id', () => {
    const { id: _omit, ...rest } = valid;
    void _omit;
    expect(parseEvent(rest)).toEqual({ ok: false, reason: 'missing-field' });
  });

  it('rejects missing source', () => {
    const { source: _omit, ...rest } = valid;
    void _omit;
    expect(parseEvent(rest)).toEqual({ ok: false, reason: 'missing-field' });
  });

  it('rejects missing metric', () => {
    const { metric: _omit, ...rest } = valid;
    void _omit;
    expect(parseEvent(rest)).toEqual({ ok: false, reason: 'missing-field' });
  });

  it('rejects missing value', () => {
    const { value: _omit, ...rest } = valid;
    void _omit;
    expect(parseEvent(rest)).toEqual({ ok: false, reason: 'missing-field' });
  });

  it('rejects missing timestamp', () => {
    const { timestamp: _omit, ...rest } = valid;
    void _omit;
    expect(parseEvent(rest)).toEqual({ ok: false, reason: 'missing-field' });
  });

  it('rejects non-numeric value (string)', () => {
    expect(parseEvent({ ...valid, value: '7.5' })).toEqual({
      ok: false,
      reason: 'non-numeric-value',
    });
  });

  it('rejects NaN value', () => {
    expect(parseEvent({ ...valid, value: NaN })).toEqual({
      ok: false,
      reason: 'non-numeric-value',
    });
  });

  it('rejects Infinity value', () => {
    expect(parseEvent({ ...valid, value: Infinity })).toEqual({
      ok: false,
      reason: 'non-numeric-value',
    });
  });

  it('accepts value=0 and negative values', () => {
    expect(parseEvent({ ...valid, value: 0 }).ok).toBe(true);
    expect(parseEvent({ ...valid, value: -5 }).ok).toBe(true);
  });
});

describe('checkout-api error_rate rule over a full stream', () => {
  const rule = makeRule({
    id: 'checkout-err',
    name: 'High error rate on checkout-api',
    source: 'checkout-api',
    metric: 'error_rate',
    operator: '>',
    threshold: 5,
    cooldownSeconds: 60,
  });

  it('fires only on matching above-threshold events and respects cooldown', () => {
    let cooldown = {};
    const fire = (event: MetricEvent, nowMs: number) => {
      const r = evaluateEvent(event, [rule], cooldown, nowMs);
      cooldown = r.cooldown;
      return r.alerts.length;
    };

    // below threshold
    expect(
      fire(makeEvent({ id: 'e1', metric: 'error_rate', source: 'checkout-api', value: 2.1 }), 0),
    ).toBe(0);

    // above threshold, first hit
    expect(
      fire(makeEvent({ id: 'e2', metric: 'error_rate', source: 'checkout-api', value: 7.5 }), 1000),
    ).toBe(1);

    // different metric and source
    expect(
      fire(makeEvent({ id: 'e3', metric: 'queue_depth', source: 'payment-worker', value: 800 }), 2000),
    ).toBe(0);

    // same source, different metric
    expect(
      fire(makeEvent({ id: 'e4', metric: 'latency_ms', source: 'checkout-api', value: 1200 }), 3000),
    ).toBe(0);

    // matches, but still inside the cooldown window
    expect(
      fire(makeEvent({ id: 'e5', metric: 'error_rate', source: 'checkout-api', value: 8.2 }), 4000),
    ).toBe(0);

    // cooldown has elapsed (last fire at 1000ms, +60s = 61000ms)
    expect(
      fire(makeEvent({ id: 'e6', metric: 'error_rate', source: 'checkout-api', value: 8.2 }), 61_000),
    ).toBe(1);
  });
});

describe('rolling window conditions', () => {
  it('computeWindowAggregate count/sum/avg/max', () => {
    const entries = [
      { timestamp: 0, value: 2, source: 'a', metric: 'm' },
      { timestamp: 1, value: 4, source: 'a', metric: 'm' },
      { timestamp: 2, value: 6, source: 'a', metric: 'm' },
    ];
    expect(computeWindowAggregate(entries, 'count')).toBe(3);
    expect(computeWindowAggregate(entries, 'sum')).toBe(12);
    expect(computeWindowAggregate(entries, 'avg')).toBe(4);
    expect(computeWindowAggregate(entries, 'max')).toBe(6);
  });

  it('fires when count exceeds threshold within window', () => {
    const rule = makeRule({
      metric: 'error_count',
      operator: '>',
      threshold: 2,
      windowSeconds: 300,
      windowOperator: 'count',
      cooldownSeconds: 0,
    });
    let history = {};
    let cooldown = {};

    const fire = (value: number, nowMs: number) => {
      const event = makeEvent({
        metric: 'error_count',
        value,
        id: `e-${nowMs}`,
      });
      history = appendEventToHistory(history, event, nowMs);
      const r = evaluateEvent(event, [rule], cooldown, nowMs, history);
      cooldown = r.cooldown;
      return r.alerts.length;
    };

    expect(fire(1, 1000)).toBe(0);
    expect(fire(1, 2000)).toBe(0);
    expect(fire(1, 3000)).toBe(1);
  });

  it('does not count events outside the window', () => {
    const rule = makeRule({
      metric: 'error_count',
      operator: '>',
      threshold: 1,
      windowSeconds: 60,
      windowOperator: 'count',
      cooldownSeconds: 0,
    });
    let history = {};
    const oldEvent = makeEvent({ metric: 'error_count', value: 1, id: 'old' });
    history = appendEventToHistory(history, oldEvent, 0);

    const newEvent = makeEvent({ metric: 'error_count', value: 1, id: 'new' });
    history = appendEventToHistory(history, newEvent, 120_000);

    const entries = getWindowEntries(history, rule, 120_000);
    expect(entries).toHaveLength(1);

    const { alerts } = evaluateEvent(newEvent, [rule], {}, 120_000, history);
    expect(alerts).toHaveLength(0);
  });

  it('respects source filter in window aggregation', () => {
    const rule = makeRule({
      source: 'checkout-api',
      metric: 'error_count',
      operator: '>=',
      threshold: 2,
      windowSeconds: 300,
      windowOperator: 'count',
      cooldownSeconds: 0,
    });
    let history = {};
    const add = (source: string, nowMs: number) => {
      const event = makeEvent({
        source,
        metric: 'error_count',
        value: 1,
        id: `${source}-${nowMs}`,
      });
      history = appendEventToHistory(history, event, nowMs);
      return evaluateEvent(event, [rule], {}, nowMs, history).alerts.length;
    };

    expect(add('checkout-api', 1000)).toBe(0);
    expect(add('payment-worker', 2000)).toBe(0);
    expect(add('checkout-api', 3000)).toBe(1);
  });

  it('propagates severity to triggered alert', () => {
    const rule = makeRule({ severity: 'critical' });
    const { alerts } = evaluateEvent(makeEvent({ value: 7.5 }), [rule], {}, 1000);
    expect(alerts[0].severity).toBe('critical');
  });
});
