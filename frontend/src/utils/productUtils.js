/**
 * Utility functions for product data processing and inventory evaluation.
 */

/**
 * Determines whether a product is out of stock (quantity/stock === 0 or all variants 0).
 * Checks total_stock, stock, quantity, inventory_count, variants, and explicit status flags.
 *
 * @param {Object} product - Product data object
 * @returns {boolean} True if the product is out of stock
 */
export function checkIsOutOfStock(product) {
  if (!product) return false;

  // 1. Explicit status / boolean flags
  if (product.is_out_of_stock === true || product.isOutOfStock === true) return true;
  if (product.status === 'OUT_OF_STOCK' || product.status === 'SOLD_OUT') return true;

  // 2. Check variants if present
  const variants = Array.isArray(product.variants) ? product.variants : [];
  if (variants.length > 0) {
    const hasAnyStock = variants.some((v) => {
      const q = v.stock ?? v.initialStock ?? v.quantity ?? v.inventory_count ?? v.inventoryCount;
      return q != null && Number(q) > 0;
    });
    // If all variants have 0 stock, the product is out of stock
    if (!hasAnyStock) return true;
    // If at least one variant has stock > 0, the product is in stock
    return false;
  }

  // 3. Check product-level stock / quantity fields
  const rawStock =
    product.stock ??
    product.total_stock ??
    product.totalStock ??
    product.quantity ??
    product.stock_quantity ??
    product.stockQuantity ??
    product.inventory_count ??
    product.inventoryCount;

  if (rawStock !== undefined && rawStock !== null && rawStock !== '') {
    return Number(rawStock) <= 0;
  }

  return false;
}

