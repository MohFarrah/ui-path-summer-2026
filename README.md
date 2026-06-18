# Real-Time Alert System

This is a small web app that watches a live stream of metric events and raises
an alert whenever one of your rules is met. You point it at a Server-Sent
Events endpoint, define a few rules (for example "tell me when `error_rate` on
`checkout-api` goes above 5"), and it flags matching events as they come in.
Each rule has its own cooldown so a noisy metric doesn't bury you in duplicate
alerts.

The whole thing runs in the browser. There's no backend to set up beyond the
tiny mock event server included for local testing.

## Stack

- React 18 + Vite + TypeScript
- Native `EventSource` for the SSE connection
- React state and a couple of custom hooks for app state (no Redux/Zustand)
- Vitest for the unit tests
- Plain CSS for styling

I kept the dependency list short on purpose. The interesting part of this
project is the matching logic, and that's just plain TypeScript with no
framework involved.

## Optional extensions implemented

Beyond the core requirements, the following optional features are included:

- **Edit / delete rules** — Edit any rule in the form; delete from the rule list.
- **Rule export** — Export all rules as JSON (clipboard or download).
- **Alert acknowledgment** — Acknowledge individual alerts or all at once; state persists in `localStorage`.
- **Alert severity** — Optional `low` | `medium` | `high` | `critical` on rules; shown as badges on alerts.
- **Notification channels** — Pluggable channel interface with in-app, browser notifications, and mock email/SMS/Slack/webhook channels (logged to console and the Notifications log panel).
- **Rolling-window conditions** — Rules can use `windowSeconds` + `windowOperator` (`count`, `sum`, `avg`, `max`) for conditions like "error_count count > 10 in 300s".
- **Metric chart** — SVG sparkline of recent values for a selected metric from the event feed.

## Getting started

You'll need Node 18 or newer (the code uses `crypto.randomUUID`).

### Install dependencies

```bash
npm install
```

### Run the app

```bash
npm run dev
```

Vite will print a local URL, usually `http://localhost:5173`.

### Run the SSE mock server

The app needs something to listen to. Run the mock server in a **second
terminal** (keep the dev server running):

```bash
npm run mock
```

That serves events at `http://localhost:4000/events`, which is already the
default URL in the app, so you can just hit **Connect**.

### Run tests

Automated tests cover the rule engine only (`src/ruleEngine.test.ts`):

```bash
npm test
```

Watch mode: `npm run test:watch`

## Deploy to Vercel (live demo)

The frontend deploys to Vercel as a static Vite app. A serverless SSE endpoint
at `/api/events` is included for reviewers who click **Connect** on the deployed
URL. If that endpoint hits a platform time limit, use **Demo stream** — it runs
the same event loop entirely in the browser with no server required.

### Steps

1. Push this repo to GitHub.
2. In [Vercel](https://vercel.com), **Add New Project** → import the repository.
3. Framework preset should detect **Vite** automatically. Confirm:
   - **Build command:** `npm run build`
   - **Output directory:** `dist`
4. (Optional) Environment variable:
   - `VITE_DEFAULT_SSE_URL` = `/api/events`
   - If unset, production builds auto-default to `{your-origin}/api/events`.
5. Deploy. Share the live URL in your submission.

### Local vs deployed defaults

| Environment | Default stream URL | Mock server |
|-------------|-------------------|-------------|
| Local dev   | `http://localhost:4000/events` | Run `npm run mock` |
| Vercel      | `https://your-app.vercel.app/api/events` | Built-in `/api/events` + **Demo stream** button |

See `.env.example` for optional overrides.

### Example rule for verification

Add this rule in the UI (or paste into the JSON import box) to verify end-to-end
behavior against the mock server:

```json
{
  "name": "Checkout high error rate",
  "source": "checkout-api",
  "metric": "error_rate",
  "operator": ">",
  "threshold": 5,
  "cooldownSeconds": 60,
  "enabled": true
}
```

With the mock server connected, expect an alert on `error_rate` values `7.5` and
`8.2` (after cooldown), and no alert on `2.1`. See [Trying it end to end](#trying-it-end-to-end)
for the full sequence.

## How it works

I split the app into four pieces so each one stays easy to reason about on its
own. The flow is one-directional: an event comes in, gets validated, gets
checked against the rules, and maybe turns into an alert.

```
EventSource  ->  parse + validate  ->  check against rules  ->  alert (or not)
```

**The connection layer** (`src/useSSE.ts`) is a hook that owns the
`EventSource`. It opens and closes the stream, tracks the connection status
(`idle` / `connecting` / `connected` / `disconnected` / `error`), and hands the
raw message text off to a callback. It doesn't know anything about rules or
alerts.

**The rule engine** (`src/ruleEngine.ts`) is the heart of the app and the part
worth reading first. It's a plain module with no React and no I/O, which is why
the tests can cover it completely without a browser. It has four small
functions:

- `parseEvent` turns a raw payload into a validated event, or tells you why it
  was rejected.
- `compare` runs one of the five operators (`>`, `>=`, `<`, `<=`, `=`) against
  a threshold.
- `ruleMatches` decides whether a rule even applies to an event (right metric,
  right source, enabled).
- `evaluateEvent` ties it together: for one event it returns the alerts that
  fired plus an updated cooldown map.

**The orchestration hook** (`src/useAlertSystem.ts`) is the glue. It holds the
rules, the list of triggered alerts, and a capped log of recent events. When
the SSE hook hands it a raw message it parses it, runs it through the engine,
stores any new alerts, and keeps the cooldown state up to date. Rules are saved
to `localStorage` so they survive a refresh.

**The UI** (`src/App.tsx` and `src/components/`) is presentational panels: connection, notification channels, rule form/list (with edit/delete/export), alert list (with ack + severity), metric chart, event feed, and notifications log.

**Notification channels** (`src/notifications/`) implement a common `NotificationChannel` interface. When an alert fires, all enabled channels are dispatched. Mock channels log to console and the UI notifications panel.

### The rule model

`source` is optional — if omitted, the rule applies to that metric from every
source. The `=` operator is exact numeric equality. See [Example rule for verification](#example-rule-for-verification) above for a copy-paste rule.

### Cooldown

Cooldown is what stops a rule from firing over and over while a metric stays
bad. I track it as a map from rule id to the timestamp of that rule's last
alert.

When a rule fires, I record the time. After that it can't fire again until at
least `cooldownSeconds` have passed since that last alert. The check uses `>=`,
so a rule with a 60-second cooldown is allowed to fire again on an event that
arrives at exactly the 60-second mark. Every time it fires the timestamp is
overwritten, so the window slides forward from the most recent alert rather
than from when the rule was created.

One detail worth calling out: an event that matches but gets held back by the
cooldown does *not* reset the clock. Suppressing an alert is a no-op for the
cooldown state, so a steady stream of bad values won't keep pushing the window
out forever.

### Validation and error handling

Bad input shouldn't take down the stream, so everything funnels through
`parseEvent`, which logs and skips rather than throwing. It rejects three
things:

- payloads that aren't valid JSON,
- events missing any of `id`, `source`, `metric`, `value`, or `timestamp`,
- a `value` that isn't a finite number.

A `value` of `0` or a negative number is perfectly valid, so the check is a
real finite-number test, not a truthiness check. Rejected events still show up
in the event feed marked as skipped, so you can see that something arrived and
why it was dropped. Connection problems are handled separately and surface as
the connection status in the panel.

## Trying it end to end

Start the mock server, connect, and add the [example rule](#example-rule-for-verification). The mock server
loops through the same handful of events, so here's what you should see:

- `error_rate` of `2.1` from `checkout-api`: nothing, it's under the threshold.
- `error_rate` of `7.5` from `checkout-api`: an alert shows up at the top of the
  list, and the cooldown starts.
- `queue_depth` from `payment-worker`: ignored, wrong metric and wrong source.
- `latency_ms` from `checkout-api`: ignored, the source matches but the metric
  doesn't.
- `error_rate` of `8.2` while still inside the 60s window: no alert, the rule is
  cooling down.
- `error_rate` of `8.2` once 60s have passed: it fires again.

## Tests

The unit tests live in `src/ruleEngine.test.ts` and cover the engine in
isolation: every operator, source matching (with and without a source set),
disabled rules, mismatched metrics and sources, the full cooldown sequence
including the boundary at exactly `cooldownSeconds`, all validation cases, and
**rolling-window conditions** (`count`/`sum`/`avg`/`max`, window expiry, source
filtering). There's also one test that runs the demo rule through the mock
server's event sequence and checks the outcomes above. **35 tests** total.

The SSE connection and the UI aren't unit tested. They're thin wrappers over
`EventSource` and React, and the logic that actually decides things lives in the
engine, which is fully covered. Use the manual test plan below for live behavior.

## Manual test plan (SSE / UI)

Run `npm run dev` and `npm run mock` in separate terminals. Work through this
checklist:

### Connection states

- [ ] **Idle** — On first load, status badge shows "Idle"; Connect is enabled.
- [ ] **Connecting** — Click Connect; badge briefly shows "Connecting…".
- [ ] **Connected** — Badge shows "Connected"; live feed starts receiving events (~1/s).
- [ ] **Disconnected** — Click Disconnect; badge shows "Disconnected"; no new events; error text cleared.
- [ ] **Error (server stopped)** — While connected, stop the mock server (`Ctrl+C`); status moves to "Error" or "Disconnected" with an error message (e.g. "Connection lost, retrying" or "Connection closed").

### Event feed

- [ ] Valid events appear with source, metric, value, and timestamp.
- [ ] Feed is capped (stops growing beyond ~40 entries; oldest drop off).
- [ ] Event count badge updates as events arrive.

### Rules — create, enable, disable

- [ ] Add the [example rule](#example-rule-for-verification) via the form; it appears in the rule list.
- [ ] Import the same rule via JSON paste; a second rule is added.
- [ ] Toggle a rule off — matching events no longer trigger alerts.
- [ ] Toggle back on — alerts resume on threshold breaches.
- [ ] Refresh the page — rules persist (localStorage); alerts and feed reset.

### Alert triggering

- [ ] With the example rule enabled, `error_rate` 7.5 from `checkout-api` produces an alert.
- [ ] `error_rate` 2.1 does not alert (below threshold).
- [ ] `queue_depth` from `payment-worker` does not alert (wrong metric/source).
- [ ] `latency_ms` from `checkout-api` does not alert (wrong metric).
- [ ] Alert list shows rule name, condition, value, and timestamp.
- [ ] **Clear alerts** empties the list without affecting rules or the stream.

### Cooldown in UI

- [ ] After the first alert on `error_rate` 7.5, the next `error_rate` 8.2 within 60s does **not** alert.
- [ ] Wait ≥60s (or temporarily set `cooldownSeconds` to 5 for a faster check); the next qualifying event alerts again.
- [ ] Events still appear in the live feed during cooldown even when no alert fires.

### Invalid events in feed

- [ ] Temporarily add a bad payload to `mock-sse-server.js` (e.g. `{ "not": "an event" }`) and restart the mock server.
- [ ] Skipped events show a "skipped" tag with reason (`missing-field`, `malformed-json`, or `non-numeric-value`).
- [ ] Stream keeps running; valid events continue to arrive after invalid ones.

### Reconnect behavior

- [ ] Stop the mock server while connected — error/disconnected state surfaces.
- [ ] Restart the mock server — native `EventSource` reconnects; status returns to "Connected" and events resume (may require clicking Connect again if the connection fully closed).
- [ ] Manual Disconnect then Connect re-establishes the stream cleanly.

### Demo stream (Vercel / offline)

- [ ] Click **Demo stream** without running `npm run mock` — status shows Connected · demo.
- [ ] Events arrive at ~1/s with the same checkout-api / payment-worker sequence.
- [ ] Example rule still triggers on `error_rate` 7.5 and respects cooldown.
- [ ] **Disconnect** stops events; **Demo stream** can be started again.

### Edit, delete, and export rules

- [ ] Click **Edit** on a rule — form pre-fills; save updates the list in place.
- [ ] **Cancel** exits edit mode without changing the rule.
- [ ] **Delete** removes a rule; it no longer triggers alerts.
- [ ] **Export rules** copies JSON or downloads `alert-rules.json`.
- [ ] Re-import exported JSON adds rules back via the import box.

### Alert severity and acknowledgment

- [ ] Create a rule with severity **high** or **critical** — badge appears on rule and triggered alert.
- [ ] **Ack** on one alert marks it acknowledged; persists after page refresh (while alert still listed).
- [ ] **Ack all** marks every visible alert acknowledged.

### Notification channels

- [ ] Enable **Email (mock)**, **SMS (mock)**, **Slack (mock)**, or **Webhook (mock)** — entries appear in Notifications log when an alert fires.
- [ ] Request browser notification permission and enable **Browser** — desktop notification on alert (if permitted).
- [ ] Disable a channel — no further output on that channel for new alerts.

### Rolling window rules

- [ ] Create a rule with rolling window enabled: metric `error_count`, operator `>`, threshold `2`, window `300`s, operator `count`.
- [ ] After 3 matching events within the window, an alert fires (instant threshold check may also apply on aggregate).
- [ ] Events outside the window drop out of the aggregate (see `ruleEngine.test.ts`).

### Metric chart

- [ ] With events flowing, chart shows a sparkline for the selected metric.
- [ ] Metric dropdown switches between metrics present in the feed.

For architecture details, see [DESIGN.md](./DESIGN.md).

### Rolling window rules (reference)

Rules can optionally include `windowSeconds` and `windowOperator` (`count`, `sum`, `avg`, `max`). The engine maintains an event history buffer keyed by `source|metric`. On each event, matching window rules aggregate values within the window and compare the aggregate to the threshold. Example: `error_count` with `count > 10` and `windowSeconds: 300` fires when more than 10 matching events arrive within 5 minutes.

### Acknowledgment

Alert acknowledgment state is stored in `localStorage` keyed by alert id, so acks survive refresh while alerts are still visible.

### Notification channels

Enable channels in the Notification channels panel. Browser notifications require permission. Mock channels (email, SMS, Slack, webhook) write to the Notifications log panel.

## Things I'd do with more time

- Reconnection is whatever the browser's `EventSource` does on its own. It
  reconnects after transient drops, but I didn't write a custom backoff or a
  manual retry schedule.
- The `=` operator is exact float equality with no tolerance, so it's best used
  on integer-ish metrics. Comparing fractional values that round oddly may not
  match the way you'd expect.
- Rules persist in `localStorage`, but alerts and the event log don't survive a
  reload, and nothing is shared between browsers since there's no server.

## Project layout

```
.
├── README.md
├── DESIGN.md                   # architecture and data-flow notes
├── AI_NOTES.md                 # AI assistance disclosure
├── vercel.json                 # Vercel SPA + API routing
├── api/events.js               # serverless SSE endpoint for deployed demo
├── .env.example                # optional VITE_DEFAULT_SSE_URL
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
├── mock-sse-server.js          # local SSE server at http://localhost:4000/events
└── src/
    ├── main.tsx
    ├── App.tsx                 # lays out the panels
    ├── styles.css
    ├── types.ts                # MetricEvent, AlertRule, TriggeredAlert, ...
    ├── ruleEngine.ts           # parse, compare, match, evaluate (pure, tested)
    ├── ruleEngine.test.ts
    ├── useSSE.ts               # EventSource + demo stream lifecycle
    ├── demoEvents.ts           # shared demo event sequence
    ├── useAlertSystem.ts       # rules, alerts, cooldown, history, channels
    ├── notifications/          # NotificationChannel interface + implementations
    │   ├── types.ts
    │   ├── InAppChannel.ts
    │   ├── BrowserNotificationChannel.ts
    │   ├── mockChannels.ts
    │   └── index.ts
    └── components/
        ├── ConnectionPanel.tsx
        ├── ChannelPanel.tsx
        ├── RuleForm.tsx
        ├── RuleList.tsx
        ├── AlertList.tsx
        ├── MetricChart.tsx
        ├── NotificationLog.tsx
        └── EventLog.tsx
```
