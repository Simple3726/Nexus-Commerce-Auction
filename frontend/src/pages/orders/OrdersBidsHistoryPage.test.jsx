import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { OrdersBidsHistoryPage } from './OrdersBidsHistoryPage';
import * as ordersApi from '../../api/orders';
import * as auctionApi from '../../api/auction';

vi.mock('../../components/layout/CatalogHeader', () => ({
  CatalogHeader: () => <header data-testid="catalog-header">Header</header>,
}));

vi.mock('../../components/layout/CatalogFooter', () => ({
  CatalogFooter: () => <footer data-testid="catalog-footer">Footer</footer>,
}));

describe('OrdersBidsHistoryPage Integration Tests', () => {
  const mockOrders = [
    {
      id: 'order-uuid-1',
      orderNumber: 'ORD-2026-0001',
      status: 'CONFIRMED',
      statusLabel: 'Đã xác nhận',
      statusTone: 'sky',
      totalAmount: 185000000,
      createdAt: '2026-11-05T08:00:00Z',
      shippingAddress: '123 Nguyen Hue, Quan 1, TP Ho Chi Minh',
      itemCount: 2,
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
        {
          id: 'item-2',
          productId: 'prod-summilux-50',
          title: 'Leica Summilux-M 50mm f/1.4 ASPH',
          skuCode: 'SKU-LENS-50',
          variantName: 'Silver Chrome',
          quantity: 1,
          unitPrice: 95050000,
          subtotal: 95050000,
          image: 'https://images.unsplash.com/photo-1617005082133-548c4dd27f35',
        },
      ],
    },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
    window.nexusNavigate = vi.fn();
    vi.spyOn(ordersApi, 'fetchOrders').mockResolvedValue(mockOrders);
  });

  it('renders order card containing multiple products in 1 card', async () => {
    render(<OrdersBidsHistoryPage />);

    await waitFor(() => {
      expect(screen.getByText('#ORD-2026-0001')).toBeInTheDocument();
      expect(screen.getAllByText('Đã xác nhận').length).toBeGreaterThanOrEqual(1);
    });

    // Both products exist inside the same card
    expect(screen.getByText('Leica M11 Rangefinder Camera')).toBeInTheDocument();
    expect(screen.getByText('Leica Summilux-M 50mm f/1.4 ASPH')).toBeInTheDocument();
    expect(screen.getByText('Phân loại: Black Paint')).toBeInTheDocument();
    expect(screen.getByText('Phân loại: Silver Chrome')).toBeInTheDocument();
    expect(screen.getByText(/185\.000\.000/)).toBeInTheDocument();
  });

  it('navigates to product detail page when clicking a product inside the order card', async () => {
    render(<OrdersBidsHistoryPage />);

    await waitFor(() => {
      expect(screen.getByText('Leica M11 Rangefinder Camera')).toBeInTheDocument();
    });

    const leicaProduct = screen.getByText('Leica M11 Rangefinder Camera');
    fireEvent.click(leicaProduct);

    expect(window.nexusNavigate).toHaveBeenCalledWith(
      expect.stringMatching(/\/products\/(prod-leica-11|leica-m11-rangefinder-camera)/)
    );

    const lensProduct = screen.getByText('Leica Summilux-M 50mm f/1.4 ASPH');
    fireEvent.click(lensProduct);

    expect(window.nexusNavigate).toHaveBeenCalledWith(
      expect.stringMatching(/\/products\/(prod-summilux-50|leica-summilux-m-50mm-f-1-4-asph)/)
    );
  });

  it('navigates to order detail page when clicking "Xem chi tiết"', async () => {
    render(<OrdersBidsHistoryPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Xem chi tiết/i })).toBeInTheDocument();
    });

    const detailBtn = screen.getByRole('button', { name: /Xem chi tiết/i });
    fireEvent.click(detailBtn);

    expect(window.nexusNavigate).toHaveBeenCalledWith('/orders/order-uuid-1');
  });

  it('filters orders by search term', async () => {
    render(<OrdersBidsHistoryPage />);

    await waitFor(() => {
      expect(screen.getByText('Leica M11 Rangefinder Camera')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/Tìm theo Mã đơn hàng/i);
    fireEvent.change(searchInput, { target: { value: 'NONEXISTENT_ITEM' } });

    expect(screen.queryByText('Leica M11 Rangefinder Camera')).not.toBeInTheDocument();
    expect(screen.getByText('Chưa có đơn hàng nào')).toBeInTheDocument();
  });

  it('allows buyer to click "Mua lại" to add all products in the order to cart', async () => {
    render(<OrdersBidsHistoryPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Mua lại/i })).toBeInTheDocument();
    });

    const reorderBtn = screen.getByRole('button', { name: /Mua lại/i });
    fireEvent.click(reorderBtn);

    expect(window.nexusNavigate).toHaveBeenCalledWith('/cart');
  });

  it('hides review button for non-delivered orders and allows opening review modal for DELIVERED orders', async () => {
    const nonDeliveredOrder = {
      ...mockOrders[0],
      status: 'PROCESSING',
      createdAt: new Date().toISOString(),
      isWithin7Days: true,
      daysRemaining: 7,
    };
    const deliveredOrder = {
      ...mockOrders[0],
      id: 'order-uuid-delivered',
      orderNumber: 'ORD-2026-0099',
      status: 'DELIVERED',
      statusLabel: 'Đã giao thành công',
      createdAt: new Date().toISOString(),
      isWithin7Days: true,
      daysRemaining: 7,
    };
    vi.spyOn(ordersApi, 'fetchOrders').mockResolvedValue([nonDeliveredOrder]);

    const { unmount } = render(<OrdersBidsHistoryPage />);

    await waitFor(() => {
      expect(screen.getByText(/Đổi trả 7 ngày/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Xem chi tiết/i })).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /^Đánh giá$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Đổi trả \/ Hoàn tiền/i })).not.toBeInTheDocument();
    unmount();

    vi.spyOn(ordersApi, 'fetchOrders').mockResolvedValue([deliveredOrder]);
    render(<OrdersBidsHistoryPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Đánh giá/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Đổi trả \/ Hoàn tiền/i })).toBeInTheDocument();
    });

    // Click "Đánh giá" opens review modal
    const reviewBtn = screen.getByRole('button', { name: /Đánh giá/i });
    fireEvent.click(reviewBtn);

    expect(screen.getByText('Đánh giá chất lượng sản phẩm')).toBeInTheDocument();

    // Close review modal
    const closeBtn = screen.getAllByRole('button').find((b) => b.querySelector('span.material-symbols-outlined')?.textContent === 'close');
    if (closeBtn) fireEvent.click(closeBtn);

    // Click "Đổi trả / Hoàn tiền" opens refund modal
    const refundBtn = screen.getByRole('button', { name: /Đổi trả \/ Hoàn tiền/i });
    fireEvent.click(refundBtn);

    expect(screen.getByText('Yêu cầu hoàn tiền / Đổi trả sản phẩm')).toBeInTheDocument();
  });

  it('searches by GHN trackingNumber, filters by channel, and allows pre-shipment cancellation on CONFIRMED order', async () => {
    vi.spyOn(ordersApi, 'fetchOrders').mockResolvedValue([
      {
        ...mockOrders[0],
        trackingNumber: 'GHN-TRACK-7788',
        orderType: 'AUCTION_WIN',
        orderTypeLabel: 'Đấu giá thắng',
        canCancel: true,
      },
    ]);
    const cancelSpy = vi.spyOn(ordersApi, 'cancelOrder').mockResolvedValue({});

    render(<OrdersBidsHistoryPage />);

    await waitFor(() => {
      expect(screen.getByText('GHN-TRACK-7788')).toBeInTheDocument();
      expect(screen.getAllByText('Đấu giá thắng').length).toBeGreaterThanOrEqual(1);
    });

    const searchInput = screen.getByPlaceholderText(/Tìm theo Mã đơn hàng/i);
    fireEvent.change(searchInput, { target: { value: 'GHN-TRACK-7788' } });
    expect(screen.getByText('#ORD-2026-0001')).toBeInTheDocument();

    // Filter by Direct channel -> hides Auction Win order
    fireEvent.click(screen.getByRole('button', { name: 'Mua trực tiếp' }));
    expect(screen.queryByText('#ORD-2026-0001')).not.toBeInTheDocument();

    // Switch back to Auction Win channel -> order appears and can be cancelled
    fireEvent.click(screen.getByRole('button', { name: 'Đấu giá thắng' }));
    expect(screen.getByText('#ORD-2026-0001')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hủy đơn' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hủy' }));

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalledWith(
        'order-uuid-1',
        'Tôi muốn thay đổi thông tin nhận hàng'
      );
    });
  });

  it('switches to personal bid history tab, calls getMyBids, and navigates to auction room', async () => {
    const getMyBidsSpy = vi.spyOn(auctionApi, 'getMyBids').mockResolvedValue({
      items: [
        {
          id: 'my-bid-1',
          auctionId: 'auc-99',
          amount: 45000000,
          currentPrice: 45000000,
          status: 'WINNING',
          isWinning: true,
          placedAt: '2026-11-11T09:00:00Z',
          productName: 'Rolex Submariner Vintage',
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
    });

    render(<OrdersBidsHistoryPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Lịch sử đặt giá' }));

    await waitFor(() => {
      expect(getMyBidsSpy).toHaveBeenCalledWith({ status: undefined, page: 0, size: 10 });
      expect(screen.getByText('Rolex Submariner Vintage')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Vào phòng đấu giá/i }));
    expect(window.nexusNavigate).toHaveBeenCalledWith('/auctions/auc-99');
  });

  it('keeps ProductReviewModal open and preserves typed comment during background order sync', async () => {
    const deliveredOrder = {
      ...mockOrders[0],
      id: 'order-uuid-review-keep-open',
      orderNumber: 'ORD-2026-KEEP',
      status: 'DELIVERED',
      statusLabel: 'Đã giao thành công',
      createdAt: new Date().toISOString(),
      isWithin7Days: true,
      daysRemaining: 7,
    };
    const fetchSpy = vi.spyOn(ordersApi, 'fetchOrders').mockResolvedValue([deliveredOrder]);

    render(<OrdersBidsHistoryPage />);

    await waitFor(() => {
      expect(screen.getByText('#ORD-2026-KEEP')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Đánh giá/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Đánh giá/i }));
    expect(screen.getByText('Đánh giá chất lượng sản phẩm')).toBeInTheDocument();

    const commentBox = screen.getByLabelText(/Nhận xét chi tiết/i);
    fireEvent.change(commentBox, { target: { value: 'Bàn phím rất đẹp, đang gõ dở...' } });

    const callsBeforeSync = fetchSpy.mock.calls.length;
    document.dispatchEvent(new Event('visibilitychange'));

    await waitFor(() => {
      expect(fetchSpy.mock.calls.length).toBeGreaterThan(callsBeforeSync);
    });

    expect(screen.getByText('Đánh giá chất lượng sản phẩm')).toBeInTheDocument();
    expect(screen.getByLabelText(/Nhận xét chi tiết/i)).toHaveValue('Bàn phím rất đẹp, đang gõ dở...');
  });
});

