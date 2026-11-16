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

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const brokerURL = `${protocol}//${window.location.host}/ws/auctions`;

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
