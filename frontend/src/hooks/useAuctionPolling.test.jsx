import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useAuctionPolling, AUCTION_WS_WATCHDOG_INTERVAL_MS } from './useAuctionPolling';
import * as auctionApi from '../api/auction';

describe('useAuctionPolling watchdog & postpone optimizations', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.restoreAllMocks();
  });

  it('skips getAuctionBids when wsConnected=true and bidCount has not changed, and supports postpone()', async () => {
    const detailSpy = vi.spyOn(auctionApi, 'getAuctionDetail').mockResolvedValue({
      success: true,
      data: {
        id: 'auc-ws-1',
        status: 'ACTIVE',
        currentHighestBid: 15000000,
        bidCount: 3,
      },
    });
    const bidsSpy = vi.spyOn(auctionApi, 'getAuctionBids').mockResolvedValue([]);
    const onSnapshot = vi.fn();

    const { result } = renderHook(() =>
      useAuctionPolling({
        auctionId: 'auc-ws-1',
        enabled: true,
        wsConnected: true,
        knownBidCount: 3,
        intervalMs: AUCTION_WS_WATCHDOG_INTERVAL_MS,
        onSnapshot,
      })
    );

    // Advance 20s, then receive a STOMP message -> call postpone()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000);
    });
    expect(detailSpy).not.toHaveBeenCalled();

    act(() => {
      result.current.postpone();
    });

    // Another 20s passes (40s total, but only 20s since postpone) -> still 0 HTTP calls!
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000);
    });
    expect(detailSpy).not.toHaveBeenCalled();

    // Advance remaining 10s to reach 30s watchdog -> calls detail only, skips getAuctionBids because bidCount === 3
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(detailSpy).toHaveBeenCalledTimes(1);
    expect(bidsSpy).not.toHaveBeenCalled();
    expect(onSnapshot).toHaveBeenCalledWith({
      auction: expect.objectContaining({ id: 'auc-ws-1', bidCount: 3 }),
      bids: null,
    });
  });

  it('fetches getAuctionBids during watchdog poll if server bidCount diverged from knownBidCount', async () => {
    vi.spyOn(auctionApi, 'getAuctionDetail').mockResolvedValue({
      success: true,
      data: {
        id: 'auc-ws-2',
        status: 'ACTIVE',
        currentHighestBid: 18000000,
        bidCount: 5,
      },
    });
    const bidsSpy = vi
      .spyOn(auctionApi, 'getAuctionBids')
      .mockResolvedValue([{ id: 'b-5', amount: 18000000 }]);
    const onSnapshot = vi.fn();

    renderHook(() =>
      useAuctionPolling({
        auctionId: 'auc-ws-2',
        enabled: true,
        wsConnected: true,
        knownBidCount: 4,
        intervalMs: AUCTION_WS_WATCHDOG_INTERVAL_MS,
        onSnapshot,
      })
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUCTION_WS_WATCHDOG_INTERVAL_MS);
    });

    expect(bidsSpy).toHaveBeenCalledTimes(1);
    expect(onSnapshot).toHaveBeenCalledWith({
      auction: expect.objectContaining({ bidCount: 5 }),
      bids: [{ id: 'b-5', amount: 18000000 }],
    });
  });
});
