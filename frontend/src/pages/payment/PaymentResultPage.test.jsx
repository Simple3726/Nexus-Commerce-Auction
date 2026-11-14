import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PaymentResultPage } from './PaymentResultPage';
import * as paymentsApi from '../../api/payments';
import * as navigation from '../../utils/navigation';
import * as clientApi from '../../api/client';
import * as commerceApi from '../../api/commerce';
import {
  getCartItems,
  saveCartItems,
  savePendingPurchasedItems,
} from '../../utils/cart';

vi.mock('../../api/payments', () => ({
  getLatestPaymentByOrderId: vi.fn(),
  isPaymentSuccess: vi.fn(),
}));

vi.mock('../../utils/navigation', () => ({
  navigate: vi.fn(),
}));

describe('PaymentResultPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders successful payment result based on query params (code=00)', () => {
    window.history.pushState({}, '', '/payment/result?orderId=ord-123&orderNumber=%23ORD-999&amount=2500000&success=true&code=00&providerRef=VNP12345');

    render(<PaymentResultPage />);

    expect(screen.getByText('Thanh toán thành công qua VNPAY')).toBeInTheDocument();
    expect(screen.getByText(/Giao dịch thành công/i)).toBeInTheDocument();
    expect(screen.getByText('#ORD-999')).toBeInTheDocument();
    expect(screen.getByText('VNP12345')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xem chi tiết đơn hàng/i })).toBeInTheDocument();
  });

  it('renders failed payment result with retry button when code=24 (user cancelled)', () => {
    window.history.pushState({}, '', '/payment/result?orderId=ord-456&orderNumber=%23ORD-111&amount=500000&success=false&code=24&providerRef=VNP99999');

    render(<PaymentResultPage />);

    expect(screen.getByText('Thanh toán không thành công')).toBeInTheDocument();
    expect(screen.getByText(/Giao dịch bị hủy bởi khách hàng/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Thử thanh toán lại/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Thử thanh toán lại/i }));
    expect(navigation.navigate).toHaveBeenCalledWith('/checkout');
  });

  it('fetches and respects server payment data when orderId is a valid UUID', async () => {
    const validUuid = '11111111-2222-3333-8888-999999999999';
    window.history.pushState({}, '', `/payment/result?orderId=${validUuid}&amount=1000000`);

    paymentsApi.getLatestPaymentByOrderId.mockResolvedValueOnce({
      paymentId: 'pm-real',
      orderId: validUuid,
      amount: 1000000,
      status: 'SUCCEEDED',
      provider: 'VNPAY',
      providerRef: 'VNP-SERVER-OK',
    });
    paymentsApi.isPaymentSuccess.mockReturnValue(true);

    render(<PaymentResultPage />);

    await waitFor(() => {
      expect(paymentsApi.getLatestPaymentByOrderId).toHaveBeenCalledWith(validUuid);
    });

    expect(screen.getByText('Thanh toán thành công qua VNPAY')).toBeInTheDocument();
  });

  it('renders successful payment result from raw VNPAY redirect parameters (vnp_ResponseCode=00, vnp_Amount)', () => {
    window.history.pushState(
      {},
      '',
      '/payment/result?vnp_Amount=452500000&vnp_BankCode=NCB&vnp_ResponseCode=00&vnp_TxnRef=ORD-8829_1&vnp_TransactionNo=14567890'
    );

    render(<PaymentResultPage />);

    expect(screen.getByText('Thanh toán thành công qua VNPAY')).toBeInTheDocument();
    expect(screen.getByText(/Giao dịch thành công/i)).toBeInTheDocument();
    expect(screen.getByText('#ORD-8829')).toBeInTheDocument();
    expect(screen.getByText('4.525.000 đ')).toBeInTheDocument();
    expect(screen.getByText('ORD-8829_1')).toBeInTheDocument();
  });

  it('removes only purchased item A and keeps unselected item B in cart & updates badge on VNPAY success', () => {
    localStorage.clear();
    sessionStorage.clear();
    saveCartItems([
      { id: 'prod-a', cartItemId: 'ci-a', name: 'Sản phẩm A', price: 500000, quantity: 2 },
      { id: 'prod-b', cartItemId: 'ci-b', name: 'Sản phẩm B', price: 300000, quantity: 3 },
    ]);
    savePendingPurchasedItems('ord-sel-vnpay', [
      { id: 'prod-a', productId: 'prod-a', cartItemId: 'ci-a', quantity: 2 },
    ]);

    window.history.pushState(
      {},
      '',
      '/payment/result?orderId=ord-sel-vnpay&orderNumber=%23ORD-SEL&amount=1000000&success=true&code=00'
    );

    render(<PaymentResultPage />);

    expect(screen.getByText('Thanh toán thành công qua VNPAY')).toBeInTheDocument();
    const remaining = getCartItems();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe('prod-b');
    expect(remaining[0].quantity).toBe(3);
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('preserves all cart items when VNPAY payment fails or is cancelled', () => {
    localStorage.clear();
    sessionStorage.clear();
    saveCartItems([
      { id: 'prod-a', cartItemId: 'ci-a', name: 'Sản phẩm A', price: 500000, quantity: 2 },
      { id: 'prod-b', cartItemId: 'ci-b', name: 'Sản phẩm B', price: 300000, quantity: 3 },
    ]);
    savePendingPurchasedItems('ord-fail-vnpay', [
      { id: 'prod-a', productId: 'prod-a', cartItemId: 'ci-a', quantity: 2 },
    ]);

    window.history.pushState(
      {},
      '',
      '/payment/result?orderId=ord-fail-vnpay&orderNumber=%23ORD-FAIL&amount=1000000&success=false&code=24'
    );

    render(<PaymentResultPage />);

    expect(screen.getByText('Thanh toán không thành công')).toBeInTheDocument();
    expect(getCartItems()).toHaveLength(2);
  });

  it('does NOT clear cart when pending localStorage data is missing on VNPAY success', () => {
    localStorage.clear();
    sessionStorage.clear();
    saveCartItems([
      { id: 'prod-b', cartItemId: 'ci-b', name: 'Sản phẩm B', price: 300000, quantity: 3 },
    ]);

    window.history.pushState(
      {},
      '',
      '/payment/result?orderId=ord-missing-pending&orderNumber=%23ORD-MISS&amount=500000&success=true&code=00'
    );

    render(<PaymentResultPage />);

    const remaining = getCartItems();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe('prod-b');
  });

  it('is idempotent on reload and does not delete a newly re-added item of the same SKU when revisiting old callback', () => {
    localStorage.clear();
    sessionStorage.clear();
    saveCartItems([
      { id: 'prod-a', cartItemId: 'ci-a', sku: 'SKU-A', name: 'Sản phẩm A', price: 500000, quantity: 2 },
      { id: 'prod-b', cartItemId: 'ci-b', sku: 'SKU-B', name: 'Sản phẩm B', price: 300000, quantity: 3 },
    ]);
    savePendingPurchasedItems('ord-idemp-cb', [
      { id: 'prod-a', productId: 'prod-a', cartItemId: 'ci-a', sku: 'SKU-A', quantity: 2 },
    ]);

    window.history.pushState(
      {},
      '',
      '/payment/result?orderId=ord-idemp-cb&orderNumber=%23ORD-CB&amount=1000000&success=true&code=00'
    );

    const { unmount } = render(<PaymentResultPage />);
    expect(getCartItems().map((i) => i.id)).toEqual(['prod-b']);
    unmount();

    // Buyer adds the same SKU back into cart later and reloads/revisits the old payment callback URL
    saveCartItems([
      { id: 'prod-a', cartItemId: 'ci-a-new', sku: 'SKU-A', name: 'Sản phẩm A mới', price: 500000, quantity: 1 },
      { id: 'prod-b', cartItemId: 'ci-b', sku: 'SKU-B', name: 'Sản phẩm B', price: 300000, quantity: 3 },
    ]);

    render(<PaymentResultPage />);
    expect(getCartItems().map((i) => i.id)).toEqual(['prod-a', 'prod-b']);
  });

  it('does NOT clean up cart on spoofed ?code=00 when backend payment status for UUID order is FAILED', async () => {
    localStorage.clear();
    sessionStorage.clear();
    const orderUuid = '11111111-2222-3333-8888-999999999999';
    saveCartItems([
      { id: 'prod-a', cartItemId: 'ci-a', name: 'Sản phẩm A', price: 500000, quantity: 2 },
    ]);
    savePendingPurchasedItems(orderUuid, [
      { id: 'prod-a', productId: 'prod-a', cartItemId: 'ci-a', quantity: 2 },
    ]);
    paymentsApi.getLatestPaymentByOrderId.mockResolvedValueOnce({
      orderId: orderUuid,
      status: 'FAILED',
      provider: 'VNPAY',
    });
    paymentsApi.isPaymentSuccess.mockReturnValue(false);

    window.history.pushState(
      {},
      '',
      `/payment/result?orderId=${orderUuid}&success=true&code=00`
    );

    render(<PaymentResultPage />);

    await waitFor(() => {
      expect(paymentsApi.getLatestPaymentByOrderId).toHaveBeenCalledWith(orderUuid);
    });
    expect(screen.getByText('Thanh toán không thành công')).toBeInTheDocument();
    expect(getCartItems()).toHaveLength(1);
  });

  it('prioritizes backend cart state when authenticated so SKU re-added after placeOrder before first VNPAY callback is preserved', async () => {
    localStorage.clear();
    sessionStorage.clear();
    const orderUuid = '22222222-3333-4444-9999-aaaaaaaaaaaa';
    saveCartItems([
      { id: 'prod-a', productId: 'prod-a', cartItemId: 'ci-new-2', serverCartItemId: 'ci-new-2', skuId: 'sku-a', sku: 'SKU-A', name: 'Sản phẩm A', price: 500000, quantity: 1 },
    ]);
    savePendingPurchasedItems(orderUuid, [
      { id: 'prod-a', productId: 'prod-a', cartItemId: 'ci-old-1', serverCartItemId: 'ci-old-1', skuId: 'sku-a', sku: 'SKU-A', quantity: 2 },
    ]);

    const tokenSpy = vi.spyOn(clientApi, 'getAccessToken').mockReturnValue('mock-jwt-token');
    const getCartSpy = vi.spyOn(commerceApi, 'getCart').mockResolvedValueOnce({
      items: [
        { cartItemId: 'ci-new-2', productId: 'prod-a', skuId: 'sku-a', sku: 'SKU-A', quantity: 1, price: 500000, currency: 'VND' },
      ],
    });
    paymentsApi.getLatestPaymentByOrderId.mockResolvedValueOnce({
      orderId: orderUuid,
      status: 'SUCCEEDED',
      provider: 'VNPAY',
    });
    paymentsApi.isPaymentSuccess.mockReturnValue(true);

    window.history.pushState(
      {},
      '',
      `/payment/result?orderId=${orderUuid}&success=true&code=00`
    );

    render(<PaymentResultPage />);

    await waitFor(() => {
      expect(getCartSpy).toHaveBeenCalled();
    });

    const syncedItems = getCartItems();
    expect(syncedItems).toHaveLength(1);
    expect(syncedItems[0].serverCartItemId).toBe('ci-new-2');
    expect(syncedItems[0].quantity).toBe(1);

    tokenSpy.mockRestore();
    getCartSpy.mockRestore();
  });
});
