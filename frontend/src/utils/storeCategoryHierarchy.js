/**
 * Utility to build store categories hierarchy (Parent - Child) purely from real API data.
 * Zero mock data, zero synthetic patterns.
 *
 * Requirements:
 * 1. ONLY include categories in which this shop actively sells products (count > 0).
 * 2. EXCLUDE all empty categories (count === 0), test categories, and corrupt categories.
 * 3. Structure hierarchically as Parent -> Child.
 * 4. Remove all number-of-products indicators: no ({count}), no (0), no (72).
 *    Category { id: 'all', name: 'Sản Phẩm' } is always at index 0.
 */

/**
 * Checks whether a category name is corrupt, invalid, or garbled.
 */
export function isInvalidCategoryName(name) {
  if (!name || typeof name !== 'string') return true;
  const trimmed = name.trim();
  if (trimmed.length < 2) return true;
  if (trimmed.includes('\uFFFD')) return true;
  if (/\?{2,}/.test(trimmed)) return true;
  if (trimmed.includes('?i?n') || trimmed.includes('Cng') || trimmed.includes('i?n t?')) {
    return true;
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('test category') || lower === 'unknown') return true;
  return false;
}

/**
 * Robust check if a product matches a category.
 * Used consistently for both building category tree and filtering products.
 *
 * @param {Object} product - Product object from API
 * @param {Object|string} category - Category object { id, name, ... } or categoryId string
 * @returns {boolean}
 */
export function productMatchesCategory(product, category) {
  if (!product || !category) return false;
  const targetId = String(category.id || category).trim().toLowerCase();
  if (targetId === 'all') return true;

  const targetName = String(category.name || '').trim().toLowerCase();

  // 1. Direct product category ID match
  const pCatId = String(
    product.category_id || product.categoryId || product.category?.id || product.category?.categoryId || ''
  ).trim().toLowerCase();

  if (pCatId && pCatId === targetId) return true;

  // 2. Check within multi-category memberships (categoryIds)
  const rawCatIds = [
    ...(Array.isArray(product.categoryIds) ? product.categoryIds : []),
    ...(Array.isArray(product.category_ids) ? product.category_ids : []),
    ...(Array.isArray(product.categories) ? product.categories.map((c) => c?.id || c) : []),
  ].map((id) => String(id).trim().toLowerCase());

  if (rawCatIds.includes(targetId)) return true;

  // 3. Category Name exact or substring match
  const pCatName = String(
    product.category_name || product.categoryName || product.category?.name || product.category?.categoryName || ''
  ).trim().toLowerCase();

  if (targetName) {
    if (pCatName && (pCatName === targetName || pCatName.includes(targetName) || targetName.includes(pCatName))) {
      return true;
    }
  }

  // 4. Keyword match between category name and product name / category name
  if (targetName) {
    const cleanTarget = targetName
      .replace(/store|cửa hàng|chế tác|cao cấp|xa xỉ/gi, '')
      .trim();

    const keywords = cleanTarget
      .split(/[\s,&/\\-]+/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 3 && !['and', 'the', 'thiết', 'cho', 'của', 'phụ', 'kiện'].includes(w));

    const pName = String(product.name || '').toLowerCase();

    if (keywords.length > 0) {
      const match = keywords.some((kw) => pCatName.includes(kw) || pName.includes(kw));
      if (match) return true;
    }
  }

  return false;
}

/**
 * Build clean store category tree for the storefront from real API data.
 * Guarantees that:
 * 1. ONLY categories that have at least 1 matching product in `items` are included.
 * 2. Categories with 0 products are strictly excluded.
 * 3. Does NOT include product counts ({count}) in the output.
 *
 * @param {Array} items - List of active products belonging to this seller.
 * @param {Array} rawStoreCategories - Real categories from getCategories({ scope: 'STORE', sellerId })
 * @param {Array} rawGlobalCategories - Real categories from getCategories({ scope: 'GLOBAL' })
 * @returns {Array} List of categories starting with 'all', followed by active parent categories with active children.
 */
