import { request } from './client';
import { mockAuctionDetail } from '../data/mockAuctionDetail';

const USE_MOCK = true;

/**
 * Get auction details by ID.
 * @param {string} auctionId
 */
export async function getAuctionDetail(auctionId) {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    return {
      success: true,
      data: {
        ...mockAuctionDetail,
        id: auctionId || mockAuctionDetail.id,
      },
    };
  }

  return request(`/auctions/${auctionId}`, {
    method: 'GET',
  });
}

/**
 * Place a bid on an active auction.
 * Corresponds to Backend: POST /api/v1/auctions/{auctionId}/bids
 * @param {Object} params
 * @param {string} params.auctionId
 * @param {number} params.amount
 * @param {string} [params.idempotencyKey]
 */
export async function placeBid({ auctionId, amount, idempotencyKey }) {
  const key = idempotencyKey || `bid-key-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    
    // Validate minimum price
    if (amount <= mockAuctionDetail.currentHighestBid) {
      const minValid = mockAuctionDetail.currentHighestBid + mockAuctionDetail.minimumBidIncrement;
      const error = new Error(`Bid amount must exceed current highest bid. Minimum required bid: ${minValid.toLocaleString('vi-VN')} ₫`);
      error.status = 422;
      error.code = 'BID_TOO_LOW';
      throw error;
    }

    return {
      success: true,
      message: 'Bid placed successfully',
      data: {
        id: `bid-${Date.now()}`,
        auctionId,
        amount,
        placedAt: new Date().toISOString(),
        isHighest: true,
      },
    };
  }

  return request(`/auctions/${auctionId}/bids`, {
    method: 'POST',
    headers: {
      'Idempotency-Key': key,
    },
    body: JSON.stringify({ amount }),
  });
}
