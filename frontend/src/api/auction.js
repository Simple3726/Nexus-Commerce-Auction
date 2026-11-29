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
    const pageSize = params.size ?? 100;
    const buildQuery = (pageIndex) => {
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
      query.set('page', String(pageIndex));
      query.set('size', String(pageSize));
      return query;
    };

    const extractItems = (res) =>
      res?.items ||
      res?.data?.items ||
      (Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []);

    const firstRes = await request(`/auctions?${buildQuery(params.page ?? 0).toString()}`, {
      method: 'GET',
    });

    const firstItems = extractItems(firstRes);
    if (!Array.isArray(firstItems)) return [];

    // Fetch remaining pages automatically when caller requests all sessions (no explicit page)
    const totalPages = Number(firstRes?.total_pages ?? firstRes?.data?.total_pages ?? 1);
    if (params.page === undefined && totalPages > 1) {
      const restPromises = [];
      for (let p = 1; p < totalPages; p += 1) {
        restPromises.push(
          request(`/auctions?${buildQuery(p).toString()}`, { method: 'GET' })
            .then(extractItems)
            .catch(() => []),
        );
      }
      const restPages = await Promise.all(restPromises);
      return [
        ...firstItems,
        ...restPages.flatMap((pageItems) => (Array.isArray(pageItems) ? pageItems : [])),
      ];
    }

    return firstItems;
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
  const rawBaseName = raw.bidderName ?? raw.masked_bidder_name ?? raw.maskedBidderName ?? 'Ẩn danh';
  const cleanBase = String(rawBaseName).replace(/\s*\(Bạn\)\s*$/i, '').trim() || 'Ẩn danh';
  const bidderId = raw.bidderId ?? raw.bidder_id ?? null;

  return {
    ...raw,
    id: raw.id ?? `bid-${index}`,
    bidderId,
    baseBidderName: cleanBase,
    bidderName: isMine ? `${cleanBase} (Bạn)` : cleanBase,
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

  const title = raw.title ?? raw.productName ?? raw.product_name;
  const imageUrl = raw.imageUrl ?? raw.image_url ?? null;
  const normalizedImages = Array.isArray(raw.images) && raw.images.length > 0
    ? raw.images
        .map((img, idx) => {
          const url = typeof img === 'string' ? img : img?.url ?? img?.imageUrl ?? img?.image_url;
          if (!url) return null;
          return {
            url,
            title: (typeof img === 'object' && img?.title) || title || `Ảnh ${idx + 1}`,
            tag: (typeof img === 'object' && img?.tag) || (idx === 0 ? 'Góc chính' : `Góc ${idx + 1}`),
          };
        })
        .filter(Boolean)
    : imageUrl
      ? [{ url: imageUrl, title: title || 'Ảnh vật phẩm đấu giá', tag: 'Góc chính' }]
      : [];

  return {
    ...raw,
    slug: raw.slug ?? raw.auctionSlug ?? raw.auction_slug ?? null,
    productId: raw.productId ?? raw.product_id ?? null,
    sellerId: raw.sellerId ?? raw.seller_id ?? null,
    title,
    imageUrl,
    images: normalizedImages,
    status: raw.status,
    currentHighestBid: currentPrice,
    bidIncrement: increment,
    minimumBidIncrement: increment,
    minimumNextBid: toNumber(raw.minimumNextBid ?? raw.minimum_next_bid),
    startingPrice: toNumber(raw.startingPrice ?? raw.starting_price),
    bidCount: toNumber(raw.bidCount ?? raw.bid_count) ?? 0,
    uniqueBidderCount: toNumber(
      raw.uniqueBidderCount ?? raw.unique_bidder_count ?? raw.bidderCount ?? raw.bidder_count
    ),
    viewCount: toNumber(raw.viewCount ?? raw.view_count ?? raw.viewerCount ?? raw.viewer_count),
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
 * Lấy thông tin chi tiết của một phiên đấu giá theo ID hoặc SEO slug.
 * Tương ứng Backend: GET /api/v1/auctions/{idOrSlug}
 * @param {string} auctionIdOrSlug
 */
export async function getAuctionDetail(auctionIdOrSlug, { noCache = true } = {}) {
  if (!auctionIdOrSlug) {
    return { success: false, data: null };
  }

  const key = encodeURIComponent(String(auctionIdOrSlug).trim());
  const res = await request(`/auctions/${key}`, {
    method: 'GET',
    noCache,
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
 * Chuẩn hóa một lượt đặt giá cá nhân từ backend (UserBidItemResponse, snake_case).
 */
export function normalizeUserBid(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const status = String(raw.status ?? '').toUpperCase();
  const isWinning = Boolean(
    raw.isWinning ?? raw.is_winning ?? (status === 'WINNING' || status === 'WON')
  );

  return {
    ...raw,
    id: raw.id ?? `user-bid-${index}`,
    auctionId: raw.auctionId ?? raw.auction_id ?? null,
    auctionSlug: raw.auctionSlug ?? raw.auction_slug ?? raw.slug ?? null,
    amount: toNumber(raw.amount) ?? 0,
    status,
    isWinning,
    isMine: raw.isMine ?? raw.is_mine ?? true,
    placedAt: raw.placedAt ?? raw.placed_at ?? null,
    productName: raw.productName ?? raw.product_name ?? 'Phiên đấu giá',
    imageUrl: raw.imageUrl ?? raw.image_url ?? null,
    auctionStatus: raw.auctionStatus ?? raw.auction_status ?? null,
    currentPrice: toNumber(raw.currentPrice ?? raw.current_price) ?? 0,
    endTime: raw.endTime ?? raw.end_time ?? null,
    winnerId: raw.winnerId ?? raw.winner_id ?? null,
    finalPrice: toNumber(raw.finalPrice ?? raw.final_price),
    paymentDeadlineAt: raw.paymentDeadlineAt ?? raw.payment_deadline_at ?? null,
    paymentStatus: raw.paymentStatus ?? raw.payment_status ?? null,
  };
}

/**
 * Chuẩn hóa kết quả chốt phiên (AuctionSettlementResponse, snake_case).
 */
export function normalizeAuctionSettlement(raw) {
  if (!raw || typeof raw !== 'object') return null;

  return {
    ...raw,
    auctionId: raw.auctionId ?? raw.auction_id ?? null,
    productId: raw.productId ?? raw.product_id ?? null,
    skuId: raw.skuId ?? raw.sku_id ?? null,
    sellerId: raw.sellerId ?? raw.seller_id ?? null,
    productName: raw.productName ?? raw.product_name ?? null,
    imageUrl: raw.imageUrl ?? raw.image_url ?? null,
    status: raw.status ?? null,
    visibility: raw.visibility ?? null,
    finalPrice: toNumber(raw.finalPrice ?? raw.final_price),
    winnerId: raw.winnerId ?? raw.winner_id ?? null,
    maskedWinnerName: raw.maskedWinnerName ?? raw.masked_winner_name ?? null,
    isWinner: Boolean(raw.isWinner ?? raw.is_winner),
    bidCount: toNumber(raw.bidCount ?? raw.bid_count) ?? 0,
    settledAt: raw.settledAt ?? raw.settled_at ?? null,
    paymentDeadlineAt: raw.paymentDeadlineAt ?? raw.payment_deadline_at ?? null,
    paymentStatus: raw.paymentStatus ?? raw.payment_status ?? null,
  };
}

/**
 * Lấy danh sách lượt đặt giá của phiên (mới nhất trước).
 * Tương ứng Backend: GET /api/v1/auctions/{id}/bids
 * @param {string} auctionId
 * @param {Object} [options]
 * @param {'TIME_DESC'|'AMOUNT_DESC'} [options.sort='TIME_DESC']
 * @param {number} [options.page]
 * @param {number} [options.size=20]
 * @returns {Promise<Array>} danh sách đã chuẩn hóa
 */
export async function getAuctionBids(auctionId, { sort = 'TIME_DESC', page, size = 20, noCache = true } = {}) {
  if (!auctionId) return [];

  const query = new URLSearchParams({ sort, size: String(size) });
  if (page !== undefined && page !== null) {
    query.set('page', String(page));
  }
  const res = await request(`/auctions/${auctionId}/bids?${query.toString()}`, {
    method: 'GET',
    noCache,
  });

  const items = res?.data?.items ?? res?.items ?? (Array.isArray(res?.data) ? res.data : []);
  return normalizeBidList(items);
}

/**
 * Lấy lịch sử đặt giá cá nhân của người dùng hiện tại.
 * Tương ứng Backend: GET /api/v1/users/me/bids
 * @param {Object} [options]
 * @param {'WINNING'|'OUTBID'|'WON'|'LOST'} [options.status]
 * @param {number} [options.page=0]
 * @param {number} [options.size=10]
 */
export async function getMyBids({ status, page = 0, size = 10 } = {}) {
  const query = new URLSearchParams({ page: String(page), size: String(size) });
  if (status && status !== 'ALL') {
    query.set('status', status);
  }

  const res = await request(`/users/me/bids?${query.toString()}`, {
    method: 'GET',
  });

  const payload = res?.data ?? res ?? {};
  const rawItems = payload?.items ?? (Array.isArray(payload) ? payload : []);
  const items = rawItems.map((item, idx) => normalizeUserBid(item, idx)).filter(Boolean);

  return {
    items,
    page: toNumber(payload?.page) ?? page,
    size: toNumber(payload?.size) ?? size,
    totalElements: toNumber(payload?.totalElements ?? payload?.total_elements) ?? items.length,
    totalPages: toNumber(payload?.totalPages ?? payload?.total_pages) ?? 1,
  };
}

/**
 * Lấy thông tin chốt phiên / kết quả sau khi phiên đấu giá kết thúc.
 * Tương ứng Backend: GET /api/v1/auctions/{id}/settlement
 * @param {string} auctionId
 */
export async function getAuctionSettlement(auctionId, { noCache = true } = {}) {
  if (!auctionId) {
    return { success: false, data: null };
  }

  const res = await request(`/auctions/${auctionId}/settlement`, {
    method: 'GET',
    noCache,
  });

  const payload = res?.data ?? res ?? null;
  const normalized = normalizeAuctionSettlement(payload);

  if (res && typeof res === 'object' && 'success' in res) {
    return { ...res, data: normalized };
  }

  return {
    success: Boolean(normalized),
    data: normalized,
  };
}

export function normalizeAuctionInquiry(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    ...raw,
    id: raw.id ?? `inq-${index}`,
    auctionId: raw.auctionId ?? raw.auction_id ?? null,
    question: raw.question ?? raw.message ?? '',
    answer: raw.answer ?? null,
    status: raw.status ?? (raw.answer ? 'ANSWERED' : 'PENDING'),
    maskedSender:
      raw.maskedSender ?? raw.masked_sender ?? raw.masked_sender_name ?? raw.maskedSenderName ?? 'Người mua',
    createdAt: raw.createdAt ?? raw.created_at ?? null,
    answeredAt: raw.answeredAt ?? raw.answered_at ?? null,
  };
}

/**
 * Lấy danh sách câu hỏi & trả lời của phiên đấu giá.
 * Tương ứng Backend: GET /api/v1/auctions/{id}/inquiries
 */
export async function getAuctionInquiries(auctionId, { status, page = 0, size = 20 } = {}) {
  if (!auctionId) return [];
  const query = new URLSearchParams({ page: String(page), size: String(size) });
  if (status) query.set('status', status);

  const res = await request(`/auctions/${auctionId}/inquiries?${query.toString()}`, {
    method: 'GET',
  });
  const payload = res?.data ?? res ?? {};
  const rawItems = payload?.items ?? (Array.isArray(payload) ? payload : []);
  return rawItems.map((item, idx) => normalizeAuctionInquiry(item, idx)).filter(Boolean);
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
 * Seller trả lời câu hỏi của người mua trong phiên đấu giá.
 * Tương ứng Backend: PATCH /api/v1/auctions/{auctionId}/inquiries/{inquiryId}/answer
 */
export async function answerAuctionInquiry(auctionId, inquiryId, answer) {
  const content = String(answer || '').trim();
  if (!auctionId || !inquiryId) throw new Error('Thiếu mã phiên đấu giá hoặc mã câu hỏi.');
  if (!content) throw new Error('Vui lòng nhập nội dung trả lời.');

  const res = await request(`/auctions/${auctionId}/inquiries/${inquiryId}/answer`, {
    method: 'PATCH',
    body: JSON.stringify({ answer: content }),
  });
  const normalized = normalizeAuctionInquiry(res?.data ?? res);
  if (res && typeof res === 'object' && 'success' in res) {
    return { ...res, data: normalized };
  }
  return { success: true, data: normalized };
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
export async function getMyAuctionDeposit(auctionId, { noCache = true } = {}) {
  if (!auctionId) return null;
  return request(`/auctions/${auctionId}/deposits/me`, {
    method: 'GET',
    noCache,
  });
}
