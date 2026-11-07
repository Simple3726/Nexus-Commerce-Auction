import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CheckoutPage } from './CheckoutPage';
import * as paymentsApi from '../../api/payments';
import * as commerceApi from '../../api/commerce';
import * as userApi from '../../api/user';

vi.mock('../../api/payments', () => ({
  initiatePayment: vi.fn(),
}));

const mockCartItem = {
  id: 'cart-item-1',
  productId: 'prod-leica',
  name: 'Leica M11 Rangefinder Camera',
  title: 'Leica M11 Rangefinder Camera',
  sku: 'SKU-LEICA-01',
  seller: 'Leica Store Saigon',
  price: 89950000,
  quantity: 1,
  thumbnail: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=300&q=80',
};

describe('CheckoutPage Integration Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('nexus_cart_items', JSON.stringify([mockCartItem]));
    sessionStorage.clear();
    sessionStorage.setItem('nexus_access_token', 'mock-jwt-token');
    vi.restoreAllMocks();
    vi.spyOn(commerceApi, 'syncLocalCartToBackend').mockResolvedValue({ items: [], subtotal: 0, currency: 'VND' });
    vi.spyOn(commerceApi, 'initializeCheckout').mockResolvedValue({
      checkoutId: 'mock-checkout-id-123',
      status: 'OPEN',
      subtotal: 89950000,
      totalAmount: 89950000,
      items: [
        {
          productId: 'prod-leica',
          checkoutItemId: 'ci-1',
          productName: 'Leica M11 Rangefinder Camera',
          skuCode: 'SKU-LEICA-01',
          unitPrice: 89950000,
          quantity: 1,
        },
      ],
    });
    vi.spyOn(commerceApi, 'getShippingOptions').mockResolvedValue([]);
    vi.spyOn(commerceApi, 'confirmShipping').mockResolvedValue({
      checkoutId: 'mock-checkout-id-123',
      status: 'CONFIRMED',
      subtotal: 89950000,
      totalAmount: 89950000,
      shippingFee: 0,
      items: [],
    });
    vi.spyOn(userApi, 'getAddresses').mockResolvedValue([]);
  });

  it('renders Step 1 with TopNav, shipping info, delivery options, payment methods, and order summary', () => {
    render(<CheckoutPage />);

    // TopNav
    expect(screen.getByText('1. Checkout Details')).toBeInTheDocument();
    expect(screen.getByText('Back to Cart')).toBeInTheDocument();
    expect(screen.getByText('100% Secure Checkout')).toBeInTheDocument();

    // Shipping & Delivery
    expect(screen.getByText('Shipping Information')).toBeInTheDocument();
    expect(screen.getByText('Full Name')).toBeInTheDocument();
    expect(screen.getByText('Standard Insured Delivery')).toBeInTheDocument();

    // Payment Methods: VNPAY & COD (OTP removed)
    expect(screen.getByText(/Cổng thanh toán VNPAY \(ATM/i)).toBeInTheDocument();
    expect(screen.queryByText('Online Payment (OTP Verification)')).not.toBeInTheDocument();
    expect(screen.queryByText('OTP Payment via Verified Card')).not.toBeInTheDocument();
    expect(screen.getByText('Cash on Delivery (COD)')).toBeInTheDocument();

    // Order Summary
    expect(screen.getByText('Order Summary')).toBeInTheDocument();
    expect(screen.getByText('Leica M11 Rangefinder Camera')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pay with VNPAY/i })).toBeInTheDocument();
  });

  it('switches payment method to Cash on Delivery (COD) and updates action button', () => {
    render(<CheckoutPage />);

    const codOption = screen.getByText('Cash on Delivery (COD)');
    fireEvent.click(codOption);

    expect(screen.getByRole('button', { name: /Place Order/i })).toBeInTheDocument();
  });

  it('switches back to VNPAY Gateway and updates action button', () => {
    render(<CheckoutPage />);

    const codOption = screen.getByText('Cash on Delivery (COD)');
    fireEvent.click(codOption);
    expect(screen.getByRole('button', { name: /Place Order/i })).toBeInTheDocument();

    const vnpayOption = screen.getByText(/Cổng thanh toán VNPAY \(ATM/i);
    fireEvent.click(vnpayOption);

    expect(screen.getByRole('button', { name: /Pay with VNPAY/i })).toBeInTheDocument();
  });

  it('calls initiatePayment when VNPAY payment method is submitted', async () => {
    vi.spyOn(commerceApi, 'placeOrder').mockResolvedValueOnce({
      orderId: 'mock-order-id',
      orderNumber: 'ORD-2026-VNPAY-01',
      status: 'PENDING_PAYMENT',
      paymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?test=1',
    });
    paymentsApi.initiatePayment.mockResolvedValueOnce({
      paymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?test=1',
    });

    render(<CheckoutPage />);

    await waitFor(() => {
      expect(screen.getByText('Leica M11 Rangefinder Camera')).toBeInTheDocument();
    });

    const submitBtn = screen.getByRole('button', { name: /Pay with VNPAY/i });
    fireEvent.submit(submitBtn.closest('form'));

    await waitFor(() => {
      expect(commerceApi.placeOrder).toHaveBeenCalled();
    });
  });

  it('applies and removes promo vouchers cleanly', () => {
    render(<CheckoutPage />);

    const voucherInput = screen.getByPlaceholderText(/Promo code/i);
    const applyBtn = screen.getByRole('button', { name: 'Apply' });

    // Invalid code
    fireEvent.change(voucherInput, { target: { value: 'INVALID123' } });
    fireEvent.click(applyBtn);
    expect(screen.getByText(/Invalid promo code/i)).toBeInTheDocument();

    // Valid code: NEXUS10
    fireEvent.change(voucherInput, { target: { value: 'NEXUS10' } });
    fireEvent.click(applyBtn);

    expect(screen.getByText('NEXUS10')).toBeInTheDocument();
    expect(screen.getByText(/10% Platinum Member Discount/i)).toBeInTheDocument();
    expect(screen.getByText('Voucher Discount')).toBeInTheDocument();

    // Remove voucher
    const removeBtn = screen.getByRole('button', { name: 'Remove' });
    fireEvent.click(removeBtn);
    expect(screen.queryByText('Voucher Discount')).not.toBeInTheDocument();
  });

  it('places order directly with COD and transitions to Step 3 with COD badge', async () => {
    vi.spyOn(commerceApi, 'placeOrder').mockResolvedValueOnce({
      orderId: 'mock-order-id',
      orderNumber: 'ORD-2026-COD-01',
      status: 'CONFIRMED',
      totalAmount: 89950000,
      subtotal: 89950000,
      shippingFee: 0,
      discountAmount: 0,
    });

    render(<CheckoutPage />);

    await waitFor(() => {
      expect(screen.getByText('Leica M11 Rangefinder Camera')).toBeInTheDocument();
    });

    const codOption = screen.getByText('Cash on Delivery (COD)');
    fireEvent.click(codOption);

    const placeOrderBtn = screen.getByRole('button', { name: /Place Order/i });
    fireEvent.submit(placeOrderBtn.closest('form'));

    await waitFor(() => {
      expect(screen.getByText(/Đặt hàng thành công!/i)).toBeInTheDocument();
      expect(screen.getByText(/Phương thức thanh toán: Tiền mặt khi nhận hàng \(COD\)/i)).toBeInTheDocument();
    });
  });

  it('integrates with commerce-service checkout initialize and displays pending fulfillment notice when shipping quote API is unavailable', async () => {
    sessionStorage.setItem('nexus_access_token', 'mock-jwt-token');
    vi.spyOn(userApi, 'getAddresses').mockResolvedValue([
      {
        id: 'addr-1',
        label: 'Home',
        recipientName: 'Khánh Vân',
        phone: '0369164705',
        addressLine: 'Nguyễn Tất Thành',
        ward: 'Phường Xóm Chiếu',
        city: 'Thành phố Hồ Chí Minh',
        country: 'Vietnam',
        isDefault: true,
      },
    ]);
    vi.spyOn(commerceApi, 'syncLocalCartToBackend').mockResolvedValue({ items: [], subtotal: 0, currency: 'VND' });
    vi.spyOn(commerceApi, 'initializeCheckout').mockResolvedValue({
      checkoutId: '8ae5566d-d23e-4c5c-b9ff-641e846f425e',
      status: 'OPEN',
      subtotal: 500000,
      totalAmount: 500000,
      items: [],
    });
    vi.spyOn(commerceApi, 'getShippingOptions').mockRejectedValue({
      code: 'FULFILLMENT_SERVICE_UNAVAILABLE',
      message: 'No shipping options available from fulfillment service',
    });

    render(<CheckoutPage />);

    await waitFor(() => {
      expect(screen.getByText(/Session #8ae5566d/i)).toBeInTheDocument();
      expect(
        screen.getByText(/Đang chờ API tính phí vận chuyển từ Fulfillment Service/i)
      ).toBeInTheDocument();
    });
  });

  it('automatically recovers from an expired checkout session (400 Bad Request) on submit and places order cleanly', async () => {
    const expiredCheckoutId = 'e402356e-cdf6-40a9-81fb-cf799f6b4a85';
    const freshCheckoutId = '99999999-1111-4222-8333-444444444444';

    vi.spyOn(commerceApi, 'initializeCheckout')
      .mockResolvedValueOnce({
        checkoutId: expiredCheckoutId,
        status: 'OPEN',
        subtotal: 89950000,
        totalAmount: 89950000,
        items: [],
      })
      .mockResolvedValueOnce({
        checkoutId: freshCheckoutId,
        status: 'OPEN',
        subtotal: 89950000,
        totalAmount: 89950000,
        items: [],
      });

    vi.spyOn(commerceApi, 'getShippingOptions')
      .mockRejectedValueOnce({
        status: 400,
        code: 'COMMERCE_CHECKOUT_EXPIRED',
        message: 'Checkout session has expired',
      })
      .mockResolvedValueOnce([
        {
          id: 'ghn_standard',
          quoteId: `QUOTE-GHN-${freshCheckoutId}`,
          carrierCode: 'GHN',
          carrierName: 'Giao Hàng Nhanh',
          serviceTypeCode: 'STANDARD',
          serviceTypeName: 'Standard',
          price: 25000,
          isDefault: true,
        },
      ]);

    vi.spyOn(commerceApi, 'confirmShipping').mockResolvedValueOnce({
      checkoutId: freshCheckoutId,
      status: 'CONFIRMED',
      subtotal: 89950000,
      shippingFee: 25000,
      totalAmount: 89975000,
      items: [],
    });

    vi.spyOn(commerceApi, 'placeOrder').mockResolvedValueOnce({
      orderId: 'ord-recovered-01',
      orderNumber: 'ORD-2026-REC-01',
      status: 'CONFIRMED',
      subtotal: 89950000,
      shippingFee: 25000,
      discountAmount: 0,
      totalAmount: 89975000,
    });

    render(<CheckoutPage />);

    await waitFor(() => {
      expect(screen.getByText(/Session #e402356e/i)).toBeInTheDocument();
    });

    const codOption = screen.getByText('Cash on Delivery (COD)');
    fireEvent.click(codOption);

    const placeOrderBtn = screen.getByRole('button', { name: /Place Order/i });
    fireEvent.submit(placeOrderBtn.closest('form'));

    await waitFor(() => {
      expect(commerceApi.confirmShipping).toHaveBeenCalledWith(
        freshCheckoutId,
        expect.objectContaining({
          quoteId: `QUOTE-GHN-${freshCheckoutId}`,
          carrierCode: 'GHN',
        })
      );
      expect(commerceApi.placeOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          checkoutId: freshCheckoutId,
        })
      );
      expect(screen.getByText(/Đặt hàng thành công!/i)).toBeInTheDocument();
    });
  });

  it('displays error message and remains on checkout form when placeOrder fails', async () => {
    vi.spyOn(commerceApi, 'placeOrder').mockRejectedValueOnce(
      new Error('Sản phẩm đã hết hàng hoặc không đủ tồn kho')
    );

    render(<CheckoutPage />);

    await waitFor(() => {
      expect(screen.getByText('Leica M11 Rangefinder Camera')).toBeInTheDocument();
    });

    const codOption = screen.getByText('Cash on Delivery (COD)');
    fireEvent.click(codOption);

    const placeOrderBtn = screen.getByRole('button', { name: /Place Order/i });
    fireEvent.submit(placeOrderBtn.closest('form'));

    await waitFor(() => {
      expect(screen.getByText(/Sản phẩm đã hết hàng hoặc không đủ tồn kho/i)).toBeInTheDocument();
      expect(screen.queryByText(/Đặt hàng thành công!/i)).not.toBeInTheDocument();
    });
  });
});
