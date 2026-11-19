import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { OrderDetailPage } from './OrderDetailPage';
import * as ordersApi from '../../api/orders';
import * as paymentsApi from '../../api/payments';
import * as shippingApi from '../../api/shipping';
import * as walletApi from '../../api/wallet';

vi.mock('../../components/layout/CatalogHeader', () => ({
  CatalogHeader: () => <header data-testid="catalog-header">Header</header>,
}));

vi.mock('../../components/layout/CatalogFooter', () => ({
  CatalogFooter: () => <footer data-testid="catalog-footer">Footer</footer>,
}));

describe('OrderDetailPage Fulfillment Integration Tests', () => {
  const mockOrderDetail = {
    id: 'ord-uuid-999',
    orderNumber: 'ORD-2026-999',
    status: 'SHIPPED',
    statusLabel: 'Đang giao hàng',
    statusTone: 'violet',
    currency: 'VND',
    createdAt: new Date().toISOString(),
    totalAmount: 185000000,
    subtotal: 185000000,
    shippingFee: 0,
    discountAmount: 0,
    isWithin7Days: true,
    daysRemaining: 6,
    carrier: {
      provider: 'GHN',
      fullName: 'Giao Hàng Nhanh Express',
      trackingCode: 'GHN-VN-888999',
      telemetrySensor: 'Giám sát hành trình GPS vệ tinh',
    },
    milestones: [
      { id: 'placed', title: 'Đặt hàng', timestamp: '08:00 05/11/2026', badge: 'Hoàn tất', isCompleted: true },
      { id: 'paid', title: 'Thanh toán', timestamp: '08:15 05/11/2026', badge: 'Hoàn tất', isCompleted: true },
      { id: 'processing', title: 'Chuẩn bị hàng', timestamp: '14:00 05/11/2026', badge: 'Hoàn tất', isCompleted: true },
      { id: 'shipped', title: 'Đang giao hàng', timestamp: '09:00 06/11/2026', badge: 'Đang thực hiện', isActive: true },
      { id: 'delivered', title: 'Đã giao hàng', timestamp: 'Dự kiến', badge: 'Chưa diễn ra' },
    ],
    checkpoints: [
      {
        id: 'chk-4',
        title: 'Đang trên đường giao hàng',
        description: 'Kiện hàng đang được nhân viên giao nhận vận chuyển tới địa chỉ nhận.',
        timestamp: 'Đang diễn ra',
        status: 'active',
      },
      {
        id: 'chk-1',
        title: 'Đặt hàng thành công',
        description: 'Hệ thống đã tiếp nhận đơn hàng.',
        timestamp: '08:00 05/11/2026',
        status: 'done',
      },
    ],
    items: [
      {
        id: 'oi-uuid-1',
        orderItemId: 'oi-uuid-1',
        productId: 'prod-leica-11',
        title: 'Leica M11 Rangefinder Camera',
        skuCode: 'SKU-LEICA-01',
        variantName: 'Black Paint',
        quantity: 1,
        unitPrice: 89950000,
        subtotal: 89950000,
        image: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32',
      },
    ],
    destination: {
      recipientName: 'Nguyễn Văn A',
      phone: '0901234567',
      addressLines: ['123 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh'],
    },
    financials: {
      itemSubtotal: 185000000,
      shippingFee: 0,
      taxes: 0,
      memberCredit: 0,
      totalSettled: 185000000,
      paymentMethod: 'Cổng VNPAY (ATM/QR/Visa)',
    },
    sellerReview: {
      sellerName: 'NEXUS Official Store',
      sellerScore: '4.95 / 5.0',
    },
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    window.nexusNavigate = vi.fn();
    vi.spyOn(ordersApi, 'fetchOrderDetail').mockResolvedValue(mockOrderDetail);
    vi.spyOn(shippingApi, 'getBuyerOrderTracking').mockResolvedValue(null);
  });

  it('renders order detail with shipment tracking telemetry and milestones', async () => {
    render(<OrderDetailPage orderId="ord-uuid-999" />);

    await waitFor(() => {
      expect(screen.getByText(/Đơn hàng #ORD-2026-999/i)).toBeInTheDocument();
      expect(screen.getAllByText('Giao Hàng Nhanh Express').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('GHN-VN-888999').length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByText('Đang trên đường giao hàng')).toBeInTheDocument();
    expect(screen.getByText('Leica M11 Rangefinder Camera')).toBeInTheDocument();
    expect(screen.getByText('Giao nhận & Địa chỉ nhận hàng')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xem hành trình GHN/i })).toBeInTheDocument();
  });

  it('allows clicking "Mua lại tất cả" to add products to cart and navigate to /cart', async () => {
    render(<OrderDetailPage orderId="ord-uuid-999" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Mua lại tất cả/i })).toBeInTheDocument();
    });

    const reorderBtn = screen.getByRole('button', { name: /Mua lại tất cả/i });
    fireEvent.click(reorderBtn);

    expect(window.nexusNavigate).toHaveBeenCalledWith('/cart');
  });

  it('hides review and refund buttons when order is not delivered yet and opens review modal only for DELIVERED orders', async () => {
    render(<OrderDetailPage orderId="ord-uuid-999" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Mua lại tất cả/i })).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Đánh giá sản phẩm/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Yêu cầu hoàn tiền \/ Đổi trả/i })).not.toBeInTheDocument();

    vi.spyOn(ordersApi, 'fetchOrderDetail').mockResolvedValueOnce({
      ...mockOrderDetail,
      status: 'DELIVERED',
      statusLabel: 'Đã giao thành công',
    });

    render(<OrderDetailPage orderId="ord-uuid-delivered" />);

    const reviewBtn = await screen.findByRole('button', { name: /Đánh giá sản phẩm/i });
    fireEvent.click(reviewBtn);

    expect(screen.getByText('Đánh giá chất lượng sản phẩm')).toBeInTheDocument();
    expect(screen.getByText('Chính sách 7 ngày: Đánh giá người mua đã xác thực')).toBeInTheDocument();
  });

  it('opens refund/return modal when clicking "Yêu cầu hoàn tiền / Đổi trả" on DELIVERED order', async () => {
    vi.spyOn(ordersApi, 'fetchOrderDetail').mockResolvedValueOnce({
      ...mockOrderDetail,
      status: 'DELIVERED',
      statusLabel: 'Đã giao thành công',
    });
    render(<OrderDetailPage orderId="ord-uuid-999" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Yêu cầu hoàn tiền \/ Đổi trả/i })).toBeInTheDocument();
    });

    const refundBtn = screen.getByRole('button', { name: /Yêu cầu hoàn tiền \/ Đổi trả/i });
    fireEvent.click(refundBtn);

    expect(screen.getByText('Yêu cầu hoàn tiền / Đổi trả sản phẩm')).toBeInTheDocument();
    expect(screen.getByText(/Chính sách đổi trả trong 7 ngày/i)).toBeInTheDocument();
  });

  it('renders Admin arbitration banner, audit trail history, and allows pre-shipment cancellation when unlocked', async () => {
    vi.spyOn(ordersApi, 'fetchOrderDetail').mockResolvedValueOnce({
      ...mockOrderDetail,
      status: 'CONFIRMED',
      statusLabel: 'Đã xác nhận',
      canCancel: true,
      statusLockedByAdmin: true,
      statusHistory: [
        {
          id: 'hist-1',
          fromStatusLabel: 'Đã thanh toán',
          toStatusLabel: 'Đã xác nhận',
          actorRole: 'ADMIN',
          actorRoleLabel: 'Trọng tài Admin',
          note: 'Đã xác minh thanh toán hợp lệ cho người mua',
          changedAt: '2026-11-07T09:30:00Z',
        },
      ],
    });
    const cancelSpy = vi.spyOn(ordersApi, 'cancelOrder').mockResolvedValueOnce({
      ...mockOrderDetail,
      status: 'CANCELLED',
    });

    render(<OrderDetailPage orderId="ord-uuid-999" />);

    await waitFor(() => {
      expect(
        screen.getByText(/Đơn hàng đang được bảo chứng bởi Trọng tài Admin NEXUS/i)
      ).toBeInTheDocument();
      expect(
        screen.getAllByText(/Đã xác minh thanh toán hợp lệ cho người mua/i).length
      ).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/Nhật ký hành trình bưu kiện/i)).toBeInTheDocument();
    });

    const cancelBtn = screen.getByRole('button', { name: /Hủy đơn hàng/i });
    fireEvent.click(cancelBtn);

    const confirmCancelBtn = screen.getByRole('button', { name: /Xác nhận hủy đơn/i });
    fireEvent.click(confirmCancelBtn);

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalledWith(
        'ord-uuid-999',
        'Tôi muốn thay đổi thông tin nhận hàng'
      );
    });
  });

  it('submits product review to backend API with orderItemId and reloads order detail', async () => {
    vi.spyOn(ordersApi, 'fetchOrderDetail').mockResolvedValueOnce({
      ...mockOrderDetail,
      status: 'DELIVERED',
      statusLabel: 'Đã giao thành công',
    });
    const reviewSpy = vi.spyOn(ordersApi, 'submitProductReview').mockResolvedValueOnce({
      reviewId: 'rev-1',
      orderItemId: 'oi-uuid-1',
      rating: 5,
    });

    render(<OrderDetailPage orderId="ord-uuid-999" />);

    const reviewBtn = await screen.findByRole('button', { name: /Đánh giá sản phẩm/i });
    fireEvent.click(reviewBtn);

    fireEvent.change(screen.getByLabelText(/Nhận xét chi tiết:/i), {
      target: { value: 'Rất hài lòng về chất lượng' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi đánh giá/i }));

    await waitFor(() => {
      expect(reviewSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          orderItemId: 'oi-uuid-1',
          rating: 5,
          comment: 'Rất hài lòng về chất lượng',
        })
      );
      expect(screen.getByText('Đánh giá đã được ghi nhận!')).toBeInTheDocument();
    });
  });

  it('submits refund request to backend API and reloads order detail', async () => {
    vi.spyOn(ordersApi, 'fetchOrderDetail').mockResolvedValueOnce({
      ...mockOrderDetail,
      status: 'DELIVERED',
      statusLabel: 'Đã giao thành công',
    });
    const refundSpy = vi.spyOn(ordersApi, 'requestOrderRefund').mockResolvedValueOnce({
      ticketId: 'DSP-7777',
      orderId: 'ord-uuid-999',
      status: 'OPEN',
      message: 'Đã tiếp nhận hồ sơ hoàn tiền',
    });

    render(<OrderDetailPage orderId="ord-uuid-999" />);

    const refundBtn = await screen.findByRole('button', { name: /Yêu cầu hoàn tiền \/ Đổi trả/i });
    fireEvent.click(refundBtn);

    fireEvent.change(screen.getByLabelText(/Mô tả chi tiết tình trạng hàng:/i), {
      target: { value: 'Kiện hàng bị móp góc' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận gửi yêu cầu/i }));

    await waitFor(() => {
      expect(refundSpy).toHaveBeenCalledWith(
        'ord-uuid-999',
        expect.objectContaining({
          description: 'Kiện hàng bị móp góc',
          refundMethod: 'NEXUS_ESCROW_WALLET',
        })
      );
      expect(screen.getByText('Yêu cầu hoàn tiền đã được tiếp nhận')).toBeInTheDocument();
    });
  });

  it('displays Return/Refund status card and hides duplicate refund button when order has pending refundRequest', async () => {
    vi.spyOn(ordersApi, 'fetchOrderDetail').mockResolvedValueOnce({
      ...mockOrderDetail,
      status: 'DELIVERED',
      statusLabel: 'Đã giao hàng',
      refundRequest: {
        ticketCode: 'DSP-9988AA11',
        state: 'PENDING',
        stateLabel: 'Đang chờ xét duyệt trả hàng / hoàn tiền',
        reason: 'Sản phẩm bị lỗi kỹ thuật',
        requestedAt: '2026-11-17T10:00:00Z',
      },
    });

    render(<OrderDetailPage orderId="ord-uuid-999" />);

    await waitFor(() => {
      expect(
        screen.getByText(/Yêu cầu Trả hàng \/ Hoàn tiền: Đang chờ xét duyệt trả hàng \/ hoàn tiền/i)
      ).toBeInTheDocument();
    });
    expect(screen.getByText('#DSP-9988AA11')).toBeInTheDocument();
    expect(screen.getByText(/Lý do: Sản phẩm bị lỗi kỹ thuật/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Yêu cầu hoàn tiền \/ Đổi trả/i })
    ).not.toBeInTheDocument();
  });

  it('shows 10% auction deposit-offset breakdown and supports Wallet & VNPay checkout for remaining balance', async () => {
    const wonAuctionOrder = {
      ...mockOrderDetail,
      id: 'ord-auc-1',
      orderId: 'ord-auc-1',
      orderNumber: 'ORD-AUC-2026-1',
      source: 'AUCTION',
      orderType: 'AUCTION_WIN',
      status: 'PENDING_PAYMENT',
      statusLabel: 'Chờ thanh toán',
      totalAmount: 3500000,
      subtotal: 3500000,
      auctionDepositAmount: 350000,
      financials: {
        itemSubtotal: 3500000,
        shippingFee: 0,
        taxes: 0,
        memberCredit: 0,
        auctionDepositAmount: 350000,
        totalSettled: 3500000,
        paymentMethod: 'Cổng VNPAY (ATM/QR/Visa)',
      },
    };
    vi.spyOn(ordersApi, 'fetchOrderDetail').mockResolvedValue(wonAuctionOrder);
    vi.spyOn(walletApi, 'getWalletByType').mockResolvedValue({
      id: 'w-buyer-1',
      availableBalance: 5000000,
      holdBalance: 350000,
    });
    const payWalletSpy = vi.spyOn(ordersApi, 'payOrderWithWallet').mockResolvedValueOnce({
      ...wonAuctionOrder,
      status: 'PAID',
    });
    const initPaySpy = vi.spyOn(paymentsApi, 'initiatePayment').mockResolvedValueOnce({
      paymentUrl: '',
    });

    render(<OrderDetailPage orderId="ord-auc-1" />);

    expect(
      await screen.findByText(/Chi tiết cấn trừ tiền cọc 10% đơn thắng đấu giá/i)
    ).toBeInTheDocument();
    expect(screen.getAllByText(/-350\.000 đ/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/3\.150\.000 đ/).length).toBeGreaterThanOrEqual(1);

    const vnpayBtn = screen.getByRole('button', { name: /Thanh toán qua VNPAY/i });
    fireEvent.click(vnpayBtn);
    await waitFor(() => {
      expect(initPaySpy).toHaveBeenCalledWith({
        orderId: 'ord-auc-1',
        provider: 'VNPAY',
        amount: 3150000,
      });
    });

    const walletBtn = screen.getByRole('button', { name: /Thanh toán bằng Ví Nexus/i });
    fireEvent.click(walletBtn);
    await waitFor(() => {
      expect(payWalletSpy).toHaveBeenCalledWith('ord-auc-1');
    });
  });
});
