import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ShoppingCartPage } from './ShoppingCartPage';
import {
  saveCartItems,
  getCartItems,
  getCheckoutSelection,
  saveUnselectedCartKeys,
} from '../../utils/cart';

const SEEDED_PROMOTIONS = [
  {
    id: 'v-nexus10',
    code: 'NEXUS10',
    name: 'Thành viên Bạch kim',
    title: 'Giảm 10%',
    subtitle: 'Không giới hạn đơn tối thiểu',
    description: 'Ưu đãi 10% dành cho Thành viên Bạch kim',
    type: 'percentage',
    discountType: 'PERCENTAGE',
    percent: 10,
    rate: 0.1,
    value: 10,
    discountValue: 10,
    minOrder: 0,
    minOrderAmount: 0,
    status: 'ACTIVE',
    isActive: true,
    expiry: '31/12/2026',
  },
  {
    id: 'v-nexus20',
    code: 'NEXUS20',
    name: 'Ưu đãi 20% tối đa 100K',
    title: 'Giảm 20% tối đa 100K',
    subtitle: 'Giảm tối đa 100.000 đ',
    description: 'Giảm 20% tối đa 100.000 đ',
    type: 'percentage',
    discountType: 'PERCENTAGE',
    percent: 20,
    rate: 0.2,
    value: 20,
    discountValue: 20,
    maxDiscount: 100000,
    maxDiscountAmount: 100000,
    minOrder: 0,
    minOrderAmount: 0,
    status: 'ACTIVE',
    isActive: true,
    expiry: '31/12/2026',
  },
];

