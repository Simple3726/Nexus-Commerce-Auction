import { isSellerWorkspace } from './auth';
import { getAccessToken } from '../api/client';
import {
  isValidUuid,
  addCartItem,
  updateCartItem,
  removeCartItemApi,
  getCart,
  resolveItemSku,
  clearCachedCheckoutIdempotencyKey,
} from '../api/commerce';
import { getProductById } from '../api/catalog';

const CART_STORAGE_KEY = 'nexus_cart_items';
const CART_UNSELECTED_KEY = 'nexus_cart_unselected';
const CHECKOUT_SELECTION_KEY = 'nexus_checkout_selection';
const PENDING_PURCHASED_KEY = 'nexus_pending_purchased_items';
const PAYMENT_CLEANUP_DONE_KEY = 'nexus_payment_cleanup_done';
const DELETE_GRACE_WINDOW_MS = 15000;
const pendingDeletePromises = new Set();
const recentlyDeletedItems = new Map();

function markDeletedIdentifier(id) {
  if (!id) return;
  const normalized = String(id).trim().toLowerCase();
  if (normalized) {
    recentlyDeletedItems.set(normalized, Date.now());
  }
}

function clearDeletedIdentifier(id) {
  if (!id) return;
  const normalized = String(id).trim().toLowerCase();
  if (normalized) {
    recentlyDeletedItems.delete(normalized);
  }
}

function isRecentlyDeleted(serverItem) {
  if (!serverItem || recentlyDeletedItems.size === 0) return false;
  const now = Date.now();
  for (const [k, ts] of recentlyDeletedItems.entries()) {
    if (now - ts > DELETE_GRACE_WINDOW_MS) {
      recentlyDeletedItems.delete(k);
    }
  }
  const candidates = [serverItem.cartItemId, serverItem.productId, serverItem.id]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());
  return candidates.some((c) => recentlyDeletedItems.has(c));
}

function trackDeletePromise(promise) {
  if (!promise) return promise;
  pendingDeletePromises.add(promise);
  const cleanup = () => pendingDeletePromises.delete(promise);
  promise.then(cleanup, cleanup);
  return promise;
}

export const DEFAULT_CART_FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';

function getCurrentUserScopeSuffix() {
  if (typeof window === 'undefined') return '';
  try {
    const userRaw =
      window.sessionStorage?.getItem('nexus_user') ||
      window.localStorage?.getItem('nexus_user');
    if (userRaw) {
      const u = JSON.parse(userRaw);
      const uid = u.id || u.userId || u.sub;
      if (uid) return `_${uid}`;
    }
  } catch {
    // fallback
  }
  return '';
}

export function getCartStorageKey() {
  if (typeof window === 'undefined') return CART_STORAGE_KEY;
  const suffix = getCurrentUserScopeSuffix();
  return suffix ? `${CART_STORAGE_KEY}${suffix}` : CART_STORAGE_KEY;
}

export function getCartUnselectedStorageKey() {
  const suffix = getCurrentUserScopeSuffix();
  return suffix ? `${CART_UNSELECTED_KEY}${suffix}` : CART_UNSELECTED_KEY;
}

export function getCheckoutSelectionStorageKey() {
  const suffix = getCurrentUserScopeSuffix();
  return suffix ? `${CHECKOUT_SELECTION_KEY}${suffix}` : CHECKOUT_SELECTION_KEY;
}

export function getPendingPurchasedStorageKey(orderId = '') {
  const suffix = getCurrentUserScopeSuffix();
  const base = suffix ? `${PENDING_PURCHASED_KEY}${suffix}` : PENDING_PURCHASED_KEY;
  return orderId ? `${base}_${String(orderId).trim()}` : base;
}

/**
 * Sanitizes image URL to avoid dead blob: or empty values
 * @param {string} url
 * @returns {string}
 */
export function sanitizeCartThumbnail(url) {
  if (!url || typeof url !== 'string' || url.startsWith('blob:')) {
    return DEFAULT_CART_FALLBACK_IMAGE;
  }
  return url;
}

/**
 * Safely retrieves cart items from localStorage, automatically sanitizing any invalid/expired blob URLs.
 * @returns {Array} Array of cart items
 */
