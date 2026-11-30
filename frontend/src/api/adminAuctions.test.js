import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as client from './client'
import {
  normalizeAdminAuction,
  fetchAdminAuctions,
  createAdminAuction,
  cancelAdminAuction,
  isActiveAdminAuction,
  getAdminAuctionSummary,
  reportAdminAuctionIncident,
} from './adminAuctions'

describe('Admin Auction APIs & Normalization (auction-service)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('serializes auction incident reports as JSON for the HTTP client', async () => {
    const report = { requestId: 'incident-request', type: 'SECURITY', priority: 'HIGH', subject: 'Review', description: 'Check bidding' }
    const request = vi.spyOn(client, 'request').mockResolvedValue({ ticketNumber: 'INC-1' })
    await expect(reportAdminAuctionIncident('auction-1', report)).resolves.toEqual({ ticketNumber: 'INC-1' })
    expect(request).toHaveBeenCalledWith('/admin/tickets/auction-incidents/auction-1', {
      method: 'POST',
      body: JSON.stringify(report),
    })
  })

  describe('normalizeAdminAuction', () => {
    it('returns null if input is falsy', () => {
      expect(normalizeAdminAuction(null)).toBeNull()
      expect(normalizeAdminAuction(undefined)).toBeNull()
    })

    it('correctly maps ACTIVE auction matching auction-service schema', () => {
      const raw = {
        id: '11111111-2222-3333-4444-555555555555',
        product_name_snapshot: 'Patek Philippe Nautilus 5711/1R',
        image_url_snapshot: 'https://images.example.com/patek.jpg',
        starting_price: 80000,
        current_price: 112500,
        bid_count: 24,
        status: 'ACTIVE',
        start_time: '2026-10-25T10:00:00Z',
        end_time: new Date(Date.now() + 3600000 * 4).toISOString(),
        seller_id: 'seller-uuid-1',
      }

      const normalized = normalizeAdminAuction(raw)

      expect(normalized.id).toBe('11111111-2222-3333-4444-555555555555')
      expect(normalized.title).toBe('Patek Philippe Nautilus 5711/1R')
      expect(normalized.image).toBe('https://images.example.com/patek.jpg')
      expect(normalized.status).toBe('live')
      expect(normalized.statusLabel).toBe('ĐANG DIỄN RA')
      expect(normalized.currentBid).toBe(112500)
      expect(normalized.currentBidFormatted).toBe('112.500 đ')
      expect(normalized.startingPrice).toBe(80000)
      expect(normalized.startPriceFormatted).toBe('80.000 đ')
      expect(normalized.bidCount).toBe(24)
      expect(normalized.timeStatus).toMatch(/Còn \d+g \d+p/)
    })

    it('correctly maps SCHEDULED auction to upcoming with Vietnamese status label', () => {
      const futureStart = new Date(Date.now() + 86400000 * 2).toISOString()
      const raw = {
        id: '22222222-2222-3333-4444-555555555555',
        product_name_snapshot: 'Rolex Daytona Platinum',
        starting_price: 50000,
        current_price: 50000,
        bid_count: 0,
        status: 'SCHEDULED',
        start_time: futureStart,
        end_time: new Date(Date.now() + 86400000 * 5).toISOString(),
      }

      const normalized = normalizeAdminAuction(raw)

      expect(normalized.status).toBe('upcoming')
      expect(normalized.statusLabel).toBe('SẮP DIỄN RA')
      expect(normalized.timeStatus).toMatch(/Mở sau \d+ ngày/)
    })

    it('correctly maps ENDED and SETTLED auctions', () => {
      const rawEnded = {
        id: '33333333-2222-3333-4444-555555555555',
        product_name_snapshot: 'Audemars Piguet Royal Oak',
        starting_price: 30000,
        current_price: 45000,
        status: 'ENDED',
      }
      const rawSettled = {
        id: '44444444-2222-3333-4444-555555555555',
        product_name_snapshot: 'Cartier Tank Americaine',
        starting_price: 15000,
        current_price: 18000,
        status: 'SETTLED',
      }

      expect(normalizeAdminAuction(rawEnded).status).toBe('ended')
      expect(normalizeAdminAuction(rawSettled).status).toBe('ended')
    })

    it('correctly maps CANCELLED and FAILED auctions', () => {
      const rawCancelled = {
        id: '55555555-2222-3333-4444-555555555555',
        status: 'CANCELLED',
      }
      const rawFailed = {
        id: '66666666-2222-3333-4444-555555555555',
        status: 'FAILED',
      }

      expect(normalizeAdminAuction(rawCancelled).status).toBe('cancelled')
      expect(normalizeAdminAuction(rawFailed).status).toBe('cancelled')
    })
  })

  describe('fetchAdminAuctions', () => {
    it('fetches real auctions from GET /admin/auctions and normalizes them', async () => {
      const mockRawList = [
        {
          id: 'auc-1',
          product_name_snapshot: 'Lot 1',
          current_price: 100,
          status: 'ACTIVE',
        },
        {
          id: 'auc-2',
          product_name_snapshot: 'Lot 2',
          current_price: 200,
          status: 'SCHEDULED',
        },
      ]

      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(mockRawList)

      const result = await fetchAdminAuctions()

      expect(requestSpy).toHaveBeenCalledWith('/admin/auctions', { method: 'GET' })
      expect(result).toHaveLength(2)
      expect(result[0].title).toBe('Lot 1')
      expect(result[0].status).toBe('live')
      expect(result[1].title).toBe('Lot 2')
      expect(result[1].status).toBe('upcoming')
    })

    it('supports response wrapped in { data: { items: [...] } }', async () => {
      const mockResponse = {
        data: {
          items: [
            {
              id: 'auc-nested',
              product_name_snapshot: 'Nested Lot',
              status: 'ACTIVE',
            },
          ],
        },
      }

      vi.spyOn(client, 'request').mockResolvedValue(mockResponse)

      const result = await fetchAdminAuctions()

      expect(result).toHaveLength(1)
      expect(result[0].title).toBe('Nested Lot')
    })

    it('returns empty array when backend returns empty data with no mock or localStorage fallback', async () => {
      vi.spyOn(client, 'request').mockResolvedValue({ items: [] })

      const result = await fetchAdminAuctions()

      expect(result).toEqual([])
    })
  })

  describe('createAdminAuction', () => {
    it('sends POST /admin/auctions with lot payload and normalizes response', async () => {
      const payload = {
        title: 'New Lot',
        startingPrice: 500,
        category: 'Watches',
      }

      const mockResponse = {
        data: {
          id: 'new-auc-uuid',
          product_name_snapshot: 'New Lot',
          starting_price: 500,
          current_price: 500,
          status: 'SCHEDULED',
        },
      }

      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(mockResponse)

      const result = await createAdminAuction(payload)

      expect(requestSpy).toHaveBeenCalledWith('/admin/auctions', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      expect(result.id).toBe('new-auc-uuid')
      expect(result.title).toBe('New Lot')
      expect(result.status).toBe('upcoming')
    })
  })

  describe('cancelAdminAuction', () => {
    it('calls POST /admin/auctions/{id}/cancel with cancel reason', async () => {
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({ success: true })

      await cancelAdminAuction('auc-cancel-123', 'Suspected fraud')

      expect(requestSpy).toHaveBeenCalledWith('/admin/auctions/auc-cancel-123/cancel', {
        method: 'POST',
        body: JSON.stringify({ reason: 'Suspected fraud' }),
      })
    })

    it('propagates error when POST /admin/auctions/{id}/cancel fails', async () => {
      vi.spyOn(client, 'request').mockRejectedValue(new Error('404 Not Found'))

      await expect(
        cancelAdminAuction('auc-fallback-123', 'Administrative order')
      ).rejects.toThrow('404 Not Found')
    })
  })

  describe('P1 snapshot normalization, SKU verbatim, active status, and summary helpers', () => {
    it('maps snake_case product_name, image_url, seller_name, sku_code verbatim and uses /placeholder-product.svg fallback', () => {
      const normalized = normalizeAdminAuction({
        id: 'auc-snap-1',
        product_name: 'HiFiMan Susvara Planar',
        image_url: null,
        seller_name: 'Audio Flagship Store',
        sku_code: 'PLANAR-STD-01',
        status: 'ACTIVE',
        end_time: new Date(Date.now() - 60000).toISOString(), // past client clock but persisted ACTIVE
      })

      expect(normalized.title).toBe('HiFiMan Susvara Planar')
      expect(normalized.productNameSnapshot).toBe('HiFiMan Susvara Planar')
      expect(normalized.image).toBe('/placeholder-product.svg')
      expect(normalized.imageUrlSnapshot).toBeNull()
      expect(normalized.sellerName).toBe('Audio Flagship Store')
      expect(normalized.seller.name).toBe('Audio Flagship Store')
      expect(normalized.sku).toBe('PLANAR-STD-01')
      expect(normalized.skuCode).toBe('PLANAR-STD-01')
      expect(normalized.status).toBe('live')
      expect(normalized.rawStatus).toBe('ACTIVE')
      expect(isActiveAdminAuction(normalized)).toBe(true)
    })

    it('attaches non-enumerable meta.summary and computes authoritative summary via getAdminAuctionSummary', async () => {
      vi.spyOn(client, 'request').mockResolvedValue({
        data: {
          items: [
            { id: '1', product_name: 'Lot A', status: 'ACTIVE', current_price: 1000000 },
          ],
          page: 1,
          size: 10,
          total_elements: 15,
          total_pages: 2,
          has_next: true,
          summary: {
            total_auctions: 15,
            active_count: 3,
            scheduled_count: 4,
            ended_count: 6,
            cancelled_count: 2,
            active_volume: 45000000,
          },
        },
      })

      const result = await fetchAdminAuctions()
      expect(result).toHaveLength(1)
      expect(result.meta?.summary?.active_count).toBe(3)
      expect(result.meta?.pagination?.totalElements).toBe(15)

      const summary = getAdminAuctionSummary(result)
      expect(summary.totalAuctions).toBe(15)
      expect(summary.activeCount).toBe(3)
      expect(summary.scheduledCount).toBe(4)
      expect(summary.endedCount).toBe(6)
      expect(summary.cancelledCount).toBe(2)
      expect(summary.activeVolume).toBe(45000000)
    })
  })
})
