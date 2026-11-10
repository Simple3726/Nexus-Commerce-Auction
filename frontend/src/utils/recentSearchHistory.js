/**
 * Recent Searches & Views Storage Utility
 * Manages search keywords history and recently viewed products.
 * Supports:
 * - Garbage prevention (only save keyword if search returned results)
 * - Deduplication (bring re-searched/re-viewed item to the front)
 * - Capacity limits (10-15 items max)
 * - Granular & bulk removal
 * - Guest LocalStorage + Account synced storage
 */

const GUEST_SEARCHES_KEY = 'nexus_recent_searches';
const GUEST_VIEWS_KEY = 'nexus_recent_views';
const MAX_SEARCHES = 10;
const MAX_VIEWS = 12;

function getCurrentUserStoragePrefix() {
  if (typeof window === 'undefined') return null;
  try {
    const rawUser = window.localStorage.getItem('nexus_user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      const userId = parsed?.id || parsed?.userId || parsed?.sub;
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
  };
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
      // Migrate guest searches if user searches are empty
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
 * Save search keyword. Only saves when hasResults is true (anti-garbage).
 * Moves existing keyword to top (deduplication).
 * @param {string} keyword
 * @param {boolean} [hasResults=true]
 */
export function saveRecentSearch(keyword, hasResults = true) {
  if (typeof window === 'undefined') return;
  const clean = (keyword || '').trim();
  if (!clean || !hasResults) return;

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
 * @returns {Array<{ id: string, name: string, thumbnail: string, displayPrice: number, currency: string, condition?: string }>}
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
 * Save recently viewed product.
 * @param {Object} product
 */
export function saveRecentView(product) {
  if (typeof window === 'undefined' || !product || !product.id) return;
  const { viewsKey } = getStorageKeys();
  try {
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
