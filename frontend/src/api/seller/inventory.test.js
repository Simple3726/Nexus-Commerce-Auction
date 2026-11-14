import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as clientModule from '../client'
import {
  normalizeInventoryItem,
  normalizeAuditLogEntry,
  getSellerInventory,
  adjustInventoryStock,
  batchAdjustInventoryStock,
  getInventoryAuditLogs,
} from './inventory'

describe('seller inventory API client', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear()
    }
  })

  it('normalizes snake_case and camelCase inventory SKU fields cleanly', () => {
    const item = normalizeInventoryItem({
      sku_id: 'sku-uuid-1',
      product_id: 'prod-uuid-1',
      sku_code: 'NX-WATCH-70S',
      product_name: 'Đồng hồ cơ cổ điển',
      variant_name: 'Dây da nâu',
      category_name: 'Đồng hồ',
      unit_price: 350000000,
      quantity_on_hand: 12,
      quantity_reserved: 3,
      low_stock_threshold: 4,
    })

    expect(item.skuId).toBe('sku-uuid-1')
    expect(item.id).toBe('sku-uuid-1')
    expect(item.productId).toBe('prod-uuid-1')
    expect(item.sku).toBe('NX-WATCH-70S')
    expect(item.name).toBe('Đồng hồ cơ cổ điển')
    expect(item.quantityOnHand).toBe(12)
    expect(item.quantityReserved).toBe(3)
    expect(item.quantityAvailable).toBe(9)
    expect(item.lowStockThreshold).toBe(4)
  })

  it('fetches GET /api/v1/seller/inventory without touching localStorage', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            skuId: 'sku-1',
            productId: 'prod-1',
            sku: 'NX-1',
            productName: 'Tai nghe Sony',
            quantityOnHand: 8,
            quantityReserved: 2,
            lowStockThreshold: 5,
            displayPrice: 5000000,
          },
        ],
        page: 1,
        size: 20,
        totalElements: 1,
        totalPages: 1,
      },
    })

    const res = await getSellerInventory({ status: 'LOW_STOCK', search: 'Sony' })

    expect(spy).toHaveBeenCalledWith('/seller/inventory', {
      method: 'GET',
      params: { status: 'LOW_STOCK', search: 'Sony' },
    })
    expect(res.items).toHaveLength(1)
    expect(res.items[0].quantityOnHand).toBe(8)
    expect(res.items[0].quantityReserved).toBe(2)
    expect(res.items[0].lowStockThreshold).toBe(5)
    expect(window.localStorage.length).toBe(0)
  })

  it('posts POST /api/v1/seller/inventory/adjust with exact { skuId, newStock, reason, notes }', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      success: true,
      data: {
        skuId: 'sku-1',
        quantityOnHand: 25,
        quantityReserved: 2,
        lowStockThreshold: 5,
        previousStock: 8,
        newStock: 25,
      },
    })

    const result = await adjustInventoryStock({
      skuId: 'sku-1',
      newStock: 25,
      reason: 'Nhập lô hàng mới',
      notes: 'Phiếu #PN-01',
    })

    expect(spy).toHaveBeenCalledWith('/seller/inventory/adjust', {
      method: 'POST',
      body: JSON.stringify({
        skuId: 'sku-1',
        newStock: 25,
        reason: 'Nhập lô hàng mới',
        notes: 'Phiếu #PN-01',
      }),
    })
    expect(result.newStock).toBe(25)
    expect(result.previousStock).toBe(8)
    expect(window.localStorage.getItem('nexus_inventory_audit_log')).toBeNull()
  })

  it('posts POST /api/v1/seller/inventory/batch-adjust with { items: [{ skuId, delta, reason }] }', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      success: true,
      data: [
        { skuId: 'sku-1', quantityOnHand: 18, quantityReserved: 1, lowStockThreshold: 5 },
        { skuId: 'sku-2', quantityOnHand: 14, quantityReserved: 0, lowStockThreshold: 10 },
      ],
    })

    const updated = await batchAdjustInventoryStock([
      { skuId: 'sku-1', delta: 10, reason: 'Nhập bổ sung' },
      { skuId: 'sku-2', delta: 10, reason: 'Nhập bổ sung' },
    ])

    expect(spy).toHaveBeenCalledWith('/seller/inventory/batch-adjust', {
      method: 'POST',
      body: JSON.stringify({
        items: [
          { skuId: 'sku-1', delta: 10, reason: 'Nhập bổ sung' },
          { skuId: 'sku-2', delta: 10, reason: 'Nhập bổ sung' },
        ],
      }),
    })
    expect(updated).toHaveLength(2)
    expect(updated[0].quantityOnHand).toBe(18)
  })

  it('fetches paginated GET /api/v1/seller/inventory/audit-logs for Inflow/Outflow/Damaged/Restock', async () => {
    const spy = vi.spyOn(clientModule, 'request').mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            id: 'log-1',
            skuId: 'sku-1',
            sku: 'NX-1',
            productName: 'Tai nghe Sony',
            movementType: 'Damaged',
            previousStock: 10,
            newStock: 8,
            change: -2,
            reason: 'Xuất hủy hàng hư hỏng',
            notes: 'Vỡ hộp',
            actorName: 'Quản lý kho',
            createdAt: '2026-11-11T09:00:00Z',
          },
          {
            id: 'log-2',
            skuId: 'sku-2',
            sku: 'NX-2',
            productName: 'Keychron Q1',
            movementType: 'Restock',
            previousStock: 0,
            newStock: 20,
            change: 20,
            reason: 'Nhập kho hàng loạt',
            createdAt: '2026-11-11T08:00:00Z',
          },
        ],
        page: 2,
        size: 10,
        totalElements: 12,
        totalPages: 2,
      },
    })

    const logsRes = await getInventoryAuditLogs({
      page: 2,
      size: 10,
      type: 'Damaged',
      search: 'Sony',
    })

    expect(spy).toHaveBeenCalledWith('/seller/inventory/audit-logs', {
      method: 'GET',
      params: { page: 2, size: 10, type: 'Damaged', search: 'Sony' },
    })
    expect(logsRes.page).toBe(2)
    expect(logsRes.totalPages).toBe(2)
    expect(logsRes.totalElements).toBe(12)
    expect(logsRes.items[0].movementType).toBe('DAMAGED')
    expect(logsRes.items[1].movementType).toBe('RESTOCK')

    const inferredOutflow = normalizeAuditLogEntry({
      id: 'log-3',
      change: -3,
      reason: 'Order Fulfillment',
    })
    expect(inferredOutflow.movementType).toBe('OUTFLOW')
  })
})

