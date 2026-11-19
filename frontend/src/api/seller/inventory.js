import { request } from '../client'

export const INVENTORY_MOVEMENT_TYPES = ['Inflow', 'Outflow', 'Damaged', 'Restock']

export const MOVEMENT_TYPE_META = {
  INFLOW: { label: 'Nhập kho (Inflow)', tone: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  OUTFLOW: { label: 'Xuất kho (Outflow)', tone: 'bg-sky-100 text-sky-800 border-sky-200' },
  DAMAGED: { label: 'Hư hỏng (Damaged)', tone: 'bg-rose-100 text-rose-800 border-rose-200' },
  RESTOCK: { label: 'Bổ sung (Restock)', tone: 'bg-amber-100 text-amber-800 border-amber-200' },
}

function toNumber(value, fallback = undefined) {
  if (value === null || value === undefined || value === '') return fallback
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function resolveMovementType(raw) {
  const rawType = raw.movementType ?? raw.movement_type ?? raw.type
  if (rawType) {
    const key = String(rawType).trim().toUpperCase()
    if (MOVEMENT_TYPE_META[key]) return key
  }
  const delta = toNumber(raw.change ?? raw.delta ?? raw.quantityDelta ?? raw.quantity_delta, 0)
  const reason = String(raw.reason || '').toLowerCase()
  if (reason.includes('damage') || reason.includes('hư hỏng') || reason.includes('hủy')) {
    return 'DAMAGED'
  }
  if (reason.includes('restock') || reason.includes('bổ sung') || reason.includes('nhập kho hàng loạt')) {
    return 'RESTOCK'
  }
  return delta >= 0 ? 'INFLOW' : 'OUTFLOW'
}

export function normalizeInventoryItem(raw) {
  if (!raw || typeof raw !== 'object') return null
  const skuId = raw.skuId ?? raw.sku_id ?? raw.id
  const quantityOnHand = Math.max(
    0,
    toNumber(raw.quantityOnHand ?? raw.quantity_on_hand ?? raw.stock, 0)
  )
  const quantityReserved = Math.max(
    0,
    toNumber(raw.quantityReserved ?? raw.quantity_reserved ?? raw.reserved, 0)
  )
  const lowStockThreshold = Math.max(
    0,
    toNumber(raw.lowStockThreshold ?? raw.low_stock_threshold, 5)
  )
  const quantityAvailable = Math.max(
    0,
    toNumber(
      raw.quantityAvailable ?? raw.quantity_available ?? raw.availableStock ?? raw.available_stock,
      quantityOnHand - quantityReserved
    )
  )

  return {
    ...raw,
    id: skuId,
    skuId,
    productId: raw.productId ?? raw.product_id ?? null,
    sku: raw.sku ?? raw.skuCode ?? raw.sku_code ?? '',
    name: raw.productName ?? raw.product_name ?? raw.name ?? raw.title ?? 'Sản phẩm',
    variantName: raw.variantName ?? raw.variant_name ?? '',
    category: raw.categoryName ?? raw.category_name ?? raw.category ?? 'Chung',
    thumbnail: raw.thumbnail ?? raw.imageUrl ?? raw.image_url ?? raw.images?.[0] ?? null,
    displayPrice: toNumber(raw.displayPrice ?? raw.display_price ?? raw.unitPrice ?? raw.unit_price ?? raw.price, 0),
    quantityOnHand,
    quantityReserved,
    quantityAvailable,
    lowStockThreshold,
    stock: quantityOnHand,
  }
}

/**
 * Số lượng thực sự có thể bán cho người mua = tồn thực tế (on-hand) − đang giữ (reserved) − không khả dụng.
 * Đây chính là con số buyer nhìn thấy (fulfillment `quantity_available`), nên mọi trạng thái
 * "Còn hàng / Sắp hết / Hết hàng" phía seller phải dựa trên giá trị này thay vì on-hand.
 */
export function getAvailableStock(item) {
  if (!item || typeof item !== 'object') return 0
  const serverAvailable = toNumber(
    item.quantityAvailable ?? item.quantity_available ?? item.availableStock ?? item.available_stock
  )
  if (serverAvailable !== undefined) return Math.max(0, serverAvailable)
  const onHand = toNumber(item.quantityOnHand ?? item.quantity_on_hand ?? item.stock, 0)
  const reserved = toNumber(item.quantityReserved ?? item.quantity_reserved ?? item.reserved, 0)
  return Math.max(0, onHand - reserved)
}

/**
 * Trả về bản sao của item sau khi on-hand thay đổi, giữ `quantityAvailable` đồng bộ
 * (available mới = available cũ + chênh lệch on-hand).
 */
export function withAdjustedOnHand(item, newOnHand) {
  if (!item || typeof item !== 'object') return item
  const prevOnHand = toNumber(item.quantityOnHand ?? item.stock, 0)
  const nextOnHand = Math.max(0, toNumber(newOnHand, prevOnHand))
  const prevAvailable = getAvailableStock(item)
  return {
    ...item,
    quantityOnHand: nextOnHand,
    stock: nextOnHand,
    quantityAvailable: Math.max(0, prevAvailable + (nextOnHand - prevOnHand)),
  }
}

/**
 * Tải toàn bộ tồn kho của seller (tự động duyệt qua mọi trang).
 * Backend mặc định chỉ trả 10 dòng/trang nên không thể gọi getSellerInventory() trần.
 */
export async function fetchAllSellerInventoryPages(fetchPage, { pageSize = 100, maxPages = 50 } = {}) {
  const all = []
  const seen = new Set()
  for (let page = 1; page <= maxPages; page += 1) {
    const res = await fetchPage({ page, size: pageSize })
    const items = Array.isArray(res?.items) ? res.items : []
    for (const it of items) {
      const key = it?.skuId ?? it?.id
      if (key && seen.has(String(key))) continue
      if (key) seen.add(String(key))
      all.push(it)
    }
    const totalPages = Number(res?.totalPages) || 1
    if (items.length === 0 || page >= totalPages) break
  }
  return all
}

export function normalizeAuditLogEntry(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null
  const previousStock = toNumber(
    raw.previousStock ?? raw.previous_stock ?? raw.quantityBefore ?? raw.quantity_before,
    0
  )
  const newStock = toNumber(
    raw.newStock ?? raw.new_stock ?? raw.quantityAfter ?? raw.quantity_after,
    previousStock
  )
  const change = toNumber(
    raw.change ?? raw.delta ?? raw.quantityDelta ?? raw.quantity_delta,
    newStock - previousStock
  )

  return {
    ...raw,
    id: raw.id ?? raw.auditId ?? raw.audit_id ?? `audit-${index}`,
    skuId: raw.skuId ?? raw.sku_id ?? null,
    productId: raw.productId ?? raw.product_id ?? null,
    productName: raw.productName ?? raw.product_name ?? raw.name ?? 'Sản phẩm',
    sku: raw.sku ?? raw.skuCode ?? raw.sku_code ?? 'N/A',
    movementType: resolveMovementType(raw),
    previousStock,
    newStock,
    change,
    reason: raw.reason ?? '',
    notes: raw.notes ?? raw.note ?? '',
    user: raw.user ?? raw.actorName ?? raw.actor_name ?? raw.createdBy ?? raw.created_by ?? 'Đối tác bán hàng',
    timestamp: raw.timestamp ?? raw.createdAt ?? raw.created_at ?? null,
  }
}

/**
 * Lấy danh sách tồn kho SKU của người bán từ Backend.
 * Endpoint: GET /api/v1/seller/inventory
 */
export async function getSellerInventory(params = {}) {
  const cleanParams = {}
  if (params.status && params.status !== 'ALL') cleanParams.status = params.status
  if (params.category && params.category !== 'ALL_CATEGORIES') cleanParams.category = params.category
  if (params.search && params.search.trim()) cleanParams.search = params.search.trim()
  if (params.page !== undefined) cleanParams.page = params.page
  if (params.size !== undefined) cleanParams.size = params.size

  const res = await request('/seller/inventory', {
    method: 'GET',
    params: cleanParams,
  })

  const payload = res?.data ?? res
  const rawItems = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.items)
    ? payload.items
    : Array.isArray(payload?.content)
    ? payload.content
    : []

  const items = rawItems.map(normalizeInventoryItem).filter(Boolean)

  return {
    items,
    page: toNumber(payload?.page, params.page ?? 1),
    size: toNumber(payload?.size, params.size ?? items.length),
    totalElements: toNumber(payload?.totalElements ?? payload?.total_elements, items.length),
    totalPages: Math.max(1, toNumber(payload?.totalPages ?? payload?.total_pages, 1)),
  }
}

/**
 * Điều chỉnh tồn kho cho 1 SKU.
 * Endpoint: POST /api/v1/seller/inventory/adjust
 * Body: { skuId, newStock, reason, notes }
 */
export async function adjustInventoryStock({ skuId, newStock, reason, notes = '' }) {
  if (!skuId) {
    throw new Error('Thiếu mã SKU (skuId) để điều chỉnh tồn kho.')
  }

  const targetStock = Math.max(0, Number(newStock) || 0)
  const payload = {
    skuId,
    newStock: targetStock,
    reason: (reason || '').trim() || 'Điều chỉnh tồn kho',
    notes: notes || '',
  }

  const res = await request('/seller/inventory/adjust', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

  const data = res?.data ?? res
  const normalizedItem = normalizeInventoryItem(data?.item ?? data?.inventory ?? (data?.skuId || data?.sku_id ? data : null))
  const resolvedNew = normalizedItem?.quantityOnHand ?? toNumber(data?.newStock ?? data?.new_stock, targetStock)
  const resolvedPrev = toNumber(data?.previousStock ?? data?.previous_stock, undefined)

  return {
    item: normalizedItem,
    previousStock: resolvedPrev,
    newStock: resolvedNew,
    change: resolvedPrev !== undefined ? resolvedNew - resolvedPrev : undefined,
  }
}

/**
 * Điều chỉnh tồn kho hàng loạt cho nhiều SKU.
 * Endpoint: POST /api/v1/seller/inventory/batch-adjust
 * Body: { items: [{ skuId, delta, reason }] }
 */
export async function batchAdjustInventoryStock(items) {
  const safeItems = Array.isArray(items)
    ? items
        .filter((it) => it && it.skuId)
        .map((it) => ({
          skuId: it.skuId,
          delta: Number(it.delta) || 0,
          reason: (it.reason || '').trim() || 'Điều chỉnh tồn kho hàng loạt',
        }))
    : []

  if (safeItems.length === 0) {
    throw new Error('Vui lòng chọn ít nhất một mã SKU để điều chỉnh hàng loạt.')
  }

  const res = await request('/seller/inventory/batch-adjust', {
    method: 'POST',
    body: JSON.stringify({ items: safeItems }),
  })

  const data = res?.data ?? res
  const rawResults = Array.isArray(data)
    ? data
    : Array.isArray(data?.items)
    ? data.items
    : []

  return rawResults.map(normalizeInventoryItem).filter(Boolean)
}

/**
 * Lấy lịch sử biến động tồn kho có phân trang.
 * Endpoint: GET /api/v1/seller/inventory/audit-logs
 */
export async function getInventoryAuditLogs({
  page = 1,
  size = 10,
  type,
  search,
  skuId,
} = {}) {
  const params = { page, size }
  if (type && type !== 'ALL') params.type = type
  if (search && search.trim()) params.search = search.trim()
  if (skuId) params.skuId = skuId

  const res = await request('/seller/inventory/audit-logs', {
    method: 'GET',
    params,
  })

  const payload = res?.data ?? res
  const rawItems = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.items)
    ? payload.items
    : Array.isArray(payload?.content)
    ? payload.content
    : []

  const items = rawItems.map(normalizeAuditLogEntry).filter(Boolean)
  const totalElements = toNumber(payload?.totalElements ?? payload?.total_elements, items.length)
  const resolvedSize = Math.max(1, toNumber(payload?.size, size))
  const totalPages = Math.max(
    1,
    toNumber(payload?.totalPages ?? payload?.total_pages, Math.ceil(totalElements / resolvedSize))
  )

  return {
    items,
    page: Math.max(1, toNumber(payload?.page, page)),
    size: resolvedSize,
    totalElements,
    totalPages,
  }
}
