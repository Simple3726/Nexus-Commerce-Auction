/**
 * Helper to build shop categories hierarchy (Parent - Child)
 *
 * Requirements:
 * 1. ONLY include categories in which this shop actively sells products (count > 0).
 * 2. EXCLUDE all empty categories (count === 0), test categories, and corrupt categories (e.g. "?i?n").
 * 3. Structure hierarchically as Parent -> Child:
 *    - Parent category has total count (its direct products + children products).
 *    - Child categories appear in parent.children with their respective product count (> 0).
 *    - Category { id: 'all', name: 'Sản Phẩm', count: total } is always at index 0.
 */

/**
 * Checks whether a category name is corrupt, invalid, or garbled.
 * Example corrupted names: "Thi?t b? ?i?n t? & Cng ngh?", "??", empty/whitespace.
 */
export function isInvalidCategoryName(name) {
  if (!name || typeof name !== 'string') return true;
  const trimmed = name.trim();
  if (trimmed.length < 2) return true;
  if (trimmed.includes('\uFFFD')) return true;
  // Multiple question marks or corrupted Vietnamese diacritics
  if (/\?{2,}/.test(trimmed)) return true;
  if (trimmed.includes('?i?n') || trimmed.includes('Cng') || trimmed.includes('i?n t?')) {
    return true;
  }
  // Exclude test junk names
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('test category') || lower === 'unknown') return true;
  return false;
}

/**
 * Standard subcategory patterns for products when taxonomy only provides a broad root category.
 * E.g., Bespoke Keyboards & Peripherals -> Bàn phím cơ, Chuột, Keycap, Switch, Kit Bàn Phím.
 */
const STANDARD_SUB_PATTERNS = [
  { id: 'sub_keyboard', name: 'Bàn phím cơ', keywords: ['bàn phím', 'keyboard', 'keeb'] },
  { id: 'sub_mouse', name: 'Chuột & Lót Chuột', keywords: ['chuột', 'mouse', 'pad', 'lót chuột'] },
  { id: 'sub_keycap', name: 'Keycap', keywords: ['keycap', 'nút phím', 'bộ keycap'] },
  { id: 'sub_switch', name: 'Switch', keywords: ['switch', 'công tắc'] },
  { id: 'sub_kit', name: 'Kit Bàn Phím', keywords: ['kit', 'barebone', 'diy kit'] },
  { id: 'sub_audio', name: 'Tai nghe & Âm thanh', keywords: ['tai nghe', 'headphone', 'earphone', 'dac', 'amp', 'loa'] },
  { id: 'sub_watch', name: 'Đồng hồ', keywords: ['đồng hồ', 'watch', 'chrono', 'timepiece'] },
  { id: 'sub_camera', name: 'Máy ảnh & Ống kính', keywords: ['máy ảnh', 'camera', 'lens', 'ống kính'] },
];

/**
 * Build clean store category tree for the storefront.
 *
 * @param {Array} items - List of active products belonging to this seller.
 * @param {Array} rawStoreCategories - Categories from getCategories({ scope: 'STORE', sellerId })
 * @param {Array} rawGlobalCategories - Categories from getCategories({ scope: 'GLOBAL' })
 * @returns {Array} List of categories starting with 'all', followed by active parent categories with active children.
 */
