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

/**
 * Lấy thông tin chi tiết của một phiên đấu giá theo ID.
 * @param {string} auctionId
 */
export async function getAuctionDetail(auctionId) {
  if (!auctionId) {
    return { success: false, data: null };
  }

  const res = await request(`/auctions/${auctionId}`, {
    method: 'GET',
  });

  if (res && typeof res === 'object' && 'success' in res) {
    return res;
  }

  return {
    success: Boolean(res),
    data: res?.data || res || null,
  };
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
