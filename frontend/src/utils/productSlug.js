/**
 * productSlug.js
 * Utilities for pure SEO-friendly slug URLs and category query resolution in NEXUS eCommerce.
 */

const memorySlugMap = new Map();
const memoryAuctionSlugMap = new Map();

/**
 * Checks if a string is a valid standard UUID (v4/general).
 */
export function isUuid(str) {
  if (!str || typeof str !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str.trim());
}

/**
 * Saves a slug -> id mapping in memory and sessionStorage.
 */
export function saveSlugMapping(slug, id) {
  if (!slug || !id) return;
  memorySlugMap.set(slug, id);
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      sessionStorage.setItem(`nexus_slug_${slug}`, id);
    } catch {
      // ignore
    }
  }
}

/**
 * Retrieves an id for a given slug from memory or sessionStorage.
 */
export function getSlugMapping(slug) {
  if (!slug) return null;
  if (memorySlugMap.has(slug)) {
    return memorySlugMap.get(slug);
  }
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const stored = sessionStorage.getItem(`nexus_slug_${slug}`);
      if (stored) {
        memorySlugMap.set(slug, stored);
        return stored;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

/**
 * Converts a string (including Vietnamese with diacritics) into a clean SEO-friendly slug.
 * Example: "Bàn phím cơ Keychron Q1 Pro Wireless CNC Nhôm" -> "ban-phim-co-keychron-q1-pro-wireless-cnc-nhom"
 */
export function toSlug(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .toLowerCase()
    // Decompose diacritics
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    // Replace Vietnamese d/đ
    .replace(/[\u0111\u0110]/g, 'd')
    // Replace non-alphanumeric with hyphen
    .replace(/[^a-z0-9]+/g, '-')
    // Trim leading and trailing hyphens
    .replace(/^-+|-+$/g, '')
    // Collapse consecutive hyphens
    .replace(/-+/g, '-');
}

/**
 * Generates a clean, pure SEO path for a product detail page:
 * /products/${slug} (NO trailing UUIDs)
 * If name is missing, falls back to /products/${id}.
 */
export function toProductPath(nameOrProduct, maybeId) {
  let name;
  let id;

  if (nameOrProduct && typeof nameOrProduct === 'object') {
    name = nameOrProduct.name || nameOrProduct.title || '';
    id = nameOrProduct.id || nameOrProduct.productId || '';
  } else {
    name = nameOrProduct || '';
    id = maybeId || '';
  }

  const slug = toSlug(name);
  if (slug && id) {
    saveSlugMapping(slug, id);
  }

  if (slug) {
    return `/products/${slug}`;
  }
  return id ? `/products/${id}` : '/products';
}

/**
 * Generates a clean, pure SEO path for editing a seller product:
 * /seller/product/edit/${slug} (NO UUIDs in the URL)
 * Saves the slug -> id mapping so the edit page resolves immediately.
 * If name is missing, falls back to /seller/product/edit/${id}.
 */
export function toSellerEditProductPath(nameOrProduct, maybeId) {
  let name;
  let id;

  if (nameOrProduct && typeof nameOrProduct === 'object') {
    name = nameOrProduct.name || nameOrProduct.title || '';
    id = nameOrProduct.id || nameOrProduct.productId || '';
  } else {
    name = nameOrProduct || '';
    id = maybeId || '';
  }

  const slug = toSlug(name);
  if (slug && id) {
    saveSlugMapping(slug, id);
  }

  if (slug) {
    return `/seller/product/edit/${slug}`;
  }
  return id ? `/seller/product/edit/${id}` : '/seller/product/create';
}

/**
 * Generates an SEO slug for a category, stripping store-specific suffixes.
 * Example: "Điện tử & Công nghệ" -> "dien-tu-cong-nghe"
 * Example: "Bàn phím cơ & Phụ kiện Store" -> "ban-phim-co-phu-kien"
 */
export function toCategorySlug(name) {
  if (!name || typeof name !== 'string') return '';
  const clean = name
    .replace(/\b(store|shop|cửa hàng|official|gian hàng)\b/gi, '')
    .trim();
  return toSlug(clean || name);
}

/**
 * Generates an SEO path for a category filter:
 * /danh-muc/${slug}
 */
export function toCategoryPath(categoryOrName) {
  let slug = '';
  if (categoryOrName && typeof categoryOrName === 'object') {
    const explicitSlug = categoryOrName.slug ? String(categoryOrName.slug).trim() : '';
    slug = explicitSlug || toCategorySlug(categoryOrName.name || categoryOrName.title || '');
  } else if (typeof categoryOrName === 'string') {
    slug = toCategorySlug(categoryOrName);
  }
  return slug ? `/danh-muc/${encodeURIComponent(slug)}` : '/products';
}

/**
 * Extracts product ID or slug from a route param or path segment.
 * If the path contains a legacy "--uuid", extracts the uuid.
 * If the slug is in cache, resolves to ID.
 * Otherwise returns the param/slug for dynamic search resolution.
 */
export function extractProductId(param) {
  if (!param || typeof param !== 'string') return '';
  const clean = param.trim();

  // 1. Explicit delimiter "--" from earlier migration
  if (clean.includes('--')) {
    const parts = clean.split('--');
    const tail = parts[parts.length - 1];
    if (tail) return tail;
  }

  // 2. Direct UUID or Trailing UUID (8-4-4-4-12 hex characters)
  const trailingUuidMatch = clean.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
  if (trailingUuidMatch) {
    return trailingUuidMatch[1];
  }

  // 3. Known ID prefixes (prod-, bds-, job-)
  if (/^(prod-[a-zA-Z0-9_-]+|bds-[a-zA-Z0-9_-]+|job-[a-zA-Z0-9_-]+)$/i.test(clean)) {
    return clean;
  }

  // 4. Cached slug mapping
  const mappedId = getSlugMapping(clean);
  if (mappedId) {
    return mappedId;
  }

  // 5. Return clean slug as-is (ProductDetailPage will resolve via search)
  return clean;
}

/**
 * Resolves a category filter ID from query parameters against the list of global categories.
 * Smartly maps SEO category slugs (e.g. "dien-tu-cong-nghe") or store category names/slugs
 * to their Global Category ID.
 */
export function resolveCategoryFilter(categoryParam, categoryNameParam, categoriesList = []) {
  if (!categoryParam && !categoryNameParam) return null;
  const rawParam = categoryParam ? String(categoryParam).trim() : '';
  const rawName = categoryNameParam ? String(categoryNameParam).trim() : '';

  if (rawParam.toLowerCase() === 'all') return 'all';

  const list = Array.isArray(categoriesList) ? categoriesList : [];
  if (list.length === 0) return rawParam || null;

  // 1. Direct ID match (for raw UUIDs or mock fixture IDs like 'cat_01')
  if (rawParam) {
    const matchById = list.find((c) => String(c.id).toLowerCase() === rawParam.toLowerCase());
    if (matchById) return matchById.id;
  }

  // 2. Slug match: convert category names and search param to slugs
  const isParamUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawParam);
  const paramSlug = !isParamUuid ? (toCategorySlug(rawParam) || toSlug(rawParam)) : '';
  const nameSlug = toCategorySlug(rawName) || toSlug(rawName);
  const slugsToTry = [paramSlug, nameSlug].filter(Boolean);

  for (const targetSlug of slugsToTry) {
    // Exact slug match
    const matchBySlug = list.find((c) => {
      if (!c.name || c.id === 'all') return false;
      return toCategorySlug(c.name) === targetSlug || toSlug(c.name) === targetSlug;
    });
    if (matchBySlug) return matchBySlug.id;

    // Fuzzy / Substring slug match (e.g. store suffix or subcategory match)
    const matchByFuzzySlug = list.find((c) => {
      if (!c.name || c.id === 'all') return false;
      const cSlug = toCategorySlug(c.name);
      return (
        cSlug === targetSlug ||
        (targetSlug.length >= 4 && cSlug.includes(targetSlug)) ||
        (cSlug.length >= 4 && targetSlug.includes(cSlug))
      );
    });
    if (matchByFuzzySlug) return matchByFuzzySlug.id;
  }

  // 3. Direct unslugified name match
  const searchName = rawName || rawParam;
  if (searchName) {
    const matchByName = list.find(
      (c) => c.name && c.name.toLowerCase() === searchName.toLowerCase()
    );
    if (matchByName) return matchByName.id;
  }

  return rawParam || null;
}

/**
 * Saves an auction slug -> id mapping in memory and sessionStorage.
 */
export function saveAuctionSlugMapping(slug, id) {
  if (!slug || !id) return;
  const key = String(slug).trim().toLowerCase();
  if (!key) return;
  memoryAuctionSlugMap.set(key, String(id));
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      sessionStorage.setItem(`nexus_auction_slug_${key}`, String(id));
    } catch {
      // ignore
    }
  }
}

