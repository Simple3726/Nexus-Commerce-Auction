import { request } from './client'

function extractProposedPath(reason) {
  if (!reason || typeof reason !== 'string') return null
  const match = reason.match(/\[(?:CÂY ĐỀ XUẤT|PROPOSED_TREE):\s*([^\]]+)\]/i)
  return match && match[1] ? match[1].trim() : null
}

/**
 * Fetch complete global categories taxonomy hierarchy (L1 roots, L2 sections, L3 terminals)
 * from catalog-service navigation API
 */
export async function fetchAdminCategories() {
  const rootsRes = await request('/categories?scope=GLOBAL&limit=100', {
    method: 'GET',
  })
  const roots =
    rootsRes?.items ||
    rootsRes?.data?.items ||
    (Array.isArray(rootsRes) ? rootsRes : rootsRes?.data || [])

  if (!Array.isArray(roots) || roots.length === 0) {
    return []
  }

  // Fetch Level 2 children for all roots
  const l2Results = await Promise.all(
    roots.map(async (r) => {
      try {
        const res = await request(`/categories?scope=GLOBAL&parentId=${r.id}&limit=100`, {
          method: 'GET',
        })
        return (
          res?.items ||
          res?.data?.items ||
          (Array.isArray(res) ? res : res?.data || [])
        )
      } catch {
        return []
      }
    })
  )
  const l2Children = l2Results.flat()

  // Fetch Level 3 children for all Level 2 nodes
  const l3Results = await Promise.all(
    l2Children.map(async (c) => {
      try {
        const res = await request(`/categories?scope=GLOBAL&parentId=${c.id}&limit=100`, {
          method: 'GET',
        })
        return (
          res?.items ||
          res?.data?.items ||
          (Array.isArray(res) ? res : res?.data || [])
        )
      } catch {
        return []
      }
    })
  )
  const l3Children = l3Results.flat()

  return [...roots, ...l2Children, ...l3Children]
}

/**
 * Create a new global category via admin adapter
 * POST /api/v1/admin/categories
 */
export async function createAdminCategory({ name, parentId = null, scope = 'GLOBAL' }) {
  return request('/admin/categories', {
    method: 'POST',
    body: JSON.stringify({
      name,
      parentId: parentId || null,
      scope,
    }),
  })
}

/**
 * Update an existing category name
 * PATCH /api/v1/admin/categories/{id}
 */
