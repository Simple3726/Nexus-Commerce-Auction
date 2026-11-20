const listeners = new Set();

export function subscribeOrderRealtime(listener) {
  if (typeof listener !== 'function') {
    return () => {};
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitOrderRealtimeEvent(event) {
  if (!event || typeof event !== 'object') {
    return;
  }
  listeners.forEach((listener) => {
    try {
      listener(event);
    } catch {
      // Keep other subscribers unaffected
    }
  });
}
