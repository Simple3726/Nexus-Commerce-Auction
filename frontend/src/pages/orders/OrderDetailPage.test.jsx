import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { OrderDetailPage } from './OrderDetailPage';
import * as ordersApi from '../../api/orders';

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
        id: 'item-1',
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
  });

  it('renders order detail with shipment tracking telemetry and milestones', async () => {
    render(<OrderDetailPage orderId="ord-uuid-999" />);

    await waitFor(() => {
      expect(screen.getByText(/Đơn hàng #ORD-2026-999/i)).toBeInTheDocument();
      expect(screen.getAllByText('Giao Hàng Nhanh Express').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText('GHN-VN-888999')).toBeInTheDocument();
    });

    expect(screen.getByText('Đang trên đường giao hàng')).toBeInTheDocument();
    expect(screen.getByText('Leica M11 Rangefinder Camera')).toBeInTheDocument();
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

  it('renders 7-day guarantee actions and opens product review modal', async () => {
    render(<OrderDetailPage orderId="ord-uuid-999" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Đánh giá sản phẩm/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Yêu cầu hoàn tiền \/ Đổi trả/i })).toBeInTheDocument();
    });

    // Open review modal
    const reviewBtn = screen.getByRole('button', { name: /Đánh giá sản phẩm/i });
    fireEvent.click(reviewBtn);

    expect(screen.getByText('Đánh giá chất lượng sản phẩm')).toBeInTheDocument();
    expect(screen.getByText('Chính sách 7 ngày: Đánh giá người mua đã xác thực')).toBeInTheDocument();
  });

  it('opens refund/return modal when clicking "Yêu cầu hoàn tiền / Đổi trả"', async () => {
    render(<OrderDetailPage orderId="ord-uuid-999" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Yêu cầu hoàn tiền \/ Đổi trả/i })).toBeInTheDocument();
    });

    const refundBtn = screen.getByRole('button', { name: /Yêu cầu hoàn tiền \/ Đổi trả/i });
    fireEvent.click(refundBtn);

    expect(screen.getByText('Yêu cầu hoàn tiền / Đổi trả sản phẩm')).toBeInTheDocument();
    expect(screen.getByText(/Chính sách đổi trả trong 7 ngày/i)).toBeInTheDocument();
  });
});
