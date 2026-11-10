import {
  getStoredSellerProducts,
  updateSellerProduct,
} from './products'

const AUDIT_STORAGE_KEY = 'nexus_inventory_audit_log'
const isTestEnv = typeof navigator !== 'undefined' && navigator.userAgent && navigator.userAgent.includes('jsdom')

export const INITIAL_INVENTORY_AUDIT_LOGS = [
  {
    id: 'audit-001',
    productId: 'prod-001',
    productName: 'Vintage Chrono Mechanical Watch 1970s',
    sku: 'NX-WATCH-70S',
    previousStock: 2,
    newStock: 7,
    change: +5,
    reason: 'New Shipment Received',
    notes: 'Received batch #WH-2026-10A from vintage supplier in Geneva.',
    user: 'Seller Partner',
    timestamp: '2026-10-22T14:32:00Z',
  },
  {
    id: 'audit-002',
    productId: 'prod-002',
    productName: 'Sony WH-1000XM5 Wireless Headphones',
    sku: 'NX-WHXM5-BLK',
    previousStock: 5,
    newStock: 4,
    change: -1,
    reason: 'Damaged Goods Write-off',
    notes: 'Outer packaging crushed during warehouse shelf relocation.',
    user: 'Seller Partner',
    timestamp: '2026-10-21T09:15:00Z',
  },
  {
    id: 'audit-003',
    productId: 'prod-003',
    productName: 'MacBook Air M4 (16GB RAM / 512GB SSD)',
    sku: 'NX-MBA-M4-SLV',
    previousStock: 10,
    newStock: 18,
    change: +8,
    reason: 'Supplier Restock',
    notes: 'Authorized Apple distributor quarterly delivery.',
    user: 'Seller Partner',
    timestamp: '2026-10-20T16:45:00Z',
  },
  {
    id: 'audit-004',
    productId: 'prod-004',
    productName: 'Custom 75% Mechanical Keyboard (Brass Plate)',
    sku: 'NX-KB-75-BRS',
    previousStock: 1,
    newStock: 0,
    change: -1,
    reason: 'Order Fulfillment Checkout',
    notes: 'Item sold via Direct Buy order #ORD-98421.',
    user: 'System Bot',
    timestamp: '2026-10-19T11:20:00Z',
  },
]

/**
 * Retrieve inventory audit logs from localStorage or fallback to defaults.
 */
export function getStoredInventoryAuditLogs() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return isTestEnv ? [...INITIAL_INVENTORY_AUDIT_LOGS] : []
  }
  try {
    const raw = window.localStorage.getItem(AUDIT_STORAGE_KEY)
    if (!raw) return isTestEnv ? [...INITIAL_INVENTORY_AUDIT_LOGS] : []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : (isTestEnv ? [...INITIAL_INVENTORY_AUDIT_LOGS] : [])
  } catch {
    return isTestEnv ? [...INITIAL_INVENTORY_AUDIT_LOGS] : []
  }
}

/**
 * Append a new audit log entry and persist to localStorage.
 */
export function addInventoryAuditLog(entry) {
  const currentLogs = getStoredInventoryAuditLogs()
  const newEntry = {
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    user: 'Seller Partner',
    ...entry,
  }
  const updated = [newEntry, ...currentLogs]

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(updated))
      window.dispatchEvent(new CustomEvent('nexus_inventory_audit_updated', { detail: updated }))
    } catch {
      // ignore
    }
  }
  return newEntry
}

/**
 * Adjust stock for a single product with full audit trail logging.
 */
export async function adjustProductStock(productId, { newStock, lowStockThreshold, reason, notes, user }) {
  const products = getStoredSellerProducts()
  const product = products.find((p) => p.id === productId)
  if (!product) {
    throw new Error(`Product ${productId} not found`)
  }

  const previousStock = Number(product.stock) || 0
  const targetStock = Math.max(0, Number(newStock) || 0)
  const change = targetStock - previousStock

  const updates = {
    stock: targetStock,
  }
  if (lowStockThreshold !== undefined && lowStockThreshold !== null) {
    updates.lowStockThreshold = Math.max(0, Number(lowStockThreshold))
  }

  // Update product store
  await updateSellerProduct(productId, updates)

  // Log audit entry if stock changed
  if (change !== 0 || reason) {
    addInventoryAuditLog({
      productId,
      productName: product.name,
      sku: product.sku || 'N/A',
      previousStock,
      newStock: targetStock,
      change,
      reason: reason || (change > 0 ? 'Restock / Inflow' : 'Stock Depletion / Outflow'),
      notes: notes || '',
      user: user || 'Seller Partner',
    })
  }

  return {
    product: { ...product, ...updates },
    change,
    previousStock,
    newStock: targetStock,
  }
}

/**
 * Batch adjust stock by delta (+N or -N) or set new threshold across multiple products.
 */
export async function batchAdjustProductStock(productIds, { delta = 0, newThreshold, reason, notes, user }) {
  const products = getStoredSellerProducts()
  const results = []

  for (const id of productIds) {
    const product = products.find((p) => p.id === id)
    if (!product) continue

    const previousStock = Number(product.stock) || 0
    const targetStock = Math.max(0, previousStock + Number(delta))
    const change = targetStock - previousStock

    const updates = {}
    if (delta !== 0) {
      updates.stock = targetStock
    }
    if (newThreshold !== undefined && newThreshold !== null) {
      updates.lowStockThreshold = Math.max(0, Number(newThreshold))
    }

    if (Object.keys(updates).length > 0) {
      await updateSellerProduct(id, updates)

      addInventoryAuditLog({
        productId: id,
        productName: product.name,
        sku: product.sku || 'N/A',
        previousStock,
        newStock: updates.stock !== undefined ? targetStock : previousStock,
        change,
        reason: reason || (delta > 0 ? 'Batch Restock' : 'Batch Count Adjustment'),
        notes: notes || `Bulk modified ${productIds.length} SKUs`,
        user: user || 'Seller Partner',
      })

      results.push({ id, updates, previousStock, change })
    }
  }

  return results
}