export function buildStoreCategoryHierarchy(
  items = [],
  rawStoreCategories = [],
  rawGlobalCategories = []
) {
  if (!Array.isArray(items) || items.length === 0) {
    return [{ id: 'all', name: 'Sản Phẩm', count: 0 }];
  }

  // 1. Index all taxonomy categories from store and global sources
  const allRaw = [
    ...(Array.isArray(rawStoreCategories) ? rawStoreCategories : []),
    ...(Array.isArray(rawGlobalCategories) ? rawGlobalCategories : []),
  ];

  const taxonomyById = new Map();
  const taxonomyByName = new Map();

  allRaw.forEach((cat) => {
    if (!cat || isInvalidCategoryName(cat.name)) return;
    const catId = String(cat.id || '').trim().toLowerCase();
    const catName = String(cat.name || '').trim().toLowerCase();

    const normalized = {
      id: cat.id,
      name: cat.name.trim(),
      parentId: cat.parentId || cat.parent_id || null,
      level: Number(cat.level) || 1,
      children: Array.isArray(cat.children) ? [...cat.children] : [],
    };

    if (catId && !taxonomyById.has(catId)) taxonomyById.set(catId, normalized);
    if (catName && !taxonomyByName.has(catName)) taxonomyByName.set(catName, normalized);
  });

  // Also index nested children if raw taxonomy already had them
  allRaw.forEach((cat) => {
    if (Array.isArray(cat?.children)) {
      cat.children.forEach((child) => {
        if (!child || isInvalidCategoryName(child.name)) return;
        const cId = String(child.id || '').trim().toLowerCase();
        const cName = String(child.name || '').trim().toLowerCase();
        const normChild = {
          id: child.id,
          name: child.name.trim(),
          parentId: child.parentId || child.parent_id || cat.id,
          level: Number(child.level) || (cat.level ? cat.level + 1 : 2),
          children: [],
        };
        if (cId && !taxonomyById.has(cId)) taxonomyById.set(cId, normChild);
        if (cName && !taxonomyByName.has(cName)) taxonomyByName.set(cName, normChild);
      });
    }
  });

  // 2. Group items by parent category
  // parentKey -> { id, name, count, productIds: Set, childrenMap: Map }
  const parentMap = new Map();

  items.forEach((p) => {
    const pCatId = String(p.category?.id || p.category_id || p.categoryId || '').trim();
    const pCatName = String(p.category?.name || p.category_name || p.categoryName || '').trim();

    // Look up in indexed taxonomy
    const taxCat =
      taxonomyById.get(pCatId.toLowerCase()) ||
      taxonomyByName.get(pCatName.toLowerCase()) ||
      null;

    let parentId = null;
    let parentName = null;
    let childId = null;
    let childName = null;

    if (taxCat) {
      if (taxCat.parentId) {
        // taxCat is a child category! Find its parent or root
        const parentTax = taxonomyById.get(String(taxCat.parentId).toLowerCase());
        if (parentTax && !isInvalidCategoryName(parentTax.name)) {
          // If parent itself has a parent, ascend to root
          if (parentTax.parentId) {
            const rootTax = taxonomyById.get(String(parentTax.parentId).toLowerCase());
            if (rootTax && !isInvalidCategoryName(rootTax.name)) {
              parentId = rootTax.id;
              parentName = rootTax.name;
              childId = taxCat.id;
              childName = taxCat.name;
            } else {
              parentId = parentTax.id;
              parentName = parentTax.name;
              childId = taxCat.id;
              childName = taxCat.name;
            }
          } else {
            parentId = parentTax.id;
            parentName = parentTax.name;
            childId = taxCat.id;
            childName = taxCat.name;
          }
        } else {
          parentId = taxCat.id;
          parentName = taxCat.name;
        }
      } else {
        // taxCat is a root / parent category
        parentId = taxCat.id;
        parentName = taxCat.name;
      }
    } else {
      // Product category not found in taxonomy; derive directly from product if valid
      if (pCatName && !isInvalidCategoryName(pCatName)) {
        parentId = pCatId || `cat_${pCatName.toLowerCase().replace(/\s+/g, '_')}`;
        parentName = pCatName;
      }
    }

    if (!parentName) {
      parentName = 'Sản Phẩm Khác';
      parentId = 'cat_other';
    }

    const parentKey = parentName.toLowerCase();
    if (!parentMap.has(parentKey)) {
      parentMap.set(parentKey, {
        id: parentId,
        name: parentName,
        count: 0,
        productIds: new Set(),
        childrenMap: new Map(),
      });
    }

    const parentEntry = parentMap.get(parentKey);
    parentEntry.count += 1;
    parentEntry.productIds.add(p.id);

    // If product belongs to an explicit child category from taxonomy
    if (childName && !isInvalidCategoryName(childName) && childName.toLowerCase() !== parentKey) {
      const childKey = childName.toLowerCase();
      if (!parentEntry.childrenMap.has(childKey)) {
        parentEntry.childrenMap.set(childKey, {
          id: childId,
          name: childName,
          count: 0,
          productIds: new Set(),
        });
      }
      const childEntry = parentEntry.childrenMap.get(childKey);
      childEntry.count += 1;
      childEntry.productIds.add(p.id);
    }
  });

  // 3. For parents without taxonomy child mappings, check standard sub-patterns
  // This allows clean subcategory navigation (Bàn phím cơ, Chuột, Keycap, Switch) when all items are under 1 root
  parentMap.forEach((parentEntry) => {
    if (parentEntry.childrenMap.size === 0 && parentEntry.count >= 2) {
      const parentProducts = items.filter((p) => parentEntry.productIds.has(p.id));

      STANDARD_SUB_PATTERNS.forEach((pattern) => {
        const matching = parentProducts.filter((p) => {
          const pNameLower = String(p.name || '').toLowerCase();
          const pCatNameLower = String(p.category?.name || p.category_name || '').toLowerCase();
          return pattern.keywords.some((kw) => pNameLower.includes(kw) || pCatNameLower.includes(kw));
        });

        // Only create subcategory if it has products and doesn't subsume 100% of the parent
        if (matching.length > 0 && (matching.length < parentEntry.count || parentProducts.length > 1)) {
          parentEntry.childrenMap.set(pattern.name.toLowerCase(), {
            id: `${parentEntry.id}_${pattern.id}`,
            name: pattern.name,
            count: matching.length,
            matchKeywords: pattern.keywords,
            productIds: new Set(matching.map((p) => p.id)),
          });
        }
      });
    }
  });

  // 4. Build output tree: ONLY parent and child categories with count > 0!
  const parentCategories = [];
  const seenParentNames = new Set();

  parentMap.forEach((entry) => {
    const normName = entry.name.trim().toLowerCase();
    if (entry.count > 0 && !isInvalidCategoryName(entry.name) && !seenParentNames.has(normName)) {
      seenParentNames.add(normName);

      const children = [];
      const seenChildNames = new Set();

      entry.childrenMap.forEach((child) => {
        const normChildName = child.name.trim().toLowerCase();
        if (
          child.count > 0 &&
          !isInvalidCategoryName(child.name) &&
          normChildName !== normName &&
          !seenChildNames.has(normChildName)
        ) {
          seenChildNames.add(normChildName);
          children.push({
            id: child.id,
            name: child.name,
            count: child.count,
            matchKeywords: child.matchKeywords || null,
            productIds: child.productIds || null,
          });
        }
      });

      // Sort children by count descending
      children.sort((a, b) => b.count - a.count);

      parentCategories.push({
        id: entry.id,
        name: entry.name,
        count: entry.count,
        children,
      });
    }
  });

  // Sort parents by count descending
  parentCategories.sort((a, b) => b.count - a.count);

  return [
    { id: 'all', name: 'Sản Phẩm', count: items.length },
    ...parentCategories,
  ];
}
