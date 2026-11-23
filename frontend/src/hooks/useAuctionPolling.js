import { useCallback, useEffect, useRef, useState } from 'react';
import { getAuctionDetail, getAuctionBids, isAuctionClosed } from '../api/auction';

export const AUCTION_POLL_INTERVAL_MS = 3000;
const MAX_BACKOFF_MS = 15000;

/**
 * Polling realtime cho phòng đấu giá:
 *   GET /api/v1/auctions/{id}       -> giá hiện tại, end_time / ends_in_seconds, extension_count (anti-sniping)
 *   GET /api/v1/auctions/{id}/bids  -> sổ cái lượt đặt giá
 *
 * - Lên lịch bằng setTimeout (không dùng setInterval) nên không bao giờ chồng request.
 * - Tạm dừng khi tab bị ẩn và poll lại ngay khi tab hiển thị.
 * - Lỗi mạng/máy chủ: giãn cách theo cấp số nhân (tối đa 15s), tự phục hồi khi thành công.
 * - Dừng hẳn khi phiên đã kết thúc (ENDED, SETTLED, ...).
 *
 * @param {Object} params
 * @param {string} params.auctionId
 * @param {boolean} [params.enabled=true]
 * @param {number} [params.intervalMs=3000]
 * @param {(snapshot: { auction: Object, bids: Array|null }) => void} params.onSnapshot
 * @returns {{ refresh: () => void, connection: 'live'|'reconnecting'|'closed' }}
 */
export function useAuctionPolling({
  auctionId,
  enabled = true,
  intervalMs = AUCTION_POLL_INTERVAL_MS,
  onSnapshot,
}) {
  const [connection, setConnection] = useState('live');
  const onSnapshotRef = useRef(onSnapshot);
  const pollNowRef = useRef(() => {});

  useEffect(() => {
    onSnapshotRef.current = onSnapshot;
  });

  useEffect(() => {
    if (!auctionId || !enabled) return undefined;

    let cancelled = false;
    let stopped = false;
    let inFlight = false;
    let refreshQueued = false;
    let failures = 0;
    let timer = null;

    const schedule = (delay) => {
      clearTimeout(timer);
      if (cancelled || stopped) return;
      timer = setTimeout(poll, delay);
    };

    async function poll() {
      if (cancelled || stopped) return;
      if (typeof document !== 'undefined' && document.hidden) return; // resume on visibilitychange
      if (inFlight) {
        refreshQueued = true;
        return;
      }

      inFlight = true;
      try {
        const [detailRes, bids] = await Promise.all([
          getAuctionDetail(auctionId, { noCache: true }),
          getAuctionBids(auctionId, { noCache: true }).catch(() => null),
        ]);
        if (cancelled) return;

        if (!detailRes?.success || !detailRes.data) {
          throw new Error('Phản hồi chi tiết phiên đấu giá không hợp lệ');
        }

        failures = 0;
        setConnection('live');
        onSnapshotRef.current?.({ auction: detailRes.data, bids });

        if (isAuctionClosed(detailRes.data.status)) {
          stopped = true;
          setConnection('closed');
        }
      } catch {
        if (cancelled) return;
        failures += 1;
        setConnection('reconnecting');
      } finally {
        inFlight = false;
      }

      if (cancelled || stopped) return;
      if (refreshQueued) {
        refreshQueued = false;
        schedule(0);
      } else {
        // failures = 0 -> intervalMs; mỗi lần lỗi liên tiếp nhân đôi, tối đa MAX_BACKOFF_MS
        schedule(Math.min(intervalMs * 2 ** failures, MAX_BACKOFF_MS));
      }
    }

    const handleVisibility = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden) {
        clearTimeout(timer);
      } else if (!stopped) {
        schedule(0);
      }
    };

    pollNowRef.current = () => {
      if (cancelled || stopped) return;
      if (inFlight) {
        refreshQueued = true;
        return;
      }
      schedule(0);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    schedule(intervalMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      pollNowRef.current = () => {};
    };
  }, [auctionId, enabled, intervalMs]);

  const refresh = useCallback(() => pollNowRef.current(), []);

  return { refresh, connection };
}

export default useAuctionPolling;
