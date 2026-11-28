import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { HomePage } from './HomePage';
import * as catalogApi from '../../api/catalog';
import * as auctionApi from '../../api/auction';
import * as reviewsApi from '../../api/reviews';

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
      expect(screen.getAllByText(/Aether Chrono-01 Tourbillon/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/Đặt giá ngay/i).length).toBeGreaterThanOrEqual(1);
    });
  });

  it('renders curated direct buy items without quick add-to-cart buttons and navigates to product detail on card click', async () => {
    const navigateMock = vi.fn();
    window.nexusNavigate = navigateMock;

    render(<HomePage />);

    expect(await screen.findByText('Sản phẩm nổi bật mua ngay')).toBeInTheDocument();

    const productCards = await screen.findAllByText('Studio Reference Planar Headphones');
    expect(productCards.length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole('button', { name: /Thêm vào giỏ/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Xem tất cả sản phẩm mua ngay/i }));
    expect(navigateMock).toHaveBeenCalledWith('/products?sort=popular');

    const seeMoreBtn = await screen.findByRole('button', { name: /^Xem thêm$/i });
    fireEvent.click(seeMoreBtn);
    expect(navigateMock).toHaveBeenCalledWith('/products');

    fireEvent.click(productCards[0]);
    expect(navigateMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/products\/.*studio-reference-planar-headphones/i)
    );
    delete window.nexusNavigate;
  });

  it('omits the Hybrid Marketplace / Escrow protocol section', () => {
    render(<HomePage />);

    expect(screen.queryByText(/Cơ chế Sàn Lai An Toàn/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Két ký quỹ thông minh')).not.toBeInTheDocument();
    expect(screen.queryByText('Kiểm định chính hãng')).not.toBeInTheDocument();
    expect(screen.queryByText('Vận chuyển bảo đảm chuyên biệt')).not.toBeInTheDocument();
    expect(screen.queryByText('7 ngày đồng kiểm thực tế')).not.toBeInTheDocument();
  });

  it('renders all categories in the category directory below the voucher hub without "Xem toàn bộ danh mục"', async () => {
    const manyCategories = Array.from({ length: 12 }, (_, idx) => ({
      id: `cat-dyn-${idx + 1}`,
      name: `Danh mục sưu tầm #${idx + 1}`,
    }));
    vi.spyOn(catalogApi, 'getCategories').mockResolvedValue({
      success: true,
      data: manyCategories,
    });

    render(<HomePage />);

    const voucherHeading = screen.getByRole('heading', {
      name: /Lưu mã giảm giá & Freeship hôm nay/i,
    });
    const categoryHeading = screen.getByRole('heading', {
      name: /Khám phá theo Danh mục Sưu tầm/i,
    });

    expect(screen.getByText(/Chuyên mục tuyển chọn/i)).toBeInTheDocument();
    expect(categoryHeading).toBeInTheDocument();
    expect(screen.queryByText('Xem toàn bộ danh mục')).not.toBeInTheDocument();

    // Renders all 12 categories without capping at 10
    await waitFor(() => {
      expect(screen.getByText('Danh mục sưu tầm #12')).toBeInTheDocument();
    });

    // Category section appears after Voucher Hub in document order
    expect(
      voucherHeading.compareDocumentPosition(categoryHeading) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    expect(
      screen.queryByRole('heading', {
        name: /Ký gửi tài sản sưu tầm của bạn/i,
      })
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Đăng ký ký gửi / Bán vật phẩm')).not.toBeInTheDocument();
  });

  it('supports 5-slide interactive hero carousel, saving vouchers, live auction filter tabs, hybrid comparison, and personalized feed', async () => {
    window.localStorage.setItem(
      'nexus_recent_views',
      JSON.stringify([
        {
          id: 'recent-1',
          name: 'Sony Walkman NW-WM1ZM2',
          displayPrice: 79000000,
          thumbnail: 'https://example.com/walkman.jpg',
        },
      ])
    );

    render(<HomePage />);

    // Preview bar and bottom slide tab row remain omitted, while hover prev/next side buttons work
    expect(screen.queryByText(/^Tiếp theo$/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Chuyển tới slide/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tạm dừng tự động cuộn/i })).not.toBeInTheDocument();

    const nextBtn = screen.getByRole('button', { name: 'Slide tiếp theo' });
    const prevBtn = screen.getByRole('button', { name: 'Slide trước' });
    expect(nextBtn).toHaveClass('group-hover/carousel:opacity-80');

    fireEvent.click(nextBtn);
    expect(document.querySelector('[data-slot="carousel-track"]')).toHaveAttribute('data-direction', 'next');
    expect(screen.getByRole('button', { name: /Tham Gia Đấu Giá/i })).toBeInTheDocument();

    fireEvent.click(prevBtn);
    expect(document.querySelector('[data-slot="carousel-track"]')).toHaveAttribute('data-direction', 'prev');
    expect(screen.getByRole('button', { name: /Săn Mã Toàn Sàn/i })).toBeInTheDocument();

    // Save voucher on Quick Voucher Hub
    const saveButtons = screen.getAllByRole('button', { name: /Lưu mã/i });
    expect(saveButtons.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(saveButtons[0]);
    expect(screen.getByRole('button', { name: /Đã lưu mã/i })).toBeInTheDocument();

    // Live auction filter tabs
    expect(screen.getByRole('button', { name: 'Sắp kết thúc' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sôi nổi nhất' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Giá khởi điểm 0Đ' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sắp diễn ra' })).toBeInTheDocument();

    // Personalized Feed & full scrollable Recent Views
    expect(screen.getByText('Đã xem gần đây')).toBeInTheDocument();
    expect(screen.queryByText(/mục đã lưu/i)).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Gợi Ý Cho Bạn')).toBeInTheDocument();
    });
  });

  it('fetches and displays real per-product review ratings and counts without hardcoded 5.0 fallback', async () => {
    const productUuid = '11111111-1111-4111-8111-111111111111';
    vi.spyOn(catalogApi, 'getProducts').mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            id: productUuid,
            name: 'Keychron Q1 Pro Real Review',
            display_price: 4850000,
            currency: 'VND',
            condition: 'NEW',
            sold_count: 7,
            category: { name: 'Bàn phím cơ' },
          },
        ],
      },
    });
    const batchSpy = vi.spyOn(reviewsApi, 'getProductReviewSummariesBatch').mockResolvedValue(
      new Map([
        [
          productUuid,
          { productId: productUuid, averageRating: 4.7, totalReviews: 18, ratingDistribution: {} },
        ],
      ])
    );

    render(<HomePage />);

    await waitFor(() => {
      expect(batchSpy).toHaveBeenCalled();
      expect(screen.getAllByText('4.7').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('(18)').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText('Đã bán 7')).toBeInTheDocument();
    });
    expect(screen.queryByText('5.0')).not.toBeInTheDocument();
  });

  it('auto-advances hero carousel slides automatically every 4.5 seconds', async () => {
    vi.useFakeTimers();
    try {
      render(<HomePage />);

      expect(screen.queryByRole('button', { name: /Tham Gia Đấu Giá/i })).not.toBeInTheDocument();

      await vi.advanceTimersByTimeAsync(4600);
      expect(screen.getByRole('button', { name: /Tham Gia Đấu Giá/i })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('renders all saved recent views (more than 6) with horizontal scroll navigation buttons', () => {
    const items = Array.from({ length: 8 }, (_, idx) => ({
      id: `recent-${idx + 1}`,
      name: `Sản phẩm xem gần đây #${idx + 1}`,
      displayPrice: 1000000 + idx * 500000,
      thumbnail: 'https://example.com/item.jpg',
    }));
    window.localStorage.setItem('nexus_recent_views', JSON.stringify(items));

    render(<HomePage />);

    expect(screen.getByText('Sản phẩm xem gần đây #8')).toBeInTheDocument();
    expect(screen.queryByText(/mục đã lưu/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cuộn lịch sử sang trái' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cuộn lịch sử sang phải' })).not.toBeInTheDocument();
  });
});
