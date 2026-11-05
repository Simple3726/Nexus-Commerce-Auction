import { getAccessToken } from '../api/client';
import {
  isValidUuid,
  addCartItem,
  updateCartItem,
  removeCartItemApi,
} from '../api/commerce';

const CART_STORAGE_KEY = 'nexus_cart_items';

/**
 * Safely retrieves cart items from localStorage
 * @returns {Array} Array of cart items
 */
export function getCartItems() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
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
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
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
  if (!product) return getCartItems();

  const currentItems = getCartItems();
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
        };
      }
      return item;
    });
  } else {
    const newItem = {
      id: targetId,
      cartItemId,
      variantId,
      name: product.name || 'Nexus Product',
      thumbnail:
        options.thumbnail ||
        product.thumbnail ||
        (Array.isArray(product.images) &&
          (product.images[0]?.url ||
            product.images[0]?.imageUrl ||
            product.images[0]?.image_url ||
            product.images[0])) ||
        'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=1200&q=80',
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
      addedAt: new Date().toISOString(),
    };
    updatedItems = [newItem, ...currentItems];
  }

  saveCartItems(updatedItems);

  // Non-blocking background sync to commerce-service (/api/v1/cart/items) when authenticated
  const resolvedSku = options.sku || product.sku;
  if (getAccessToken() && isValidUuid(targetId) && resolvedSku) {
    addCartItem({ productId: targetId, sku: resolvedSku, quantity: numQuantity }).catch(() => {
      // Ignore background sync failure; checkout sync will reconcile
    });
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
    const matches = key === itemId || (!item.variantId && String(item.id) === String(itemId));
    if (matches) {
      matchedItem = item;
      return { ...item, quantity: numQty };
    }
    return item;
  });

  saveCartItems(updatedItems);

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
    const matches = key === itemId || (!item.variantId && String(item.id) === String(itemId));
    if (matches) removedItem = item;
    return !matches;
  });
  saveCartItems(updatedItems);

  const serverCartItemId =
    removedItem?.serverCartItemId ||
    (isValidUuid(removedItem?.cartItemId) ? removedItem.cartItemId : null);
  if (getAccessToken() && serverCartItemId) {
    removeCartItemApi(serverCartItemId).catch(() => {});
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
  const updatedItems = currentItems.filter((item) => {
    const key = getCartItemKey(item);
    const matches = idSet.has(key) || (!item.variantId && idSet.has(String(item.id)));
    if (matches) {
      const serverCartItemId =
        item?.serverCartItemId ||
        (isValidUuid(item?.cartItemId) ? item.cartItemId : null);
      if (serverCartItemId) removedServerIds.push(serverCartItemId);
    }
    return !matches;
  });
  saveCartItems(updatedItems);

  if (getAccessToken() && removedServerIds.length > 0) {
    removedServerIds.forEach((sid) => removeCartItemApi(sid).catch(() => {}));
  }

  return updatedItems;
}

/**
 * Clears all items in the cart
 */
export function clearCart() {
  const currentItems = getCartItems();
  saveCartItems([]);

  if (getAccessToken()) {
    currentItems.forEach((item) => {
      const serverCartItemId =
        item?.serverCartItemId ||
        (isValidUuid(item?.cartItemId) ? item.cartItemId : null);
      if (serverCartItemId) {
        removeCartItemApi(serverCartItemId).catch(() => {});
      }
    });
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
