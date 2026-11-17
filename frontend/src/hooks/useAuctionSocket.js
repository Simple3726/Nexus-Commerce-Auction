import { useEffect, useRef, useState } from 'react';
import { Client } from '@stomp/stompjs';

function isTestRuntime() {
  return typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test';
}

/**
 * Kết nối WebSocket STOMP tới auction-service (/ws/auctions) và lắng nghe
 * /topic/auctions/{auctionId} để cập nhật giá mới, lượt đặt giá và gia hạn anti-sniping tức thì.
 *
 * @param {Object} params
 * @param {string} params.auctionId
 * @param {boolean} [params.enabled=true]
 * @param {(update: Object) => void} params.onUpdate
 * @returns {{ connected: boolean }}
 */
export function useAuctionSocket({ auctionId, enabled = true, onUpdate }) {
  const [connected, setConnected] = useState(false);
  const onUpdateRef = useRef(onUpdate);

  useEffect(() => {
    onUpdateRef.current = onUpdate;
  });

  useEffect(() => {
    if (!auctionId || !enabled || typeof window === 'undefined' || isTestRuntime()) {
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

    const client = new Client({
      brokerURL,
      reconnectDelay: 5000,
      heartbeatIncoming: 4000,
      heartbeatOutgoing: 4000,
      onConnect: () => {
        setConnected(true);
        client.subscribe(`/topic/auctions/${auctionId}`, (message) => {
          try {
            const payload = JSON.parse(message.body);
            onUpdateRef.current?.(payload);
          } catch (err) {
            console.warn('[useAuctionSocket] Failed to parse STOMP payload:', err);
          }
        });
      },
      onDisconnect: () => {
        setConnected(false);
      },
      onWebSocketClose: () => {
        setConnected(false);
      },
      onStompError: () => {
        setConnected(false);
      },
    });

    client.activate();

    return () => {
      setConnected(false);
      client.deactivate();
    };
  }, [auctionId, enabled]);

  return { connected };
}