export function getCartItems() {
  if (typeof window === 'undefined') return [];
  try {
    const key = getCartStorageKey();
    let raw = localStorage.getItem(key);
    if (!raw && key !== CART_STORAGE_KEY) {
      raw = localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        try {
          localStorage.setItem(key, raw);
        } catch {
          // ignore
        }
      }
    }
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    let hasChanges = false;
    const sanitized = parsed
      .filter((item) => Boolean(item && typeof item === 'object' && (item.id || item.cartItemId || item.productId)))
      .map((item) => {
        if (item && item.thumbnail && (typeof item.thumbnail !== 'string' || item.thumbnail.startsWith('blob:'))) {
          hasChanges = true;
          return {
            ...item,
            thumbnail: DEFAULT_CART_FALLBACK_IMAGE,
          };
        }
        return item;
      });

    if (sanitized.length !== parsed.length) {
      hasChanges = true;
    }

    if (hasChanges) {
      try {
        localStorage.setItem(key, JSON.stringify(sanitized));
      } catch {
        // ignore write error
      }
    }

    return sanitized;
  } catch (err) {
    console.warn('Failed to parse cart items from localStorage:', err);
    return [];
  }
}

/**
 * Saves cart items to localStorage and dispatches an update event
 * @param {Array} items
 * @param {Object} [options={}]
 * @param {string} [options.action='sync'] 'add' | 'update' | 'remove' | 'clear' | 'sync'
 */
export function saveCartItems(items, options = {}) {
  if (typeof window === 'undefined') return;
  try {
    const key = getCartStorageKey();
    localStorage.setItem(key, JSON.stringify(items));
    if (key !== CART_STORAGE_KEY) {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    }
    const action = options?.action || 'sync';
    window.dispatchEvent(new CustomEvent('nexus_cart_updated', { detail: { items, action } }));
  } catch (err) {
    console.error('Failed to save cart items to localStorage:', err);
  }
}

/**
 * Helper to compute unique item key in cart:
 * If item has cartItemId, use it.
 * Otherwise, if item has variantId, format as `${item.id}_${item.variantId}`.
 * Otherwise fall back to `item.id`.
 */
export function getCartItemKey(item) {
  if (!item) return '';
  return item.cartItemId || (item.variantId ? `${item.id}_${item.variantId}` : String(item.id));
}

function buildCartItemPayload(product, quantity = 1, options = {}) {
  const targetId = String(product.id || `item_${Date.now()}`);
  const variantDescription =
    options.variantDescription ||
    options.variantName ||
    (options.selectedFinish?.name
      ? `${options.selectedFinish.name}${options.selectedSecondary?.name ? ` / ${options.selectedSecondary.name}` : ''}`
      : '') ||
    product.variant_name ||
    product.sku ||
    'Standard Lot';

  const rawVariantId =
    options.variantId ??
    (options.sku && options.sku !== product.sku ? options.sku : null);
  const variantId =
    rawVariantId != null && String(rawVariantId).trim() !== ''
      ? String(rawVariantId).trim()
      : null;

  const cartItemId = variantId ? `${targetId}_${variantId}` : targetId;
  const numQuantity = Math.max(1, Number(quantity) || 1);
  const effectivePrice = parseFloat(
    options.price ?? product.display_price ?? product.price ?? 0
  );

  const rawThumb =
    options.thumbnail ||
    product.thumbnail ||
    (Array.isArray(product.images) &&
      (product.images[0]?.url ||
        product.images[0]?.imageUrl ||
        product.images[0]?.image_url ||
        product.images[0])) ||
    DEFAULT_CART_FALLBACK_IMAGE;

  return {
    id: targetId,
    cartItemId,
    variantId,
    name: product.name || 'Nexus Product',
    thumbnail: sanitizeCartThumbnail(rawThumb),
    price: effectivePrice,
    currency: product.currency || 'VND',
    quantity: numQuantity,
    isAuction: Boolean(product.is_auction_enabled),
    badge: product.is_auction_enabled ? 'AUCTION LOT' : 'RETAIL BUY',
    sku:
      options.sku ||
      product.sku ||
      (product.id ? `NX-${String(product.id).slice(0, 8).toUpperCase()}` : 'NX-ITEM-01'),
    variantDescription,
    variantName: options.variantName || variantDescription,
    sellerId: product.seller_id || product.sellerId || options.sellerId || null,
    storeId: product.store_id || product.storeId || options.storeId || product.seller_id || product.sellerId || null,
    stock:
      options.stock ??
      product.quantity_available ??
      product.available_quantity ??
      product.stock ??
      null,
    storeName:
      options.storeName ||
      product.store_name ||
      product.storeName ||
      product.seller_name ||
      product.sellerName ||
      product.seller?.store_name ||
      product.seller?.storeName ||
      null,
    categoryId:
      options.categoryId ||
      product.category_id ||
      product.categoryId ||
      product.category?.id ||
      null,
    categoryName:
      options.categoryName ||
      product.category_name ||
      product.categoryName ||
      product.category?.name ||
      null,
    categorySlug:
      options.categorySlug ||
      product.category_slug ||
      product.categorySlug ||
      product.category?.slug ||
      null,
    category:
      options.category ||
      product.category ||
      null,
    weightGrams: Number(options.weightGrams ?? product.weightGrams ?? product.weight_grams ?? 500),
    lengthCm: Number(options.lengthCm ?? product.lengthCm ?? product.length_cm ?? 20),
    widthCm: Number(options.widthCm ?? product.widthCm ?? product.width_cm ?? 15),
    heightCm: Number(options.heightCm ?? product.heightCm ?? product.height_cm ?? 10),
    addedAt: new Date().toISOString(),
  };
}

