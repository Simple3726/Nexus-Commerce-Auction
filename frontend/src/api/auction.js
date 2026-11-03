import { request } from './client';
import { mockAuctionDetail } from '../data/mockAuctionDetail';

const USE_MOCK = true;

export const MOCK_AUCTIONS_DISCOVERY = [
  {
    id: '7f000001-926d-1bf9-8192-6da5e82b0001',
    lotCode: 'LOT #4092',
    title: 'Aether Chrono-01 Flying Tourbillon (Prototype No. 1)',
    category: 'Watches',
    image: 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=800&q=80',
    status: 'LIVE',
    currentBid: 31250000,
    startingPrice: 25000000,
    reservePrice: 30000000,
    bidCount: 42,
    endsInSeconds: 342,
    sellerName: 'Geneva Vault Heritage',
    isReserveMet: true,
  },
  {
    id: 'auc-live-02',
    lotCode: 'LOT #4412',
    title: 'Rolex Submariner Date 126610LN (Unworn 2024 CPO Full Set)',
    category: 'Watches',
    image: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80',
    status: 'LIVE',
    currentBid: 56000000,
    startingPrice: 50000000,
    reservePrice: 70000000,
    bidCount: 18,
    endsInSeconds: 1240,
    sellerName: 'Zurich Chrono Trust',
    isReserveMet: false,
  },
  {
    id: 'auc-live-03',
    lotCode: 'LOT #4413',
    title: 'Hermès Birkin 25 Togo Gold Hardware (Store Fresh 2024)',
    category: 'Luxury Bags',
    image: 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=800&q=80',
    status: 'LIVE',
    currentBid: 125000000,
    startingPrice: 110000000,
    reservePrice: 120000000,
    bidCount: 34,
    endsInSeconds: 4320,
    sellerName: 'Maison Privée Paris',
    isReserveMet: true,
  },
  {
    id: 'auc-live-04',
    lotCode: 'LOT #4414',
    title: 'Patek Philippe Aquanaut 5167A-001 Stainless Steel',
    category: 'Watches',
    image: 'https://images.unsplash.com/photo-1547996160-71dfabb1d441?auto=format&fit=crop&w=800&q=80',
    status: 'LIVE',
    currentBid: 98000000,
    startingPrice: 85000000,
    reservePrice: 95000000,
    bidCount: 29,
    endsInSeconds: 780,
    sellerName: 'Monaco Timepieces',
    isReserveMet: true,
  },
  {
    id: 'auc-upcoming-01',
    lotCode: 'LOT #4501',
    title: 'Audemars Piguet Royal Oak Double Balance Wheel Openworked',
    category: 'Watches',
    image: 'https://images.unsplash.com/photo-1533139502658-0198f920d8e8?auto=format&fit=crop&w=800&q=80',
    status: 'UPCOMING',
    currentBid: 0,
    startingPrice: 145000000,
    reservePrice: 180000000,
    bidCount: 0,
    startsInSeconds: 86400,
    sellerName: 'Haute Horlogerie Geneva',
    isReserveMet: false,
  },
  {
    id: 'auc-upcoming-02',
    lotCode: 'LOT #4502',
    title: 'Bespoke Cyberpunk Mechanical Keyboard Brass CNC Prototype',
    category: 'Art & Collectibles',
    image: 'https://images.unsplash.com/photo-1618384887929-16ec33fab9ef?auto=format&fit=crop&w=800&q=80',
    status: 'UPCOMING',
    currentBid: 0,
    startingPrice: 12000000,
    reservePrice: 15000000,
    bidCount: 0,
    startsInSeconds: 172800,
    sellerName: 'Matrix Lab Bespoke',
    isReserveMet: false,
  },
  {
    id: 'auc-upcoming-03',
    lotCode: 'LOT #4503',
    title: 'Chanel Classic Flap Medium Quilted Caviar Leather',
    category: 'Luxury Bags',
    image: 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=800&q=80',
    status: 'UPCOMING',
    currentBid: 0,
    startingPrice: 65000000,
    reservePrice: 80000000,
    bidCount: 0,
    startsInSeconds: 259200,
    sellerName: 'Parisian Curations',
    isReserveMet: false,
  },
  {
    id: 'auc-ended-01',
    lotCode: 'LOT #4410',
    title: 'KAWS OriginalFake 4FT Companion Vinyl Sculpture 2007',
    category: 'Art & Collectibles',
    image: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=800&q=80',
    status: 'ENDED',
    currentBid: 280000000,
    startingPrice: 180000000,
    reservePrice: 250000000,
    bidCount: 63,
    sellerName: 'Tokyo Modern Arts',
    winningBidder: 'Collector #8821 (Verified VIP)',
    isReserveMet: true,
  },
  {
    id: 'auc-ended-02',
    lotCode: 'LOT #4409',
    title: 'Nike Air Jordan 1 High OG 1985 Chicago (Museum Grade)',
    category: 'Sneakers',
    image: 'https://images.unsplash.com/photo-1552346154-21d32810aba3?auto=format&fit=crop&w=800&q=80',
    status: 'ENDED',
    currentBid: 420000000,
    startingPrice: 200000000,
    reservePrice: 350000000,
    bidCount: 92,
    sellerName: 'Chicago Archive',
    winningBidder: 'Consignor Vault #104',
    isReserveMet: true,
  },
];

/**
 * Fetch discovery auction list with status, category, and price filters.
 * @param {Object} [params]
 * @param {string} [params.status='ALL'] - 'ALL' | 'LIVE' | 'UPCOMING' | 'ENDED'
 * @param {string} [params.category]
 * @param {string} [params.search]
 */
export async function getAuctionDiscoveryList(params = {}) {
  try {
    const query = new URLSearchParams();
    if (params.status && params.status !== 'ALL') query.set('status', params.status);
    if (params.category && params.category !== 'All Categories') query.set('category', params.category);
    if (params.search) query.set('q', params.search);

    const res = await request(`/auctions?${query.toString()}`, {
      method: 'GET',
    });

    const items =
      res?.items ||
      res?.data?.items ||
      (Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []);

    if (Array.isArray(items) && items.length > 0) {
      return items;
    }
  } catch (err) {
    console.info('Live auction endpoint offline, using discovery catalog:', err?.message || err);
  }

  // Resilient fallback to curated auctions
  return MOCK_AUCTIONS_DISCOVERY;
}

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
