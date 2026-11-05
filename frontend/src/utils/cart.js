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

  const cartItemId = options.variantId
    ? `${targetId}_${options.variantId}`
    : targetId;

  const existingIndex = currentItems.findIndex(
    (item) => item.cartItemId === cartItemId || item.id === targetId
  );

  let updatedItems;
  const numQuantity = Math.max(1, Number(quantity) || 1);

  if (existingIndex >= 0) {
    updatedItems = currentItems.map((item, idx) => {
      if (idx === existingIndex) {
        return {
          ...item,
          quantity: item.quantity + numQuantity,
          variantDescription: variantDescription || item.variantDescription,
        };
      }
      return item;
    });
  } else {
    const newItem = {
      id: targetId,
      cartItemId,
      name: product.name || 'Nexus Product',
      thumbnail:
        options.thumbnail ||
        product.thumbnail ||
        (Array.isArray(product.images) && product.images[0]?.image_url) ||
        'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=1200&q=80',
      price: parseFloat(product.display_price ?? product.price ?? 0),
      currency: product.currency || 'VND',
      quantity: numQuantity,
      isAuction: Boolean(product.is_auction_enabled),
      badge: product.is_auction_enabled ? 'AUCTION LOT' : 'RETAIL BUY',
      sku: product.sku || (product.id ? `NX-${String(product.id).slice(0, 8).toUpperCase()}` : 'NX-ITEM-01'),
      variantDescription,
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

  const updatedItems = currentItems.map((item) =>
    item.cartItemId === itemId || item.id === itemId
      ? { ...item, quantity: numQty }
      : item
  );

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
  const updatedItems = currentItems.filter(
    (item) => item.cartItemId !== itemId && item.id !== itemId
  );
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
  const idSet = new Set(itemIds);
  const currentItems = getCartItems();
  const updatedItems = currentItems.filter(
    (item) => !idSet.has(item.cartItemId) && !idSet.has(item.id)
  );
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