export function mergeBuyNowItemsForSync(cartItems = [], selection = null) {
  const baseItems = Array.isArray(cartItems) ? cartItems : [];
  if (selection?.mode !== 'BUY_NOW' || !Array.isArray(selection.items) || selection.items.length === 0) {
    return baseItems;
  }

  const buyNowItems = selection.items;
  const buyNowKeys = new Set(buyNowItems.map((item) => getCartItemKey(item)).filter(Boolean));
  const remaining = baseItems.filter((item) => !buyNowKeys.has(getCartItemKey(item)));
  return [...buyNowItems, ...remaining];
}

/**
 * Adds a product to the cart.
 * If product with same id & variant already exists, increments quantity.
 * Otherwise prepends new item.
 *
 * @param {Object} product
 * @param {number} [quantity=1]
 * @param {Object} [options={}] additional options like variant name, finish, etc.
 * @returns {Array} Updated cart items
 */
export function addToCart(product, quantity = 1, options = {}) {
  if (isSellerWorkspace()) {
    return getCartItems();
  }
  if (!product) return getCartItems();

  const currentItems = getCartItems();

  // Prevent seller from purchasing their own products
  try {
    const userRaw =
      typeof window !== 'undefined'
        ? window.localStorage?.getItem('nexus_user') || window.sessionStorage?.getItem('nexus_user')
        : null;
    if (userRaw) {
      const u = JSON.parse(userRaw);
      const sellerId = product?.seller_id || product?.sellerId;
      if (sellerId && (String(sellerId) === String(u.id) || String(sellerId) === String(u.userId))) {
        return currentItems;
      }
    }
  } catch {
    // ignore parse errors
  }
  const targetId = String(product.id || `item_${Date.now()}`);
  const variantDescription =
    options.variantDescription ||
    options.variantName ||
    (options.selectedFinish?.name
      ? `${options.selectedFinish.name}${options.selectedSecondary?.name ? ` / ${options.selectedSecondary.name}` : ''}`
      : '') ||
    product.variant_name ||
    product.sku ||
    'Standard Lot';

  const rawVariantId =
    options.variantId ??
    (options.sku && options.sku !== product.sku ? options.sku : null);
  const variantId =
    rawVariantId != null && String(rawVariantId).trim() !== ''
      ? String(rawVariantId).trim()
      : null;

  const cartItemId = variantId
    ? `${targetId}_${variantId}`
    : targetId;

  // Matching existing item MUST be by specific variant (cartItemId / itemKey), NOT solely product.id
  const existingIndex = currentItems.findIndex(
    (item) => getCartItemKey(item) === cartItemId
  );

  let updatedItems;
  const numQuantity = Math.max(1, Number(quantity) || 1);
  const effectivePrice = parseFloat(
    options.price ?? product.display_price ?? product.price ?? 0
  );

  if (existingIndex >= 0) {
    updatedItems = currentItems.map((item, idx) => {
      if (idx === existingIndex) {
        return {
          ...item,
          quantity: options?.replaceQuantity ? numQuantity : item.quantity + numQuantity,
          variantDescription: variantDescription || item.variantDescription,
          price: !isNaN(effectivePrice) && effectivePrice > 0 ? effectivePrice : item.price,
          stock:
            options.stock ??
            product.quantity_available ??
            product.available_quantity ??
            product.stock ??
            item.stock ??
            null,
          storeName:
            options.storeName ||
            product.store_name ||
            product.storeName ||
            product.seller_name ||
            product.sellerName ||
            product.seller?.store_name ||
            product.seller?.storeName ||
            item.storeName ||
            null,
          weightGrams: Number(options.weightGrams ?? product.weightGrams ?? product.weight_grams ?? item.weightGrams ?? 500),
          lengthCm: Number(options.lengthCm ?? product.lengthCm ?? product.length_cm ?? item.lengthCm ?? 20),
          widthCm: Number(options.widthCm ?? product.widthCm ?? product.width_cm ?? item.widthCm ?? 15),
          heightCm: Number(options.heightCm ?? product.heightCm ?? product.height_cm ?? item.heightCm ?? 10),
        };
      }
      return item;
    });
  } else {
    const newItem = buildCartItemPayload(product, numQuantity, options);
    updatedItems = [newItem, ...currentItems];
  }

  clearDeletedIdentifier(targetId);
  clearDeletedIdentifier(cartItemId);

  saveCartItems(updatedItems, { action: 'add' });
  clearCachedCheckoutIdempotencyKey();

  // Non-blocking background sync to commerce-service (/api/v1/cart/items) when authenticated
  if (!options?.skipBackgroundSync && getAccessToken() && isValidUuid(targetId)) {
    const itemToSync = updatedItems.find(
      (i) => String(i.id) === targetId && (!variantId || String(i.variantId) === String(variantId))
    ) || {
      id: targetId,
      sku: options.sku || product.sku,
      variantId,
    };

    Promise.resolve(resolveItemSku(itemToSync))
      .then((resolvedSku) => {
        if (resolvedSku) {
          return addCartItem({ productId: targetId, sku: resolvedSku, quantity: numQuantity });
        }
        return null;
      })
      .then((res) => {
        if (res) {
          // Sync server cartItemId into local cache so subsequent remove/clear operations can reach backend
          return loadCartFromServer().catch(() => {});
        }
      })
      .catch(() => {
        // Ignore background sync failure; checkout sync will reconcile
      });
  }

  return updatedItems;
}

