import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as auctionApi from '../api/auction';
import { useAuctionPolling } from './useAuctionPolling';

const okDetail = (overrides = {}) => ({
  success: true,
  data: { id: 'auc-1', status: 'ACTIVE', currentHighestBid: 1000, ...overrides },
});

describe('useAuctionPolling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(auctionApi, 'getAuctionBids').mockResolvedValue([{ id: 'b-1', amount: 1000 }]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('polls detail and bids every 3 seconds and delivers snapshots', async () => {
    const detailSpy = vi
      .spyOn(auctionApi, 'getAuctionDetail')
      .mockResolvedValueOnce(okDetail({ currentHighestBid: 1500 }))
      .mockResolvedValueOnce(okDetail({ currentHighestBid: 2000 }));
    const onSnapshot = vi.fn();

    renderHook(() => useAuctionPolling({ auctionId: 'auc-1', onSnapshot }));

    expect(detailSpy).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(detailSpy).toHaveBeenCalledTimes(1);
    expect(onSnapshot).toHaveBeenLastCalledWith({
      auction: expect.objectContaining({ currentHighestBid: 1500 }),
      bids: [{ id: 'b-1', amount: 1000 }],
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(detailSpy).toHaveBeenCalledTimes(2);
    expect(onSnapshot).toHaveBeenLastCalledWith(
      expect.objectContaining({
        auction: expect.objectContaining({ currentHighestBid: 2000 }),
      })
    );
  });

  it('stops polling once the auction is closed', async () => {
    const detailSpy = vi
      .spyOn(auctionApi, 'getAuctionDetail')
      .mockResolvedValue(okDetail({ status: 'ENDED' }));

    const { result } = renderHook(() =>
      useAuctionPolling({ auctionId: 'auc-1', onSnapshot: vi.fn() })
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(result.current.connection).toBe('closed');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30000);
    });
    expect(detailSpy).toHaveBeenCalledTimes(1);
  });

  it('reports reconnecting with exponential backoff on errors and recovers', async () => {
    const detailSpy = vi
      .spyOn(auctionApi, 'getAuctionDetail')
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValue(okDetail());

    const { result } = renderHook(() =>
      useAuctionPolling({ auctionId: 'auc-1', onSnapshot: vi.fn() })
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(result.current.connection).toBe('reconnecting');
    expect(detailSpy).toHaveBeenCalledTimes(1);

    // lần lỗi đầu: chờ 6s (3s * 2)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(detailSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(detailSpy).toHaveBeenCalledTimes(2);
    expect(result.current.connection).toBe('live');
  });

  it('refresh() polls immediately and does not run after unmount', async () => {
    const detailSpy = vi.spyOn(auctionApi, 'getAuctionDetail').mockResolvedValue(okDetail());
    const onSnapshot = vi.fn();

    const { result, unmount } = renderHook(() =>
      useAuctionPolling({ auctionId: 'auc-1', onSnapshot })
    );

    await act(async () => {
      result.current.refresh();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(detailSpy).toHaveBeenCalledTimes(1);
    expect(onSnapshot).toHaveBeenCalledTimes(1);

    unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(detailSpy).toHaveBeenCalledTimes(1);
  });

  it('does not poll when disabled', async () => {
    const detailSpy = vi.spyOn(auctionApi, 'getAuctionDetail').mockResolvedValue(okDetail());

    renderHook(() =>
      useAuctionPolling({ auctionId: 'auc-1', enabled: false, onSnapshot: vi.fn() })
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(detailSpy).not.toHaveBeenCalled();
  });
});

