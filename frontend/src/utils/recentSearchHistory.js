/**
 * Recent Searches, Views & Personalized User Interest Profile Utility
 * Manages search keywords history, recently viewed products, and per-account
 * shopping preference profiles (domain affinity, keyword weights, brand & budget preferences).
 */

const GUEST_SEARCHES_KEY = 'nexus_recent_searches';
const GUEST_VIEWS_KEY = 'nexus_recent_views';
const GUEST_INTEREST_PROFILE_KEY = 'nexus_guest_interest_profile_v1';
const MAX_SEARCHES = 10;
const MAX_VIEWS = 12;

const DOMAIN_DETECTORS = [
  {
    domain: 'LAPTOP',
    label: 'Laptop & Máy tính xách tay',
    defaultKeyword: 'Laptop',
    regex:
      /\b(laptop|may tinh xach tay|máy tính xách tay|macbook|thinkpad|vivobook|zenbook|ideapad|legion|loq|rog|tuf|inspiron|xps|nitro|ultrabook|notebook)\b/i,
  },
  {
    domain: 'PHONE',
    label: 'Điện thoại & Smartphone',
    defaultKeyword: 'Điện thoại',
    regex:
      /\b(dien thoai|điện thoại|smartphone|iphone|ip13|ip14|ip15|ip16|samsung|galaxy|xiaomi|redmi|oppo|vivo|pixel)\b/i,
  },
  {
    domain: 'AUDIO',
    label: 'Tai nghe & Thiết bị âm thanh',
    defaultKeyword: 'Tai nghe',
    regex:
      /\b(tai nghe|headphone|headphones|earbud|earbuds|airpods|planar|loa|speaker|amp|dac|audio|audeze|sennheiser|wh-1000xm)\b/i,
  },
  {
    domain: 'WATCH',
    label: 'Đồng hồ & Horology',
    defaultKeyword: 'Đồng hồ',
    regex:
      /\b(dong ho|đồng hồ|watch|chronograph|chrono|seiko|rolex|omega|tissot|casio|horology|timepiece|orient|valjoux)\b/i,
  },
  {
    domain: 'KEYBOARD',
    label: 'Bàn phím cơ & Phụ kiện',
    defaultKeyword: 'Bàn phím cơ',
    regex:
      /\b(ban phim|bàn phím|keyboard|ergosplit|keycap|switch|keychron|nuphy|akko|leopold)\b/i,
  },
  {
    domain: 'CAMERA',
    label: 'Máy ảnh & Ống kính',
    defaultKeyword: 'Máy ảnh',
    regex: /\b(may anh|máy ảnh|camera|lens|ong kinh|ống kính|leica|fujifilm|canon|nikon)\b/i,
  },
];

export function getCurrentUserStoragePrefix() {
  if (typeof window === 'undefined') return null;
  try {
    const rawUser =
      window.localStorage.getItem('nexus_user') || window.sessionStorage?.getItem('nexus_user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      const userId = parsed?.id || parsed?.userId || parsed?.sub || parsed?.email;
      if (userId) return `nexus_user_${userId}_`;
    }
  } catch {
    // ignore
  }
  return null;
}

function getStorageKeys() {
  const prefix = getCurrentUserStoragePrefix();
  return {
    searchesKey: prefix ? `${prefix}recent_searches` : GUEST_SEARCHES_KEY,
    viewsKey: prefix ? `${prefix}recent_views` : GUEST_VIEWS_KEY,
    interestKey: prefix ? `${prefix}interest_profile_v1` : GUEST_INTEREST_PROFILE_KEY,
  };
}

export function detectProductDomainFromText(text = '') {
  const clean = String(text || '').trim();
  if (!clean) return null;
  for (const entry of DOMAIN_DETECTORS) {
    if (entry.regex.test(clean)) {
      return entry;
    }
  }
  return null;
}

/**
 * Get current user's accumulated interest profile (scoped to account or guest).
 */