describe('ShoppingCartPage Integration Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('nexus_admin_promotions_v1', JSON.stringify(SEEDED_PROMOTIONS));
    vi.restoreAllMocks();
  });

  it('renders empty cart state when no items are present', () => {
    render(<ShoppingCartPage />);
    expect(screen.getByText('Giỏ hàng của bạn đang trống.')).toBeInTheDocument();
    expect(screen.getByText('0 sản phẩm trong giỏ')).toBeInTheDocument();
    expect(screen.queryByText('Tóm tắt đơn hàng')).not.toBeInTheDocument();
    expect(screen.queryByText('Thông tin giao hàng')).not.toBeInTheDocument();
  });

  it('displays items loaded from cart storage with quantity and prices', () => {
    saveCartItems([
      {
        id: 'test-1',
        cartItemId: 'test-1',
        name: 'Đồng hồ Rolex Submariner Date',
        thumbnail: 'https://example.com/rolex.jpg',
        price: 12000,
        quantity: 1,
        isAuction: false,
        badge: 'MUA NGAY',
        variantDescription: 'Thép Oystersteel / Mặt số Đen',
      },
    ]);

    render(<ShoppingCartPage />);
    expect(screen.getByText('Đồng hồ Rolex Submariner Date')).toBeInTheDocument();
    expect(screen.getByText('Thép Oystersteel / Mặt số Đen')).toBeInTheDocument();
    expect(screen.getAllByText('12.000 đ').length).toBeGreaterThanOrEqual(1);
  });

  it('allows incrementing quantity and updates storage while item row price stays as unit price and total payment updates', () => {
    saveCartItems([
      {
        id: 'test-item',
        cartItemId: 'test-item',
        name: 'Tai nghe kiểm âm phòng thu',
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

    expect(screen.getByText('250.000 đ')).toBeInTheDocument();
    expect(screen.getAllByText('500.000 đ').length).toBeGreaterThanOrEqual(1);
  });

  it('allows selecting items to remove via Xóa giỏ hàng tick selection', () => {
    saveCartItems([
      {
        id: 'remove-me',
        cartItemId: 'remove-me',
        name: 'Sản phẩm cần xóa',
        price: 50,
        quantity: 1,
        isAuction: false,
      },
    ]);

    render(<ShoppingCartPage />);
    const clearCartBtn = screen.getByRole('button', { name: /Xóa giỏ hàng/i });
    fireEvent.click(clearCartBtn);

    const tickCheckbox = screen.getByRole('checkbox', { name: /Chọn Sản phẩm cần xóa/i });
    fireEvent.click(tickCheckbox);

    const removeBtn = screen.getByRole('button', { name: /Xóa mục đã chọn/i });
    fireEvent.click(removeBtn);

    expect(screen.getByText('Giỏ hàng của bạn đang trống.')).toBeInTheDocument();
    expect(getCartItems()).toHaveLength(0);
  });

  it('renders order summary, applies promo voucher, and navigates with confirm order button', () => {
    saveCartItems([
      {
        id: 'test-qr-prod',
        cartItemId: 'test-qr-prod',
        name: 'Máy ảnh Leica Rangefinder',
        price: 500000,
        quantity: 1,
        isAuction: false,
      },
    ]);

    render(<ShoppingCartPage />);

    expect(screen.getByText('Tóm tắt đơn hàng')).toBeInTheDocument();
    expect(screen.getAllByText('500.000 đ').length).toBeGreaterThanOrEqual(1);

    const voucherInput = screen.getByPlaceholderText(/Nhập mã giảm giá/i);
    const applyBtn = screen.getAllByRole('button', { name: 'Áp dụng' })[0];
    fireEvent.change(voucherInput, { target: { value: 'NEXUS10' } });
    fireEvent.click(applyBtn);

    expect(screen.getByText('NEXUS10')).toBeInTheDocument();
    expect(screen.getByText('-50.000 đ')).toBeInTheDocument();
    expect(screen.getByText('450.000 đ')).toBeInTheDocument();

    const checkoutBtn = screen.getByRole('button', { name: /Tiến hành thanh toán/i });
    expect(checkoutBtn).toBeInTheDocument();
    fireEvent.click(checkoutBtn);
  });

  it('checks and applies voucher on pressing Enter key in the input without navigating', () => {
    saveCartItems([
      {
        id: 'test-enter-prod',
        cartItemId: 'test-enter-prod',
        name: 'Máy ảnh Leica Rangefinder',
        price: 500000,
        quantity: 1,
        isAuction: false,
      },
    ]);

    const navigateSpy = vi.fn();
    window.nexusNavigate = navigateSpy;

    render(<ShoppingCartPage />);

    const voucherInput = screen.getByPlaceholderText(/Nhập mã giảm giá/i);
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

    const voucherInput = screen.getByPlaceholderText(/Nhập mã giảm giá/i);
    const applyBtn = screen.getAllByRole('button', { name: 'Áp dụng' })[0];
    fireEvent.change(voucherInput, { target: { value: 'NEXUS20' } });
    fireEvent.click(applyBtn);

    expect(screen.getByText('NEXUS20')).toBeInTheDocument();
    expect(screen.getByText('-100.000 đ')).toBeInTheDocument();
    expect(screen.queryByText('-900.000 đ')).not.toBeInTheDocument();

    expect(screen.getByText('4.400.000 đ')).toBeInTheDocument();
    expect(screen.queryByText('3.600.000 đ')).not.toBeInTheDocument();
  });

  it('renders out-of-stock watermark and disables increment button for out-of-stock cart items', () => {
    saveCartItems([
      {
        id: 'out-of-stock-item',
        cartItemId: 'out-of-stock-item',
        name: 'Bàn phím cơ hết hàng',
        price: 1500000,
        quantity: 1,
        isAuction: false,
        stock: 0,
      },
    ]);

    render(<ShoppingCartPage />);

    expect(screen.getByTestId('out-of-stock-watermark')).toBeInTheDocument();
    expect(screen.getAllByText('Hết hàng').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('button', { name: '+' })).toBeDisabled();
  });

  it('computes subtotal from selected items only, supports select/unselect all, preserves uncheck on refresh, and passes only selected items to checkout', () => {
    saveUnselectedCartKeys([]);
    const itemA = {
      id: '11111111-1111-4111-8111-111111111111',
      cartItemId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      serverCartItemId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      name: 'Sản phẩm A đã chọn',
      price: 500000,
      quantity: 2,
    };
    const itemB = {
      id: '22222222-2222-4222-8222-222222222222',
      cartItemId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      serverCartItemId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      name: 'Sản phẩm B bỏ chọn',
      price: 300000,
      quantity: 3,
    };
    saveCartItems([itemA, itemB]);

    const navigateMock = vi.fn();
    window.nexusNavigate = navigateMock;

    render(<ShoppingCartPage />);

    // Initially both selected: 1.000.000 + 900.000 = 1.900.000 đ
    expect(screen.getAllByText('1.900.000 đ').length).toBeGreaterThanOrEqual(1);

    // Uncheck item B -> subtotal drops to 1.000.000 đ (item A only)
    const checkboxB = screen.getByRole('checkbox', { name: /Chọn Sản phẩm B bỏ chọn/i });
    fireEvent.click(checkboxB);
    expect(checkboxB).not.toBeChecked();
    expect(screen.getAllByText('1.000.000 đ').length).toBeGreaterThanOrEqual(1);

    // Simulate cart refresh event while item B is unchecked -> B stays unchecked
    window.dispatchEvent(new CustomEvent('nexus_cart_updated', { detail: [itemA, itemB] }));
    expect(screen.getByRole('checkbox', { name: /Chọn Sản phẩm B bỏ chọn/i })).not.toBeChecked();
    expect(screen.getAllByText('1.000.000 đ').length).toBeGreaterThanOrEqual(1);

    // Changing quantity of unchecked item B does not alter selected subtotal (1.000.000 đ)
    const plusButtons = screen.getAllByRole('button', { name: '+' });
    fireEvent.click(plusButtons[1]);
    expect(screen.getAllByText('1.000.000 đ').length).toBeGreaterThanOrEqual(1);

    // Proceed to checkout -> stores ONLY item A in nexus_checkout_selection
    const checkoutBtn = screen.getByRole('button', { name: /Tiến hành thanh toán/i });
    expect(checkoutBtn).toBeEnabled();
    fireEvent.click(checkoutBtn);

    const selection = getCheckoutSelection();
    expect(selection).not.toBeNull();
    expect(selection.mode).toBe('CART');
    expect(selection.selectedCartItemIds).toEqual(['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa']);
    expect(selection.items).toHaveLength(1);
    expect(selection.items[0].name).toBe('Sản phẩm A đã chọn');
    expect(navigateMock).toHaveBeenCalledWith('/checkout');

    // Toggle select all then unselect all -> subtotal 0 đ and Checkout CTA disabled
    const selectAllCheckbox = screen.getByRole('checkbox', { name: /Chọn tất cả sản phẩm để thanh toán/i });
    fireEvent.click(selectAllCheckbox); // now all selected (2/2)
    expect(selectAllCheckbox).toBeChecked();
    fireEvent.click(selectAllCheckbox); // unselect all (0/2)
    expect(selectAllCheckbox).not.toBeChecked();
    expect(screen.getAllByText('0 đ').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: /Tiến hành thanh toán/i })).toBeDisabled();
  });
});