export function buildStoreCategoryHierarchy(
  items = [],
  rawStoreCategories = [],
  rawGlobalCategories = []
) {
  if (!Array.isArray(items) || items.length === 0) {
    return [{ id: 'all', name: 'Sản Phẩm' }];
  }

  // 1. Index all candidate categories from store and global API sources
  const candidateCategories = [
    ...(Array.isArray(rawStoreCategories) ? rawStoreCategories : []),
    ...(Array.isArray(rawGlobalCategories) ? rawGlobalCategories : []),
  ];

  const validCategories = [];
  const seenNames = new Set();

  // Helper to get all descendant IDs for a category in the taxonomy
  function getDescendantIds(catId) {
    const ids = new Set([String(catId).toLowerCase()]);
    let added = true;
    while (added) {
      added = false;
      candidateCategories.forEach((c) => {
        const parentId = String(c?.parentId || c?.parent_id || '').toLowerCase();
        const cid = String(c?.id || '').toLowerCase();
        if (parentId && ids.has(parentId) && !ids.has(cid)) {
          ids.add(cid);
          added = true;
        }
      });
    }
    return ids;
  }

  candidateCategories.forEach((cat) => {
    if (!cat || isInvalidCategoryName(cat.name)) return;
    const normName = cat.name.trim().toLowerCase();
    if (seenNames.has(normName)) return;

    // Check how many products of this shop match this category (including its descendants)
    const descendantIds = getDescendantIds(cat.id);
    const matchingProducts = items.filter((p) => {
      const pCatId = String(
        p.category_id || p.categoryId || p.category?.id || p.category?.categoryId || ''
      ).toLowerCase();
      if (pCatId && descendantIds.has(pCatId)) return true;

      const rawCatIds = [
        ...(Array.isArray(p.categoryIds) ? p.categoryIds : []),
        ...(Array.isArray(p.category_ids) ? p.category_ids : []),
        ...(Array.isArray(p.categories) ? p.categories.map((c) => c?.id || c) : []),
      ].map((id) => String(id).toLowerCase());
      if (rawCatIds.some((id) => descendantIds.has(id))) return true;

      return productMatchesCategory(p, cat);
    });

    if (matchingProducts.length > 0) {
      seenNames.add(normName);
      validCategories.push({
        id: cat.id,
        name: cat.name.trim(),
        parentId: cat.parentId || cat.parent_id || null,
        level: Number(cat.level) || 1,
        matchCount: matchingProducts.length,
        children: [],
      });
    }
  });

  // Also check if any products in items have categories not yet registered
  items.forEach((p) => {
    const pCatId = p.category?.id || p.category_id || p.categoryId;
    const pCatName = p.category?.name || p.category_name || p.categoryName;
    if (pCatName && !isInvalidCategoryName(pCatName)) {
      const normName = pCatName.trim().toLowerCase();
      if (!seenNames.has(normName)) {
        seenNames.add(normName);
        const matchingProducts = items.filter((item) =>
          productMatchesCategory(item, { id: pCatId, name: pCatName })
        );
        if (matchingProducts.length > 0) {
          validCategories.push({
            id: pCatId || `cat_${normName.replace(/\s+/g, '_')}`,
            name: pCatName.trim(),
            parentId: p.category?.parentId || null,
            level: 1,
            matchCount: matchingProducts.length,
            children: [],
          });
        }
      }
    }
  });

  // 2. Build Parent - Child tree from validCategories
  const parentMap = new Map();
  const childCategories = [];

  validCategories.forEach((cat) => {
    if (cat.parentId) {
      childCategories.push(cat);
    } else {
      parentMap.set(String(cat.id).toLowerCase(), cat);
    }
  });

  // Attach child categories to their parent if parent is present in validCategories
  childCategories.forEach((child) => {
    const parent = parentMap.get(String(child.parentId).toLowerCase());
    if (parent) {
      parent.children.push({
        id: child.id,
        name: child.name,
        matchCount: child.matchCount,
      });
    } else {
      // If parent does not exist, elevate child to root category
      parentMap.set(String(child.id).toLowerCase(), child);
    }
  });

  // Sort children of each parent by matchCount descending
  parentMap.forEach((parent) => {
    if (Array.isArray(parent.children) && parent.children.length > 0) {
      parent.children.sort((a, b) => b.matchCount - a.matchCount);
    }
  });

  // Sort parents by match count descending
  const sortedParents = Array.from(parentMap.values()).sort(
    (a, b) => b.matchCount - a.matchCount
  );

  return [
    { id: 'all', name: 'Sản Phẩm' },
    ...sortedParents.map((p) => ({
      id: p.id,
      name: p.name,
      children: p.children.map((c) => ({
        id: c.id,
        name: c.name,
      })),
    })),
  ];
}