export function getUserInterestProfile() {
  if (typeof window === 'undefined') {
    return {
      domainScores: {},
      keywordCounts: {},
      preferredBrands: [],
      lastMaxPrice: null,
      topDomain: null,
      topDomainLabel: null,
      topQueryKeyword: null,
    };
  }
  const { interestKey } = getStorageKeys();
  try {
    let raw = window.localStorage.getItem(interestKey);
    if (!raw && interestKey !== GUEST_INTEREST_PROFILE_KEY) {
      const guestRaw = window.localStorage.getItem(GUEST_INTEREST_PROFILE_KEY);
      if (guestRaw) {
        window.localStorage.setItem(interestKey, guestRaw);
        raw = guestRaw;
      }
    }
    const parsed = raw ? JSON.parse(raw) : {};
    const domainScores = parsed?.domainScores && typeof parsed.domainScores === 'object' ? parsed.domainScores : {};
    const keywordCounts = parsed?.keywordCounts && typeof parsed.keywordCounts === 'object' ? parsed.keywordCounts : {};
    const preferredBrands = Array.isArray(parsed?.preferredBrands) ? parsed.preferredBrands : [];

    // Also bootstrap from recentSearches if profile is empty
    const recentSearches = getRecentSearches();
    if (Object.keys(domainScores).length === 0 && Object.keys(keywordCounts).length === 0 && recentSearches.length > 0) {
      recentSearches.forEach((kw, idx) => {
        const weight = Math.max(1, 4 - idx);
        const det = detectProductDomainFromText(kw);
        if (det) {
          domainScores[det.domain] = (domainScores[det.domain] || 0) + weight * 2;
        }
        const normKw = String(kw).trim();
        if (normKw) {
          keywordCounts[normKw] = (keywordCounts[normKw] || 0) + weight;
        }
      });
    }

    let topDomain = null;
    let maxDomainScore = 0;
    for (const [dom, score] of Object.entries(domainScores)) {
      if (Number(score) > maxDomainScore) {
        maxDomainScore = Number(score);
        topDomain = dom;
      }
    }

    let topKeyword = null;
    let maxKwScore = 0;
    for (const [kw, count] of Object.entries(keywordCounts)) {
      if (Number(count) > maxKwScore) {
        maxKwScore = Number(count);
        topKeyword = kw;
      }
    }

    const domainMeta = topDomain ? DOMAIN_DETECTORS.find((d) => d.domain === topDomain) : null;
    const topQueryKeyword = domainMeta?.defaultKeyword || topKeyword || null;

    return {
      domainScores,
      keywordCounts,
      preferredBrands,
      lastMaxPrice: parsed?.lastMaxPrice || null,
      topDomain,
      topDomainLabel: domainMeta?.label || topKeyword || null,
      topQueryKeyword,
    };
  } catch {
    return {
      domainScores: {},
      keywordCounts: {},
      preferredBrands: [],
      lastMaxPrice: null,
      topDomain: null,
      topDomainLabel: null,
      topQueryKeyword: null,
    };
  }
}

/**
 * Record user interest signal from search queries, AI assistant conversations, or product views.
 */
export function recordUserInterest({
  keyword = '',
  productType = null,
  categoryName = '',
  brand = null,
  maxPrice = null,
  weight = 2,
} = {}) {
  if (typeof window === 'undefined') return;
  const { interestKey } = getStorageKeys();
  try {
    const current = getUserInterestProfile();
    const domainScores = { ...(current.domainScores || {}) };
    const keywordCounts = { ...(current.keywordCounts || {}) };
    const brandsSet = new Set(current.preferredBrands || []);

    const combinedText = `${keyword || ''} ${categoryName || ''} ${brand || ''}`.trim();
    const detected =
      (productType && DOMAIN_DETECTORS.find((d) => d.domain === productType)) ||
      detectProductDomainFromText(combinedText);

    if (detected) {
      domainScores[detected.domain] = (Number(domainScores[detected.domain]) || 0) + Number(weight) * 2;
    }

    const cleanKw = String(keyword || '').trim();
    if (cleanKw && cleanKw.length >= 2 && cleanKw.length <= 80) {
      const normalizedKey = detected ? detected.defaultKeyword : cleanKw;
      keywordCounts[normalizedKey] = (Number(keywordCounts[normalizedKey]) || 0) + Number(weight);
    }

    if (brand && String(brand).trim()) {
      brandsSet.add(String(brand).trim());
    }

    const nextPayload = {
      domainScores,
      keywordCounts,
      preferredBrands: Array.from(brandsSet).slice(-6),
      lastMaxPrice: maxPrice || current.lastMaxPrice || null,
      updatedAt: new Date().toISOString(),
    };

    window.localStorage.setItem(interestKey, JSON.stringify(nextPayload));
    window.dispatchEvent(new CustomEvent('nexus_interest_profile_updated', { detail: nextPayload }));

    // Also persist asynchronously to PostgreSQL (catalog_svc.user_interest_profiles) if user is authenticated
    const isVitest = typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.MODE === 'test';
    const token =
      window.sessionStorage?.getItem('nexus_access_token') ||
      window.localStorage?.getItem('nexus_access_token');
    if (!isVitest && token && typeof fetch === 'function') {
      fetch('/api/v1/search/ai/state', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          searchKeyword: cleanKw || null,
          productType: detected ? detected.domain : productType,
          brand: brand || null,
          maxPrice: maxPrice || null,
          interestWeight: Number(weight) || 2,
        }),
      }).catch(() => {});
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Hydrate local cache from PostgreSQL UserInterestProfile when user logs in on any device/browser.
 */
