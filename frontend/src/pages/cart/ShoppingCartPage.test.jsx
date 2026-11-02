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

  it('allows selecting items to remove via Clear Cart tick selection', () => {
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
    const clearCartBtn = screen.getByRole('button', { name: /Clear Cart/i });
    fireEvent.click(clearCartBtn);

    const tickCheckbox = screen.getByRole('checkbox', { name: /Select Item to be removed/i });
    fireEvent.click(tickCheckbox);

    const removeBtn = screen.getByRole('button', { name: /Remove/i });
    fireEvent.click(removeBtn);

    expect(screen.getByText('Your cart is currently empty.')).toBeInTheDocument();
    expect(getCartItems()).toHaveLength(0);
  });

  it('renders VietQR payment screen with amount and recipient details when clicking Payment button', () => {
    saveCartItems([
      {
        id: 'test-qr-prod',
        cartItemId: 'test-qr-prod',
        name: 'Leica Rangefinder',
        price: 5000,
        quantity: 1,
        isAuction: false,
      },
    ]);

    render(<ShoppingCartPage />);

    // Click "Payment" button
    const paymentBtn = screen.getByRole('button', { name: /^Payment/i });
    expect(paymentBtn).toBeInTheDocument();
    fireEvent.click(paymentBtn);

    // QR Payment screen should now be visible
    expect(screen.getByText(/Waiting for QR payment confirmation/i)).toBeInTheDocument();
    expect(screen.getByText(/Expires in 05:00|Expires in 04:59/i)).toBeInTheDocument();
    expect(screen.getByText(/Số tiền cần thanh toán \/ Total Payment Due/i)).toBeInTheDocument();
    expect(screen.getByText('Techcombank (Saigon Corporate Banking Center)')).toBeInTheDocument();
    expect(screen.getByText('19038472910028')).toBeInTheDocument();
    expect(screen.getByText('NEXUS COMMERCE JSC')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /I Have Completed Payment/i })).toBeInTheDocument();
  });
});