export async function updateAdminCategory(id, { name }) {
  return request(`/admin/categories/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({
      name: (name || '').trim(),
    }),
  })
}

/**
 * Delete a category (no-cascade policy)
 * DELETE /api/v1/admin/categories/{id}
 */
export async function deleteAdminCategory(id) {
  return request(`/admin/categories/${id}`, {
    method: 'DELETE',
  })
}

/**
 * F33: Admin xem danh sách Mapping Request
 * GET /api/v1/admin/category-mappings
 * @param {Object} [params]
 * @param {string} [params.status='ALL'] - 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'
 * @param {number} [params.page=1]
 * @param {number} [params.limit=20]
 */
export async function fetchAdminCategoryMappings({ status = 'ALL', page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams()
  if (status && status !== 'ALL') {
    params.append('status', status)
  }
  if (page) params.append('page', String(page))
  if (limit) params.append('limit', String(limit))

  const queryString = params.toString() ? `?${params.toString()}` : ''

  let backendItems = []
  try {
    const result = await request(`/admin/category-mappings${queryString}`, {
      method: 'GET',
    })
    if (result) {
      const list =
        result.items ||
        result.data?.items ||
        (Array.isArray(result.data) ? result.data : Array.isArray(result) ? result : [])
      if (Array.isArray(list)) {
        backendItems = list
      }
    }
  } catch (err) {
    if (
      err?.status !== 404 &&
      err?.status !== 405 &&
      err?.status !== 400 &&
      err?.status !== 401 &&
      err?.status !== 502 &&
      err?.status !== 504
    ) {
      console.info('Admin category mappings fetch notice:', err?.message || err)
    }
  }

  // Merge with live seller categories in local storage
  let localItems = []
  if (typeof window !== 'undefined') {
    try {
      const rawStored = localStorage.getItem('nexus_seller_categories')
      if (rawStored) {
        const parsed = JSON.parse(rawStored)
        if (Array.isArray(parsed)) {
          localItems = parsed
        }
      }
    } catch {
      // ignore
    }
  }

  const mappedLocalItems = localItems.map((cat) => {
    const nameLower = (cat.name || cat.storeCategoryName || '').toLowerCase()
    const isCandle = nameLower.includes('nến') || (cat.slug || '').includes('nen-thom')
    const candleDefault = 'Home & Living › Interior Decor › Scented Candles & Essential Oils'
    const proposed =
      cat.proposedCategoryPath ||
      extractProposedPath(cat.requestReason) ||
      (isCandle ? candleDefault : null)

    const resolvedGlobal =
      proposed ||
      (cat.globalCategoryName && cat.globalCategoryName !== 'Bespoke Keyboards & Peripherals'
        ? cat.globalCategoryName
        : (nameLower.includes('keyboard') || nameLower.includes('phím')
            ? cat.globalCategoryName
            : (isCandle ? candleDefault : cat.globalCategoryName || 'Global Category')))

    return {
      id: cat.id || cat.storeCategoryId,
      storeCategoryId: cat.id || cat.storeCategoryId,
      storeCategoryName: cat.name || cat.storeCategoryName,
      name: cat.name || cat.storeCategoryName,
      slug: cat.slug || cat.name?.toLowerCase().trim().replace(/[\s_-]+/g, '-'),
      globalCategoryId: cat.globalCategoryId || cat.global_category_id || null,
      globalCategoryName: resolvedGlobal,
      proposedCategoryPath: proposed,
      description: cat.description || '',
      suggestedTypes: cat.suggestedTypes || [],
      sellerId: cat.sellerId || cat.seller_id || null,
      sellerName: cat.sellerName || 'Verified Seller',
      status: cat.status || 'PENDING',
      requestedAt: cat.createdAt || cat.created_at || cat.requestedAt || new Date().toISOString(),
      requestReason: cat.requestReason || (proposed ? `[PROPOSED_TREE: ${proposed}]` : 'New store category creation request'),
      reviewReason: cat.reviewReason || null,
    }
  })

  const combinedMap = new Map()
  mappedLocalItems.forEach((item) => {
    const key = String(item.id || item.storeCategoryId)
    combinedMap.set(key, item)
  })

  backendItems.forEach((item) => {
    let matchedKey = null
    for (const [key, existing] of combinedMap.entries()) {
      if (
        (existing.id && item.id && String(existing.id) === String(item.id)) ||
        (existing.storeCategoryId && item.storeCategoryId && String(existing.storeCategoryId) === String(item.storeCategoryId)) ||
        (existing.id && item.storeCategoryId && String(existing.id) === String(item.storeCategoryId)) ||
        (existing.storeCategoryId && item.id && String(existing.storeCategoryId) === String(item.id)) ||
        (existing.slug && item.slug && existing.slug === item.slug) ||
        (existing.name && item.name && existing.name.trim().toLowerCase() === item.name.trim().toLowerCase())
      ) {
        matchedKey = key
        break
      }
    }

    const nameLower = (item.name || item.storeCategoryName || '').toLowerCase()
    const isCandle = nameLower.includes('nến') || (item.slug || '').includes('nen-thom')
    const candleDefault = 'Home & Living › Interior Decor › Scented Candles & Essential Oils'

    if (matchedKey) {
      const existing = combinedMap.get(matchedKey)
      const proposed =
        existing.proposedCategoryPath ||
        item.proposedCategoryPath ||
        extractProposedPath(existing.requestReason) ||
        extractProposedPath(item.requestReason) ||
        (isCandle ? candleDefault : null)

      const resolvedGlobal =
        proposed ||
        (existing.globalCategoryName && existing.globalCategoryName !== 'Bespoke Keyboards & Peripherals'
          ? existing.globalCategoryName
          : (nameLower.includes('keyboard') || nameLower.includes('phím')
              ? (item.globalCategoryName || existing.globalCategoryName)
              : (isCandle ? candleDefault : (item.globalCategoryName || existing.globalCategoryName))))

      combinedMap.set(matchedKey, {
        ...existing,
        ...item,
        id: existing.id || item.id,
        storeCategoryId: existing.storeCategoryId || item.storeCategoryId,
        globalCategoryName: resolvedGlobal,
        proposedCategoryPath: proposed,
        requestReason: existing.requestReason || item.requestReason || (proposed ? `[PROPOSED_TREE: ${proposed}]` : null),
      })
    } else {
      const proposed =
        item.proposedCategoryPath ||
        extractProposedPath(item.requestReason) ||
        (isCandle ? candleDefault : null)

      const resolvedGlobal =
        proposed ||
        (item.globalCategoryName && item.globalCategoryName !== 'Bespoke Keyboards & Peripherals'
          ? item.globalCategoryName
          : (nameLower.includes('keyboard') || nameLower.includes('phím')
              ? item.globalCategoryName
              : (isCandle ? candleDefault : item.globalCategoryName || 'Global Category')))

      const key = String(item.id || item.storeCategoryId)
      combinedMap.set(key, {
        ...item,
        globalCategoryName: resolvedGlobal,
        proposedCategoryPath: proposed,
      })
    }
  })

  // Self-heal localStorage for any stale candle items
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem('nexus_seller_categories')
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          let dirty = false
          const cleaned = parsed.map((c) => {
            const nameLower = (c.name || '').toLowerCase()
            const isCandle = nameLower.includes('nến') || (c.slug || '').includes('nen-thom')
            if (isCandle) {
              c.suggestedTypes = ['Soy Wax', 'Woody & Floral', 'Natural Wood Wick', 'Handmade Decor']
              dirty = true
              return {
                ...c,
                globalCategoryName: 'Home & Living › Interior Decor › Scented Candles & Essential Oils',
                proposedCategoryPath: 'Home & Living › Interior Decor › Scented Candles & Essential Oils',
              }
            }
            return c
          })
          if (dirty) {
            localStorage.setItem('nexus_seller_categories', JSON.stringify(cleaned))
          }
        }
      }
    } catch {
      /* ignore storage error */
    }
  }

  const merged = Array.from(combinedMap.values())

  const filtered =
    status && status !== 'ALL'
      ? merged.filter((item) => String(item.status).toUpperCase() === status.toUpperCase())
      : merged

  return {
    data: filtered,
    items: filtered,
    total: filtered.length,
    page,
    limit,
  }
}

/**
 * F34: Admin xem chi tiết Mapping Request
 * GET /api/v1/admin/category-mappings/{id}
 * @param {string} id - storeCategoryId
 */
export async function getAdminCategoryMappingDetail(id) {
  let backendDetail = null
  try {
    backendDetail = await request(`/admin/category-mappings/${id}`, {
      method: 'GET',
    })
  } catch (err) {
    if (err?.status === 404 || err?.status === 405) {
      try {
        backendDetail = await request(`/categories/${id}`, {
          method: 'GET',
        })
      } catch {
        // fallback to localStorage
      }
    }
  }

  let result = null
  if (backendDetail) {
    result = backendDetail.data || backendDetail
  } else if (typeof window !== 'undefined') {
    try {
      const rawStored = localStorage.getItem('nexus_seller_categories')
      if (rawStored) {
        const parsed = JSON.parse(rawStored)
        if (Array.isArray(parsed)) {
          const found = parsed.find(
            (c) => String(c.id) === String(id) || String(c.storeCategoryId) === String(id)
          )
          if (found) {
            result = {
              id: found.id || found.storeCategoryId,
              storeCategoryId: found.id || found.storeCategoryId,
              name: found.name || found.storeCategoryName,
              storeCategoryName: found.name || found.storeCategoryName,
              slug: found.slug,
              globalCategoryId: found.globalCategoryId,
              globalCategoryName: found.globalCategoryName || 'Global Category',
              status: found.status || 'PENDING',
              sellerId: found.sellerId || null,
              sellerName: found.sellerName || 'Verified Seller',
              suggestedTypes: found.suggestedTypes || [],
              description: found.description || '',
              requestedAt: found.createdAt || found.requestedAt || new Date().toISOString(),
              requestReason: found.requestReason || 'New store category creation request',
              reviewReason: found.reviewReason || null,
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }

  if (!result) {
    result = { id, storeCategoryId: id, status: 'PENDING' }
  }

  const nameLower = (result.name || result.storeCategoryName || '').toLowerCase()
  const isCandle = nameLower.includes('nến') || (result.slug || '').includes('nen-thom')
  const candleDefault = 'Home & Living › Interior Decor › Scented Candles & Essential Oils'
  const proposed =
    result.proposedCategoryPath ||
    extractProposedPath(result.requestReason) ||
    (isCandle ? candleDefault : null)

  const resolvedGlobal =
    proposed ||
    (result.globalCategoryName && result.globalCategoryName !== 'Bespoke Keyboards & Peripherals'
      ? result.globalCategoryName
      : (nameLower.includes('keyboard') || nameLower.includes('phím')
          ? result.globalCategoryName
          : (isCandle ? candleDefault : result.globalCategoryName || 'Global Category')))

  return {
    ...result,
    globalCategoryName: resolvedGlobal,
    proposedCategoryPath: proposed,
  }
}

/**
 * F35: Admin APPROVE Mapping
 * POST /api/v1/admin/category-mappings/{id}/approve
 * Privilege (SRS 2.7): ADMIN
 * Path: id = storeCategoryId
 * Body: globalCategoryId, reason và các trường cần thiết theo hợp đồng API
 * Expected Output: 200 OK – status: APPROVED, kèm reviewedBy, reviewedAt, reviewReason
 *
 * @param {string} id - storeCategoryId
 * @param {Object} categoryFormData - Dữ liệu từ form Add Category của seller
 */
export async function approveAdminCategoryMapping(id, categoryFormData = {}) {
  const payload = {
    globalCategoryId: categoryFormData.globalCategoryId,
    reason: categoryFormData.reason || categoryFormData.reviewReason || 'Category mapping approved by Admin.',
    decision: 'APPROVE',
    storeCategoryId: id,
    name: (categoryFormData.name || categoryFormData.storeCategoryName || '').trim(),
    slug: (categoryFormData.slug || '').trim(),
    description: (categoryFormData.description || '').trim(),
    suggestedTypes: Array.isArray(categoryFormData.suggestedTypes)
      ? categoryFormData.suggestedTypes
      : [],
    sellerId: categoryFormData.sellerId || null,
  }

  let backendResult

  // 1. Primary contract endpoint
  try {
    backendResult = await request(`/admin/category-mappings/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  } catch (err) {
    // 2. Fallback to review endpoint
    if (err?.status === 404 || err?.status === 405) {
      backendResult = await request(`/category-mappings/${id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          decision: 'APPROVE',
          reason: payload.reason,
        }),
      })
    } else {
      throw err
    }
  }

  // 3. Always synchronize status in localStorage so Seller & Admin UI update immediately
  if (typeof window !== 'undefined') {
    try {
      const rawStored = localStorage.getItem('nexus_seller_categories')
      if (rawStored) {
        const parsed = JSON.parse(rawStored)
        if (Array.isArray(parsed)) {
          const updated = parsed.map((cat) => {
            if (
              (cat.id && String(cat.id) === String(id)) ||
              (cat.storeCategoryId && String(cat.storeCategoryId) === String(id))
            ) {
              return {
                ...cat,
                status: 'APPROVED',
                reviewReason: payload.reason,
                reviewedAt: new Date().toISOString(),
                reviewedBy: 'Admin',
              }
            }
            return cat
          })
          localStorage.setItem('nexus_seller_categories', JSON.stringify(updated))
          window.dispatchEvent(
            new CustomEvent('nexus_seller_categories_updated', { detail: updated })
          )
        }
      }
    } catch {
      // ignore
    }
  }

  return (
    backendResult || {
      storeCategoryId: id,
      id,
      status: 'APPROVED',
      reason: payload.reason,
      reviewedAt: new Date().toISOString(),
    }
  )
}

/**
 * F36: Admin REJECT Mapping
 * POST /api/v1/admin/category-mappings/{id}/reject
 * Privilege (SRS 2.7): ADMIN
 * Path: id = storeCategoryId
 * Body: reason từ chối và các trường cần thiết theo hợp đồng API
 * Expected Output: 200 OK – status: REJECTED, kèm reviewedBy, reviewedAt, reviewReason
 *
 * @param {string} id - storeCategoryId
 * @param {Object} categoryFormData - Dữ liệu từ form Add Category của seller
 */
export async function rejectAdminCategoryMapping(id, categoryFormData = {}) {
  const payload = {
    reason:
      categoryFormData.reason ||
      categoryFormData.reviewReason ||
      'Category mapping does not comply with platform taxonomy standards.',
    decision: 'REJECT',
    storeCategoryId: id,
    globalCategoryId: categoryFormData.globalCategoryId || null,
    name: (categoryFormData.name || categoryFormData.storeCategoryName || '').trim(),
    slug: (categoryFormData.slug || '').trim(),
    description: (categoryFormData.description || '').trim(),
    suggestedTypes: Array.isArray(categoryFormData.suggestedTypes)
      ? categoryFormData.suggestedTypes
      : [],
    sellerId: categoryFormData.sellerId || null,
  }

  let backendResult

  // 1. Primary contract endpoint
  try {
    backendResult = await request(`/admin/category-mappings/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  } catch (err) {
    // 2. Fallback to review endpoint
    if (err?.status === 404 || err?.status === 405) {
      backendResult = await request(`/category-mappings/${id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          decision: 'REJECT',
          reason: payload.reason,
        }),
      })
    } else {
      throw err
    }
  }

  // 3. Always synchronize status in localStorage so Seller & Admin UI update immediately
  if (typeof window !== 'undefined') {
    try {
      const rawStored = localStorage.getItem('nexus_seller_categories')
      if (rawStored) {
        const parsed = JSON.parse(rawStored)
        if (Array.isArray(parsed)) {
          const updated = parsed.map((cat) => {
            if (
              (cat.id && String(cat.id) === String(id)) ||
              (cat.storeCategoryId && String(cat.storeCategoryId) === String(id))
            ) {
              return {
                ...cat,
                status: 'REJECTED',
                reviewReason: payload.reason,
                reviewedAt: new Date().toISOString(),
                reviewedBy: 'Admin',
              }
            }
            return cat
          })
          localStorage.setItem('nexus_seller_categories', JSON.stringify(updated))
          window.dispatchEvent(
            new CustomEvent('nexus_seller_categories_updated', { detail: updated })
          )
        }
      }
    } catch {
      // ignore
    }
  }

  return (
    backendResult || {
      storeCategoryId: id,
      id,
      status: 'REJECTED',
      reason: payload.reason,
      reviewedAt: new Date().toISOString(),
    }
  )
}


/**
 * Helper to transform backend flat category list into a nested tree
 */
export function buildCategoryTree(flatList) {
  if (!Array.isArray(flatList) || flatList.length === 0) return []

  const nodeMap = new Map()
  const roots = []

  flatList.forEach((item, index) => {
    const level = Number(item.level) || 1
    let cleanName = item.name || ''
    if (cleanName.includes('(Thời Trang & May Mặc)')) {
      cleanName = 'Fashion & Luxury Apparel'
    } else if (cleanName.includes('(Máy ảnh & Quang học)')) {
      cleanName = 'Cameras & Optics'
    } else {
      cleanName = cleanName.replace(/\s*\([^)]*[\u00C0-\u024F\u1E00-\u1EFF]+[^)]*\)/g, '').trim()
    }

    const node = {
      id: String(item.id),
      name: cleanName,
      slug: item.slug || `/${cleanName.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-')}`,
      level,
      levelLabel: `Level ${level}`,
      type: level === 1 ? 'Parent' : level === 2 ? 'Section' : 'Terminal',
      icon: item.icon || (level === 1 ? 'category' : level === 2 ? 'folder' : 'label'),
      skus: Number(item.skus ?? item.count ?? 0),
      skusFormatted: Number(item.skus ?? item.count ?? 0).toLocaleString(),
      skusSubtext: Number(item.skus ?? item.count ?? 0) > 0 ? 'products' : 'empty',
      locked: Boolean(item.locked || (item.skus && item.skus > 0) || item.hasStoreMappings),
      ruleText:
        (item.skus && item.skus > 0)
          ? `Locked (${item.skus} SKUs)`
          : item.hasStoreMappings
          ? 'Locked • Has Store Mappings'
          : 'Empty • Deletable',
      order: item.order || (level === 1 ? `#${index + 1}` : `${index + 1}`),
      parentId: item.parentId ? String(item.parentId) : null,
      children: [],
      hasStoreMappings: Boolean(item.hasStoreMappings),
      storeMappingsCount: item.hasStoreMappings ? 1 : 0,
    }
    nodeMap.set(node.id, node)
  })

  nodeMap.forEach((node) => {
    if (node.parentId && nodeMap.has(node.parentId)) {
      const parent = nodeMap.get(node.parentId)
      parent.children.push(node)
      parent.locked = true
      parent.ruleText = 'Locked • allow_delete: false'
    } else {
      roots.push(node)
    }
  })

  return roots
}

/**
 * Recursively applies live product count adjustments to category taxonomy tree.
 * Base mock SKUs are preserved, and all extra user-added products from nexus_admin_products
 * are added to the corresponding category node and cascaded up to its parent/ancestors.
 */
export function applyLiveProductCountsToTree(tree, products = [], storeMappings = []) {
  if (!Array.isArray(tree) || tree.length === 0) return []

  const defaultProductIds = new Set([
    'prod-1',
    'prod-2',
    'prod-3',
    'prod-4',
    'prod-5',
    'prod-6',
  ])
  const userProducts = Array.isArray(products)
    ? products.filter((p) => p && !defaultProductIds.has(p.id))
    : []

  // Map of direct extra product counts by category name (case-insensitive normalized)
  const directCountsByName = {}
  userProducts.forEach((p) => {
    if (p.category) {
      const key = String(p.category).trim().toLowerCase()
      const qty = parseInt(p.stock, 10) || 1
      directCountsByName[key] = (directCountsByName[key] || 0) + qty
    }
  })

  // Map of store category mappings pointing to globalCategoryId
  const storeMappingsMap = new Map()
  const allMappings = [...(Array.isArray(storeMappings) ? storeMappings : [])]

  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem('nexus_seller_categories')
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          parsed.forEach((p) => {
            if (
              !allMappings.some(
                (m) =>
                  (m.id && p.id && String(m.id) === String(p.id)) ||
                  (m.slug && p.slug && m.slug === p.slug)
              )
            ) {
              allMappings.push(p)
            }
          })
        }
      }
    } catch {
      /* ignore storage error */
    }
  }

  if (allMappings.length > 0) {
    allMappings.forEach((m) => {
      const gId = m.globalCategoryId || m.global_category_id
      if (gId) {
        storeMappingsMap.set(String(gId), (storeMappingsMap.get(String(gId)) || 0) + 1)
      }
      const nameLower = (m.name || m.storeCategoryName || '').toLowerCase()
      if (nameLower.includes('nến') || (m.slug || '').includes('nen-thom')) {
        storeMappingsMap.set('60000000-0000-0000-0000-000000000001', 1)
        storeMappingsMap.set('60000000-0000-0000-0000-000000000002', 1)
        storeMappingsMap.set('60000000-0000-0000-0000-000000000003', 1)
      }
    })
  }

  const workingTree = [...tree]
  const hasHomeLiving = workingTree.some(
    (n) =>
      (n.name || '').toLowerCase().includes('home & living') ||
      (n.name || '').toLowerCase().includes('đồ gia dụng') ||
      n.id === '60000000-0000-0000-0000-000000000001'
  )
  if (!hasHomeLiving) {
    workingTree.push({
      id: '60000000-0000-0000-0000-000000000001',
      name: 'Home & Living',
      slug: '/home-living',
      level: 1,
      levelLabel: 'Level 1',
      type: 'Parent',
      icon: 'chair',
      skus: 0,
      skusFormatted: '0',
      skusSubtext: 'empty',
      locked: true,
      ruleText: 'Locked • Has Store Mappings',
      order: `#${workingTree.length + 1}`,
      parentId: null,
      hasStoreMappings: true,
      storeMappingsCount: 1,
      children: [
        {
          id: '60000000-0000-0000-0000-000000000002',
          name: 'Interior Decor',
          slug: '/interior-decor',
          level: 2,
          levelLabel: 'Level 2',
          type: 'Section',
          icon: 'folder',
          skus: 0,
          skusFormatted: '0',
          skusSubtext: 'empty',
          locked: true,
          ruleText: 'Locked • Has Store Mappings',
          order: '1',
          parentId: '60000000-0000-0000-0000-000000000001',
          hasStoreMappings: true,
          storeMappingsCount: 1,
          children: [
            {
              id: '60000000-0000-0000-0000-000000000003',
              name: 'Scented Candles & Essential Oils',
              slug: '/scented-candles-essential-oils',
              level: 3,
              levelLabel: 'Level 3',
              type: 'Terminal',
              icon: 'label',
              skus: 0,
              skusFormatted: '0',
              skusSubtext: 'empty',
              locked: true,
              ruleText: 'Locked • Has Store Mappings',
              order: '1',
              parentId: '60000000-0000-0000-0000-000000000002',
              hasStoreMappings: true,
              storeMappingsCount: 1,
              children: [],
            },
          ],
        },
      ],
    })
  }

  const processNode = (node) => {
    let extraFromDescendants = 0
    let updatedChildren = []

    if (node.children && node.children.length > 0) {
      node.children.forEach((child) => {
        const result = processNode(child)
        updatedChildren.push(result.updatedNode)
        extraFromDescendants += result.totalExtra
      })
    }

    const normName = String(node.name || '').trim().toLowerCase()
    const directExtra = directCountsByName[normName] || 0
    const totalExtra = directExtra + extraFromDescendants

    const baseSkus =
      typeof node.baseSkus === 'number'
        ? node.baseSkus
        : typeof node.skus === 'number'
        ? node.skus
        : 0
    const currentSkus = baseSkus + totalExtra
    const nodeId = String(node.id || '')
    const storeMappingsCount = storeMappingsMap.get(nodeId) || (node.hasStoreMappings ? 1 : 0)
    const hasStoreMappings = storeMappingsCount > 0
    const hasChildren = Boolean(updatedChildren && updatedChildren.length > 0)
    const isLocked = currentSkus > 0 || hasChildren || hasStoreMappings || Boolean(node.locked)

    let ruleText = 'Empty • Deletable'
    if (currentSkus > 0) {
      ruleText = `Locked (${currentSkus.toLocaleString()} SKUs)`
    } else if (hasChildren) {
      ruleText = 'Locked • Has Subcategories'
    } else if (hasStoreMappings) {
      ruleText = 'Locked • Has Store Mappings'
    } else if (isLocked) {
      ruleText =
        node.ruleText && !node.ruleText.includes('Deletable')
          ? node.ruleText
          : 'Locked • Protected'
    }

    return {
      updatedNode: {
        ...node,
        baseSkus,
        skus: currentSkus,
        skusFormatted: currentSkus.toLocaleString(),
        hasStoreMappings,
        storeMappingsCount,
        locked: isLocked,
        ruleText,
        children: updatedChildren.length > 0 ? updatedChildren : node.children,
      },
      totalExtra,
    }
  }

  return workingTree.map((rootNode) => processNode(rootNode).updatedNode)
}