export function hydrateInterestProfileFromServer(serverProfile) {
  if (typeof window === 'undefined' || !serverProfile) return;
  const { interestKey } = getStorageKeys();
  try {
    const hasServerData =
      (serverProfile.domainScores && Object.keys(serverProfile.domainScores).length > 0) ||
      (serverProfile.keywordCounts && Object.keys(serverProfile.keywordCounts).length > 0);
    if (!hasServerData) return;

    const current = getUserInterestProfile();
    const mergedDomains = { ...(current.domainScores || {}) };
    for (const [k, v] of Object.entries(serverProfile.domainScores || {})) {
      mergedDomains[k] = Math.max(Number(mergedDomains[k] || 0), Number(v || 0));
    }

    const mergedKeywords = { ...(current.keywordCounts || {}) };
    for (const [k, v] of Object.entries(serverProfile.keywordCounts || {})) {
      mergedKeywords[k] = Math.max(Number(mergedKeywords[k] || 0), Number(v || 0));
    }

    const brands = Array.from(
      new Set([...(serverProfile.preferredBrands || []), ...(current.preferredBrands || [])])
    ).slice(0, 8);

    const payload = {
      domainScores: mergedDomains,
      keywordCounts: mergedKeywords,
      preferredBrands: brands,
      lastMaxPrice: serverProfile.lastMaxPrice || current.lastMaxPrice || null,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(interestKey, JSON.stringify(payload));
    window.dispatchEvent(new CustomEvent('nexus_interest_profile_updated', { detail: payload }));
  } catch {
    // ignore
  }
}

/**
 * Compute personalization relevance score for a product against the user's interest profile.
 */
export function computeProductInterestScore(product, profileInput = null) {
  if (!product) return 0;
  const profile = profileInput || getUserInterestProfile();
  if (!profile || (!profile.topDomain && !profile.topQueryKeyword)) return 0;

  const text = `${product.name || product.title || ''} ${product.description || ''} ${
    product.category?.name || product.category || ''
  }`.toLowerCase();

  let score = 0;

  // 1. Check domain affinity scores
  for (const entry of DOMAIN_DETECTORS) {
    const domScore = Number(profile.domainScores?.[entry.domain] || 0);
    if (domScore > 0 && entry.regex.test(text)) {
      score += domScore * 15;
      if (profile.topDomain === entry.domain) {
        score += 100; // Strong boost for the user's #1 most searched domain (e.g. LAPTOP)
      }
    }
  }

  // 2. Check specific keyword affinity
  for (const [kw, count] of Object.entries(profile.keywordCounts || {})) {
    const kwLower = String(kw).toLowerCase();
    if (kwLower.length >= 2 && text.includes(kwLower)) {
      score += Number(count) * 12;
    }
  }

  // 3. Check preferred brands
  for (const b of profile.preferredBrands || []) {
    if (b && text.includes(String(b).toLowerCase())) {
      score += 25;
    }
  }

  return score;
}

/**
 * Sort products so items matching the user's accumulated search & AI profile appear first,
 * while preserving relative order among items with equal personalization scores.
 */
export function rankProductsByUserInterest(items = [], profileInput = null) {
  if (!Array.isArray(items) || items.length <= 1) return items;
  const profile = profileInput || getUserInterestProfile();
  if (!profile || (!profile.topDomain && !profile.topQueryKeyword)) return items;

  const decorated = items.map((item, index) => ({
    item,
    index,
    score: computeProductInterestScore(item, profile),
  }));

  const hasAnyPositiveBoost = decorated.some((d) => d.score > 0);
  if (!hasAnyPositiveBoost) return items;

  decorated.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.index - b.index;
  });

  return decorated.map((d) => d.item);
}

/**
 * Get list of recent search keywords
 * @returns {string[]}
 */
