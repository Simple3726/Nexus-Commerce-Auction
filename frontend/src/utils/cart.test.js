import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getCartItems,
  saveCartItems,
  addToCart,
  buyNowSingleProduct,
  updateCartQuantity,
  removeCartItem,
  removeCartItems,
  removePurchasedItemsLocally,
  clearCart,
  getCartCount,
  getCartProductCount,
  getCheckoutSelection,
  getUnselectedCartKeys,
  saveUnselectedCartKeys,
} from './cart';

describe('Cart Persistence & Management Utility', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  describe('getCartItems & saveCartItems', () => {
    it('returns empty array when cart storage is empty or corrupt', () => {
      expect(getCartItems()).toEqual([]);
      localStorage.setItem('nexus_cart_items', 'invalid-json');
      expect(getCartItems()).toEqual([]);
    });

    it('saves items and triggers nexus_cart_updated event', () => {
      const listener = vi.fn();
      window.addEventListener('nexus_cart_updated', listener);

      const sample = [{ id: '1', name: 'Test Product', quantity: 2, price: 100 }];
      saveCartItems(sample);

      expect(getCartItems()).toEqual(sample);
      expect(listener).toHaveBeenCalled();
      window.removeEventListener('nexus_cart_updated', listener);
    });
  });

  describe('addToCart', () => {
    it('adds a new product to empty cart', () => {
      const product = {
        id: 'prod-101',
        name: 'Vintage Camera',
        display_price: 350.5,
        currency: 'USD',
        is_auction_enabled: false,
        sku: 'NX-CAM-01',
        images: [{ image_url: 'https://example.com/cam.jpg' }],
      };

      const result = addToCart(product, 2, { variantDescription: 'Silver Edition' });
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('prod-101');
      expect(result[0].quantity).toBe(2);
      expect(result[0].price).toBe(350.5);
      expect(result[0].variantDescription).toBe('Silver Edition');
      expect(result[0].isAuction).toBe(false);
      expect(result[0].badge).toBe('RETAIL BUY');
    });

    it('increments quantity when existing product is added again', () => {
      const product = {
        id: 'prod-101',
        name: 'Vintage Camera',
        display_price: 350.5,
      };

      addToCart(product, 1);
      const updated = addToCart(product, 3);

      expect(updated).toHaveLength(1);
      expect(updated[0].quantity).toBe(4);
    });

    it('handles variant options correctly and splits variants from 1 product into multiple cart items', () => {
      const product = {
        id: 'prod-phone-17',
        name: 'iPhone 17 Series',
        display_price: 25000000,
        currency: 'VND',
        thumbnail: 'https://example.com/iphone.jpg',
      };

      // 1. Add variant 1: BLACK-128
      const step1 = addToCart(product, 1, {
        variantId: 'BLACK-128',
        variantName: 'BLACK-128',
        variantDescription: 'BLACK-128',
        price: 25000000,
        sku: 'IPHONE-17-BLK-128',
      });
      expect(step1).toHaveLength(1);
      expect(step1[0].cartItemId).toBe('prod-phone-17_BLACK-128');
      expect(step1[0].variantDescription).toBe('BLACK-128');
      expect(step1[0].quantity).toBe(1);
      expect(step1[0].price).toBe(25000000);

      // 2. Add variant 2: TITAN-256 (from the SAME product!)
      const step2 = addToCart(product, 2, {
        variantId: 'TITAN-256',
        variantName: 'TITAN-256',
        variantDescription: 'TITAN-256',
        price: 28000000,
        sku: 'IPHONE-17-TTN-256',
      });
      expect(step2).toHaveLength(2);
      expect(step2[0].cartItemId).toBe('prod-phone-17_TITAN-256');
      expect(step2[0].quantity).toBe(2);
      expect(step2[0].price).toBe(28000000);
      expect(step2[1].cartItemId).toBe('prod-phone-17_BLACK-128');
      expect(step2[1].quantity).toBe(1);

      // 3. Add variant 3: DESERT-512 (3rd variant from SAME product!)
      const step3 = addToCart(product, 1, {
        variantId: 'DESERT-512',
        variantName: 'DESERT-512',
        variantDescription: 'DESERT-512',
        price: 32000000,
      });
      expect(step3).toHaveLength(3);
      expect(getCartCount()).toBe(1); // 3 variants of same productId count as 1 distinct product
      expect(step3.reduce((sum, i) => sum + i.quantity, 0)).toBe(4); // actual quantities preserved (1 + 2 + 1)

      // 4. Add variant 1 AGAIN -> should increment ONLY variant 1 quantity
      const step4 = addToCart(product, 3, {
        variantId: 'BLACK-128',
        price: 25000000,
      });
      expect(step4).toHaveLength(3); // Still 3 items!
      const blackItem = step4.find((i) => i.cartItemId === 'prod-phone-17_BLACK-128');
      expect(blackItem.quantity).toBe(4); // 1 + 3 = 4
    });

    it('prevents sellers from adding items to cart', () => {
      localStorage.setItem('nexus_user', JSON.stringify({ role: 'SELLER', email: 'seller@nexus.test' }));
      const product = {
        id: 'prod-seller-test',
        name: 'Seller Item',
        price: 100,
      };

      const result = addToCart(product, 1);
      expect(result).toHaveLength(0);
      expect(getCartItems()).toHaveLength(0);
    });
  });

  describe('updateCartQuantity', () => {
    it('updates quantity of an item', () => {
      addToCart({ id: 'prod-1', name: 'Item 1', price: 10 }, 2);
      const updated = updateCartQuantity('prod-1', 5);

      expect(updated[0].quantity).toBe(5);
      expect(getCartItems()[0].quantity).toBe(5);
    });

    it('removes item if updated quantity is <= 0', () => {
      addToCart({ id: 'prod-1', name: 'Item 1', price: 10 }, 2);
      const updated = updateCartQuantity('prod-1', 0);

      expect(updated).toHaveLength(0);
      expect(getCartItems()).toHaveLength(0);
    });

    it('updates quantity of specific variant without affecting other variants of the same product', () => {
      const prod = { id: 'p1', name: 'Multi Variant Shirt', price: 100 };
      addToCart(prod, 1, { variantId: 'red' });
      addToCart(prod, 2, { variantId: 'blue' });

      // Update quantity of blue variant only
      const updated = updateCartQuantity('p1_blue', 5);
      const blue = updated.find((i) => i.cartItemId === 'p1_blue');
      const red = updated.find((i) => i.cartItemId === 'p1_red');

      expect(blue.quantity).toBe(5);
      expect(red.quantity).toBe(1);
    });
  });

  describe('removeCartItem', () => {
    it('removes item matching id or cartItemId', () => {
      addToCart({ id: 'prod-1', name: 'Item 1', price: 10 }, 1);
      addToCart({ id: 'prod-2', name: 'Item 2', price: 20 }, 1);

      expect(getCartItems()).toHaveLength(2);
      const remaining = removeCartItem('prod-1');

      expect(remaining).toHaveLength(1);
      expect(remaining[0].id).toBe('prod-2');
    });

    it('removes one variant while keeping other variants of the same product', () => {
      const prod = { id: 'p1', name: 'Shoe', price: 200 };
      addToCart(prod, 1, { variantId: 'size-40' });
      addToCart(prod, 1, { variantId: 'size-42' });

      expect(getCartItems()).toHaveLength(2);

      const afterRemove = removeCartItem('p1_size-40');
      expect(afterRemove).toHaveLength(1);
      expect(afterRemove[0].cartItemId).toBe('p1_size-42');
    });
  });

  describe('removeCartItems', () => {
    it('removes multiple specific variant items', () => {
      const prod = { id: 'p1', name: 'Shoe', price: 200 };
      addToCart(prod, 1, { variantId: 'size-40' });
      addToCart(prod, 1, { variantId: 'size-41' });
      addToCart(prod, 1, { variantId: 'size-42' });

      expect(getCartItems()).toHaveLength(3);

      const remaining = removeCartItems(['p1_size-40', 'p1_size-42']);
      expect(remaining).toHaveLength(1);
      expect(remaining[0].cartItemId).toBe('p1_size-41');
    });
  });

  describe('clearCart', () => {
    it('clears all items in the cart', () => {
      addToCart({ id: 'prod-1', name: 'Item 1', price: 10 }, 1);
      addToCart({ id: 'prod-2', name: 'Item 2', price: 20 }, 1);

      const cleared = clearCart();
      expect(cleared).toEqual([]);
      expect(getCartItems()).toEqual([]);
    });
  });

  describe('getCartCount & getCartProductCount', () => {
    it('counts distinct productIds regardless of item quantity', () => {
      expect(getCartCount()).toBe(0);
      // Adding first SKU of prod-1 and second product prod-2 -> 2 distinct products
      addToCart({ id: 'prod-1', name: 'Item 1', price: 10 }, 2, { variantId: 'SKU-RED' });
      addToCart({ id: 'prod-2', name: 'Item 2', price: 20 }, 3);

      expect(getCartCount()).toBe(2);

      // Increasing or decreasing quantity of an existing item keeps distinct product count unchanged
      updateCartQuantity('prod-1_SKU-RED', 5);
      expect(getCartCount()).toBe(2);
      expect(getCartItems().find((i) => i.id === 'prod-1')?.quantity).toBe(5);

      updateCartQuantity('prod-2', 1);
      expect(getCartCount()).toBe(2);

      // Multi-SKU of same product counts as 1 distinct product until all lines are removed
      addToCart({ id: 'prod-1', name: 'Item 1', price: 10 }, 2, { variantId: 'SKU-BLUE' });
      expect(getCartCount()).toBe(2);

      removeCartItem('prod-1_SKU-RED');
      expect(getCartCount()).toBe(2); // prod-1_SKU-BLUE still remains

      removeCartItem('prod-1_SKU-BLUE');
      expect(getCartCount()).toBe(1); // only prod-2 left
    });

    it('getCartProductCount computes distinct productId from arbitrary array', () => {
      expect(
        getCartProductCount([
          { id: 'A', variantId: '1', quantity: 4 },
          { id: 'A', variantId: '2', quantity: 2 },
          { productId: 'B', quantity: 3 },
        ])
      ).toBe(2);
    });
  });

  describe('removePurchasedItemsLocally & buyNowSingleProduct', () => {
    it('removes only purchased items from local cart and preserves unselected items with quantities', () => {
      addToCart({ id: 'prod-a', name: 'Product A', price: 100000 }, 2, { variantId: 'sku-a' });
      addToCart({ id: 'prod-b', name: 'Product B', price: 200000 }, 3, { variantId: 'sku-b' });
      saveUnselectedCartKeys(['prod-b_sku-b']);

      const remaining = removePurchasedItemsLocally([
        { productId: 'prod-a', sku: 'sku-a', quantity: 2 },
      ]);

      expect(remaining).toHaveLength(1);
      expect(remaining[0].id).toBe('prod-b');
      expect(remaining[0].quantity).toBe(3);
      expect(getCartCount()).toBe(1);
      expect(getUnselectedCartKeys()).toContain('prod-b_sku-b');
    });

    it('buyNowSingleProduct creates a BUY_NOW checkout selection without adding to local cart', async () => {
      addToCart({ id: 'prod-other', name: 'Other Item', price: 50000 }, 2);
      const updated = await buyNowSingleProduct(
        { id: 'prod-now', name: 'Buy Now Item', price: 300000 },
        1,
        { variantId: 'SKU-NOW' }
      );

      expect(updated).toHaveLength(1);
      expect(updated[0].id).toBe('prod-other');
      const selection = getCheckoutSelection();
      expect(selection).not.toBeNull();
      expect(selection.mode).toBe('BUY_NOW');
      expect(selection.selectedKeys).toEqual(['prod-now_SKU-NOW']);
      expect(selection.items[0].quantity).toBe(1);
    });

    it('buyNowSingleProduct uses exact selected quantity from product page instead of adding to existing cart quantity', async () => {
      addToCart({ id: 'prod-dup', name: 'Existing Cart Item', price: 250000 }, 2, { variantId: 'SKU-DUP' });
      const updated = await buyNowSingleProduct(
        { id: 'prod-dup', name: 'Existing Cart Item', price: 250000 },
        1,
        { variantId: 'SKU-DUP' }
      );

      expect(updated).toHaveLength(1);
      expect(updated[0].quantity).toBe(2);
      const selection = getCheckoutSelection();
      expect(selection.mode).toBe('BUY_NOW');
      expect(selection.items).toHaveLength(1);
      expect(selection.items[0].quantity).toBe(1);
    });
  });
});
