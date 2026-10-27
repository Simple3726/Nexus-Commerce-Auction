import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ShoppingCartPage } from './ShoppingCartPage';
import { saveCartItems, getCartItems } from '../../utils/cart';

describe('ShoppingCartPage Integration Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders empty cart state when no items are present', () => {
    render(<ShoppingCartPage />);
    expect(screen.getByText('Your cart is currently empty.')).toBeInTheDocument();
    expect(screen.getByText('0 Lots Reserved')).toBeInTheDocument();
    expect(screen.queryByText('Order Summary')).not.toBeInTheDocument();
    expect(screen.queryByText('Shipping Details')).not.toBeInTheDocument();
    expect(screen.queryByText(/Shipping & Consignee Address/i)).not.toBeInTheDocument();
  });

  it('displays items loaded from cart storage with quantity and prices', () => {
    saveCartItems([
      {
        id: 'test-1',
        cartItemId: 'test-1',
        name: 'Rolex Submariner Date',
        thumbnail: 'https://example.com/rolex.jpg',
        price: 12000,
        quantity: 1,
        isAuction: false,
        badge: 'RETAIL BUY',
        variantDescription: 'Oystersteel / Black Dial',
      },
    ]);

    render(<ShoppingCartPage />);
    expect(screen.getByText('Rolex Submariner Date')).toBeInTheDocument();
    expect(screen.getByText('Oystersteel / Black Dial')).toBeInTheDocument();
    expect(screen.getAllByText('$12,000.00').length).toBeGreaterThanOrEqual(1);
  });

  it('allows incrementing quantity and updates storage', () => {
    saveCartItems([
      {
        id: 'test-item',
        cartItemId: 'test-item',
        name: 'Studio Reference Headphones',
        price: 250,
        quantity: 1,
        isAuction: false,
      },
    ]);

    render(<ShoppingCartPage />);
    const plusBtn = screen.getByRole('button', { name: '+' });
    fireEvent.click(plusBtn);

    const items = getCartItems();
    expect(items[0].quantity).toBe(2);
  });

  it('removes item when clicking Remove button', () => {
    saveCartItems([
      {
        id: 'remove-me',
        cartItemId: 'remove-me',
        name: 'Item to be removed',
        price: 50,
        quantity: 1,
        isAuction: false,
      },
    ]);

    render(<ShoppingCartPage />);
    const removeBtn = screen.getByRole('button', { name: /Remove/i });
    fireEvent.click(removeBtn);

    expect(screen.getByText('Your cart is currently empty.')).toBeInTheDocument();
    expect(getCartItems()).toHaveLength(0);
  });
});
