import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as clientModule from './client'
import {
  normalizeOrderDetail,
  fetchOrderDetail,
  fetchOrders,
  cancelOrder,
  fetchSellerOrders,
  fetchSellerOrderDetail,
  updateSellerOrderStatus,
  fetchAdminOrders,
  fetchAdminOrderDetail,
  updateAdminOrderStatus,
} from './orders'

describe('orders API client', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('normalizes raw order data', () => {
    const raw = {
      orderId: 'uuid-123',
      orderNumber: 'ORD-2026-001',
      status: 'CONFIRMED',
      totalAmount: 150000,
    }
    const normalized = normalizeOrderDetail(raw)
    expect(normalized.id).toBe('uuid-123')
    expect(normalized.orderNumber).toBe('ORD-2026-001')
    expect(normalized.status).toBe('CONFIRMED')
  })

  it('fetchOrders calls /orders with query params', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      data: [{ orderId: 'ord-1', status: 'PENDING_PAYMENT' }],
    })

    const orders = await fetchOrders({ status: 'PENDING_PAYMENT', page: 2, limit: 10 })
    expect(spy).toHaveBeenCalledWith('/orders?status=PENDING_PAYMENT&page=2&limit=10', { method: 'GET' })
    expect(orders).toHaveLength(1)
    expect(orders[0].id).toBe('ord-1')
  })

  it('cancelOrder calls PATCH /orders/:id/cancel with reason', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      data: { orderId: 'ord-1', status: 'CANCELLED' },
    })

    const result = await cancelOrder('ord-1', 'Need to change address')
    expect(spy).toHaveBeenCalledWith('/orders/ord-1/cancel', {
      method: 'PATCH',
      body: JSON.stringify({ reason: 'Need to change address' }),
    })
    expect(result.status).toBe('CANCELLED')
  })

  it('fetchSellerOrders and updateSellerOrderStatus call seller endpoints', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      data: [{ orderId: 's-ord-1', status: 'PROCESSING' }],
    })

    const list = await fetchSellerOrders({ status: 'PROCESSING' })
    expect(spy).toHaveBeenCalledWith('/seller/orders?status=PROCESSING&page=1&limit=20', { method: 'GET' })
    expect(list).toHaveLength(1)

    spy.mockResolvedValueOnce({
      data: { orderId: 's-ord-1', status: 'SHIPPED' },
    })
    const updated = await updateSellerOrderStatus('s-ord-1', 'SHIPPED', 'In transit')
    expect(spy).toHaveBeenCalledWith('/seller/orders/s-ord-1/status', {
      method: 'PATCH',
      body: JSON.stringify({ status: 'SHIPPED', note: 'In transit' }),
    })
    expect(updated.status).toBe('SHIPPED')
  })

  it('fetchAdminOrders and updateAdminOrderStatus call admin endpoints', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      data: [{ orderId: 'adm-1', status: 'DELIVERED' }],
    })

    const list = await fetchAdminOrders()
    expect(spy).toHaveBeenCalledWith('/admin/orders?page=1&limit=20', { method: 'GET' })
    expect(list).toHaveLength(1)

    spy.mockResolvedValueOnce({
      data: { orderId: 'adm-1', status: 'REFUNDED' },
    })
    const updated = await updateAdminOrderStatus('adm-1', 'REFUNDED', 'Dispute refund')
    expect(spy).toHaveBeenCalledWith('/admin/orders/adm-1/status', {
      method: 'PATCH',
      body: JSON.stringify({ status: 'REFUNDED', note: 'Dispute refund' }),
    })
    expect(updated.status).toBe('REFUNDED')
  })
})