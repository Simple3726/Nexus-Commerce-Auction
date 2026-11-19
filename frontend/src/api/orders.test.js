import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as clientModule from './client'
import {
  ORDER_STATUS_TABS,
  canBuyerCancelOrder,
  canBuyerRequestRefund,
  canBuyerReviewOrder,
  normalizeStatusHistoryItem,
  normalizeOrderDetail,
  fetchOrderDetail,
  fetchOrders,
  cancelOrder,
  fetchSellerOrders,
  enrichOrderListWithCatalog,
  clearOrderCatalogCache,
  updateSellerOrderStatus,
  fetchAdminOrders,
  updateAdminOrderStatus,
  requestOrderRefund,
  submitProductReview,
  payOrderWithWallet,
} from './orders'

describe('orders API client', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('normalizes raw order data with GHN fulfillment, channel type, and audit history', () => {
    const raw = {
      orderId: 'uuid-123',
      orderNumber: 'ORD-2026-001',
      source: 'AUCTION',
      status: 'CONFIRMED',
      totalAmount: 150000,
      carrierCode: 'GHN',
      carrierServiceCode: '2',
      statusLockedByAdmin: false,
      statusHistory: [
        {
          historyId: 'h-1',
          oldStatus: 'PAID',
          newStatus: 'CONFIRMED',
          actorRole: 'SELLER',
          changedAt: '2026-11-07T10:00:00Z',
          note: 'Đã kiểm tra tồn kho',
        },
      ],
    }
    const normalized = normalizeOrderDetail(raw)
    expect(normalized.id).toBe('uuid-123')
    expect(normalized.orderNumber).toBe('ORD-2026-001')
    expect(normalized.status).toBe('CONFIRMED')
    expect(normalized.orderType).toBe('AUCTION_WIN')
    expect(normalized.orderTypeLabel).toBe('Đấu giá thắng')
    expect(normalized.trackingNumber).toBeNull()
    expect(normalized.carrier.provider).toBe('GHN Express')
    expect(normalized.carrier.trackingCode).toBeNull()
    expect(normalized.canCancel).toBe(true)
    expect(normalized.statusHistory).toHaveLength(1)
    expect(normalized.statusHistory[0].fromStatusLabel).toContain('Đã thanh toán')
    expect(normalized.statusHistory[0].toStatusLabel).toContain('Đã xác nhận')
    expect(normalized.statusHistory[0].actorRoleLabel).toBe('Người bán')
  })

  it('exposes all 8 fulfillment statuses in ORDER_STATUS_TABS and enforces canBuyerCancelOrder policy', () => {
    const tabIds = ORDER_STATUS_TABS.map((t) => t.id)
    expect(tabIds).toEqual([
      'ALL',
      'PENDING_PAYMENT',
      'PAID',
      'CONFIRMED',
      'PROCESSING',
      'SHIPPED',
      'DELIVERED',
      'CANCELLED',
      'REFUNDED',
    ])
    expect(canBuyerCancelOrder('CONFIRMED', false)).toBe(true)
    expect(canBuyerCancelOrder('PROCESSING', false)).toBe(true)
    expect(canBuyerCancelOrder('CONFIRMED', true)).toBe(false)
    expect(canBuyerCancelOrder('SHIPPED', false)).toBe(false)
    expect(canBuyerCancelOrder('DELIVERED', false)).toBe(false)

    expect(canBuyerReviewOrder('PENDING_PAYMENT', true)).toBe(false)
    expect(canBuyerReviewOrder('PAID', true)).toBe(false)
    expect(canBuyerReviewOrder('CONFIRMED', true)).toBe(false)
    expect(canBuyerReviewOrder('PROCESSING', true)).toBe(false)
    expect(canBuyerReviewOrder('SHIPPED', true)).toBe(false)
    expect(canBuyerReviewOrder('CANCELLED', true)).toBe(false)
    expect(canBuyerReviewOrder('DELIVERED', false)).toBe(false)
    expect(canBuyerReviewOrder('DELIVERED', true)).toBe(true)
    expect(canBuyerReviewOrder('COMPLETED', true)).toBe(true)

    expect(canBuyerRequestRefund('PROCESSING', true)).toBe(false)
    expect(canBuyerRequestRefund('SHIPPED', true)).toBe(false)
    expect(canBuyerRequestRefund('DELIVERED', false)).toBe(false)
    expect(canBuyerRequestRefund('DELIVERED', true)).toBe(true)
    expect(canBuyerRequestRefund('COMPLETED', true)).toBe(true)

    const hist = normalizeStatusHistoryItem({
      oldStatus: 'SHIPPED',
      newStatus: 'REFUNDED',
      actorRole: 'ADMIN',
      changedAt: '2026-11-07T12:00:00Z',
      note: 'Hòa giải khiếu nại',
    })
    expect(hist.actorRoleLabel).toBe('Trọng tài Admin')
    expect(hist.createdAt).toBe('2026-11-07T12:00:00Z')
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
      body: JSON.stringify({ status: 'REFUNDED', note: 'Dispute refund', resumeCarrierSync: false }),
    })
    expect(updated.status).toBe('REFUNDED')
  })

  it('parses serialized JSON shippingAddress strings and deduplicates ward/district segments', () => {
    const raw = {
      orderId: 'ord-json-addr',
      status: 'PENDING_PAYMENT',
      shippingAddress: JSON.stringify({
        city: 'Thành phố Hồ Chí Minh',
        ward: 'Phường Tăng Nhơn Phú',
        phone: '0369164703',
        street: 'Đường D2B',
        country: 'Vietnam',
        district: 'Phường Tăng Nhơn Phú',
        fullName: 'Khánh Văn',
      }),
    }

    const normalized = normalizeOrderDetail(raw)
    expect(normalized.destination.recipientName).toBe('Khánh Văn')
    expect(normalized.destination.phone).toBe('0369164703')
    expect(normalized.destination.addressLines).toEqual([
      'Đường D2B',
      'Phường Tăng Nhơn Phú, Thành phố Hồ Chí Minh',
    ])
    expect(normalized.shippingAddress).toBe(
      'Đường D2B, Phường Tăng Nhơn Phú, Thành phố Hồ Chí Minh'
    )
    expect(normalized.receiver.fullName).toBe('Khánh Văn')
    expect(normalized.receiver.phone).toBe('0369164703')
  })

  it('resolves real catalog product name and thumbnail when order item holds a generated SKU placeholder', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockImplementation(async (path) => {
      if (path === '/orders/ord-sku-1') {
        return {
          data: {
            orderId: 'ord-sku-1',
            status: 'PENDING_PAYMENT',
            items: [
              {
                orderItemId: 'item-1',
                productId: '30000001-4bea-6000-8000-000000000001',
                skuCode: 'SKU-30000001-4BEA60-V1',
                productName: 'Product - SKU-30000001-4bea60-V1',
                variantName: 'Phiên bản Tiêu chuẩn (Standard)',
                quantity: 1,
                unitPrice: 3200000,
              },
            ],
          },
        }
      }
      if (path === '/products/30000001-4bea-6000-8000-000000000001') {
        return {
          data: {
            id: '30000001-4bea-6000-8000-000000000001',
            name: 'Đồng hồ thông minh NEXUS Watch Series 5',
            thumbnail: 'https://cdn.nexus.io/watch-s5.jpg',
          },
        }
      }
      throw new Error(`Unexpected path: ${path}`)
    })

    const detail = await fetchOrderDetail('ord-sku-1')
    expect(spy).toHaveBeenCalledWith('/orders/ord-sku-1', { method: 'GET' })
    expect(spy).toHaveBeenCalledWith('/products/30000001-4bea-6000-8000-000000000001', { method: 'GET' })
    expect(detail.items[0].title).toBe('Đồng hồ thông minh NEXUS Watch Series 5')
    expect(detail.items[0].productName).toBe('Đồng hồ thông minh NEXUS Watch Series 5')
    expect(detail.items[0].orderItemId).toBe('item-1')
    expect(detail.items[0].image).toBe('https://cdn.nexus.io/watch-s5.jpg')
  })

  it('requestOrderRefund calls POST /orders/:id/refund and propagates backend errors without localStorage fallback', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValueOnce({
      data: { ticketId: 'DSP-NEW01', orderId: 'ord-1', status: 'OPEN' },
    })

    const res = await requestOrderRefund('ord-1', {
      reason: 'Sản phẩm bị hư hỏng',
      description: 'Vỡ hộp',
      refundMethod: 'NEXUS_ESCROW_WALLET',
    })

    expect(spy).toHaveBeenCalledWith('/orders/ord-1/refund', {
      method: 'POST',
      body: JSON.stringify({
        reason: 'Sản phẩm bị hư hỏng',
        description: 'Vỡ hộp',
        refundMethod: 'NEXUS_ESCROW_WALLET',
        items: [],
        bankDetails: null,
        proofPhotos: [],
      }),
    })
    expect(res.ticketId).toBe('DSP-NEW01')

    spy.mockRejectedValueOnce(new Error('Đơn hàng không đủ điều kiện hoàn tiền'))
    await expect(
      requestOrderRefund('ord-1', { reason: 'Hư hỏng', description: 'Chi tiết' })
    ).rejects.toThrow('Đơn hàng không đủ điều kiện hoàn tiền')
  })

  it('submitProductReview calls POST /reviews with CreateReviewRequest schema and validates orderItemId', async () => {
    await expect(submitProductReview({ rating: 5, comment: 'Tuyệt vời' })).rejects.toThrow(
      /orderItemId/i
    )

    const spy = vi.spyOn(clientModule, 'request').mockResolvedValueOnce({
      data: { reviewId: 'rev-1', orderItemId: 'oi-uuid-1', rating: 5 },
    })

    const result = await submitProductReview({
      orderItemId: 'oi-uuid-1',
      rating: 5,
      tags: ['Đúng mô tả 100%'],
      comment: 'Hàng đẹp chuẩn chỉnh',
      media: ['https://cdn.nexus.io/rev1.jpg'],
    })

    expect(spy).toHaveBeenCalledWith('/reviews', {
      method: 'POST',
      body: JSON.stringify({
        orderItemId: 'oi-uuid-1',
        rating: 5,
        comment: '[Đúng mô tả 100%] Hàng đẹp chuẩn chỉnh',
        imageUrls: ['https://cdn.nexus.io/rev1.jpg'],
      }),
    })
    expect(result.reviewId).toBe('rev-1')
  })

  it('extracts pending refundRequest from buyer statusHistory and blocks duplicate refund requests', () => {
    const normalized = normalizeOrderDetail({
      orderId: 'ord-refund-pending',
      status: 'DELIVERED',
      completedAt: new Date().toISOString(),
      statusHistory: [
        {
          historyId: 'h-refund-1',
          actorRole: 'BUYER',
          note: 'Yêu cầu hoàn tiền & tạo hồ sơ tranh chấp #DSP-1234ABCD: Hàng bị lỗi kỹ thuật',
          changedAt: '2026-11-17T10:00:00Z',
        },
      ],
    })

    expect(normalized.refundRequest).toEqual({
      ticketCode: 'DSP-1234ABCD',
      state: 'PENDING',
      stateLabel: 'Đang chờ xét duyệt trả hàng / hoàn tiền',
      reason: 'Hàng bị lỗi kỹ thuật',
      requestedAt: '2026-11-17T10:00:00Z',
    })
    expect(normalized.canRequestRefund).toBeUndefined()
  })

  it('fetchSellerOrders with skipCatalogEnrichment=true avoids N+1 /products/:id calls', async () => {
    clearOrderCatalogCache()
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValueOnce({
      data: [
        {
          orderId: 's-ord-skip-1',
          status: 'PAID',
          items: [
            {
              orderItemId: 'oi-1',
              productId: '30000001-0000-4000-8000-000000000001',
              productName: 'Bàn phím cơ Keychron Q1 Pro',
              productImageUrl: null,
            },
          ],
        },
      ],
    })

    const list = await fetchSellerOrders({ page: 1, limit: 100, skipCatalogEnrichment: true })
    expect(list).toHaveLength(1)
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledWith('/seller/orders?page=1&limit=100', { method: 'GET' })
  })

  it('enrichOrderListWithCatalog caches product lookups and avoids repeated failed calls', async () => {
    clearOrderCatalogCache()
    const spy = vi
      .spyOn(clientModule, 'request')
      .mockResolvedValueOnce({
        data: { name: 'Chuột Logitech G Pro', thumbnail: 'https://cdn.nexus.io/mouse.jpg' },
      })
      .mockRejectedValueOnce(new Error('401 Unauthorized'))

    const orders = [
      {
        id: 'ord-1',
        items: [
          { productId: 'prod-hit', title: 'Sản phẩm', image: null },
          { productId: 'prod-hit', title: 'Sản phẩm', image: null },
          { productId: 'prod-miss', title: 'Sản phẩm', image: null },
        ],
      },
    ]

    const first = await enrichOrderListWithCatalog(orders)
    expect(first[0].items[0].title).toBe('Chuột Logitech G Pro')
    expect(first[0].items[0].image).toBe('https://cdn.nexus.io/mouse.jpg')
    expect(spy).toHaveBeenCalledTimes(2)

    // Second call uses cached hit and cached failure without extra network calls
    await enrichOrderListWithCatalog(orders)
    expect(spy).toHaveBeenCalledTimes(2)
  })

  it('normalizes auctionDepositAmount and calls POST /orders/:id/pay-wallet via payOrderWithWallet', async () => {
    const normalized = normalizeOrderDetail({
      orderId: 'ord-auc-wallet-1',
      source: 'AUCTION',
      status: 'PENDING_PAYMENT',
      totalAmount: 3500000,
      auctionDepositAmount: 350000,
      paymentMethod: 'WALLET',
    })

    expect(normalized.auctionDepositAmount).toBe(350000)
    expect(normalized.financials.auctionDepositAmount).toBe(350000)
    expect(normalized.financials.paymentMethod).toBe('Ví NEXUS')

    const spy = vi.spyOn(clientModule, 'request').mockResolvedValueOnce({
      data: {
        orderId: 'ord-auc-wallet-1',
        source: 'AUCTION',
        status: 'PAID',
        totalAmount: 3500000,
        paymentMethod: 'WALLET',
      },
    })

    const paid = await payOrderWithWallet('ord-auc-wallet-1')
    expect(spy).toHaveBeenCalledWith('/orders/ord-auc-wallet-1/pay-wallet', {
      method: 'POST',
    })
    expect(paid.status).toBe('PAID')
    expect(paid.financials.paymentMethod).toBe('Ví NEXUS')
  })
})