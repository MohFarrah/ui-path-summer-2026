# AI Assistance Notes

This take-home was built with AI assistance (primarily **Cursor** with Composer/Claude, and occasional **ChatGPT** for brainstorming). Below is an honest record of what AI helped with, what was kept, and what was corrected.

## AI tools used

| Tool | Usage |
|------|-------|
| **Cursor (Agent mode)** | Scaffolding the Vite + React + TypeScript project, implementing hooks and components, writing `ruleEngine.ts` and tests, drafting README content. |
| **ChatGPT** | Early brainstorming on SSE vs WebSockets, cooldown semantics, and how to structure the rule engine as a pure module. |

## Optional extensions added (this session)

All PDF optional extensions were implemented:

1. **Edit/delete rules** — `updateRule(id, changes)` and `deleteRule(id)` in `useAlertSystem`; edit mode in `RuleForm`, actions in `RuleList`.
2. **Alert acknowledgment** — `acknowledged` on `TriggeredAlert`; per-alert and ack-all UI; persisted in `localStorage` (`alert-system.acknowledged.v1`).
3. **Alert severity** — Optional `severity` on `AlertRule`, propagated to alerts; styled badges in `AlertList`.
4. **Browser notifications** — `BrowserNotificationChannel` using Notification API; permission request and toggle in `ChannelPanel`.
5. **Notification channel abstraction** — `NotificationChannel` interface in `src/notifications/` with InApp, Browser, MockEmail, MockSms, MockSlack, MockWebhook; enable/disable in UI; mock output in `NotificationLog`.
6. **Metric chart** — `MetricChart.tsx` SVG sparkline with metric dropdown from event feed.
7. **Rule export** — Export button copies JSON to clipboard or downloads `alert-rules.json`.
8. **Rolling-window conditions** — `windowSeconds` + `windowOperator` on rules; event history buffer in `useAlertSystem`; pure evaluation in `ruleEngine.ts`; 5 new tests in `ruleEngine.test.ts`.
9. **Vercel deployment** — `vercel.json`, `api/events.js` serverless SSE, in-browser **Demo stream** fallback, `getDefaultSseUrl()` for production defaults.
10. **Mock SMS channel** — Added to complete the PDF's email/SMS/Slack/webhook optional list.

## What I asked AI to help with

- Project structure: split connection (`useSSE`), orchestration (`useAlertSystem`), pure engine (`ruleEngine`), and dumb UI components.
- Implementing `parseEvent` with explicit validation reasons instead of throwing.
- Cooldown design: per-rule sliding window keyed by stable rule id.
- Vitest coverage for operators, source matching, disabled rules, cooldown boundaries, and mock-server event sequence.
- Mock SSE server script emitting the required demo events on a loop.
- README and design documentation.

## Suggestions accepted

- **Pure `ruleEngine` module** — No React imports, no I/O. Makes the logic testable without a browser. Kept as-is.
- **Result type for parsing** — `{ ok: true, event } | { ok: false, reason }` instead of try/catch + throw in the hot path. Matches how `handleRaw` needs to log skipped events.
- **`rulesRef` pattern** — Mirror rules in a ref so the SSE callback always reads current rules without re-subscribing `EventSource` on every rule change.
- **Cooldown in a ref, not React state** — Cooldown updates on every event would cause unnecessary re-renders; ref + assign-back from `evaluateEvent` is cleaner.
- **Immutable cooldown return** — `evaluateEvent` spreads the incoming map (`{ ...cooldown }`) rather than mutating it. Safer for testing and future callers.
- **localStorage for rules only** — Simple persistence without a backend; alerts and event log are ephemeral.
- **No Redux/Zustand** — React state + two hooks is enough for this scope; AI's initial suggestion of a global store was dropped.
- **Skipped events visible in UI** — Invalid payloads show in the live feed with reason tags, not silently dropped.
- **Five operators including `=`** — Implemented with strict numeric equality as specified.

## Suggestions rejected or changed

| AI suggestion | Why changed |
|---------------|-------------|
| Truthiness check on `value` (`if (!obj.value)`) | Rejected — would reject valid `0`. Replaced with `'value' in obj` plus `Number.isFinite()`. |
| Mutating cooldown map in place inside `evaluateEvent` | Rejected — now returns a copied map; caller assigns to ref. |
| Resetting cooldown on suppressed (matched-but-cooling) events | Rejected — would extend the window forever on noisy metrics. Suppressed matches are no-ops. |
| Redux or Zustand for app state | Rejected — overkill for rules + alerts + connection status. |
| Custom SSE reconnect with exponential backoff | Rejected for scope — native `EventSource` auto-reconnect is sufficient; documented as a limitation. |
| Putting parse/evaluate logic inside `useSSE` | Rejected — connection hook stays unaware of rules. |
| Throwing on invalid JSON in the stream handler | Rejected — would risk breaking the handler; parse failures are logged and skipped instead. |
| Storing cooldown in `localStorage` | Rejected — cooldown is runtime-only; persisting it across refresh would be surprising. |
| Using `==` or epsilon tolerance for `=` operator | Rejected — spec calls for numeric comparison; strict `===` with documented float caveat. |

## Bugs and incorrect assumptions found in AI output

1. **Initial `parseEvent` used `if (!obj.value)`** — Caught during review; events with `value: 0` would be rejected. Fixed before tests were written; test case `"handles value=0 and negatives"` guards this.

2. **AI generated cooldown that updated timestamp on every match, even when suppressed** — Would mean a continuous stream of bad values never allows re-fire. Corrected to only write `nextCooldown[rule.id]` when an alert actually fires.

3. **Suggested `enabled: true` default in JSON import without validation** — `RuleForm` validates required fields; imported JSON with missing `enabled` could behave unexpectedly. Form defaults `enabled: true` on manual create; import path relies on user-supplied JSON shape.

4. **First draft of `useSSE` set status to `disconnected` on every `onerror`** — Did not distinguish intentional disconnect from transient retry (`readyState === CONNECTING`). Updated to show `error` + "Connection lost, retrying" during native reconnect, and `disconnected` only when `readyState === CLOSED`.

5. **AI assumed alerts should dedupe by event id** — Not in requirements; dedup is per-rule cooldown only. Removed duplicate-by-event logic from an early draft.

6. **Mock server initially omitted CORS header** — Browser `EventSource` from Vite dev server (port 5173) to mock (port 4000) needs `Access-Control-Allow-Origin`. Added to `mock-sse-server.js`.

## What I verified manually

- End-to-end flow with mock server and the demo checkout-api `error_rate > 5` rule.
- Connection status transitions when stopping/restarting the mock server.
- Invalid JSON injected via a temporary mock event (visible as "skipped" in feed).
- Rule enable/disable toggle stops/resumes alerting without reconnecting.
- **Edit / delete / export rules** — form edit mode, delete from list, JSON export/import round-trip.
- **Alert acknowledgment** — per-alert and ack-all; refresh preserves ack state in localStorage.
- **Severity badges** — visible on rules and triggered alerts.
- **Notification channels** — mock email, SMS, Slack, webhook entries in Notifications log; browser notifications when permitted.
- **Rolling window rule** — count-based window fires after enough events in the window.
- **Metric chart** — sparkline updates as events arrive; metric selector switches series.
- **Demo stream** — works without `npm run mock` (same event sequence as mock server).
- **Vercel-oriented flow** — default URL resolves to `/api/events` on non-localhost; Demo stream as fallback if serverless SSE times out.

Automated tests cover the rule engine thoroughly (35 tests including rolling window); SSE and UI behavior are verified with the manual checklist in README.md.
