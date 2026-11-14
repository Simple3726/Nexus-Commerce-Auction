import { request } from './client';

export const MOCK_AUCTIONS_DISCOVERY = [];

/**
 * Lấy danh sách phiên đấu giá theo trạng thái, danh mục và từ khóa tìm kiếm.
 * @param {Object} [params]
 * @param {string} [params.status='ALL'] - 'ALL' | 'LIVE' | 'UPCOMING' | 'ENDED'
 * @param {string} [params.category]
 * @param {string} [params.search]
 */
export async function getAuctionDiscoveryList(params = {}) {
  try {
    const query = new URLSearchParams();
    if (params.status && params.status !== 'ALL') query.set('status', params.status);
    if (
      params.category &&
      params.category !== 'All Categories' &&
      params.category !== 'Tất cả danh mục'
    ) {
      query.set('category', params.category);
    }
    if (params.search) query.set('q', params.search);

    const res = await request(`/auctions?${query.toString()}`, {
      method: 'GET',
    });

    const items =
      res?.items ||
      res?.data?.items ||
      (Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []);

    return Array.isArray(items) ? items : [];
  } catch (err) {
    console.info('Không thể kết nối máy chủ đấu giá trực tuyến:', err?.message || err);
    return [];
  }
}

/** Trạng thái phiên mà sau đó không còn lượt đặt giá nào nữa (dừng polling). */
export const AUCTION_CLOSED_STATUSES = [
  'ENDED',
  'SETTLED',
  'COMPLETED',
  'UNPAID',
  'FAILED',
  'CANCELLED',
];

export function isAuctionClosed(status) {
  return AUCTION_CLOSED_STATUSES.includes(String(status || '').toUpperCase());
}

