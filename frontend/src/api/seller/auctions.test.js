import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as clientModule from '../client'
import {
  getSellerAuctions,
  createSellerAuction,
  updateSellerAuction,
  cancelSellerAuction,
  normalizeSellerAuction,
} from './auctions'

describe('seller auctions API client', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('normalizes snake_case AuctionResponse with server status and permissions', () => {
    const now = Date.UTC(2026, 10, 11, 10, 0, 0)
    const scheduled = normalizeSellerAuction(
      {
        id: '11111111-1111-1111-1111-111111111111',
        product_id: 'prod-1',
        sku_id: 'sku-1',
        product_name: 'Patek Nautilus',
        image_url: 'https://cdn.nexus.io/patek.jpg',
        starting_price: 500000000,
        bid_increment: 5000000,
        reserve_price: 600000000,
        current_price: 0,
        bid_count: 0,
        status: 'SCHEDULED',
        visibility: 'RESTRICTED',
        allowed_bidder_ids: ['u-1'],
        start_time: new Date(now + 3600 * 1000).toISOString(),
        end_time: new Date(now + 7200 * 1000).toISOString(),
      },
      now
    )

    expect(scheduled.status).toBe('UPCOMING')
    expect(scheduled.rawStatus).toBe('SCHEDULED')
    expect(scheduled.canEdit).toBe(true)
    expect(scheduled.canCancel).toBe(true)
    expect(scheduled.timeRemainingSeconds).toBe(3600)
    expect(scheduled.visibility).toBe('RESTRICTED')
    expect(scheduled.allowedBidderIds).toEqual(['u-1'])
  })

  it('calls GET /seller/auctions with pagination & mapped status via request client', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            id: 'auc-uuid-1',
            product_name: 'Rolex Submariner',
            sku_id: 'sku-1',
            starting_price: 100000000,
            bid_increment: 2000000,
            current_price: 110000000,
            bid_count: 3,
            status: 'ACTIVE',
            end_time: new Date(Date.now() + 3600000).toISOString(),
          },
        ],
        page: 2,
        size: 10,
        total_elements: 15,
        total_pages: 2,
        has_next: false,
      },
    })

    const list = await getSellerAuctions({ page: 1, size: 10, status: 'LIVE', keyword: 'Rolex' })

    expect(spy).toHaveBeenCalledWith('/seller/auctions', {
      method: 'GET',
      params: { page: 1, size: 10, status: 'ACTIVE', keyword: 'Rolex' },
    })
    expect(Array.isArray(list)).toBe(true)
    expect(list).toHaveLength(1)
    expect(list[0].status).toBe('LIVE')
    expect(list.pagination).toEqual({
      page: 1,
      size: 10,
      totalElements: 15,
      totalPages: 2,
      hasNext: false,
    })
  })

  it('fetches all statuses and filters terminal states client-side when status=ENDED', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      success: true,
      data: {
        items: [
          { id: 'auc-live', product_name: 'Live Watch', status: 'ACTIVE', starting_price: 1000000, bid_increment: 50000 },
          { id: 'auc-completed', product_name: 'Completed Watch', status: 'COMPLETED', starting_price: 2000000, current_price: 2500000, bid_increment: 50000, bid_count: 3 },
          { id: 'auc-settled', product_name: 'Settled Watch', status: 'SETTLED', starting_price: 3000000, current_price: 3500000, bid_increment: 50000, bid_count: 4 },
          { id: 'auc-cancelled', product_name: 'Cancelled Watch', status: 'CANCELLED', starting_price: 1500000, bid_increment: 50000, bid_count: 0 },
        ],
        page: 1,
        size: 50,
        total_elements: 4,
        total_pages: 1,
        has_next: false,
      },
    })

    const list = await getSellerAuctions({ page: 0, size: 10, status: 'ENDED' })

    expect(spy).toHaveBeenCalledWith('/seller/auctions', {
      method: 'GET',
      params: { page: 0, size: 50 },
    })
    expect(list.map((i) => i.id)).toEqual(['auc-completed', 'auc-settled', 'auc-cancelled'])
    expect(list.every((i) => i.status === 'ENDED')).toBe(true)
  })

  it('calls POST /seller/auctions with all configured fields', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      success: true,
      data: {
        id: 'server-auc-999',
        sku_id: 'sku-uuid-1',
        product_id: 'prod-uuid-1',
        product_name: 'Rolex Submariner',
        starting_price: 50000000,
        bid_increment: 1000000,
        status: 'SCHEDULED',
      },
    })

    const created = await createSellerAuction({
      productId: 'prod-uuid-1',
      skuId: 'sku-uuid-1',
      productName: 'Rolex Submariner',
      imageUrl: 'https://cdn.nexus.io/rolex.jpg',
      startingPrice: 50000000,
      bidIncrement: 1000000,
      reservePrice: 65000000,
      startTime: '2026-11-12T10:00:00.000Z',
      endTime: '2026-11-13T10:00:00.000Z',
      visibilityType: 'RESTRICTED',
      allowedBidderIds: ['bidder-1', 'bidder-2'],
      inspectionCertificate: { certificateCode: 'NX-999', inspector: 'Hội đồng NEXUS' },
    })

    expect(spy).toHaveBeenCalledWith('/seller/auctions', {
      method: 'POST',
      body: JSON.stringify({
        product_id: 'prod-uuid-1',
        sku_id: 'sku-uuid-1',
        starting_price: 50000000,
        bid_increment: 1000000,
        visibility: 'RESTRICTED',
        start_time: '2026-11-12T10:00:00.000Z',
        end_time: '2026-11-13T10:00:00.000Z',
        product_name: 'Rolex Submariner',
        image_url: 'https://cdn.nexus.io/rolex.jpg',
        allowed_bidder_ids: ['bidder-1', 'bidder-2'],
        reserve_price: 65000000,
        inspection_certificate: { certificateCode: 'NX-999', inspector: 'Hội đồng NEXUS' },
      }),
    })
    expect(created.id).toBe('server-auc-999')
  })

  it('calls PUT /seller/auctions/{id} to update pre-start configuration', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      success: true,
      data: { id: 'auc-1', starting_price: 60000000, status: 'SCHEDULED' },
    })

    const updated = await updateSellerAuction('auc-1', {
      startingPrice: 60000000,
      bidIncrement: 2000000,
      startTime: '2026-11-12T12:00:00.000Z',
      endTime: '2026-11-13T12:00:00.000Z',
      visibilityType: 'PUBLIC',
    })

    expect(spy).toHaveBeenCalledWith('/seller/auctions/auc-1', {
      method: 'PUT',
      body: JSON.stringify({
        starting_price: 60000000,
        bid_increment: 2000000,
        start_time: '2026-11-12T12:00:00.000Z',
        end_time: '2026-11-13T12:00:00.000Z',
        visibility: 'PUBLIC',
        allowed_bidder_ids: [],
      }),
    })
    expect(updated.startingPrice).toBe(60000000)
  })

  it('calls POST /seller/auctions/{id}/cancel with reason and rejects empty reason', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      success: true,
      data: { id: 'auc-1', status: 'CANCELLED', cancel_reason: 'Hết hàng tại kho' },
    })

    await expect(cancelSellerAuction('auc-1', '   ')).rejects.toThrow()
    expect(spy).not.toHaveBeenCalled()

    const cancelled = await cancelSellerAuction('auc-1', 'Hết hàng tại kho')
    expect(spy).toHaveBeenCalledWith('/seller/auctions/auc-1/cancel', {
      method: 'POST',
      body: JSON.stringify({ reason: 'Hết hàng tại kho' }),
    })
    expect(cancelled.isCancelled).toBe(true)
  })

  it('normalizes and submits optional settings: buy now, reserve price, and deposit', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      success: true,
      data: {
        id: 'opt-auc-1',
        starting_price: 100000000,
        bid_increment: 2000000,
        buy_now_price: 200000000,
        reserve_price: 150000000,
        reserve_met: true,
        deposit_required: true,
        deposit_amount: 10000000,
        ended_by_buy_now: false,
        status: 'SCHEDULED',
      },
    })

    const created = await createSellerAuction({
      productId: 'prod-1',
      skuId: 'sku-1',
      startingPrice: 100000000,
      bidIncrement: 2000000,
      buyNowPrice: 200000000,
      reservePrice: 150000000,
      depositRequired: true,
      depositAmount: 10000000,
      startTime: '2026-11-12T10:00:00.000Z',
      endTime: '2026-11-13T10:00:00.000Z',
    })

    expect(created.buyNowPrice).toBe(200000000)
    expect(created.reservePrice).toBe(150000000)
    expect(created.isReserveMet).toBe(true)
    expect(created.depositRequired).toBe(true)
    expect(created.depositAmount).toBe(10000000)
    expect(created.endedByBuyNow).toBe(false)
    expect(spy).toHaveBeenCalled()
  })
})

