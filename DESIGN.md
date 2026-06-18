# Design — Real-Time Alert System

Short overview of how the app is structured and how data moves from the SSE stream to a triggered alert.

## Main components

| Layer | File(s) | Responsibility |
|-------|---------|----------------|
| **Connection** | `src/useSSE.ts` | Owns the native `EventSource` lifecycle, connection status, and raw message callback. No rule or alert logic. |
| **Rule engine** | `src/ruleEngine.ts` | Pure TypeScript: parse/validate events, match rules, compare thresholds, apply cooldown. Fully unit-tested. |
| **Orchestration** | `src/useAlertSystem.ts` | Holds rules, alerts, event log, cooldown, event history buffer, notification channels, and channel settings; wires SSE through the engine; persists rules, ack state, and channel prefs to `localStorage`. |
| **Notifications** | `src/notifications/*` | `NotificationChannel` interface; in-app, browser, mock email/Slack/webhook implementations. |
| **UI** | `src/App.tsx`, `src/components/*` | Presentational panels: stream, channels, rules (CRUD + import/export), alerts (ack + severity), metric chart, event feed, notifications log. |
| **Mock server** | `mock-sse-server.js` | Local HTTP SSE endpoint at `http://localhost:4000/events` for development. |
| **Deployed SSE** | `api/events.js` | Vercel serverless SSE at `/api/events` (same event loop). |
| **Demo stream** | `src/demoEvents.ts`, `useSSE.connectDemo` | In-browser event loop when SSE is unavailable or times out. |

## Data flow: SSE event → alert

```
EventSource.onmessage
  → useAlertSystem.handleRaw(raw string)
    → parseEvent(raw)           // validate or reject
    → evaluateEvent(event, rules, cooldown, now, history)
    → dispatch to enabled notification channels
    → update cooldown ref + alerts state + event log
  → React re-renders AlertList / EventLog / NotificationLog
```

1. **Connect** — User clicks Connect; `useSSE` opens `EventSource` against the URL (default `http://localhost:4000/events`).
2. **Receive** — Each SSE `data:` payload is passed to `handleRaw` as a string.
3. **Parse** — `parseEvent` returns either a validated `MetricEvent` or a failure reason (`malformed-json`, `missing-field`, `non-numeric-value`). Invalid payloads are logged to the event feed and skipped; the stream keeps running.
4. **Evaluate** — Valid events run through `evaluateEvent` against all enabled rules. Matching rules that pass the threshold and are not in cooldown produce `TriggeredAlert` entries.
5. **Display** — New alerts prepend to the alert list (capped at 200). Valid and invalid events appear in the live feed (capped at 40).

## Rule evaluation design

The engine is a side-effect-free module with four exported functions:

- **`parseEvent`** — Accepts a JSON string or object. Requires non-empty strings for `id`, `source`, `metric`, `timestamp`, and a finite numeric `value` (including `0` and negatives).
- **`compare`** — Applies one of five operators (`>`, `>=`, `<`, `<=`, `=`) with strict numeric equality for `=`.
- **`ruleMatches`** — A rule applies when it is enabled, the metric name matches, and either no source is set (undefined or empty string) or the source matches exactly.
- **`evaluateEvent`** — Iterates all rules for one event. For instant rules, compares `event.value` to threshold. For rolling-window rules, aggregates matching history entries within `windowSeconds` using `windowOperator` (`count`, `sum`, `avg`, `max`) and compares the aggregate. Checks cooldown; if allowed, records the alert and updates the cooldown timestamp.

### Rolling window

Event history is a map keyed by `source|metric`, held in a ref and pruned to 30 minutes. Each valid event is appended before evaluation. Window rules filter history by metric, optional source, and time window.

### Notification channels

```typescript
interface NotificationChannel {
  name: string;
  id: string;
  notify(alert: TriggeredAlert): void | Promise<void>;
}
```

Channels are created once via `createNotificationChannels`. On alert fire, `dispatchToChannels` calls each enabled channel. Mock channels append to the notifications log via callback.

### Acknowledgment

Acknowledged alert ids are stored in `localStorage`. New alerts check the set on creation; acknowledge actions update both state and storage.

## Cooldown / dedup design

Cooldown state is a map: `ruleId → lastFiredEpochMs`, held in a ref (`cooldownRef`) so it survives renders without triggering re-renders on every event.

- A rule fires only when `lastFired` is undefined **or** `now - lastFired >= cooldownSeconds * 1000` (boundary-inclusive with `>=`).
- On fire, the timestamp is overwritten (sliding window from the most recent alert).
- A matching event **suppressed** by cooldown does **not** update the map — suppressed events are a no-op for cooldown state.
- `evaluateEvent` returns a **shallow copy** of the cooldown map; callers assign it back rather than mutating in place.

This prevents duplicate alerts while a metric stays above threshold, without pushing the window forward on every suppressed event.

## Error handling

| Area | Behavior |
|------|----------|
| **Invalid events** | `parseEvent` returns a typed failure; `handleRaw` logs a console warning, adds a skipped entry to the event feed with the reason, and continues. |
| **SSE connection** | `useSSE` tracks `idle` / `connecting` / `connected` / `disconnected` / `error`. Intentional disconnect clears errors; transport errors show a message. Native `EventSource` auto-reconnects on transient failures (status `error`, message "Connection lost, retrying"). |
| **Rule persistence** | Rules save to `localStorage` on change; load failures or quota errors are ignored (best-effort). |
| **Constructor failure** | If `new EventSource(url)` throws synchronously, status becomes `error` with the error message. |

Connection errors and parse errors are handled independently — a bad payload never tears down the stream.

## Known limitations

- **Reconnection** — Relies on browser-native `EventSource` behavior; no custom backoff or manual retry button.
- **Persistence** — Rules, acknowledgment ids, and channel settings survive refresh; alerts and event log do not.
- **Rolling window** — History is in-memory only; refresh clears window state.
- **Float equality** — The `=` operator uses strict `===`; fractional metrics may not behave as expected without tolerance.
- **No server** — Single-browser, client-only; no shared state across users or devices.
- **Test coverage** — Rule engine is fully unit-tested including rolling window; SSE hook and UI rely on manual verification.

## Optional extensions (implemented)

| Feature | Location |
|---------|----------|
| Edit/delete rules | `useAlertSystem.updateRule/deleteRule`, `RuleList`, `RuleForm` |
| Rule export | `RuleForm` export button, `useAlertSystem.exportRules` |
| Alert acknowledgment | `TriggeredAlert.acknowledged`, `localStorage`, `AlertList` |
| Severity | `AlertRule.severity`, badges in `AlertList` / `RuleList` |
| Notification channels | `src/notifications/`, `ChannelPanel`, `NotificationLog` |
| Browser notifications | `BrowserNotificationChannel`, permission request in `ChannelPanel` |
| Mock SMS | `createMockSmsChannel` in `mockChannels.ts` |
| Rolling window | `ruleEngine.ts` history buffer + window aggregates, `RuleForm` advanced section |
| Metric chart | `MetricChart.tsx` SVG sparkline |
| Vercel deployment | `vercel.json`, `api/events.js`, auto default URL via `getDefaultSseUrl()` |
