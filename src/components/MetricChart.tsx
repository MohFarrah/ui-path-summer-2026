import { useMemo } from 'react';
import type { LoggedEvent } from '../useAlertSystem';

interface MetricChartProps {
  events: LoggedEvent[];
  selectedMetric: string;
  onMetricChange: (metric: string) => void;
}

const CHART_WIDTH = 320;
const CHART_HEIGHT = 80;
const PADDING = 4;

// Simple SVG sparkline of recent metric values from the event feed.
export function MetricChart({ events, selectedMetric, onMetricChange }: MetricChartProps) {
  const metrics = useMemo(() => {
    const set = new Set<string>();
    for (const e of events) {
      if (e.valid && e.event) set.add(e.event.metric);
    }
    return [...set].sort();
  }, [events]);

  const points = useMemo(() => {
    const valid = events
      .filter((e) => e.valid && e.event && e.event.metric === selectedMetric)
      .slice(0, 30)
      .reverse();
    return valid.map((e) => e.event!.value);
  }, [events, selectedMetric]);

  const path = useMemo(() => {
    if (points.length < 2) return '';
    const min = Math.min(...points);
    const max = Math.max(...points);
    const range = max - min || 1;
    const innerW = CHART_WIDTH - PADDING * 2;
    const innerH = CHART_HEIGHT - PADDING * 2;

    return points
      .map((v, i) => {
        const x = PADDING + (i / (points.length - 1)) * innerW;
        const y = PADDING + innerH - ((v - min) / range) * innerH;
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [points]);

  const latest = points.length > 0 ? points[points.length - 1] : null;

  return (
    <section className="panel">
      <div className="panel-header">
        <span className="panel-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 3v18h18" />
            <path d="m7 14 4-4 4 4 5-6" />
          </svg>
        </span>
        <h2 className="panel-title">Metric chart</h2>
      </div>

      {metrics.length === 0 ? (
        <div className="empty chart-empty">
          <span className="empty-sub">Connect and receive events to see a sparkline.</span>
        </div>
      ) : (
        <>
          <div className="field">
            <label htmlFor="chart-metric">Metric</label>
            <select
              id="chart-metric"
              value={selectedMetric}
              onChange={(e) => onMetricChange(e.target.value)}
            >
              {metrics.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="chart-wrap">
            <svg
              viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
              className="metric-chart"
              role="img"
              aria-label={`Sparkline for ${selectedMetric}`}
            >
              <rect
                x="0"
                y="0"
                width={CHART_WIDTH}
                height={CHART_HEIGHT}
                fill="var(--surface-2)"
                rx="6"
              />
              {path && (
                <path
                  d={path}
                  fill="none"
                  stroke="var(--signal)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {points.length === 1 && (
                <circle
                  cx={CHART_WIDTH / 2}
                  cy={CHART_HEIGHT / 2}
                  r="4"
                  fill="var(--signal)"
                />
              )}
            </svg>
            {latest !== null && (
              <span className="chart-latest">
                Latest: <strong>{latest}</strong>
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
}
