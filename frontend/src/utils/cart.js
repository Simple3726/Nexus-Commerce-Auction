import { isSellerWorkspace } from './auth';
import { getAccessToken } from '../api/client';
import {
  isValidUuid,
  addCartItem,
  updateCartItem,
  removeCartItemApi,
  getCart,
  syncLocalCartToBackend,
  resolveItemSku,
  clearCachedCheckoutIdempotencyKey,
} from '../api/commerce';
import { getProductById } from '../api/catalog';

const CART_STORAGE_KEY = 'nexus_cart_items';
export const DEFAULT_CART_FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';

export function getCartStorageKey() {
  if (typeof window === 'undefined') return CART_STORAGE_KEY;
  try {
    const userRaw =
      window.sessionStorage?.getItem('nexus_user') ||
      window.localStorage?.getItem('nexus_user');
    if (userRaw) {
      const u = JSON.parse(userRaw);
      const uid = u.id || u.userId || u.sub;
      if (uid) return `nexus_cart_items_${uid}`;
    }
  } catch {
    // fallback
  }
  return CART_STORAGE_KEY;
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
    const sanitized = parsed.map((item) => {
      if (item && item.thumbnail && (typeof item.thumbnail !== 'string' || item.thumbnail.startsWith('blob:'))) {
        hasChanges = true;
        return {
          ...item,
          thumbnail: DEFAULT_CART_FALLBACK_IMAGE,
        };
      }
      return item;
    });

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
 */
export function saveCartItems(items) {
  if (typeof window === 'undefined') return;
  try {
    const key = getCartStorageKey();
    localStorage.setItem(key, JSON.stringify(items));
    if (key !== CART_STORAGE_KEY) {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    }
    window.dispatchEvent(new CustomEvent('nexus_cart_updated', { detail: items }));
    window.dispatchEvent(new Event('storage'));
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
          quantity: item.quantity + numQuantity,
          variantDescription: variantDescription || item.variantDescription,
          price: !isNaN(effectivePrice) && effectivePrice > 0 ? effectivePrice : item.price,
          weightGrams: Number(options.weightGrams ?? product.weightGrams ?? product.weight_grams ?? item.weightGrams ?? 500),
          lengthCm: Number(options.lengthCm ?? product.lengthCm ?? product.length_cm ?? item.lengthCm ?? 20),
          widthCm: Number(options.widthCm ?? product.widthCm ?? product.width_cm ?? item.widthCm ?? 15),
          heightCm: Number(options.heightCm ?? product.heightCm ?? product.height_cm ?? item.heightCm ?? 10),
        };
      }
      return item;
    });
  } else {
    const rawThumb =
      options.thumbnail ||
      product.thumbnail ||
      (Array.isArray(product.images) &&
        (product.images[0]?.url ||
          product.images[0]?.imageUrl ||
          product.images[0]?.image_url ||
          product.images[0])) ||
      DEFAULT_CART_FALLBACK_IMAGE;

    const newItem = {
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
      sellerId: product.seller_id || product.sellerId || null,
      weightGrams: Number(options.weightGrams ?? product.weightGrams ?? product.weight_grams ?? 500),
      lengthCm: Number(options.lengthCm ?? product.lengthCm ?? product.length_cm ?? 20),
      widthCm: Number(options.widthCm ?? product.widthCm ?? product.width_cm ?? 15),
      heightCm: Number(options.heightCm ?? product.heightCm ?? product.height_cm ?? 10),
      addedAt: new Date().toISOString(),
    };
    updatedItems = [newItem, ...currentItems];
  }

  saveCartItems(updatedItems);
  clearCachedCheckoutIdempotencyKey();

  // Non-blocking background sync to commerce-service (/api/v1/cart/items) when authenticated
  if (getAccessToken() && isValidUuid(targetId)) {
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
 * Automatically adds the product to cart, syncs to backend cart (/api/v1/cart),
 * clears stale checkout idempotency keys, and resolves when ready to navigate to /checkout.
 */
export async function buyNowSingleProduct(product, quantity = 1, options = {}) {
  if (!product) return getCartItems();

  clearCachedCheckoutIdempotencyKey();
  const updatedItems = addToCart(product, quantity, options);

  if (getAccessToken()) {
    try {
      await Promise.race([
        syncLocalCartToBackend(updatedItems),
        new Promise((resolve) => setTimeout(resolve, 1200)),
      ]);
    } catch {
      // Fallback to checkout page's own sync
    }
  }

  return updatedItems;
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

  saveCartItems(updatedItems);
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
  saveCartItems(updatedItems);
  clearCachedCheckoutIdempotencyKey();

  const serverCartItemId =
    removedItem?.serverCartItemId ||
    (isValidUuid(removedItem?.cartItemId) ? removedItem.cartItemId : null);
  if (getAccessToken()) {
    if (serverCartItemId) {
      removeCartItemApi(serverCartItemId).catch(() => {});
    } else if (removedItem?.id) {
      getCart()
        .then((serverCart) => {
          const match = (serverCart?.items || []).find(
            (si) => String(si.productId).toLowerCase() === String(removedItem.id).toLowerCase()
          );
          if (match?.cartItemId) {
            removeCartItemApi(match.cartItemId).catch(() => {});
          }
        })
        .catch(() => {});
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
  saveCartItems(updatedItems);
  clearCachedCheckoutIdempotencyKey();

  if (getAccessToken()) {
    if (removedServerIds.length > 0) {
      removedServerIds.forEach((sid) => removeCartItemApi(sid).catch(() => {}));
    }
    if (removedProductIds.length > 0) {
      getCart()
        .then((serverCart) => {
          (serverCart?.items || []).forEach((si) => {
            if (removedProductIds.includes(String(si.productId).toLowerCase()) && si.cartItemId) {
              removeCartItemApi(si.cartItemId).catch(() => {});
            }
          });
        })
        .catch(() => {});
    }
  }

  return updatedItems;
}

/**
 * Clears all items in the cart both locally and in backend database
 */
export function clearCart() {
  const currentItems = getCartItems();
  saveCartItems([]);
  clearCachedCheckoutIdempotencyKey();

  if (getAccessToken()) {
    currentItems.forEach((item) => {
      const serverCartItemId =
        item?.serverCartItemId ||
        (isValidUuid(item?.cartItemId) ? item.cartItemId : null);
      if (serverCartItemId) {
        removeCartItemApi(serverCartItemId).catch(() => {});
      }
    });

    getCart()
      .then((serverCart) => {
        if (serverCart?.items && serverCart.items.length > 0) {
          serverCart.items.forEach((si) => {
            if (si.cartItemId) {
              removeCartItemApi(si.cartItemId).catch(() => {});
            }
          });
        }
      })
      .catch(() => {});
  }

  return [];
}

/**
 * Calculates total count of items in the cart
 * @returns {number}
 */
export function getCartCount() {
  const items = getCartItems();
  return items.reduce((total, item) => total + (Number(item.quantity) || 1), 0);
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
    variantId: null,
    name: product?.name || 'Sản phẩm',
    thumbnail: sanitizeCartThumbnail(product?.thumbnail),
    price: unitPrice,
    currency: serverItem.currency || product?.currency || 'VND',
    quantity: serverItem.quantity,
    isAuction: Boolean(product?.is_auction_enabled),
    badge: product?.is_auction_enabled ? 'AUCTION LOT' : 'RETAIL BUY',
    sku: product?.sku || '',
    variantDescription: product?.sku ? `SKU: ${product.sku}` : '',
    sellerId: product?.seller_id || null,
  };
}

/**
 * Loads the authenticated buyer's cart from commerce-service (GET /api/v1/cart) and
 * mirrors it into local storage, making the database the source of truth.
 *
 * Falls back to the locally cached cart when signed out or when the backend is unreachable.
 *
 * @returns {Promise<Array>} Cart items
 */
export async function loadCartFromServer() {
  if (!getAccessToken()) return getCartItems();

  let serverCart;
  try {
    serverCart = await getCart();
  } catch {
    return getCartItems();
  }

  const rawServerItems = serverCart?.items || [];
  if (rawServerItems.length === 0) {
    saveCartItems([]);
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
      const localMatch = localByProduct.get(key)?.shift();
      if (!localMatch) return buildCartItemFromServerLine(serverItem);

      return {
        ...localMatch,
        serverCartItemId: serverItem.cartItemId,
        quantity: serverItem.quantity,
        price: Number(serverItem.price) > 0 ? Number(serverItem.price) : localMatch.price,
      };
    })
  );

  saveCartItems(items);
  return items;
}