/**
 * Direct purchase helper for a single specific product:
 * Skips adding to the local cart completely, saves a standalone BUY_NOW checkout selection
 * with the exact product-page quantity, syncs to backend checkout cart if authenticated,
 * and clears stale checkout idempotency keys before navigating to /checkout.
 */
export async function buyNowSingleProduct(product, quantity = 1, options = {}) {
  if (!product) return getCartItems();

  clearCachedCheckoutIdempotencyKey();
  const buyNowItem = buildCartItemPayload(product, quantity, options);
  const itemKey = getCartItemKey(buyNowItem);

  saveCheckoutSelection({
    mode: 'BUY_NOW',
    selectedKeys: itemKey ? [itemKey] : [],
    selectedCartItemIds: [],
    items: [buyNowItem],
  });

  return getCartItems();
}

/**
 * Updates quantity of a specific cart item
 * @param {string} itemId
 * @param {number} quantity
 * @returns {Array} Updated cart items
 */
export function updateCartQuantity(itemId, quantity) {
  const currentItems = getCartItems();
  const numQty = Number(quantity);

  if (numQty <= 0) {
    return removeCartItem(itemId);
  }

  let matchedItem = null;
  const updatedItems = currentItems.map((item) => {
    const key = getCartItemKey(item);
    const matches =
      key === itemId ||
      item.cartItemId === itemId ||
      item.serverCartItemId === itemId ||
      String(item.id) === String(itemId) ||
      (item.variantId && `${item.id}_${item.variantId}` === String(itemId));
    if (matches) {
      matchedItem = item;
      return { ...item, quantity: numQty };
    }
    return item;
  });

  saveCartItems(updatedItems, { action: 'update' });
  clearCachedCheckoutIdempotencyKey();

  const serverCartItemId =
    matchedItem?.serverCartItemId ||
    (isValidUuid(matchedItem?.cartItemId) ? matchedItem.cartItemId : null);
  if (getAccessToken() && serverCartItemId) {
    updateCartItem(serverCartItemId, numQty).catch(() => {});
  }

  return updatedItems;
}

/**
 * Removes an item from the cart
 * @param {string} itemId
 * @returns {Array} Updated cart items
 */