/**
 * Retrieves an auction id for a given slug from memory or sessionStorage.
 */
export function getAuctionSlugMapping(slug) {
  if (!slug) return null;
  const key = String(slug).trim().toLowerCase();
  if (!key) return null;
  if (memoryAuctionSlugMap.has(key)) {
    return memoryAuctionSlugMap.get(key);
  }
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const stored = sessionStorage.getItem(`nexus_auction_slug_${key}`);
      if (stored) {
        memoryAuctionSlugMap.set(key, stored);
        return stored;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

/**
 * Generates a clean SEO path for an auction room using the authoritative backend slug:
 * /auctions/${slug}
 * Falls back safely to /auctions/${id} when backend slug is absent.
 */
export function toAuctionPath(auctionOrId, maybeSlug) {
  let id;
  let slug;

  if (auctionOrId && typeof auctionOrId === 'object') {
    id = auctionOrId.id || auctionOrId.auctionId || '';
    slug = auctionOrId.slug || auctionOrId.auctionSlug || auctionOrId.auction_slug || '';
  } else {
    id = auctionOrId || '';
    slug = maybeSlug || '';
  }

  const cleanSlug = slug ? String(slug).trim() : '';
  const cleanId = id ? String(id).trim() : '';

  if (cleanSlug) {
    if (cleanId) {
      saveAuctionSlugMapping(cleanSlug, cleanId);
    }
    return `/auctions/${encodeURIComponent(cleanSlug)}`;
  }

  return cleanId ? `/auctions/${encodeURIComponent(cleanId)}` : '/auctions';
}
