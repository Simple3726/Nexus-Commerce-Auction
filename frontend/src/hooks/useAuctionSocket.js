import { useEffect, useRef, useState } from 'react';
import { Client } from '@stomp/stompjs';

function isTestRuntime() {
  return typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test';
}

const BASE_RECONNECT_MS = 1500;
const MAX_RECONNECT_MS = 15000;

/**
 * Kết nối WebSocket STOMP tới auction-service (/ws/auctions) và lắng nghe
 * /topic/auctions/{auctionId} để cập nhật giá mới, lượt đặt giá và gia hạn anti-sniping tức thì.
 *
 * Hỗ trợ:
 * - Exponential Backoff + Jitter khi mất kết nối (1.5s -> 3s -> 6s -> tối đa 15s)
 * - Tự động kết nối lại ngay khi trình duyệt có mạng lại (`online`) hoặc mở lại tab (`visibilitychange`)
 * - Gọi `onReconnect` khi kết nối phục hồi sau sự cố đứt mạng để đồng bộ bù snapshot bị lỡ
 *
 * @param {Object} params
 * @param {string} params.auctionId
 * @param {boolean} [params.enabled=true]
 * @param {(update: Object) => void} params.onUpdate
 * @param {() => void} [params.onReconnect]
 * @returns {{ connected: boolean, status: 'disconnected'|'connecting'|'connected'|'reconnecting' }}
 */
export function useAuctionSocket({ auctionId, enabled = true, onUpdate, onReconnect }) {
  const [rawStatus, setRawStatus] = useState('connecting');
  const onUpdateRef = useRef(onUpdate);
  const onReconnectRef = useRef(onReconnect);

  const canConnect =
    Boolean(auctionId) &&
    Boolean(enabled) &&
    typeof window !== 'undefined' &&
    !isTestRuntime();

  useEffect(() => {
    onUpdateRef.current = onUpdate;
    onReconnectRef.current = onReconnect;
  });

  useEffect(() => {
    if (!canConnect) {
      return undefined;
    }

    const resolveWsBaseUrl = () => {
      const explicitWs = import.meta.env?.VITE_WS_BASE_URL;
      if (explicitWs) return String(explicitWs).replace(/\/+$/, '');
      const apiBase = import.meta.env?.VITE_API_BASE_URL;
      if (apiBase && /^https?:\/\//i.test(apiBase)) {
        try {
          const parsed = new URL(apiBase);
          const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
          return `${wsProto}//${parsed.host}`;
        } catch {
          // fallback to window.location.host
        }
      }
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${protocol}//${window.location.host}`;
    };
    const brokerURL = `${resolveWsBaseUrl()}/ws/auctions`;

    let disposed = false;
    let hasConnectedOnce = false;
    let reconnectAttempts = 0;

    const computeNextDelay = (attempt) => {
      const exp = Math.min(BASE_RECONNECT_MS * 2 ** attempt, MAX_RECONNECT_MS);
      const jitter = Math.floor(Math.random() * 400);
      return exp + jitter;
    };

    const client = new Client({
      brokerURL,
      reconnectDelay: BASE_RECONNECT_MS,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      beforeConnect: () => {
        if (disposed) return;
        client.reconnectDelay = computeNextDelay(reconnectAttempts);
      },
      onConnect: () => {
        if (disposed) return;
        const wasReconnecting = hasConnectedOnce;
        hasConnectedOnce = true;
        reconnectAttempts = 0;
        client.reconnectDelay = BASE_RECONNECT_MS;
        setRawStatus('connected');

        client.subscribe(`/topic/auctions/${auctionId}`, (message) => {
          if (disposed) return;
          try {
            const payload = JSON.parse(message.body);
            onUpdateRef.current?.(payload);
          } catch (err) {
            console.warn('[useAuctionSocket] Failed to parse STOMP payload:', err);
          }
        });

        if (wasReconnecting) {
          onReconnectRef.current?.();
        }
      },
      onDisconnect: () => {
        if (disposed) return;
        setRawStatus('disconnected');
      },
      onWebSocketClose: () => {
        if (disposed) return;
        reconnectAttempts += 1;
        setRawStatus(hasConnectedOnce ? 'reconnecting' : 'connecting');
      },
      onStompError: () => {
        if (disposed) return;
        reconnectAttempts += 1;
        setRawStatus('reconnecting');
      },
    });

    const tryImmediateReconnect = () => {
      if (disposed) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (!client.active) {
        reconnectAttempts = 0;
        client.reconnectDelay = BASE_RECONNECT_MS;
        setRawStatus(hasConnectedOnce ? 'reconnecting' : 'connecting');
        client.activate();
      }
    };

    const handleOnline = () => {
      tryImmediateReconnect();
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden && !client.connected) {
        tryImmediateReconnect();
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      client.activate();
    }

    return () => {
      disposed = true;
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      client.deactivate();
    };
  }, [auctionId, canConnect]);

  const status = canConnect ? rawStatus : 'disconnected';

  return {
    connected: status === 'connected',
    status,
  };
}
