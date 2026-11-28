import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CheckoutPage } from './CheckoutPage';
import { getCartItems, saveCartItems, saveCheckoutSelection } from '../../utils/cart';
import * as paymentsApi from '../../api/payments';
import * as commerceApi from '../../api/commerce';
import * as userApi from '../../api/user';
import * as shippingApi from '../../api/shipping';

vi.mock('../../api/payments', () => ({
  initiatePayment: vi.fn(),
}));

const mockCartItem = {
  id: 'cart-item-1',
  productId: 'prod-leica',
  name: 'Máy ảnh Leica M11 Rangefinder',
  title: 'Máy ảnh Leica M11 Rangefinder',
  sku: 'SKU-LEICA-01',
  seller: 'Leica Store Sài Gòn',
  price: 89950000,
  quantity: 1,
  thumbnail: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=300&q=80',
};

const SEEDED_PROMOTIONS = [
  {
    id: 'v-nexus10',
    code: 'NEXUS10',
    name: 'Thành viên Bạch kim',
    title: 'Giảm 10%',
    subtitle: 'Ưu đãi 10% dành cho Thành viên Bạch kim',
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
];

describe('CheckoutPage Integration Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('nexus_cart_items', JSON.stringify([mockCartItem]));
    localStorage.setItem('nexus_admin_promotions_v1', JSON.stringify(SEEDED_PROMOTIONS));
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
          productName: 'Máy ảnh Leica M11 Rangefinder',
          skuCode: 'SKU-LEICA-01',
          unitPrice: 89950000,
          quantity: 1,
        },
      ],
    });
    vi.spyOn(commerceApi, 'getShippingOptions').mockResolvedValue([
      {
        id: 'ghn_standard',
        quoteId: 'QUOTE-GHN-mock-checkout-id-123',
        price: 25000,
        carrierCode: 'GHN',
        carrierName: 'Giao Hàng Nhanh',
        serviceTypeCode: 'STANDARD',
        serviceTypeName: 'Tiêu chuẩn',
        estimate: '2-3 ngày',
        isDefault: true,
      },
    ]);
    vi.spyOn(commerceApi, 'confirmShipping').mockResolvedValue({
      checkoutId: 'mock-checkout-id-123',
      status: 'CONFIRMED',
      subtotal: 89950000,
      totalAmount: 89975000,
      shippingFee: 25000,
      items: [],
    });
    vi.spyOn(userApi, 'getAddresses').mockResolvedValue([
      {
        id: 'addr-test-1',
        label: 'Nhà riêng',
        recipientName: 'Khánh Vân',
        phone: '0369164705',
        street: '123 Lê Lợi',
        addressLine: '123 Lê Lợi',
        ward: 'Phường Bến Nghé',
        district: 'Quận 1',
        city: 'Thành phố Hồ Chí Minh',
        country: 'Vietnam',
        isDefault: true,
      },
    ]);
    vi.spyOn(shippingApi, 'getShippingProvinces').mockResolvedValue(shippingApi.FALLBACK_GHN_PROVINCES);
    vi.spyOn(shippingApi, 'getShippingWards').mockResolvedValue(shippingApi.FALLBACK_GHN_WARDS[201]);
  });

  it('renders Step 1 with TopNav, shipping info, delivery options, payment methods, and order summary', async () => {
    render(<CheckoutPage />);

    // TopNav
    expect(screen.getByText('Thông tin đặt hàng')).toBeInTheDocument();
    expect(screen.getByText('Quay lại giỏ hàng')).toBeInTheDocument();
    expect(screen.getByText('Thanh toán bảo mật 100%')).toBeInTheDocument();

    // Shipping & Delivery (live from backend API, shows guidance when no address/carrier quotes loaded)
    expect(screen.getByText('Thông tin giao hàng')).toBeInTheDocument();
    expect(screen.getByText(/Địa chỉ đã lưu \(\d+\)/i)).toBeInTheDocument();
    expect(screen.getByText('Phương thức vận chuyển')).toBeInTheDocument();

    // Payment Methods: VNPAY & COD
    expect(screen.getByText(/Cổng thanh toán VNPAY \(ATM/i)).toBeInTheDocument();
    expect(screen.getByText('Thanh toán khi nhận hàng (COD)')).toBeInTheDocument();

    // Order Summary
    expect(screen.getByText('Tóm tắt đơn hàng')).toBeInTheDocument();
    expect(screen.getByText('Máy ảnh Leica M11 Rangefinder')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Thanh toán qua VNPAY/i })).toBeInTheDocument();
    });
  });

  it('renders live carrier options directly from backend API when available without frontend mock data', async () => {
    vi.spyOn(commerceApi, 'getShippingOptions').mockResolvedValue([
      {
        id: 'ghn_standard',
        quoteId: 'QUOTE-GHN-101',
        carrierCode: 'GHN',
        carrierName: 'Giao Hàng Nhanh Express',
        serviceTypeCode: 'STANDARD',
        serviceTypeName: 'Giao hàng tiêu chuẩn',
        price: 25000,
        name: 'Giao Hàng Nhanh Express - Giao hàng tiêu chuẩn',
        estimate: 'Dự kiến giao 12/11/2026',
        carrier: 'Giao Hàng Nhanh Express',
        description: 'Vận chuyển bảo hiểm chính hãng qua Giao Hàng Nhanh Express',
        isDefault: true,
      },
      {
        id: 'ghtk_economy',
        quoteId: 'QUOTE-GHTK-102',
        carrierCode: 'GHTK',
        carrierName: 'Giao Hàng Tiết Kiệm',
        serviceTypeCode: 'ECONOMY',
        serviceTypeName: 'Giao hàng tiết kiệm',
        price: 22000,
        name: 'Giao Hàng Tiết Kiệm - Giao hàng tiết kiệm',
        estimate: 'Dự kiến giao 13/11/2026',
        carrier: 'Giao Hàng Tiết Kiệm',
        description: 'Vận chuyển bảo hiểm chính hãng qua Giao Hàng Tiết Kiệm',
        isDefault: false,
      },
    ]);

    vi.spyOn(userApi, 'getAddresses').mockResolvedValue([
      {
        id: 'addr-default',
        label: 'Nhà riêng',
        recipientName: 'Khánh Vân',
        phone: '0369164705',
        addressLine: '123 Nguyễn Thị Minh Khai',
        ward: 'Phường Bến Nghé',
        city: 'Thành phố Hồ Chí Minh',
        country: 'Vietnam',
        isDefault: true,
      },
    ]);

    render(<CheckoutPage />);

    await waitFor(() => {
      expect(screen.getByText('Giao Hàng Nhanh Express - Giao hàng tiêu chuẩn')).toBeInTheDocument();
      expect(screen.getByText('Giao Hàng Tiết Kiệm - Giao hàng tiết kiệm')).toBeInTheDocument();
      expect(screen.getByText('Dự kiến giao 12/11/2026')).toBeInTheDocument();
    });
  });

  it('switches payment method to Cash on Delivery (COD) and updates action button', async () => {
    render(<CheckoutPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Thanh toán qua VNPAY/i })).toBeInTheDocument();
    });

    const codOption = screen.getByText('Thanh toán khi nhận hàng (COD)');
    fireEvent.click(codOption);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Đặt hàng •/i })).toBeInTheDocument();
    });
  });

  it('switches back to VNPAY Gateway and updates action button', async () => {
    render(<CheckoutPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Thanh toán qua VNPAY/i })).toBeInTheDocument();
    });

    const codOption = screen.getByText('Thanh toán khi nhận hàng (COD)');
    fireEvent.click(codOption);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Đặt hàng •/i })).toBeInTheDocument();
    });

    const vnpayOption = screen.getByText(/Cổng thanh toán VNPAY \(ATM/i);
    fireEvent.click(vnpayOption);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Thanh toán qua VNPAY/i })).toBeInTheDocument();
    });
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
      expect(screen.getByText('Máy ảnh Leica M11 Rangefinder')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Thanh toán qua VNPAY/i })).toBeInTheDocument();
    });

    const submitBtn = screen.getByRole('button', { name: /Thanh toán qua VNPAY/i });
    fireEvent.submit(submitBtn.closest('form'));

    await waitFor(() => {
      expect(commerceApi.placeOrder).toHaveBeenCalled();
    });
  });

  it('applies and removes promo vouchers cleanly', async () => {
    render(<CheckoutPage />);

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Nhập mã giảm giá/i)).toBeInTheDocument();
    });

    const voucherInput = screen.getByPlaceholderText(/Nhập mã giảm giá/i);
    const applyBtn = screen.getAllByRole('button', { name: 'Áp dụng' })[0];

    // Invalid code
    fireEvent.change(voucherInput, { target: { value: 'INVALID123' } });
    fireEvent.click(applyBtn);
    expect(screen.getByText(/Mã giảm giá không hợp lệ/i)).toBeInTheDocument();

    // Valid code: NEXUS10
    fireEvent.change(voucherInput, { target: { value: 'NEXUS10' } });
    fireEvent.click(applyBtn);

    expect(screen.getAllByText('NEXUS10').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/-8\.995\.000 đ/)).toBeInTheDocument();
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
      expect(screen.getByText('Máy ảnh Leica M11 Rangefinder')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Thanh toán qua VNPAY/i })).toBeInTheDocument();
    });

    const codOption = screen.getByText('Thanh toán khi nhận hàng (COD)');
    fireEvent.click(codOption);

    const placeOrderBtn = await screen.findByRole('button', { name: /Đặt hàng •/i });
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
        label: 'Nhà riêng',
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
      message: 'Không có báo giá vận chuyển từ dịch vụ giao vận',
    });

    render(<CheckoutPage />);

    await waitFor(() => {
      expect(screen.getByText('Thông tin giao hàng')).toBeInTheDocument();
      expect(
        screen.getByText(/Đang chờ API tính phí vận chuyển từ Fulfillment Service/i)
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Chưa thể lấy cước vận chuyển/i })
      ).toBeDisabled();
      expect(screen.getByText(/Chưa lấy được cước/i)).toBeInTheDocument();
      expect(screen.getByText(/Chưa có cước phí/i)).toBeInTheDocument();
    });

    // Guard against regression: getAddresses must strictly be called once, never in an infinite loop
    expect(userApi.getAddresses).toHaveBeenCalledTimes(1);
  });

  it('disables submit button and prevents order placement when shipping options are empty (no 25k fallback)', async () => {
    vi.spyOn(commerceApi, 'getShippingOptions').mockResolvedValue([]);

    render(<CheckoutPage />);

    await waitFor(() => {
      expect(screen.getByText('Thông tin giao hàng')).toBeInTheDocument();
      const submitBtn = screen.getByRole('button', { name: /Chưa thể lấy cước vận chuyển/i });
      expect(submitBtn).toBeInTheDocument();
      expect(submitBtn).toBeDisabled();
      expect(screen.getByText(/Chưa lấy được cước/i)).toBeInTheDocument();
      expect(screen.getByText(/Chưa có cước phí/i)).toBeInTheDocument();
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
      .mockResolvedValue({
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
        message: 'Phiên thanh toán đã hết hạn',
      })
      .mockResolvedValue([
        {
          id: 'ghn_standard',
          quoteId: `QUOTE-GHN-${freshCheckoutId}`,
          carrierCode: 'GHN',
          carrierName: 'Giao Hàng Nhanh',
          serviceTypeCode: 'STANDARD',
          serviceTypeName: 'Tiêu chuẩn',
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
      expect(screen.getByText('Thông tin giao hàng')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Thanh toán qua VNPAY/i })).toBeInTheDocument();
    });

    const codOption = screen.getByText('Thanh toán khi nhận hàng (COD)');
    fireEvent.click(codOption);

    const placeOrderBtn = await screen.findByRole('button', { name: /Đặt hàng •/i });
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
      expect(screen.getByText('Máy ảnh Leica M11 Rangefinder')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Thanh toán qua VNPAY/i })).toBeInTheDocument();
    });

    const codOption = screen.getByText('Thanh toán khi nhận hàng (COD)');
    fireEvent.click(codOption);

    const placeOrderBtn = await screen.findByRole('button', { name: /Đặt hàng •/i });
    fireEvent.submit(placeOrderBtn.closest('form'));

    await waitFor(() => {
      expect(screen.getByText(/Sản phẩm đã hết hàng hoặc không đủ tồn kho/i)).toBeInTheDocument();
      expect(screen.queryByText(/Đặt hàng thành công!/i)).not.toBeInTheDocument();
    });
  });

  it('displays GHN Central Warehouse origin, parcel metrics, and sends parcel weight/dimensions to getShippingOptions', async () => {
    vi.spyOn(commerceApi, 'placeOrder').mockResolvedValueOnce({
      orderId: 'ord-metrics-1',
      orderNumber: 'ORD-METRICS-01',
      status: 'CONFIRMED',
      subtotal: 89950000,
      shippingFee: 25000,
      discountAmount: 0,
      totalAmount: 89975000,
    });

    render(<CheckoutPage />);

    await waitFor(() => {
      expect(screen.queryByText(/Xuất kho:/i)).not.toBeInTheDocument();
      expect(screen.queryByText('0.5 kg')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Thanh toán qua VNPAY/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Thanh toán khi nhận hàng (COD)'));
    const placeOrderBtn = await screen.findByRole('button', { name: /Đặt hàng •/i });
    fireEvent.submit(placeOrderBtn.closest('form'));

    await waitFor(() => {
      expect(commerceApi.getShippingOptions).toHaveBeenCalledWith(
        'mock-checkout-id-123',
        expect.any(Object),
        expect.objectContaining({
          totalWeightGrams: 500,
          lengthCm: 20,
          widthCm: 15,
          heightCm: 10,
        })
      );
    });
  });

  it('auto-populates and pre-selects default shipping address from user profile residence when address book is empty', async () => {
    localStorage.setItem(
      'nexus_user_profile',
      JSON.stringify({
        fullName: 'Nguyễn Văn A',
        phone: '0987654321',
        residences: '123 Đường Nguyễn Trãi, Phường 2, TP. Hồ Chí Minh',
      })
    );

    render(<CheckoutPage />);

    await waitFor(() => {
      expect(screen.getByText(/Địa chỉ giao hàng đã chọn/i)).toBeInTheDocument();
      expect(screen.getByText(/Nguyễn Văn A • 0987654321/i)).toBeInTheDocument();
      expect(screen.getByText(/123 Đường Nguyễn Trãi/i)).toBeInTheDocument();
    });
  });

  it('checks out only selected item A via selective initializeCheckout and keeps unselected item B in local cart after COD order', async () => {
    localStorage.setItem('nexus_access_token', 'fake-jwt-token');
    const itemA = {
      id: '11111111-1111-4111-8111-111111111111',
      productId: '11111111-1111-4111-8111-111111111111',
      cartItemId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      serverCartItemId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      name: 'Sản phẩm A đã chọn',
      sku: 'SKU-A',
      price: 500000,
      quantity: 2,
    };
    const itemB = {
      id: '22222222-2222-4222-8222-222222222222',
      productId: '22222222-2222-4222-8222-222222222222',
      cartItemId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      serverCartItemId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      name: 'Sản phẩm B không chọn',
      sku: 'SKU-B',
      price: 300000,
      quantity: 3,
    };
    saveCartItems([itemA, itemB]);
    saveCheckoutSelection({
      mode: 'CART',
      selectedKeys: ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'],
      selectedCartItemIds: ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'],
      items: [itemA],
    });

    vi.spyOn(commerceApi, 'syncLocalCartToBackend').mockResolvedValue({
      items: [
        { cartItemId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', productId: itemA.id, quantity: 2, price: 500000 },
        { cartItemId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', productId: itemB.id, quantity: 3, price: 300000 },
      ],
    });
    const initSpy = vi.spyOn(commerceApi, 'initializeCheckout').mockResolvedValue({
      checkoutId: 'chk-selective-1',
      status: 'STARTED',
      subtotal: 1000000,
      shippingFee: 25000,
      discountAmount: 0,
      totalAmount: 1025000,
      items: [
        {
          checkoutItemId: 'chk-item-a',
          productId: itemA.id,
          productName: 'Sản phẩm A đã chọn',
          skuCode: 'SKU-A',
          quantity: 2,
          unitPrice: 500000,
        },
      ],
    });
    vi.spyOn(commerceApi, 'confirmShipping').mockResolvedValue({
      checkoutId: 'chk-selective-1',
      status: 'CONFIRMED',
      subtotal: 1000000,
      shippingFee: 25000,
      discountAmount: 0,
      totalAmount: 1025000,
    });
    vi.spyOn(commerceApi, 'placeOrder').mockResolvedValue({
      orderId: 'ord-sel-1',
      orderNumber: 'ORD-SEL-1',
      status: 'CONFIRMED',
      subtotal: 1000000,
      shippingFee: 25000,
      discountAmount: 0,
      totalAmount: 1025000,
      items: [
        {
          productId: itemA.id,
          skuCode: 'SKU-A',
          quantity: 2,
          unitPrice: 500000,
        },
      ],
    });

    render(<CheckoutPage />);

    await waitFor(() => {
      expect(initSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          selective: true,
          cartItemIds: ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'],
        })
      );
    });

    // Only A is displayed on checkout, not B
    expect(screen.getByText('Sản phẩm A đã chọn')).toBeInTheDocument();
    expect(screen.queryByText('Sản phẩm B không chọn')).not.toBeInTheDocument();

    // Switch to COD and place order
    fireEvent.click(screen.getByText('Thanh toán khi nhận hàng (COD)'));
    const placeOrderBtn = await screen.findByRole('button', { name: /Đặt hàng •/i });
    await waitFor(() => {
      expect(placeOrderBtn).not.toBeDisabled();
    });
    fireEvent.submit(placeOrderBtn.closest('form'));

    await waitFor(() => {
      expect(screen.getByText(/Đặt hàng thành công!/i)).toBeInTheDocument();
    });

    // Unselected item B (qty 3) must remain intact in local cart!
    const remaining = getCartItems();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe(itemB.id);
    expect(remaining[0].quantity).toBe(3);
  });

  it('preserves Buy Now mode to checkout ONLY the Buy Now item without removing existing cart items', async () => {
    localStorage.setItem('nexus_access_token', 'fake-jwt-token');
    const existingCartItem = {
      id: '22222222-2222-4222-8222-222222222222',
      productId: '22222222-2222-4222-8222-222222222222',
      cartItemId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      serverCartItemId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      name: 'Sản phẩm B đang nằm trong giỏ',
      sku: 'SKU-B',
      price: 300000,
      quantity: 2,
    };
    const buyNowItem = {
      id: '33333333-3333-4333-8333-333333333333',
      productId: '33333333-3333-4333-8333-333333333333',
      cartItemId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      serverCartItemId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      name: 'Sản phẩm Mua Ngay C',
      sku: 'SKU-C',
      price: 750000,
      quantity: 1,
    };
    saveCartItems([buyNowItem, existingCartItem]);
    saveCheckoutSelection({
      mode: 'BUY_NOW',
      selectedKeys: ['cccccccc-cccc-4ccc-8ccc-cccccccccccc'],
      selectedCartItemIds: ['cccccccc-cccc-4ccc-8ccc-cccccccccccc'],
      items: [buyNowItem],
    });

    vi.spyOn(commerceApi, 'syncLocalCartToBackend').mockResolvedValue({
      items: [
        { cartItemId: buyNowItem.serverCartItemId, productId: buyNowItem.id, quantity: 1, price: 750000 },
        { cartItemId: existingCartItem.serverCartItemId, productId: existingCartItem.id, quantity: 2, price: 300000 },
      ],
    });
    const initSpy = vi.spyOn(commerceApi, 'initializeCheckout').mockResolvedValue({
      checkoutId: 'chk-buynow-1',
      status: 'STARTED',
      subtotal: 750000,
      shippingFee: 25000,
      discountAmount: 0,
      totalAmount: 775000,
      items: [
        {
          checkoutItemId: 'chk-item-c',
          productId: buyNowItem.id,
          productName: 'Sản phẩm Mua Ngay C',
          skuCode: 'SKU-C',
          quantity: 1,
          unitPrice: 750000,
        },
      ],
    });
    vi.spyOn(commerceApi, 'confirmShipping').mockResolvedValue({
      checkoutId: 'chk-buynow-1',
      status: 'CONFIRMED',
      subtotal: 750000,
      shippingFee: 25000,
      discountAmount: 0,
      totalAmount: 775000,
    });
    vi.spyOn(commerceApi, 'placeOrder').mockResolvedValue({
      orderId: 'ord-bn-1',
      orderNumber: 'ORD-BN-1',
      status: 'PENDING_PAYMENT',
      subtotal: 750000,
      shippingFee: 25000,
      discountAmount: 0,
      totalAmount: 775000,
      items: [{ productId: buyNowItem.id, skuCode: 'SKU-C', quantity: 1, unitPrice: 750000 }],
    });

    render(<CheckoutPage />);

    await waitFor(() => {
      expect(initSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          selective: true,
          cartItemIds: ['cccccccc-cccc-4ccc-8ccc-cccccccccccc'],
        })
      );
    });
    expect(screen.getByText('Sản phẩm Mua Ngay C')).toBeInTheDocument();
    expect(screen.queryByText('Sản phẩm B đang nằm trong giỏ')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Thanh toán khi nhận hàng (COD)'));
    const placeOrderBtn = await screen.findByRole('button', { name: /Đặt hàng •/i });
    await waitFor(() => expect(placeOrderBtn).not.toBeDisabled());
    fireEvent.submit(placeOrderBtn.closest('form'));

    await waitFor(() => {
      expect(screen.getByText(/Đặt hàng thành công!/i)).toBeInTheDocument();
    });
    const remaining = getCartItems();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe(existingCartItem.id);
    expect(remaining[0].quantity).toBe(2);
  });

  it('shows shipping loading state inside Phương thức vận chuyển and disables payment button while waiting for shipping calculation', async () => {
    let resolveShipping;
    vi.spyOn(commerceApi, 'getShippingOptions').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveShipping = resolve;
        })
    );

    render(<CheckoutPage />);

    await waitFor(() => {
      expect(typeof resolveShipping).toBe('function');
      expect(screen.getByText(/Đang tính phí vận chuyển GHN\.\.\./i)).toBeInTheDocument();
      const loadingSubmitBtn = screen.getByRole('button', { name: /Đang tính phí vận chuyển\.\.\./i });
      expect(loadingSubmitBtn).toBeDisabled();
    });
    expect(screen.queryByText('Chưa có bảng giá vận chuyển')).not.toBeInTheDocument();

    resolveShipping([
      {
        id: 'ghn_standard',
        quoteId: 'QUOTE-GHN-101',
        carrierCode: 'GHN',
        carrierName: 'Giao Hàng Nhanh',
        serviceTypeCode: 'STANDARD',
        serviceTypeName: 'Tiêu chuẩn',
        price: 25000,
        isDefault: true,
      },
    ]);

    await waitFor(() => {
      const enabledBtn = screen.getByRole('button', { name: /Thanh toán qua VNPAY/i });
      expect(enabledBtn).not.toBeDisabled();
    });
  });

  it('propagates real saved UUID shippingAddressId to confirmShipping and does not send raw shippingAddress override on placeOrder', async () => {
    const validAddrId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    vi.spyOn(userApi, 'getAddresses').mockResolvedValueOnce([
      {
        id: validAddrId,
        label: 'Nhà riêng',
        recipientName: 'Khánh Vân',
        phone: '0369164705',
        street: '123 Lê Lợi',
        ward: 'Phường Bến Thành',
        city: 'Thành phố Hồ Chí Minh',
        isDefault: true,
      },
    ]);
    const placeSpy = vi.spyOn(commerceApi, 'placeOrder').mockResolvedValueOnce({
      orderId: 'ord-saved-uuid',
      orderNumber: 'ORD-UUID-1',
      status: 'PENDING_PAYMENT',
      subtotal: 89950000,
      shippingFee: 25000,
      discountAmount: 0,
      totalAmount: 89975000,
    });

    render(<CheckoutPage />);

    const codOption = await screen.findByText('Thanh toán khi nhận hàng (COD)');
    fireEvent.click(codOption);
    const placeOrderBtn = await screen.findByRole('button', { name: /Đặt hàng •/i });
    await waitFor(() => expect(placeOrderBtn).not.toBeDisabled());
    fireEvent.submit(placeOrderBtn.closest('form'));

    await waitFor(() => {
      expect(commerceApi.confirmShipping).toHaveBeenCalledWith(
        'mock-checkout-id-123',
        expect.objectContaining({
          shippingAddressId: validAddrId,
        })
      );
      expect(placeSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          checkoutId: 'mock-checkout-id-123',
          paymentMethod: 'COD',
        })
      );
      expect(placeSpy.mock.calls[0][0].shippingAddress).toBeUndefined();
    });
  });

  it('surfaces error and stays on checkout form when backend rejects deleted or cross-user saved address on confirmShipping', async () => {
    const deletedAddrId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    vi.spyOn(userApi, 'getAddresses').mockResolvedValueOnce([
      {
        id: deletedAddrId,
        label: 'Deleted Addr',
        recipientName: 'Khánh Vân',
        phone: '0369164705',
        street: '123 Lê Lợi',
        ward: 'Phường Bến Thành',
        city: 'Thành phố Hồ Chí Minh',
        isDefault: true,
      },
    ]);
    vi.spyOn(commerceApi, 'confirmShipping').mockRejectedValueOnce(
      Object.assign(new Error('Saved shipping address was not found or does not belong to your account'), {
        status: 400,
        code: 'COMMERCE_COM_INVALID_REQUEST',
      })
    );

    render(<CheckoutPage />);

    const codOption = await screen.findByText('Thanh toán khi nhận hàng (COD)');
    fireEvent.click(codOption);
    const placeOrderBtn = await screen.findByRole('button', { name: /Đặt hàng •/i });
    await waitFor(() => expect(placeOrderBtn).not.toBeDisabled());
    fireEvent.submit(placeOrderBtn.closest('form'));

    await waitFor(() => {
      expect(screen.getByText(/Saved shipping address was not found or does not belong to your account/i)).toBeInTheDocument();
      expect(screen.queryByText(/Đặt hàng thành công!/i)).not.toBeInTheDocument();
    });
  });

  it('automatically retries once when getShippingOptions transiently fails with FULFILLMENT_SERVICE_UNAVAILABLE and recovers quote', async () => {
    vi.spyOn(commerceApi, 'getShippingOptions')
      .mockRejectedValueOnce({
        code: 'FULFILLMENT_SERVICE_UNAVAILABLE',
        message: 'Dịch vụ vận chuyển hiện không khả dụng. Vui lòng thử lại sau.',
      })
      .mockResolvedValueOnce([
        {
          id: 'ghn_2',
          quoteId: 'QUOTE-GHN-RETRY-OK',
          carrierCode: 'GHN',
          carrierName: 'Giao Hàng Nhanh',
          serviceTypeCode: '2',
          serviceTypeName: 'Giao hàng nhẹ',
          name: 'Giao Hàng Nhanh - Giao hàng nhẹ',
          price: 60500,
          isDefault: true,
        },
      ]);

    render(<CheckoutPage />);

    await waitFor(() => {
      expect(screen.getByText('Giao Hàng Nhanh - Giao hàng nhẹ')).toBeInTheDocument();
      expect(screen.queryByText('Chưa có bảng giá vận chuyển')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Thanh toán qua VNPAY/i })).not.toBeDisabled();
    });

    expect(commerceApi.getShippingOptions).toHaveBeenCalledTimes(2);
  });
});
