import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PaymentResultPage } from './PaymentResultPage';
import * as paymentsApi from '../../api/payments';
import * as navigation from '../../utils/navigation';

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
});
