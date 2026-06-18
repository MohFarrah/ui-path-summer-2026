/**
 * Vercel serverless SSE endpoint — same event loop as mock-sse-server.js.
 * Note: serverless platforms may impose connection time limits; use in-app
 * "Demo stream" for unlimited local simulation when the API times out.
 */
const baseEvents = [
  { source: 'checkout-api', metric: 'error_rate', value: 2.1 },
  { source: 'checkout-api', metric: 'error_rate', value: 7.5 },
  { source: 'payment-worker', metric: 'queue_depth', value: 800 },
  { source: 'checkout-api', metric: 'latency_ms', value: 1200 },
  { source: 'checkout-api', metric: 'error_rate', value: 8.2 },
];

module.exports = (req, res) => {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'Access-Control-Allow-Origin': '*',
  });

  let index = 0;
  const timer = setInterval(() => {
    const base = baseEvents[index % baseEvents.length];
    const event = {
      ...base,
      id: `evt-${String(index + 1).padStart(3, '0')}`,
      timestamp: new Date().toISOString(),
    };
    res.write(`id: ${event.id}\n`);
    res.write(`data: ${JSON.stringify(event)}\n\n`);
    index += 1;
  }, 1000);

  req.on('close', () => {
    clearInterval(timer);
    res.end();
  });
};