export function removeCartItem(itemId) {
  const currentItems = getCartItems();
  let removedItem = null;
  const updatedItems = currentItems.filter((item) => {
    const key = getCartItemKey(item);
    const matches =
      key === itemId ||
      item.cartItemId === itemId ||
      item.serverCartItemId === itemId ||
      String(item.id) === String(itemId) ||
      (item.variantId && `${item.id}_${item.variantId}` === String(itemId));
    if (matches) removedItem = item;
    return !matches;
  });

  if (removedItem) {
    markDeletedIdentifier(removedItem.id);
    markDeletedIdentifier(removedItem.productId);
    markDeletedIdentifier(removedItem.cartItemId);
    markDeletedIdentifier(removedItem.serverCartItemId);
  }
  markDeletedIdentifier(itemId);

  saveCartItems(updatedItems, { action: 'remove' });
  clearCachedCheckoutIdempotencyKey();

  const serverCartItemId =
    removedItem?.serverCartItemId ||
    (isValidUuid(removedItem?.cartItemId) ? removedItem.cartItemId : null);
  if (getAccessToken()) {
    if (serverCartItemId) {
      trackDeletePromise(removeCartItemApi(serverCartItemId).catch(() => {}));
    } else if (removedItem?.id) {
      trackDeletePromise(
        getCart()
          .then((serverCart) => {
            const match = (serverCart?.items || []).find(
              (si) => String(si.productId).toLowerCase() === String(removedItem.id).toLowerCase()
            );
            if (match?.cartItemId) {
              markDeletedIdentifier(match.cartItemId);
              return removeCartItemApi(match.cartItemId).catch(() => {});
            }
          })
          .catch(() => {})
      );
    }
  }

  return updatedItems;
}

/**
 * Removes multiple items from the cart by their ids or cartItemIds
 * @param {Array<string>} itemIds
 * @returns {Array} Updated cart items
 */
export function removeCartItems(itemIds = []) {
  if (!Array.isArray(itemIds) || itemIds.length === 0) return getCartItems();
  const idSet = new Set(itemIds.map((id) => String(id)));
  const currentItems = getCartItems();
  const removedServerIds = [];
  const removedProductIds = [];
  const updatedItems = currentItems.filter((item) => {
    const key = getCartItemKey(item);
    const matches =
      idSet.has(key) ||
      (item.cartItemId && idSet.has(item.cartItemId)) ||
      (item.serverCartItemId && idSet.has(item.serverCartItemId)) ||
      idSet.has(String(item.id)) ||
      (item.variantId && idSet.has(`${item.id}_${item.variantId}`));
    if (matches) {
      markDeletedIdentifier(item.id);
      markDeletedIdentifier(item.productId);
      markDeletedIdentifier(item.cartItemId);
      markDeletedIdentifier(item.serverCartItemId);
      const serverCartItemId =
        item?.serverCartItemId ||
        (isValidUuid(item?.cartItemId) ? item.cartItemId : null);
      if (serverCartItemId) {
        removedServerIds.push(serverCartItemId);
      } else if (item?.id) {
        removedProductIds.push(String(item.id).toLowerCase());
      }
    }
    return !matches;
  });

  itemIds.forEach((id) => markDeletedIdentifier(id));

  saveCartItems(updatedItems, { action: 'remove' });
  clearCachedCheckoutIdempotencyKey();

  if (getAccessToken()) {
    if (removedServerIds.length > 0) {
      removedServerIds.forEach((sid) => trackDeletePromise(removeCartItemApi(sid).catch(() => {})));
    }
    if (removedProductIds.length > 0) {
      trackDeletePromise(
        getCart()
          .then((serverCart) => {
            const promises = (serverCart?.items || [])
              .filter((si) => removedProductIds.includes(String(si.productId).toLowerCase()) && si.cartItemId)
              .map((si) => {
                markDeletedIdentifier(si.cartItemId);
                return removeCartItemApi(si.cartItemId).catch(() => {});
              });
            return Promise.allSettled(promises);
          })
          .catch(() => {})
      );
    }
  }

  return updatedItems;
}

/**
 * Clears all items in the cart both locally and in backend database
 */
export function clearCart() {
  const currentItems = getCartItems();
  currentItems.forEach((item) => {
    markDeletedIdentifier(item.id);
    markDeletedIdentifier(item.productId);
    markDeletedIdentifier(item.cartItemId);
    markDeletedIdentifier(item.serverCartItemId);
  });
  saveCartItems([], { action: 'clear' });
  clearCachedCheckoutIdempotencyKey();

  if (getAccessToken()) {
    currentItems.forEach((item) => {
      const serverCartItemId =
        item?.serverCartItemId ||
        (isValidUuid(item?.cartItemId) ? item.cartItemId : null);
      if (serverCartItemId) {
        trackDeletePromise(removeCartItemApi(serverCartItemId).catch(() => {}));
      }
    });

    trackDeletePromise(
      getCart()
        .then((serverCart) => {
          if (serverCart?.items && serverCart.items.length > 0) {
            const promises = serverCart.items
              .filter((si) => si.cartItemId)
              .map((si) => {
                markDeletedIdentifier(si.cartItemId);
                return removeCartItemApi(si.cartItemId).catch(() => {});
              });
            return Promise.allSettled(promises);
          }
        })
        .catch(() => {})
    );
  }

  return [];
}