function toNumber(value) {
  if (value === null || value === undefined || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function formatBidTime(iso) {
  if (!iso) return 'Vừa xong';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * Chuẩn hóa một lượt đặt giá từ backend (BidHistoryItemResponse, snake_case)
 * sang cấu trúc UI của LiveBiddingCockpit. Giữ nguyên các trường đã ở dạng UI.
 */
export function normalizeBid(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const isWinning = Boolean(raw.isWinning ?? raw.is_winning);
  const isMine = Boolean(raw.isMine ?? raw.is_mine);
  const placedAt = raw.placedAt ?? raw.placed_at ?? null;
  const baseName = raw.bidderName ?? raw.masked_bidder_name ?? raw.maskedBidderName ?? 'Ẩn danh';

  return {
    ...raw,
    id: raw.id ?? `bid-${index}`,
    bidderName: isMine ? `${baseName} (Bạn)` : baseName,
    amount: toNumber(raw.amount) ?? 0,
    placedAt,
    timestamp: raw.timestamp ?? formatBidTime(placedAt),
    isWinning,
    isMine,
    badge: raw.badge ?? (isWinning ? 'Dẫn đầu' : 'Bị vượt giá'),
  };
}

export function normalizeBidList(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList.map((b, i) => normalizeBid(b, i)).filter(Boolean);
}

/**
 * Chuẩn hóa chứng chỉ kiểm định (`inspectionCertificate` / `inspection_certificate`).
 * Trả về null khi phiên chưa có chứng chỉ.
 */
export function normalizeInspectionCertificate(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    ...raw,
    title: raw.title ?? raw.name ?? null,
    statusBadge: raw.statusBadge ?? raw.status_badge ?? raw.status ?? null,
    certificateCode: raw.certificateCode ?? raw.certificate_code ?? raw.code ?? null,
    inspector: raw.inspector ?? raw.inspectorName ?? raw.inspector_name ?? null,
    inspectorRole: raw.inspectorRole ?? raw.inspector_role ?? null,
    inspectionDate: raw.inspectionDate ?? raw.inspection_date ?? raw.issuedAt ?? raw.issued_at ?? null,
    summary: raw.summary ?? raw.conclusion ?? null,
    reportUrl: raw.reportUrl ?? raw.report_url ?? null,
    findings: Array.isArray(raw.findings) ? raw.findings : [],
  };
}

/**
 * Chuẩn hóa BuyerAuctionDetailResponse (snake_case + vài alias camelCase) sang
 * cấu trúc mà LiveAuctionRoomPage / LiveBiddingCockpit đang dùng.
 * - `endsAtMs`: mốc kết thúc (epoch ms) tính từ `ends_in_seconds` của server tại thời điểm nhận,
 *   tránh lệch đồng hồ giữa máy khách và server.
 */
export function normalizeAuctionDetail(raw, receivedAtMs = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;

  const endsInSeconds = toNumber(raw.endsInSeconds ?? raw.ends_in_seconds);
  const currentPrice = toNumber(raw.currentHighestBid ?? raw.currentPrice ?? raw.current_price);
  const increment = toNumber(raw.minimumBidIncrement ?? raw.bidIncrement ?? raw.bid_increment);
  const recentBids = raw.bids ?? raw.recentBids ?? raw.recent_bids;
  const certificateRaw =
    raw.inspectionCertificate ?? raw.inspection_certificate ?? null;

  return {
    ...raw,
    title: raw.title ?? raw.productName ?? raw.product_name,
    status: raw.status,
    currentHighestBid: currentPrice,
    minimumBidIncrement: increment,
    minimumNextBid: toNumber(raw.minimumNextBid ?? raw.minimum_next_bid),
    startingPrice: toNumber(raw.startingPrice ?? raw.starting_price),
    bidCount: toNumber(raw.bidCount ?? raw.bid_count) ?? 0,
    endTime: raw.endTime ?? raw.end_time ?? null,
    originalEndTime: raw.originalEndTime ?? raw.original_end_time ?? null,
    extensionCount: toNumber(raw.extensionCount ?? raw.extension_count) ?? 0,
    maxExtensions: toNumber(raw.maxExtensions ?? raw.max_extensions),
    endsInSeconds,
    endsAtMs: endsInSeconds !== undefined ? receivedAtMs + endsInSeconds * 1000 : undefined,
    isLeading: Boolean(raw.isLeading ?? raw.is_leading),
    buyNowPrice: toNumber(raw.buyNowPrice ?? raw.buy_now_price),
    reservePrice: toNumber(raw.reservePrice ?? raw.reserve_price),
    reserveMet: Boolean(raw.reserveMet ?? raw.reserve_met),
    depositRequired: Boolean(raw.depositRequired ?? raw.deposit_required),
    depositAmount: toNumber(raw.depositAmount ?? raw.deposit_amount),
    endedByBuyNow: Boolean(raw.endedByBuyNow ?? raw.ended_by_buy_now),
    myDepositStatus: raw.myDepositStatus ?? raw.my_deposit_status ?? 'NONE',
    bids: normalizeBidList(recentBids),
    inspectionCertificate: normalizeInspectionCertificate(certificateRaw),
  };
}

/**
 * Lấy thông tin chi tiết của một phiên đấu giá theo ID.
 * Tương ứng Backend: GET /api/v1/auctions/{id}
 * @param {string} auctionId
 */
export async function getAuctionDetail(auctionId) {
  if (!auctionId) {
    return { success: false, data: null };
  }

  const res = await request(`/auctions/${auctionId}`, {
    method: 'GET',
  });
  const receivedAt = Date.now();

  if (res && typeof res === 'object' && 'success' in res) {
    return { ...res, data: normalizeAuctionDetail(res.data, receivedAt) };
  }

  const payload = res?.data || res || null;
  return {
    success: Boolean(res),
    data: normalizeAuctionDetail(payload, receivedAt),
  };
}

/**
 * Lấy danh sách lượt đặt giá của phiên (mới nhất trước).
 * Tương ứng Backend: GET /api/v1/auctions/{id}/bids
 * @param {string} auctionId
 * @param {Object} [options]
 * @param {'TIME_DESC'|'AMOUNT_DESC'} [options.sort='TIME_DESC']
 * @param {number} [options.size=20]
 * @returns {Promise<Array>} danh sách đã chuẩn hóa
 */
export async function getAuctionBids(auctionId, { sort = 'TIME_DESC', size = 20 } = {}) {
  if (!auctionId) return [];

  const query = new URLSearchParams({ sort, size: String(size) });
  const res = await request(`/auctions/${auctionId}/bids?${query.toString()}`, {
    method: 'GET',
  });

  const items = res?.data?.items ?? res?.items ?? (Array.isArray(res?.data) ? res.data : []);
  return normalizeBidList(items);
}

/**
 * Gửi câu hỏi tới người bán / chuyên gia phụ trách lô đấu giá.
 * Tương ứng Backend: POST /api/v1/auctions/{id}/inquiries  body: { message }
 * @param {string} auctionId
 * @param {string} message
 */
export async function submitAuctionInquiry(auctionId, message) {
  const content = String(message || '').trim();
  if (!auctionId) throw new Error('Thiếu mã phiên đấu giá.');
  if (!content) throw new Error('Vui lòng nhập nội dung câu hỏi.');

  const res = await request(`/auctions/${auctionId}/inquiries`, {
    method: 'POST',
    body: JSON.stringify({ message: content }),
  });

  if (res && typeof res === 'object' && 'success' in res) {
    return res;
  }
  return { success: true, data: res?.data || res };
}

/**
 * Đặt giá thầu cho phiên đấu giá đang diễn ra.
 * Tương ứng Backend: POST /api/v1/auctions/{auctionId}/bids
 * @param {Object} params
 * @param {string} params.auctionId
 * @param {number} params.amount
 * @param {string} [params.idempotencyKey]
 */
export async function placeBid({ auctionId, amount, idempotencyKey }) {
  const key = idempotencyKey || `bid-key-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

  const res = await request(`/auctions/${auctionId}/bids`, {
    method: 'POST',
    headers: {
      'Idempotency-Key': key,
    },
    body: JSON.stringify({ amount }),
  });

  if (res && typeof res === 'object' && 'success' in res) {
    return res;
  }

  return {
    success: true,
    message: 'Đặt giá thành công',
    data: res?.data || res,
  };
}

/**
 * Mua ngay phiên đấu giá với giá buy_now_price.
 * @param {string} auctionId
 * @param {number} buyNowPrice
 */
export async function buyNowAuction(auctionId, buyNowPrice) {
  return placeBid({ auctionId, amount: buyNowPrice });
}

/**
 * Đặt cọc tham gia đấu giá (khóa số dư trong ví Escrow).
 * Tương ứng Backend: POST /api/v1/auctions/{auctionId}/deposits
 * @param {string} auctionId
 */
export async function depositAuction(auctionId) {
  if (!auctionId) throw new Error('Thiếu mã phiên đấu giá.');
  return request(`/auctions/${auctionId}/deposits`, {
    method: 'POST',
  });
}

/**
 * Lấy trạng thái đặt cọc của người dùng hiện tại đối với phiên đấu giá.
 * Tương ứng Backend: GET /api/v1/auctions/{auctionId}/deposits/me
 * @param {string} auctionId
 */
export async function getMyAuctionDeposit(auctionId) {
  if (!auctionId) return null;
  return request(`/auctions/${auctionId}/deposits/me`, {
    method: 'GET',
  });
}
