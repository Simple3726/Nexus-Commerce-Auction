import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as client from './client'
import {
  getProductSalesStatsBatch,
  getProductSalesStatsQueued,
  clearProductSalesStatsCache,
} from './productSales'

const UUID_1 = '11111111-1111-4111-8111-111111111111'
const UUID_2 = '22222222-2222-4222-8222-222222222222'

describe('productSales API', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    clearProductSalesStatsCache()
  })

  it('returns empty Map for empty or invalid UUIDs without calling request', async () => {
    const spy = vi.spyOn(client, 'request')
    const res = await getProductSalesStatsBatch(['not-a-uuid', '', null])
    expect(res).toBeInstanceOf(Map)
    expect(res.size).toBe(0)
    expect(spy).not.toHaveBeenCalled()
  })

  it('fetches batch stats and fills missing products with 0', async () => {
    const spy = vi.spyOn(client, 'request').mockResolvedValueOnce({
      success: true,
      data: [{ productId: UUID_1, buyerCount: 5, soldQuantity: 18 }],
    })

    const map = await getProductSalesStatsBatch([UUID_1, UUID_2, UUID_1])
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledWith(
      `/orders/product-sales/batch?productIds=${encodeURIComponent(`${UUID_1},${UUID_2}`)}`,
      { method: 'GET', skipAuthRedirect: true }
    )
    expect(map.get(UUID_1)).toEqual({ productId: UUID_1, buyerCount: 5, soldQuantity: 18 })
    expect(map.get(UUID_2)).toEqual({ productId: UUID_2, buyerCount: 0, soldQuantity: 0 })
  })

  it('returns null gracefully when endpoint returns 404', async () => {
    vi.spyOn(client, 'request').mockRejectedValueOnce({ status: 404, message: 'Not Found' })
    const res = await getProductSalesStatsBatch([UUID_1])
    expect(res).toBeNull()
  })

  it('coalesces simultaneous queued calls into a single batch HTTP request', async () => {
    const spy = vi.spyOn(client, 'request').mockResolvedValueOnce({
      success: true,
      data: [
        { productId: UUID_1, buyerCount: 2, soldQuantity: 7 },
        { productId: UUID_2, buyerCount: 1, soldQuantity: 3 },
      ],
    })

    const [r1, r2] = await Promise.all([
      getProductSalesStatsQueued(UUID_1),
      getProductSalesStatsQueued(UUID_2),
    ])

    expect(spy).toHaveBeenCalledTimes(1)
    expect(r1.soldQuantity).toBe(7)
    expect(r2.soldQuantity).toBe(3)
  })
})