/**
 * Calculates total count of items in the cart
 * @returns {number}
 */
export function getCartProductId(item) {
  if (!item) return '';
  const pid = item.productId || item.id;
  if (pid !== undefined && pid !== null && String(pid).trim() !== '') {
    return String(pid).trim().toLowerCase();
  }
  return getCartItemKey(item);
}

/**
 * Counts distinct products currently in the provided cart items list.
 * (Cart icon badge reflects number of distinct products, not total unit quantity.)
 */
export function getCartProductCount(items = []) {
  if (!Array.isArray(items) || items.length === 0) return 0;
  const distinctProductIds = new Set();
  items.forEach((item) => {
    const productKey = getCartProductId(item);
    if (productKey) {
      distinctProductIds.add(productKey);
    }
  });
  return distinctProductIds.size;
}

export function getCartCount() {
  return getCartProductCount(getCartItems());
}

export function getUnselectedCartKeys() {
  if (typeof window === 'undefined') return [];
  try {
    const raw =
      localStorage.getItem(getCartUnselectedStorageKey()) ||
      localStorage.getItem(CART_UNSELECTED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((k) => typeof k === 'string' && k.length > 0) : [];
  } catch {
    return [];
  }
}

export function saveUnselectedCartKeys(keys = []) {
  if (typeof window === 'undefined') return [];
  const normalized = Array.from(
    new Set((Array.isArray(keys) ? keys : []).filter((k) => typeof k === 'string' && k.length > 0))
  );
  try {
    const scopedKey = getCartUnselectedStorageKey();
    localStorage.setItem(scopedKey, JSON.stringify(normalized));
    if (scopedKey !== CART_UNSELECTED_KEY) {
      localStorage.setItem(CART_UNSELECTED_KEY, JSON.stringify(normalized));
    }
  } catch {
    // ignore storage quota errors
  }
  return normalized;
}

export function saveCheckoutSelection(selection = null) {
  if (typeof window === 'undefined') return null;
  try {
    const scopedKey = getCheckoutSelectionStorageKey();
    if (!selection) {
      sessionStorage.removeItem(scopedKey);
      sessionStorage.removeItem(CHECKOUT_SELECTION_KEY);
      return null;
    }
    const serialized = JSON.stringify(selection);
    sessionStorage.setItem(scopedKey, serialized);
    if (scopedKey !== CHECKOUT_SELECTION_KEY) {
      sessionStorage.setItem(CHECKOUT_SELECTION_KEY, serialized);
    }
    return selection;
  } catch {
    return null;
  }
}

export function getCheckoutSelection() {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      sessionStorage.getItem(getCheckoutSelectionStorageKey()) ||
      sessionStorage.getItem(CHECKOUT_SELECTION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function clearCheckoutSelection() {
  return saveCheckoutSelection(null);
}

export function savePendingPurchasedItems(orderId, items = []) {
  if (typeof window === 'undefined') return;
  try {
    const payload = JSON.stringify(Array.isArray(items) ? items : []);
    if (orderId) {
      sessionStorage.setItem(getPendingPurchasedStorageKey(orderId), payload);
    }
    sessionStorage.setItem(getPendingPurchasedStorageKey(), payload);
  } catch {
    // ignore
  }
}

export function getPendingPurchasedItems(orderId = '') {
  if (typeof window === 'undefined') return [];
  try {
    const normalizedOrderId = orderId ? String(orderId).trim() : '';
    const storageKey = normalizedOrderId
      ? getPendingPurchasedStorageKey(normalizedOrderId)
      : getPendingPurchasedStorageKey();
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearPendingPurchasedItems(orderId = '') {
  if (typeof window === 'undefined') return;
  try {
    if (orderId) {
      sessionStorage.removeItem(getPendingPurchasedStorageKey(orderId));
    }
    sessionStorage.removeItem(getPendingPurchasedStorageKey());
  } catch {
    // ignore
  }
}

function getPaymentCleanupDoneKey(orderId = '') {
  const suffix = getCurrentUserScopeSuffix();
  const base = suffix ? `${PAYMENT_CLEANUP_DONE_KEY}${suffix}` : PAYMENT_CLEANUP_DONE_KEY;
  return orderId ? `${base}_${String(orderId).trim()}` : base;
}

export function hasProcessedOrderCleanup(orderId = '') {
  if (typeof window === 'undefined' || !orderId) return false;
  try {
    return sessionStorage.getItem(getPaymentCleanupDoneKey(orderId)) === 'true';
  } catch {
    return false;
  }
}

export function markOrderCleanupProcessed(orderId = '') {
  if (typeof window === 'undefined' || !orderId) return;
  try {
    sessionStorage.setItem(getPaymentCleanupDoneKey(orderId), 'true');
  } catch {
    // ignore
  }
}

function doesCartItemMatchPurchased(cartItem, purchasedItem) {
  if (!cartItem || !purchasedItem) return false;
  const cartIds = [cartItem.serverCartItemId, cartItem.cartItemId]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());
  const purchasedCartIds = [purchasedItem.serverCartItemId, purchasedItem.cartItemId]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());
  if (cartIds.length > 0 && purchasedCartIds.length > 0) {
    // Explicit cartItemId identities on both sides guarantee we never delete a newly re-added item row
    return purchasedCartIds.some((id) => cartIds.includes(id));
  }
  const checkoutId = purchasedItem.checkoutItemId
    ? String(purchasedItem.checkoutItemId).trim().toLowerCase()
    : '';
  if (checkoutId && cartIds.includes(checkoutId)) {
    return true;
  }

  const cartPid = String(cartItem.id || cartItem.productId || '').trim().toLowerCase();
  const purchasedPid = String(purchasedItem.productId || purchasedItem.id || '').trim().toLowerCase();
  if (!cartPid || !purchasedPid || cartPid !== purchasedPid) {
    return false;
  }

  const cartSkuId = String(cartItem.skuId || '').trim().toLowerCase();
  const purchasedSkuId = String(purchasedItem.skuId || '').trim().toLowerCase();
  if (cartSkuId && purchasedSkuId) {
    return cartSkuId === purchasedSkuId;
  }

  const cartVariantTokens = [cartItem.sku, cartItem.variantId]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());
  const purchasedVariantTokens = [purchasedItem.skuCode, purchasedItem.sku, purchasedItem.variantId]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());

  if (cartVariantTokens.length > 0 && purchasedVariantTokens.length > 0) {
    if (cartVariantTokens.some((token) => purchasedVariantTokens.includes(token))) {
      return true;
    }
    // If cart item had variantId and purchased item only has product-level match without variant match, keep mismatch
    if (cartItem.variantId || purchasedItem.variantId || purchasedItem.skuCode) {
      return false;
    }
  }
  return true;
}

/**
 * Removes only purchased items from local cart storage without calling DELETE on backend
 * (used after OrderApplicationService has already removed purchased items from DB cart).
 */
export function removePurchasedItemsLocally(purchasedItems = []) {
  const currentItems = getCartItems();
  const purchasedList = Array.isArray(purchasedItems) ? purchasedItems : [];
  if (purchasedList.length === 0) {
    return currentItems;
  }

  const purchasedKeys = new Set(
    purchasedList
      .map((item) => getCartItemKey(item))
      .filter(Boolean)
  );

  const removedKeys = new Set();
  const remaining = currentItems.filter((cartItem) => {
    const itemKey = getCartItemKey(cartItem);
    const hasDistinctCartItemIds =
      Boolean(cartItem.serverCartItemId || cartItem.cartItemId) &&
      purchasedList.every((p) => Boolean(p?.serverCartItemId || p?.cartItemId));
    const matched =
      (!hasDistinctCartItemIds && itemKey && purchasedKeys.has(itemKey)) ||
      purchasedList.some((p) => doesCartItemMatchPurchased(cartItem, p));
    if (matched) {
      if (itemKey) removedKeys.add(itemKey);
      return false;
    }
    return true;
  });

  if (removedKeys.size > 0) {
    const nextUnselected = getUnselectedCartKeys().filter((k) => !removedKeys.has(k));
    saveUnselectedCartKeys(nextUnselected);
  }

  clearCheckoutSelection();
  clearCachedCheckoutIdempotencyKey();
  saveCartItems(remaining);
  return remaining;
}

/**
 * Builds a UI cart item for a server cart line that has no local counterpart
 * (e.g. the item was added from another device).
 * commerce-service only returns productId / qty / price, so the display fields
 * (name, thumbnail, sku, seller) are resolved from catalog-service.
 */
async function buildCartItemFromServerLine(serverItem) {
  let product = null;
  try {
    product = await getProductById(serverItem.productId);
  } catch {
    // leave product as null
  }

  const unitPrice =
    Number(serverItem.price) > 0
      ? Number(serverItem.price)
      : Number(product?.display_price ?? product?.price) || 0;

  return {
    id: serverItem.productId,
    cartItemId: serverItem.cartItemId,
    serverCartItemId: serverItem.cartItemId,
    variantId: serverItem.skuId || null,
    ...(serverItem.skuId ? { skuId: serverItem.skuId } : {}),
    name: product?.name || 'Sản phẩm',
    thumbnail: sanitizeCartThumbnail(product?.thumbnail),
    price: unitPrice,
    currency: serverItem.currency || product?.currency || 'VND',
    quantity: serverItem.quantity,
    isAuction: Boolean(product?.is_auction_enabled),
    badge: product?.is_auction_enabled ? 'AUCTION LOT' : 'RETAIL BUY',
    sku: serverItem.sku || product?.sku || '',
    variantDescription: product?.sku ? `SKU: ${product.sku}` : '',
    sellerId: product?.seller_id || null,
    stock:
      product?.quantity_available ??
      product?.available_quantity ??
      product?.stock ??
      null,
    storeName:
      product?.store_name ||
      product?.storeName ||
      product?.seller_name ||
      product?.sellerName ||
      product?.seller?.store_name ||
      product?.seller?.storeName ||
      null,
  };
}

let inFlightLoadCartPromise = null;

/**
 * Loads the authenticated buyer's cart from commerce-service (GET /api/v1/cart) and
 * mirrors it into local storage, making the database the source of truth.
 *
 * Falls back to the locally cached cart when signed out or when the backend is unreachable.
 *
 * @returns {Promise<Array>} Cart items
 */
let pendingBuyNowSyncPromise = null;

export function setPendingBuyNowSyncPromise(promise) {
  pendingBuyNowSyncPromise = promise || null;
  if (promise && typeof promise.finally === 'function') {
    promise.finally(() => {
      if (pendingBuyNowSyncPromise === promise) {
        pendingBuyNowSyncPromise = null;
      }
    });
  }
}

export async function loadCartFromServer() {
  if (!getAccessToken()) return getCartItems();

  if (inFlightLoadCartPromise) {
    return inFlightLoadCartPromise;
  }

  const runLoad = async () => {
    if (pendingDeletePromises.size > 0) {
      await Promise.allSettled([...pendingDeletePromises]);
    }
    if (pendingBuyNowSyncPromise) {
      await pendingBuyNowSyncPromise.catch(() => {});
    }

    let serverCart;
    try {
      serverCart = await getCart();
    } catch {
      return getCartItems();
    }

    const rawServerItems = (serverCart?.items || []).filter((si) => !isRecentlyDeleted(si));
    if (rawServerItems.length === 0) {
      saveCartItems([], { action: 'sync' });
      return [];
    }

    const localItems = getCartItems();
    const localByProduct = new Map();
    localItems.forEach((item) => {
      const key = String(item.id || '').toLowerCase();
      if (!localByProduct.has(key)) localByProduct.set(key, []);
      localByProduct.get(key).push(item);
    });

    const items = await Promise.all(
      rawServerItems.map(async (serverItem) => {
        const key = String(serverItem.productId || '').toLowerCase();
        const candidates = localByProduct.get(key) || [];
        let localMatch = null;
        if (candidates.length > 0) {
          const sSkuId = serverItem.skuId ? String(serverItem.skuId).toLowerCase() : '';
          const sSku = serverItem.sku ? String(serverItem.sku).toLowerCase() : '';
          const exactIdx = candidates.findIndex((c) => {
            const cSkuId = c.skuId ? String(c.skuId).toLowerCase() : '';
            const cSku = String(c.sku || c.variantId || '').toLowerCase();
            return (sSkuId && cSkuId && sSkuId === cSkuId) || (sSku && cSku && sSku === cSku);
          });
          if (exactIdx >= 0) {
            localMatch = candidates.splice(exactIdx, 1)[0];
          } else {
            localMatch = candidates.shift();
          }
        }
        if (!localMatch) return buildCartItemFromServerLine(serverItem);

        return {
          ...localMatch,
          serverCartItemId: serverItem.cartItemId,
          ...(serverItem.skuId ? { skuId: serverItem.skuId } : {}),
          ...(serverItem.sku ? { sku: serverItem.sku } : {}),
          quantity: serverItem.quantity,
          price: Number(serverItem.price) > 0 ? Number(serverItem.price) : localMatch.price,
        };
      })
    );

    saveCartItems(items);
    return items;
  };

  inFlightLoadCartPromise = runLoad().finally(() => {
    inFlightLoadCartPromise = null;
  });

  return inFlightLoadCartPromise;
}
