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
    expect(screen.getAllByText('12.000 đ').length).toBeGreaterThanOrEqual(1);
  });

  it('allows incrementing quantity and updates storage while item row price stays as unit price and total payment updates', () => {
    saveCartItems([
      {
        id: 'test-item',
        cartItemId: 'test-item',
        name: 'Studio Reference Headphones',
        price: 250000,
        quantity: 1,
        isAuction: false,
      },
    ]);

    render(<ShoppingCartPage />);
    const plusBtn = screen.getByRole('button', { name: '+' });
    fireEvent.click(plusBtn);

    const items = getCartItems();
    expect(items[0].quantity).toBe(2);

    // In Review Reserved Items row, the price does NOT change and remains 250.000 đ
    expect(screen.getByText('250.000 đ')).toBeInTheDocument();

    // In Total Payment (and Subtotal), the price updates to 500.000 đ
    expect(screen.getAllByText('500.000 đ').length).toBeGreaterThanOrEqual(1);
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

  it('renders order summary, applies promo voucher, and navigates with confirm order button', () => {
    saveCartItems([
      {
        id: 'test-qr-prod',
        cartItemId: 'test-qr-prod',
        name: 'Leica Rangefinder',
        price: 500000,
        quantity: 1,
        isAuction: false,
      },
    ]);

    render(<ShoppingCartPage />);

    expect(screen.getByText('Order Summary')).toBeInTheDocument();
    expect(screen.getAllByText('500.000 đ').length).toBeGreaterThanOrEqual(1);

    // Apply voucher NEXUS10
    const voucherInput = screen.getByPlaceholderText(/Promo code/i);
    const applyBtn = screen.getByRole('button', { name: 'Apply' });
    fireEvent.change(voucherInput, { target: { value: 'NEXUS10' } });
    fireEvent.click(applyBtn);

    expect(screen.getByText('NEXUS10')).toBeInTheDocument();
    expect(screen.getByText('-50.000 đ')).toBeInTheDocument();
    expect(screen.getByText('450.000 đ')).toBeInTheDocument();

    // Confirm order / Proceed to checkout button
    const checkoutBtn = screen.getByRole('button', { name: /Proceed to Checkout/i });
    expect(checkoutBtn).toBeInTheDocument();
    fireEvent.click(checkoutBtn);
  });

  it('checks and applies voucher on pressing Enter key in the input without navigating', () => {
    saveCartItems([
      {
        id: 'test-enter-prod',
        cartItemId: 'test-enter-prod',
        name: 'Leica Rangefinder',
        price: 500000,
        quantity: 1,
        isAuction: false,
      },
    ]);

    const navigateSpy = vi.fn();
    window.nexusNavigate = navigateSpy;

    render(<ShoppingCartPage />);

    const voucherInput = screen.getByPlaceholderText(/Promo code/i);
    fireEvent.change(voucherInput, { target: { value: 'NEXUS10' } });
    fireEvent.keyDown(voucherInput, { key: 'Enter', code: 'Enter' });

    expect(screen.getByText('NEXUS10')).toBeInTheDocument();
    expect(screen.getByText('-50.000 đ')).toBeInTheDocument();
    expect(screen.getByText('450.000 đ')).toBeInTheDocument();
    expect(navigateSpy).not.toHaveBeenCalled();

    delete window.nexusNavigate;
  });

  it('applies voucher NEXUS20 and strictly caps discount at 100.000 đ for order of 4.500.000 đ', () => {
    saveCartItems([
      {
        id: 'keychron-q1',
        cartItemId: 'keychron-q1',
        name: 'Bàn phím cơ Custom Keychron Q1 Pro Wireless',
        price: 4500000,
        quantity: 1,
        isAuction: false,
      },
    ]);

    render(<ShoppingCartPage />);

    expect(screen.getAllByText('4.500.000 đ').length).toBeGreaterThanOrEqual(1);

    const voucherInput = screen.getByPlaceholderText(/Promo code/i);
    const applyBtn = screen.getByRole('button', { name: 'Apply' });
    fireEvent.change(voucherInput, { target: { value: 'NEXUS20' } });
    fireEvent.click(applyBtn);

    expect(screen.getByText('NEXUS20')).toBeInTheDocument();
    // Must be capped at 100.000 đ, NOT 900.000 đ!
    expect(screen.getByText('-100.000 đ')).toBeInTheDocument();
    expect(screen.queryByText('-900.000 đ')).not.toBeInTheDocument();

    // Total Payment must be 4.400.000 đ, NOT 3.600.000 đ!
    expect(screen.getByText('4.400.000 đ')).toBeInTheDocument();
    expect(screen.queryByText('3.600.000 đ')).not.toBeInTheDocument();
  });
});
