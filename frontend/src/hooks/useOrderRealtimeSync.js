import { useEffect, useRef } from 'react';
import { useNotifications } from '../context/NotificationContext';
import { subscribeOrderRealtime } from '../utils/orderRealtimeBus';

/**
 * Subscribe to live order status transitions over the shared STOMP connection.
 * Falls back to visibility-change sync and low-frequency polling when WS is disconnected.
 */
export function useOrderRealtimeSync({
  orderId = null,
  enabled = true,
  onOrderEvent,
  onSyncFallback,
  pollIntervalMs = 20000,
} = {}) {
  const { isConnected } = useNotifications();
  const onOrderEventRef = useRef(onOrderEvent);
  const onSyncFallbackRef = useRef(onSyncFallback);
  const wasConnectedRef = useRef(isConnected);

  useEffect(() => {
    onOrderEventRef.current = onOrderEvent;
  }, [onOrderEvent]);

  useEffect(() => {
    onSyncFallbackRef.current = onSyncFallback;
  }, [onSyncFallback]);

  useEffect(() => {
    if (!enabled) return undefined;
    return subscribeOrderRealtime((event) => {
      if (!event?.orderId) return;
      if (orderId && String(event.orderId) !== String(orderId)) {
        return;
      }
      onOrderEventRef.current?.(event);
    });
  }, [enabled, orderId]);

  useEffect(() => {
    if (!enabled) return undefined;
    if (isConnected && !wasConnectedRef.current) {
      onSyncFallbackRef.current?.('ws_reconnect');
    }
    wasConnectedRef.current = isConnected;
    return undefined;
  }, [enabled, isConnected]);

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return undefined;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        onSyncFallbackRef.current?.('visibility');
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || isConnected || !pollIntervalMs || pollIntervalMs <= 0) {
      return undefined;
    }
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      onSyncFallbackRef.current?.('polling_fallback');
    }, pollIntervalMs);
    return () => clearInterval(timer);
  }, [enabled, isConnected, pollIntervalMs]);
}

export default useOrderRealtimeSync;
