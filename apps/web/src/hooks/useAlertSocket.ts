// =============================================================================
// Medgnosis Web — WebSocket hook for real-time alerts
// =============================================================================

import { useEffect, useRef, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { WS_EVENTS } from '@medgnosis/shared';
import { useAuthStore } from '../stores/auth.js';
import { useWsStore } from '../stores/ws.js';
import { announce } from '../stores/announcer.js';
import { useToast } from '../stores/ui.js';

export const NOTIF_PREFS_STORAGE_KEY = 'medgnosis:notif-prefs';

export interface AlertNotifPrefs {
  email: boolean;
  desktop: boolean;
  careGaps: boolean;
  riskScores: boolean;
}

const DEFAULT_NOTIF_PREFS: AlertNotifPrefs = {
  email: true,
  desktop: true,
  careGaps: true,
  riskScores: false,
};

function readNotifPrefs(): AlertNotifPrefs {
  try {
    const raw = window.localStorage.getItem(NOTIF_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_NOTIF_PREFS;
    return { ...DEFAULT_NOTIF_PREFS, ...(JSON.parse(raw) as Partial<AlertNotifPrefs>) };
  } catch {
    return DEFAULT_NOTIF_PREFS;
  }
}

type AlertMessage = {
  type: string;
  payload: Record<string, unknown>;
};

const REALTIME_ALERTS_ENABLED = import.meta.env.VITE_REALTIME_ALERTS_ENABLED !== 'false';

export function useAlertSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shouldReconnectRef = useRef(false);
  const queryClient = useQueryClient();
  const { tokens, isAuthenticated } = useAuthStore();
  const setStatus = useWsStore((s) => s.setStatus);
  const toast = useToast();

  const connect = useCallback(() => {
    if (!REALTIME_ALERTS_ENABLED) {
      setStatus('disconnected');
      return;
    }

    if (!isAuthenticated || !tokens?.access_token) return;
    if (
      wsRef.current?.readyState === WebSocket.OPEN ||
      wsRef.current?.readyState === WebSocket.CONNECTING
    ) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const url = `${protocol}//${host}/ws?token=${tokens.access_token}`;

    const ws = new WebSocket(url);
    wsRef.current = ws;
    setStatus('reconnecting');

    ws.onopen = () => {
      setStatus('connected');
    };

    ws.onmessage = (event) => {
      try {
        const msg: AlertMessage = JSON.parse(event.data);
        switch (msg.type) {
          case WS_EVENTS.ALERT_CREATED:
          case 'alert:new': {
            queryClient.invalidateQueries({ queryKey: ['alerts'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
            const prefs = readNotifPrefs();
            const alertType = String(msg.payload?.alert_type ?? '').toLowerCase();
            const ruleKey = String(msg.payload?.ruleKey ?? msg.payload?.rule_key ?? '').toUpperCase();
            const isCareGap = alertType.includes('care_gap') || ruleKey === 'RULE-001';
            const isRiskScore = alertType.includes('risk_score');
            if ((isCareGap && !prefs.careGaps) || (isRiskScore && !prefs.riskScores)) {
              break;
            }
            const sev = String(msg.payload?.severity ?? '').toLowerCase();
            const label = String(
              msg.payload?.title ?? msg.payload?.message ?? msg.payload?.alert_type ?? 'New clinical alert',
            );
            announce(sev ? `New ${sev} alert: ${label}` : `New alert: ${label}`, {
              assertive: sev === 'critical' || sev === 'high',
            });
            if (sev === 'critical') {
              toast.error(label);
            } else {
              toast.info(label);
            }
            if (
              prefs.desktop &&
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted'
            ) {
              try {
                new Notification(sev === 'critical' ? 'Critical Clinical Alert' : 'Medgnosis Clinical Alert', {
                  body: label,
                });
              } catch {
                // Ignore browser notification errors in restricted contexts
              }
            }
            break;
          }
          case WS_EVENTS.CARE_GAP_CLOSED:
          case 'care-gap:closed':
            queryClient.invalidateQueries({ queryKey: ['care-gaps'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
            break;
          default:
            break;
        }
      } catch {
        // Ignore malformed messages
      }
    };

    ws.onclose = () => {
      wsRef.current = null;
      if (!shouldReconnectRef.current) {
        setStatus('disconnected');
        return;
      }
      setStatus('reconnecting');
      reconnectTimerRef.current = setTimeout(connect, 5000);
    };

    ws.onerror = () => {
      setStatus('disconnected');
      ws.close();
    };
  }, [isAuthenticated, tokens?.access_token, queryClient, setStatus, toast]);

  useEffect(() => {
    if (!REALTIME_ALERTS_ENABLED) {
      shouldReconnectRef.current = false;
      wsRef.current?.close();
      setStatus('disconnected');
      return undefined;
    }

    shouldReconnectRef.current = isAuthenticated && Boolean(tokens?.access_token);
    connect();
    return () => {
      shouldReconnectRef.current = false;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      wsRef.current?.close();
      setStatus('disconnected');
    };
  }, [connect, isAuthenticated, setStatus, tokens?.access_token]);
}
