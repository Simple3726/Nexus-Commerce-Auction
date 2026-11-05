import { isSellerWorkspace } from './auth';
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
  if (isSellerWorkspace()) {
    return getCartItems();
  }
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

  const updatedItems = currentItems.map((item) => {
    const key = getCartItemKey(item);
    const matches = key === itemId || (!item.variantId && String(item.id) === String(itemId));
    return matches ? { ...item, quantity: numQty } : item;
  });

  saveCartItems(updatedItems);
  return updatedItems;
}

/**
 * Removes an item from the cart
 * @param {string} itemId
 * @returns {Array} Updated cart items
 */
export function removeCartItem(itemId) {
  const currentItems = getCartItems();
  const updatedItems = currentItems.filter((item) => {
    const key = getCartItemKey(item);
    const matches = key === itemId || (!item.variantId && String(item.id) === String(itemId));
    return !matches;
  });
  saveCartItems(updatedItems);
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
  const updatedItems = currentItems.filter((item) => {
    const key = getCartItemKey(item);
    const matches = idSet.has(key) || (!item.variantId && idSet.has(String(item.id)));
    return !matches;
  });
  saveCartItems(updatedItems);
  return updatedItems;
}

/**
 * Clears all items in the cart
 */
export function clearCart() {
  saveCartItems([]);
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
