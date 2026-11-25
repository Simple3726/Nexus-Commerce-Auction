import { useCallback, useEffect, useRef, useState } from 'react';
import { getAuctionDetail, getAuctionBids, isAuctionClosed } from '../api/auction';

export const AUCTION_POLL_INTERVAL_MS = 3000;
export const AUCTION_WS_WATCHDOG_INTERVAL_MS = 30000;
const MAX_BACKOFF_MS = 15000;

/**
 * Polling realtime / watchdog dự phòng cho phòng đấu giá:
 *   GET /api/v1/auctions/{id}       -> giá hiện tại, end_time / ends_in_seconds, extension_count (anti-sniping)
 *   GET /api/v1/auctions/{id}/bids  -> sổ cái lượt đặt giá
 *
 * - Lên lịch bằng setTimeout (không dùng setInterval) nên không bao giờ chồng request.
 * - Khi `wsConnected = true`: giảm tần suất xuống chế độ watchdog (30s), chỉ tải lại `/bids` khi `bidCount` thay đổi,
 *   và hỗ trợ `postpone()` để dời lịch mỗi khi vừa nhận gói tin STOMP trực tiếp.
 * - Tạm dừng khi tab bị ẩn và poll lại ngay khi tab hiển thị (nếu không có WebSocket đang sống).
 * - Lỗi mạng/máy chủ: giãn cách theo cấp số nhân (tối đa 15s), tự phục hồi khi thành công.
 * - Dừng hẳn khi phiên đã kết thúc (ENDED, SETTLED, ...).
 *
 * @param {Object} params
 * @param {string} params.auctionId
 * @param {boolean} [params.enabled=true]
 * @param {boolean} [params.wsConnected=false]
 * @param {number} [params.knownBidCount]
 * @param {number} [params.intervalMs=3000]
 * @param {(snapshot: { auction: Object, bids: Array|null }) => void} params.onSnapshot
 * @returns {{ refresh: () => void, postpone: () => void, connection: 'live'|'reconnecting'|'closed' }}
 */
export function useAuctionPolling({
  auctionId,
  enabled = true,
  wsConnected = false,
  knownBidCount,
  intervalMs = AUCTION_POLL_INTERVAL_MS,
  onSnapshot,
}) {
  const [connection, setConnection] = useState('live');
  const onSnapshotRef = useRef(onSnapshot);
  const wsConnectedRef = useRef(wsConnected);
  const knownBidCountRef = useRef(knownBidCount);
  const pollNowRef = useRef(() => {});
  const postponeRef = useRef(() => {});

  useEffect(() => {
    onSnapshotRef.current = onSnapshot;
    wsConnectedRef.current = wsConnected;
    if (typeof knownBidCount === 'number' && Number.isFinite(knownBidCount)) {
      knownBidCountRef.current = knownBidCount;
    }
  });

  useEffect(() => {
    if (!auctionId || !enabled) return undefined;

    let cancelled = false;
    let stopped = false;
    let inFlight = false;
    let refreshQueued = false;
    let forceFullBidsNext = false;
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
      const shouldForceBids = forceFullBidsNext || !wsConnectedRef.current;
      forceFullBidsNext = false;

      try {
        let detailRes;
        let bids = null;

        if (shouldForceBids) {
          [detailRes, bids] = await Promise.all([
            getAuctionDetail(auctionId, { noCache: true }),
            getAuctionBids(auctionId, { noCache: true }).catch(() => null),
          ]);
        } else {
          // Khi WebSocket đang kết nối ổn định: chỉ kiểm tra nhẹ detail trước, chỉ gọi /bids nếu phát hiện lệch lượt đặt giá
          detailRes = await getAuctionDetail(auctionId, { noCache: true });
          const serverBidCount = detailRes?.data?.bidCount;
          if (
            typeof serverBidCount === 'number' &&
            knownBidCountRef.current !== undefined &&
            serverBidCount !== knownBidCountRef.current
          ) {
            bids = await getAuctionBids(auctionId, { noCache: true }).catch(() => null);
          }
        }

        if (cancelled) return;

        if (!detailRes?.success || !detailRes.data) {
          throw new Error('Phản hồi chi tiết phiên đấu giá không hợp lệ');
        }

        if (typeof detailRes.data.bidCount === 'number') {
          knownBidCountRef.current = detailRes.data.bidCount;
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
        schedule(wsConnectedRef.current ? intervalMs : 0);
      }
    };

    pollNowRef.current = ({ includeBids = true } = {}) => {
      if (cancelled || stopped) return;
      if (includeBids) {
        forceFullBidsNext = true;
      }
      if (inFlight) {
        refreshQueued = true;
        return;
      }
      schedule(0);
    };

    postponeRef.current = () => {
      if (cancelled || stopped || inFlight) return;
      schedule(intervalMs);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    schedule(intervalMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      pollNowRef.current = () => {};
      postponeRef.current = () => {};
    };
  }, [auctionId, enabled, intervalMs]);

  const refresh = useCallback((opts) => pollNowRef.current(opts), []);
  const postpone = useCallback(() => postponeRef.current(), []);

  return { refresh, postpone, connection };
}

export default useAuctionPolling;
