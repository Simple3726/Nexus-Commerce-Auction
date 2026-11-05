import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { OrdersBidsHistoryPage } from './OrdersBidsHistoryPage';
import * as ordersApi from '../../api/orders';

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
      expect(screen.getByText('Đã xác nhận')).toBeInTheDocument();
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

    expect(window.nexusNavigate).toHaveBeenCalledWith('/products/prod-leica-11');

    const lensProduct = screen.getByText('Leica Summilux-M 50mm f/1.4 ASPH');
    fireEvent.click(lensProduct);

    expect(window.nexusNavigate).toHaveBeenCalledWith('/products/prod-summilux-50');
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
});

