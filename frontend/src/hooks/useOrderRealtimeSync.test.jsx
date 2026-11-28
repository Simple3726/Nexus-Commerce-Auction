import { describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { useOrderRealtimeSync } from './useOrderRealtimeSync';
import { emitOrderRealtimeEvent } from '../utils/orderRealtimeBus';
import ordersReducer, { setOrdersForTab, patchOrderRealtime } from '../store/slices/ordersSlice';

function TestHarness({ orderId, onOrderEvent, onSyncFallback }) {
  useOrderRealtimeSync({ orderId, onOrderEvent, onSyncFallback });
  return null;
}

describe('useOrderRealtimeSync', () => {
  it('delivers matching orderId events and ignores other orderIds', () => {
    const onOrderEvent = vi.fn();
    render(<TestHarness orderId="ord-1" onOrderEvent={onOrderEvent} />);

    act(() => {
      emitOrderRealtimeEvent({ orderId: 'ord-2', newStatus: 'DELIVERED' });
      emitOrderRealtimeEvent({ orderId: 'ord-1', newStatus: 'DELIVERED', statusLabel: 'Đã giao thành công' });
    });

    expect(onOrderEvent).toHaveBeenCalledTimes(1);
    expect(onOrderEvent).toHaveBeenCalledWith(
      expect.objectContaining({ orderId: 'ord-1', newStatus: 'DELIVERED' })
    );
  });
});

describe('ordersSlice.patchOrderRealtime', () => {
  it('patches order status in ordersById and ordersListByTab and ignores stale version', () => {
    let state = ordersReducer(
      undefined,
      setOrdersForTab({
        tab: 'ALL',
        items: [{ id: 'ord-1', status: 'PROCESSING', statusLabel: 'Đang chuẩn bị hàng' }],
      })
    );

    state = ordersReducer(
      state,
      patchOrderRealtime({
        orderId: 'ord-1',
        newStatus: 'DELIVERED',
        statusLabel: 'Đã giao thành công',
        version: 5,
      })
    );

    expect(state.ordersById['ord-1'].status).toBe('DELIVERED');
    expect(state.ordersById['ord-1'].statusLabel).toBe('Đã giao thành công');
    expect(state.ordersListByTab.ALL.items[0].status).toBe('DELIVERED');

    // Stale event (lower version) should be ignored
    state = ordersReducer(
      state,
      patchOrderRealtime({
        orderId: 'ord-1',
        newStatus: 'SHIPPED',
        version: 3,
      })
    );
    expect(state.ordersById['ord-1'].status).toBe('DELIVERED');
  });
});