export function getRecentSearches() {
  if (typeof window === 'undefined') return [];
  const { searchesKey } = getStorageKeys();
  try {
    const raw = window.localStorage.getItem(searchesKey);
    if (!raw && searchesKey !== GUEST_SEARCHES_KEY) {
      const guestRaw = window.localStorage.getItem(GUEST_SEARCHES_KEY);
      if (guestRaw) {
        window.localStorage.setItem(searchesKey, guestRaw);
        return JSON.parse(guestRaw);
      }
    }
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/**
 * Save search keyword and automatically update user interest profile.
 * @param {string} keyword
 * @param {boolean} [hasResults=true]
 */
export function saveRecentSearch(keyword, hasResults = true) {
  if (typeof window === 'undefined') return;
  const clean = (keyword || '').trim();
  if (!clean) return;

  // Always record user interest intent even if current strict filter had 0 results
  recordUserInterest({ keyword: clean, weight: 3 });

  if (!hasResults) return;

  const { searchesKey } = getStorageKeys();
  try {
    const current = getRecentSearches();
    const filtered = current.filter((item) => item.toLowerCase() !== clean.toLowerCase());
    const updated = [clean, ...filtered].slice(0, MAX_SEARCHES);
    window.localStorage.setItem(searchesKey, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('nexus_recent_searches_updated', { detail: updated }));
  } catch {
    // ignore
  }
}

/**
 * Remove a single search keyword
 * @param {string} keyword
 */
export function removeRecentSearch(keyword) {
  if (typeof window === 'undefined') return;
  const clean = (keyword || '').trim().toLowerCase();
  const { searchesKey } = getStorageKeys();
  try {
    const current = getRecentSearches();
    const updated = current.filter((item) => item.toLowerCase() !== clean);
    window.localStorage.setItem(searchesKey, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('nexus_recent_searches_updated', { detail: updated }));
  } catch {
    // ignore
  }
}

/**
 * Clear all recent search keywords
 */
export function clearRecentSearches() {
  if (typeof window === 'undefined') return;
  const { searchesKey } = getStorageKeys();
  try {
    window.localStorage.removeItem(searchesKey);
    window.dispatchEvent(new CustomEvent('nexus_recent_searches_updated', { detail: [] }));
  } catch {
    // ignore
  }
}

/**
 * Get list of recently viewed products
 */
export function getRecentViews() {
  if (typeof window === 'undefined') return [];
  const { viewsKey } = getStorageKeys();
  try {
    const raw = window.localStorage.getItem(viewsKey);
    if (!raw && viewsKey !== GUEST_VIEWS_KEY) {
      const guestRaw = window.localStorage.getItem(GUEST_VIEWS_KEY);
      if (guestRaw) {
        window.localStorage.setItem(viewsKey, guestRaw);
        return JSON.parse(guestRaw);
      }
    }
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/**
 * Save recently viewed product and update user interest profile.
 * @param {Object} product
 */
export function saveRecentView(product) {
  if (typeof window === 'undefined' || !product || !product.id) return;
  const { viewsKey } = getStorageKeys();
  try {
    recordUserInterest({
      keyword: product.name || '',
      categoryName: product.category?.name || '',
      weight: 2,
    });

    const current = getRecentViews();
    const filtered = current.filter((item) => item.id !== product.id);

    const thumbnail =
      product.thumbnail ||
      (Array.isArray(product.images) &&
        (product.images.find((img) => img.isPrimary || img.is_primary)?.url ||
          product.images.find((img) => img.isPrimary || img.is_primary)?.imageUrl ||
          product.images[0]?.url ||
          product.images[0]?.imageUrl)) ||
      null;

    const displayPrice = Number(
      product.displayPrice ?? product.display_price ?? product.price ?? 0
    );

    const miniCard = {
      id: product.id,
      name: product.name,
      thumbnail,
      displayPrice,
      currency: product.currency || 'VND',
      condition: product.condition || 'NEW',
      isAuction: Boolean(product.isAuction || product.is_auction_enabled),
    };

    const updated = [miniCard, ...filtered].slice(0, MAX_VIEWS);
    window.localStorage.setItem(viewsKey, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('nexus_recent_views_updated', { detail: updated }));
  } catch {
    // ignore
  }
}

/**
 * Remove a single recently viewed product
 * @param {string} productId
 */
export function removeRecentView(productId) {
  if (typeof window === 'undefined' || !productId) return;
  const { viewsKey } = getStorageKeys();
  try {
    const current = getRecentViews();
    const updated = current.filter((item) => item.id !== productId);
    window.localStorage.setItem(viewsKey, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('nexus_recent_views_updated', { detail: updated }));
  } catch {
    // ignore
  }
}

/**
 * Clear all recently viewed products
 */
export function clearRecentViews() {
  if (typeof window === 'undefined') return;
  const { viewsKey } = getStorageKeys();
  try {
    window.localStorage.removeItem(viewsKey);
    window.dispatchEvent(new CustomEvent('nexus_recent_views_updated', { detail: [] }));
  } catch {
    // ignore
  }
}
