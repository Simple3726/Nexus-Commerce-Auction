import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getCartItems,
  saveCartItems,
  addToCart,
  updateCartQuantity,
  removeCartItem,
  clearCart,
  getCartCount,
} from './cart';

describe('Cart Persistence & Management Utility', () => {
  beforeEach(() => {
    localStorage.clear();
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

    it('handles variant options correctly', () => {
      const product = {
        id: 'prod-202',
        name: 'Designer Bag',
        price: 500,
      };

      addToCart(product, 1, {
        variantId: 'var-black',
        selectedFinish: { name: 'Matte Black' },
        selectedSecondary: { name: 'Gold Buckle' },
      });

      const items = getCartItems();
      expect(items[0].cartItemId).toBe('prod-202_var-black');
      expect(items[0].variantDescription).toBe('Matte Black / Gold Buckle');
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

  describe('getCartCount', () => {
    it('sums the quantities of all items', () => {
      expect(getCartCount()).toBe(0);
      addToCart({ id: 'prod-1', name: 'Item 1', price: 10 }, 2);
      addToCart({ id: 'prod-2', name: 'Item 2', price: 20 }, 3);

      expect(getCartCount()).toBe(5);
    });
  });
});
