import { request } from './client'

/**
 * Fetch public global categories from catalog-service
 * GET /api/v1/categories?scope=GLOBAL&limit=100
 */
export async function fetchAdminCategories() {
  return request('/categories?scope=GLOBAL&limit=100', {
    method: 'GET',
  })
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
 * Update / Move an existing category
 * PATCH /api/v1/admin/categories/{id}
 */
export async function updateAdminCategory(id, { name, parentId = null }) {
  return request(`/admin/categories/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({
      name,
      parentId: parentId || null,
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
  try {
    return await request(`/admin/category-mappings${queryString}`, {
      method: 'GET',
    })
  } catch (err) {
    // If dedicated admin mapping route is not yet deployed on backend,
    // gracefully fetch live STORE categories directly from catalog-service
    if (err?.status === 404 || err?.status === 405) {
      const fallbackRes = await request(`/categories?scope=STORE&limit=${limit || 100}`, {
        method: 'GET',
      })
      const items = fallbackRes?.items || fallbackRes?.data?.items || (Array.isArray(fallbackRes) ? fallbackRes : fallbackRes?.data) || []
      const mappedItems = items.map((cat) => ({
        id: cat.id,
        storeCategoryId: cat.id,
        storeCategoryName: cat.name,
        name: cat.name,
        slug: cat.slug || cat.name?.toLowerCase().trim().replace(/[\s_-]+/g, '-'),
        globalCategoryId: cat.globalCategoryId || cat.global_category_id || null,
        globalCategoryName: cat.globalCategoryName || 'Global Category',
        description: cat.description || '',
        suggestedTypes: cat.suggestedTypes || [],
        sellerId: cat.sellerId || cat.seller_id || null,
        sellerName: cat.sellerName || 'Verified Seller',
        status: cat.status || 'PENDING',
        requestedAt: cat.createdAt || cat.created_at || new Date().toISOString(),
        requestReason: cat.requestReason || 'New store category creation request',
        reviewReason: cat.reviewReason || null,
      }))

      const filtered = status && status !== 'ALL'
        ? mappedItems.filter((item) => String(item.status).toUpperCase() === status.toUpperCase())
        : mappedItems

      return {
        data: filtered,
        items: filtered,
        total: filtered.length,
        page,
        limit,
      }
    }
    throw err
  }
}

/**
 * F34: Admin xem chi tiết Mapping Request
 * GET /api/v1/admin/category-mappings/{id}
 * @param {string} id - storeCategoryId
 */
export async function getAdminCategoryMappingDetail(id) {
  try {
    return await request(`/admin/category-mappings/${id}`, {
      method: 'GET',
    })
  } catch (err) {
    if (err?.status === 404 || err?.status === 405) {
      return await request(`/categories/${id}`, {
        method: 'GET',
      })
    }
    throw err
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

  try {
    return await request(`/admin/category-mappings/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  } catch (err) {
    // If backend controller exposes /category-mappings/{id}/reviews
    if (err?.status === 404 || err?.status === 405) {
      return await request(`/category-mappings/${id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          decision: 'APPROVE',
          reason: payload.reason,
        }),
      })
    }
    throw err
  }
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
    reason: categoryFormData.reason || categoryFormData.reviewReason || 'Category mapping does not comply with platform taxonomy standards.',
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

  try {
    return await request(`/admin/category-mappings/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  } catch (err) {
    // If backend controller exposes /category-mappings/{id}/reviews
    if (err?.status === 404 || err?.status === 405) {
      return await request(`/category-mappings/${id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          decision: 'REJECT',
          reason: payload.reason,
        }),
      })
    }
    throw err
  }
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
    const node = {
      id: String(item.id),
      name: item.name,
      slug: item.slug || `/${item.name.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-')}`,
      level,
      levelLabel: `Level ${level}`,
      type: level === 1 ? 'Parent' : level === 2 ? 'Section' : 'Terminal',
      icon: item.icon || (level === 1 ? 'category' : level === 2 ? 'folder' : 'label'),
      skus: Number(item.skus ?? item.count ?? 0),
      skusFormatted: Number(item.skus ?? item.count ?? 0).toLocaleString(),
      skusSubtext: Number(item.skus ?? item.count ?? 0) > 0 ? 'products' : 'empty',
      locked: Boolean(item.locked || (item.skus && item.skus > 0)),
      ruleText:
        (item.skus && item.skus > 0)
          ? `Locked (${item.skus} SKUs)`
          : 'Empty • Deletable',
      order: item.order || (level === 1 ? `#${index + 1}` : `${index + 1}`),
      parentId: item.parentId ? String(item.parentId) : null,
      children: [],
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
export function applyLiveProductCountsToTree(tree, products = []) {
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

    // Preserve original base SKUs from definition
    const baseSkus =
      typeof node.baseSkus === 'number'
        ? node.baseSkus
        : typeof node.skus === 'number'
        ? node.skus
        : 0
    const currentSkus = baseSkus + totalExtra
    const isLocked = currentSkus > 0 ? true : Boolean(node.locked)

    let ruleText = node.ruleText
    if (currentSkus > 0) {
      if (node.level === 2) {
        ruleText = `Locked (${currentSkus.toLocaleString()} SKUs)`
      } else if (!ruleText || ruleText.includes('Empty')) {
        ruleText = 'Locked • allow_delete: false'
      }
    } else {
      ruleText = 'Empty • Deletable'
    }

    return {
      updatedNode: {
        ...node,
        baseSkus,
        skus: currentSkus,
        skusFormatted: currentSkus.toLocaleString(),
        locked: isLocked,
        ruleText,
        children: updatedChildren.length > 0 ? updatedChildren : node.children,
      },
      totalExtra,
    }
  }

  return tree.map((rootNode) => processNode(rootNode).updatedNode)
}
