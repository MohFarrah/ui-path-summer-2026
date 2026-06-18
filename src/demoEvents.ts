/** Demo event payloads — same sequence as mock-sse-server.js / api/events.js */
export const DEMO_BASE_EVENTS = [
  { source: 'checkout-api', metric: 'error_rate', value: 2.1 },
  { source: 'checkout-api', metric: 'error_rate', value: 7.5 },
  { source: 'payment-worker', metric: 'queue_depth', value: 800 },
  { source: 'checkout-api', metric: 'latency_ms', value: 1200 },
  { source: 'checkout-api', metric: 'error_rate', value: 8.2 },
] as const;

export function buildDemoEvent(index: number) {
  const base = DEMO_BASE_EVENTS[index % DEMO_BASE_EVENTS.length];
  return {
    ...base,
    id: `evt-${String(index + 1).padStart(3, '0')}`,
    timestamp: new Date().toISOString(),
  };
}

/** Default SSE URL: env override, then same-origin API on production, else local mock. */
export function getDefaultSseUrl(): string {
  const fromEnv = import.meta.env.VITE_DEFAULT_SSE_URL;
  if (fromEnv) return fromEnv;

  if (typeof window !== 'undefined') {
    const { hostname, origin } = window.location;
    if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return `${origin}/api/events`;
    }
  }

  return 'http://localhost:4000/events';
}
