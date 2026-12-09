'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { refreshAccessTokenSingleFlight } from '@/lib/api/client';
import { useAuthStore } from '@/stores/authStore';

export interface SSEMessage<T = unknown> {
  event: string;
  data: T;
  id?: string;
}

export interface UseSSEOptions<T = unknown> {
  url: string | null;
  enabled?: boolean;
  reconnect?: boolean;
  maxReconnectDelayMs?: number;
  terminalEvents?: string[];
  onMessage?: (message: SSEMessage<T>) => void;
  onError?: (error: Error) => void;
  onOpen?: () => void;
}

export interface UseSSEResult {
  isConnected: boolean;
  isConnecting: boolean;
  error: Error | null;
  reconnectAttempt: number;
  disconnect: () => void;
}

/**
 * Fetch-based Server-Sent Events hook.
 *
 * Uses fetch + ReadableStream instead of native EventSource so that:
 * 1. JWT access tokens travel in the Authorization header (never exposed in URL query strings).
 * 2. Expired access tokens (401) trigger single-flight token refresh and reconnect cleanly.
 * 3. Unmounting aborts the underlying stream deterministically.
 */
export function useSSE<T = unknown>({
  url,
  enabled = true,
  reconnect = true,
  maxReconnectDelayMs = 30_000,
  terminalEvents = ['job_completed', 'job_failed'],
  onMessage,
  onError,
  onOpen,
}: UseSSEOptions<T>): UseSSEResult {
  const [rawConnected, setRawConnected] = useState(false);
  const [rawConnecting, setRawConnecting] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);
  const manuallyStoppedRef = useRef(false);
  const callbacksRef = useRef({ onMessage, onError, onOpen, terminalEvents });

  useEffect(() => {
    callbacksRef.current = { onMessage, onError, onOpen, terminalEvents };
  }, [onMessage, onError, onOpen, terminalEvents]);

  const disconnect = useCallback(() => {
    manuallyStoppedRef.current = true;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setRawConnected(false);
    setRawConnecting(false);
  }, []);

  useEffect(() => {
    if (!url || !enabled) {
      return undefined;
    }

    manuallyStoppedRef.current = false;
    let attempt = 0;

    const parseSseBlock = (block: string) => {
      const lines = block.split(/\r?\n/);
      let eventName = 'message';
      let eventId: string | undefined;
      const dataLines: string[] = [];

      for (const line of lines) {
        if (!line || line.startsWith(':')) continue;
        const colonIdx = line.indexOf(':');
        const field = colonIdx === -1 ? line : line.slice(0, colonIdx);
        const rawValue = colonIdx === -1 ? '' : line.slice(colonIdx + 1);
        const value = rawValue.startsWith(' ') ? rawValue.slice(1) : rawValue;

        if (field === 'event') eventName = value || 'message';
        else if (field === 'data') dataLines.push(value);
        else if (field === 'id') eventId = value;
      }

      if (dataLines.length === 0) return;
      const rawData = dataLines.join('\n');
      let parsed: unknown = rawData;
      try {
        parsed = JSON.parse(rawData);
      } catch {
        // Keep raw string if payload is not JSON
      }

      callbacksRef.current.onMessage?.({
        event: eventName,
        data: parsed as T,
        id: eventId,
      });

      if (callbacksRef.current.terminalEvents.includes(eventName)) {
        manuallyStoppedRef.current = true;
        abortRef.current?.abort();
        setRawConnected(false);
        setRawConnecting(false);
      }
    };

    const connect = async (retriedAuth = false) => {
      if (manuallyStoppedRef.current) return;

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const token = useAuthStore.getState().tokens?.access_token;
        const headers: Record<string, string> = {
          Accept: 'text/event-stream',
          'Cache-Control': 'no-cache',
        };
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }

        setRawConnecting(true);
        setError(null);

        const response = await fetch(url, {
          method: 'GET',
          headers,
          signal: controller.signal,
        });

        if (response.status === 401 && !retriedAuth) {
          const refreshed = await refreshAccessTokenSingleFlight();
          if (refreshed && !manuallyStoppedRef.current) {
            return connect(true);
          }
          throw new Error('Authentication expired while connecting to processing stream.');
        }

        if (!response.ok || !response.body) {
          throw new Error(`Processing stream failed (${response.status} ${response.statusText}).`);
        }

        attempt = 0;
        setReconnectAttempt(0);
        setRawConnecting(false);
        setRawConnected(true);
        callbacksRef.current.onOpen?.();

        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';

        while (!manuallyStoppedRef.current) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split(/\r?\n\r?\n/);
          buffer = parts.pop() ?? '';
          for (const part of parts) {
            if (part.trim()) parseSseBlock(part);
          }
        }

        if (buffer.trim() && !manuallyStoppedRef.current) {
          parseSseBlock(buffer);
        }

        setRawConnected(false);
        if (!manuallyStoppedRef.current && reconnect) {
          scheduleReconnect();
        }
      } catch (err) {
        if (controller.signal.aborted || manuallyStoppedRef.current) {
          setRawConnected(false);
          setRawConnecting(false);
          return;
        }
        const errObj = err instanceof Error ? err : new Error('SSE stream disconnected.');
        setRawConnected(false);
        setRawConnecting(false);
        setError(errObj);
        callbacksRef.current.onError?.(errObj);

        if (reconnect && !manuallyStoppedRef.current) {
          scheduleReconnect();
        }
      }
    };

    const scheduleReconnect = () => {
      if (manuallyStoppedRef.current) return;
      attempt += 1;
      setReconnectAttempt(attempt);
      const delay = Math.min(1000 * Math.pow(2, attempt - 1), maxReconnectDelayMs);
      timerRef.current = window.setTimeout(() => {
        void connect(false);
      }, delay);
    };

    const kickOffTimer = window.setTimeout(() => {
      void connect(false);
    }, 0);

    return () => {
      window.clearTimeout(kickOffTimer);
      manuallyStoppedRef.current = true;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
    };
  }, [url, enabled, reconnect, maxReconnectDelayMs]);

  const active = Boolean(url && enabled);

  return {
    isConnected: active && rawConnected,
    isConnecting: active && rawConnecting,
    error: active ? error : null,
    reconnectAttempt: active ? reconnectAttempt : 0,
    disconnect,
  };
}
