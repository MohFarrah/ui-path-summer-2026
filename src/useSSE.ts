import { useCallback, useEffect, useRef, useState } from 'react';
import { buildDemoEvent, getDefaultSseUrl } from './demoEvents';
import type { ConnectionStatus } from './types';

export { getDefaultSseUrl };

interface UseSSEOptions {
  onEvent: (raw: string) => void;
}

interface UseSSEResult {
  status: ConnectionStatus;
  lastError: string | null;
  streamMode: 'none' | 'sse' | 'demo';
  connect: (url: string) => void;
  connectDemo: () => void;
  disconnect: () => void;
}

/**
 * Manages EventSource or in-browser demo stream lifecycle and connection status.
 */
export function useSSE({ onEvent }: UseSSEOptions): UseSSEResult {
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [lastError, setLastError] = useState<string | null>(null);
  const [streamMode, setStreamMode] = useState<'none' | 'sse' | 'demo'>('none');

  const sourceRef = useRef<EventSource | null>(null);
  const demoTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const demoIndexRef = useRef(0);
  const intentionalCloseRef = useRef(false);
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  const clearDemoTimer = useCallback(() => {
    if (demoTimerRef.current) {
      clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
  }, []);

  const closeSource = useCallback(() => {
    if (sourceRef.current) {
      sourceRef.current.close();
      sourceRef.current = null;
    }
  }, []);

  const disconnect = useCallback(() => {
    intentionalCloseRef.current = true;
    closeSource();
    clearDemoTimer();
    setStreamMode('none');
    setStatus('disconnected');
    setLastError(null);
  }, [closeSource, clearDemoTimer]);

  const connect = useCallback(
    (url: string) => {
      closeSource();
      clearDemoTimer();
      intentionalCloseRef.current = false;
      setLastError(null);
      setStatus('connecting');
      setStreamMode('sse');

      let source: EventSource;
      try {
        source = new EventSource(url);
      } catch (err) {
        setStreamMode('none');
        setStatus('error');
        setLastError(err instanceof Error ? err.message : 'Failed to open connection');
        return;
      }
      sourceRef.current = source;

      source.onopen = () => {
        setStatus('connected');
        setLastError(null);
      };

      source.onmessage = (e: MessageEvent) => {
        onEventRef.current(e.data);
      };

      source.onerror = () => {
        if (intentionalCloseRef.current) return;
        if (source.readyState === EventSource.CLOSED) {
          setStreamMode('none');
          setStatus('disconnected');
          setLastError('Connection closed');
        } else {
          setStatus('error');
          setLastError('Connection lost, retrying');
        }
      };
    },
    [closeSource, clearDemoTimer],
  );

  const connectDemo = useCallback(() => {
    closeSource();
    clearDemoTimer();
    intentionalCloseRef.current = false;
    setLastError(null);
    setStatus('connecting');
    setStreamMode('demo');

    demoIndexRef.current = 0;
    setStatus('connected');

    demoTimerRef.current = setInterval(() => {
      const event = buildDemoEvent(demoIndexRef.current);
      demoIndexRef.current += 1;
      onEventRef.current(JSON.stringify(event));
    }, 1000);
  }, [closeSource, clearDemoTimer]);

  useEffect(() => {
    return () => {
      intentionalCloseRef.current = true;
      closeSource();
      clearDemoTimer();
    };
  }, [closeSource, clearDemoTimer]);

  return { status, lastError, streamMode, connect, connectDemo, disconnect };
}
