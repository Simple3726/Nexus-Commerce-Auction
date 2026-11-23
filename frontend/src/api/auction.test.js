import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as clientModule from './client'
import {
  isAuctionClosed,
  normalizeBid,
  normalizeInspectionCertificate,
  normalizeAuctionDetail,
  getAuctionDetail,
  getAuctionBids,
  getMyBids,
  getAuctionSettlement,
  submitAuctionInquiry,
} from './auction'

const RAW_DETAIL = {
  id: 'auc-1',
  product_name: 'Đồng hồ Aether Chrono-01',
  status: 'ACTIVE',
  current_price: 31250000,
  bid_increment: 500000,
  minimum_next_bid: 31750000,
  starting_price: 20000000,
  bid_count: 7,
  end_time: '2026-11-11T10:00:00Z',
  original_end_time: '2026-11-11T09:58:00Z',
  extension_count: 1,
  max_extensions: 2,
  ends_in_seconds: 120,
  is_leading: true,
  recent_bids: [
    {
      id: 'b-2',
      amount: 31250000,
      masked_bidder_name: 'Tr***am',
      is_mine: false,
      is_winning: true,
      placed_at: '2026-11-11T09:59:00Z',
    },
  ],
}

describe('auction API client', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('detects closed auction statuses', () => {
    expect(isAuctionClosed('ENDED')).toBe(true)
    expect(isAuctionClosed('settled')).toBe(true)
    expect(isAuctionClosed('ACTIVE')).toBe(false)
    expect(isAuctionClosed('SCHEDULED')).toBe(false)
    expect(isAuctionClosed(undefined)).toBe(false)
  })

  it('normalizes a bid history item into the cockpit shape', () => {
    const bid = normalizeBid({
      id: 'b-1',
      amount: '500000',
      masked_bidder_name: 'Le***an',
      is_mine: true,
      is_winning: false,
      placed_at: '2026-11-11T09:59:00Z',
    })

    expect(bid.id).toBe('b-1')
    expect(bid.amount).toBe(500000)
    expect(bid.bidderName).toBe('Le***an (Bạn)')
    expect(bid.isWinning).toBe(false)
    expect(bid.badge).toBe('Bị vượt giá')
    expect(bid.placedAt).toBe('2026-11-11T09:59:00Z')
  })

  it('normalizes server auction detail with anti-sniping extension data', () => {
    const detail = normalizeAuctionDetail(RAW_DETAIL, 1_000_000)

    expect(detail.title).toBe('Đồng hồ Aether Chrono-01')
    expect(detail.currentHighestBid).toBe(31250000)
    expect(detail.bidIncrement).toBe(500000)
    expect(detail.minimumBidIncrement).toBe(500000)
    expect(detail.minimumNextBid).toBe(31750000)
    expect(detail.bidCount).toBe(7)
    expect(detail.extensionCount).toBe(1)
    expect(detail.maxExtensions).toBe(2)
    expect(detail.endsInSeconds).toBe(120)
    expect(detail.endsAtMs).toBe(1_000_000 + 120 * 1000)
    expect(detail.endTime).toBe('2026-11-11T10:00:00Z')
    expect(detail.bids).toHaveLength(1)
    expect(detail.bids[0].badge).toBe('Dẫn đầu')
    expect(detail.inspectionCertificate).toBeNull()
  })

  it('returns null inspection certificate when missing and maps both naming styles', () => {
    expect(normalizeInspectionCertificate(null)).toBeNull()

    const cert = normalizeInspectionCertificate({
      certificate_code: 'NX-777',
      inspector_name: 'Hội đồng NEXUS',
      inspection_date: '2026-10-01',
      status: 'Đạt chuẩn',
    })
    expect(cert.certificateCode).toBe('NX-777')
    expect(cert.inspector).toBe('Hội đồng NEXUS')
    expect(cert.inspectionDate).toBe('2026-10-01')
    expect(cert.statusBadge).toBe('Đạt chuẩn')
    expect(cert.findings).toEqual([])

    const detail = normalizeAuctionDetail({
      ...RAW_DETAIL,
      inspectionCertificate: { certificateCode: 'NX-1' },
    })
    expect(detail.inspectionCertificate.certificateCode).toBe('NX-1')
  })

  it('getAuctionDetail unwraps the ApiResponse envelope and normalizes data', async () => {
    const spy = vi
      .spyOn(clientModule, 'request')
      .mockResolvedValue({ success: true, data: RAW_DETAIL })

    const res = await getAuctionDetail('auc-1')

    expect(spy).toHaveBeenCalledWith('/auctions/auc-1', { method: 'GET', noCache: true })
    expect(res.success).toBe(true)
    expect(res.data.currentHighestBid).toBe(31250000)
    expect(typeof res.data.endsAtMs).toBe('number')
  })

  it('getAuctionBids requests newest-first and normalizes the paged items', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      success: true,
      data: { items: RAW_DETAIL.recent_bids, page: 1, size: 20, total_elements: 1 },
    })

    const bids = await getAuctionBids('auc-1')

    expect(spy).toHaveBeenCalledWith('/auctions/auc-1/bids?sort=TIME_DESC&size=20', {
      method: 'GET',
      noCache: true,
    })
    expect(bids).toHaveLength(1)
    expect(bids[0].amount).toBe(31250000)
  })

  it('submitAuctionInquiry posts the trimmed message to /auctions/{id}/inquiries', async () => {
    const spy = vi
      .spyOn(clientModule, 'request')
      .mockResolvedValue({ success: true, data: { id: 'inq-1' } })

    const res = await submitAuctionInquiry('auc-1', '  Cho mình xin thêm ảnh vỏ  ')

    expect(spy).toHaveBeenCalledWith('/auctions/auc-1/inquiries', {
      method: 'POST',
      body: JSON.stringify({ message: 'Cho mình xin thêm ảnh vỏ' }),
    })
    expect(res.success).toBe(true)
  })

  it('submitAuctionInquiry rejects empty messages without calling the server', async () => {
    const spy = vi.spyOn(clientModule, 'request')

    await expect(submitAuctionInquiry('auc-1', '   ')).rejects.toThrow()
    await expect(submitAuctionInquiry('', 'xin chào')).rejects.toThrow()
    expect(spy).not.toHaveBeenCalled()
  })

  it('getMyBids fetches personal bid history and normalizes snake_case fields', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            id: 'bid-1',
            auction_id: 'auc-1',
            amount: 32000000,
            status: 'WINNING',
            is_winning: true,
            placed_at: '2026-11-11T10:00:00Z',
            product_name: 'Aether Chrono-01',
            current_price: 32000000,
          },
        ],
        page: 0,
        size: 10,
        total_elements: 1,
        total_pages: 1,
      },
    })

    const res = await getMyBids({ status: 'WINNING', page: 0, size: 10 })

    expect(spy).toHaveBeenCalledWith('/users/me/bids?page=0&size=10&status=WINNING', {
      method: 'GET',
    })
    expect(res.items).toHaveLength(1)
    expect(res.items[0].auctionId).toBe('auc-1')
    expect(res.items[0].productName).toBe('Aether Chrono-01')
    expect(res.items[0].isWinning).toBe(true)
    expect(res.totalElements).toBe(1)
  })

  it('getAuctionSettlement fetches and normalizes settlement response', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      success: true,
      data: {
        auction_id: 'auc-1',
        status: 'SETTLED',
        final_price: 35000000,
        masked_winner_name: 'Ng***an',
        is_winner: true,
        bid_count: 12,
        payment_status: 'PENDING',
        payment_deadline_at: '2026-11-12T10:00:00Z',
      },
    })

    const res = await getAuctionSettlement('auc-1')

    expect(spy).toHaveBeenCalledWith('/auctions/auc-1/settlement', { method: 'GET', noCache: true })
    expect(res.success).toBe(true)
    expect(res.data.finalPrice).toBe(35000000)
    expect(res.data.isWinner).toBe(true)
    expect(res.data.maskedWinnerName).toBe('Ng***an')
    expect(res.data.paymentStatus).toBe('PENDING')
  })

  it('normalizes unique_bidder_count, view_count and deduplicates (Bạn) suffix in normalizeBid', () => {
    const detail = normalizeAuctionDetail({
      ...RAW_DETAIL,
      bid_count: 14,
      unique_bidder_count: 3,
      view_count: 9,
    })
    expect(detail.bidCount).toBe(14)
    expect(detail.uniqueBidderCount).toBe(3)
    expect(detail.viewCount).toBe(9)
    expect(detail.bidIncrement).toBe(500000)

    const bid = normalizeBid({
      id: 'b-mine',
      bidder_id: 'u-1',
      masked_bidder_name: 'Le***an (Bạn)',
      is_mine: true,
      amount: 32000000,
    })
    expect(bid.bidderId).toBe('u-1')
    expect(bid.baseBidderName).toBe('Le***an')
    expect(bid.bidderName).toBe('Le***an (Bạn)')
  })
})

