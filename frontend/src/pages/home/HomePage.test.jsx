import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { HomePage } from './HomePage';
import { getCartItems } from '../../utils/cart';
import * as catalogApi from '../../api/catalog';
import * as auctionApi from '../../api/auction';

describe('HomePage Landing Page Integration Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();

    vi.spyOn(auctionApi, 'getAuctionDiscoveryList').mockResolvedValue([
      {
        id: 'auc-1',
        product_name: 'Leica M3 Rangefinder',
        current_price: 45000000,
        currency: 'VND',
        ends_in_seconds: 3600,
        category_name: 'Máy ảnh cổ điển',
        bid_count: 5,
        status: 'ACTIVE',
      },
      {
        id: 'auc-2',
        product_name: 'Aether Chrono-01 Tourbillon',
        current_price: 120000000,
        currency: 'VND',
        ends_in_seconds: 7200,
        category_name: 'Đồng hồ cao cấp',
        bid_count: 12,
        status: 'ACTIVE',
      },
    ]);

    vi.spyOn(catalogApi, 'getCategories').mockResolvedValue({
      success: false,
      data: [],
    });

    vi.spyOn(catalogApi, 'getProducts').mockImplementation(async () => ({
      success: true,
      data: {
        items: [
          {
            id: 'p1',
            name: 'Studio Reference Planar Headphones',
            display_price: 8500000,
            currency: 'VND',
            condition: 'NEW',
            category: { name: 'Audiophile' },
          },
        ],
      },
    }));
  });

  it('renders the luxury editorial hero banner with trust telemetry', () => {
    render(<HomePage />);

    expect(screen.getByText(/Ký quỹ NEXUS Đã Xác Thực/i)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: /Nơi Kiệt Tác Sưu Tầm Gặp Gỡ/i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText('Khám phá Đấu giá Trực tuyến')).toBeInTheDocument();
    expect(screen.getByText('Danh mục Mua ngay')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
  });

  it('renders featured live auctions with active countdown timers', async () => {
    render(<HomePage />);

    expect(await screen.findByText('Phiên đấu giá nổi bật')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getAllByText(/Leica M3 Rangefinder/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/Aether Chrono-01 Tourbillon/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Đặt giá ngay/i).length).toBeGreaterThanOrEqual(1);
    });
  });

  it('renders curated direct buy items and supports quick add to cart', async () => {
    render(<HomePage />);

    expect(await screen.findByText('Sản phẩm nổi bật mua ngay')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Studio Reference Planar Headphones')).toBeInTheDocument();
    });

    const addButtons = screen.getAllByRole('button', { name: /Thêm vào giỏ/i });
    expect(addButtons.length).toBeGreaterThanOrEqual(1);

    // Click quick add to cart on first product
    fireEvent.click(addButtons[0]);

    const cart = getCartItems();
    expect(cart.length).toBe(1);
    expect(cart[0].name).toBe('Studio Reference Planar Headphones');
  });

  it('renders the 4 pillars of the Nexus Escrow protocol', async () => {
    render(<HomePage />);

    expect(await screen.findByText('Két ký quỹ thông minh')).toBeInTheDocument();
    expect(screen.getByText('Kiểm định chính hãng')).toBeInTheDocument();
    expect(screen.getByText('Vận chuyển bảo đảm chuyên biệt')).toBeInTheDocument();
    expect(screen.getByText('7 ngày đồng kiểm thực tế')).toBeInTheDocument();
  });

  it('renders curated collector departments and consignment callout', async () => {
    render(<HomePage />);

    expect(await screen.findByText('Khám phá theo Danh mục Sưu tầm')).toBeInTheDocument();
    expect((await screen.findAllByText('Đồng hồ chế tác cao cấp')).length).toBeGreaterThanOrEqual(1);
    expect((await screen.findAllByText('Bất động sản hạng sang')).length).toBeGreaterThanOrEqual(1);

    expect(
      await screen.findByRole('heading', {
        name: /Ký gửi tài sản sưu tầm của bạn/i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText('Đăng ký ký gửi / Bán vật phẩm')).toBeInTheDocument();
  });
});
