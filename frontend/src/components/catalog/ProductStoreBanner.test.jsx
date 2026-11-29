import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProductStoreBanner } from './ProductStoreBanner';
import { resolveSellerInfo, cacheSellerProfile, inMemorySellerProfiles } from '../../utils/seller';
import * as catalogApi from '../../api/catalog';

describe('ProductStoreBanner Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    delete window.__TEST_ENABLE_STORE_BANNER_EFFECT__;
  });

  afterEach(() => {
    delete window.__TEST_ENABLE_STORE_BANNER_EFFECT__;
  });

  it('resolves explicit seller name from product', () => {
    const product = {
      id: 'prod-001',
      name: 'Nến Thơm Organic Tinh Dầu Bưởi',
      seller: {
        name: "Kiehl's",
        avatar: 'https://example.com/kiehls.png',
      },
    };

    const resolved = resolveSellerInfo(product);
    expect(resolved.name).toBe("Kiehl's");
    expect(resolved.avatar).toBe('https://example.com/kiehls.png');
  });

  it('resolves seller name from seller_info', () => {
    const product = {
      id: 'prod-002',
      name: 'Tinh Dầu Thiên Nhiên',
      seller_info: {
        store_name: 'Aroma Natural Official',
      },
    };

    const resolved = resolveSellerInfo(product);
    expect(resolved.name).toBe('Aroma Natural Official');
  });

  it('resolves seller name from matched mock user by seller_id', () => {
    window.localStorage.setItem(
      'nexus_admin_users',
      JSON.stringify([{ id: '7a8de2ff-f282-41c0-8396-f44c70b8c68f', name: 'Seller Auto' }])
    );
    const product = {
      id: 'prod-003',
      name: 'Vintage Watch',
      seller_id: '7a8de2ff-f282-41c0-8396-f44c70b8c68f',
    };

    const resolved = resolveSellerInfo(product);
    expect(resolved.name).toBe('Seller Auto');
  });

  it('renders store banner with seller name, light blue action buttons, and 2x2 metrics grid without LazMall, verified Gian hàng chính hãng, Người theo dõi and thời gian hoạt động', () => {
    const product = {
      id: 'prod-candle',
      name: 'Nến Thơm Organic Tinh Dầu Bưởi',
      seller_name: "Kiehl's",
    };

    render(<ProductStoreBanner product={product} />);

    // Seller Name
    expect(screen.getByText("Kiehl's")).toBeInTheDocument();

    // Ensure LazMall and Gian hàng chính hãng are removed
    expect(screen.queryByText('LazMall')).not.toBeInTheDocument();
    expect(screen.queryByText(/Gian hàng chính hãng/i)).not.toBeInTheDocument();

    // Ensure "Người theo dõi" and "thời gian hoạt động" (onlineStatus / Tham Gia) are removed
    expect(screen.queryByText(/Người Theo Dõi/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Online 6 Giờ Trước/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Tham Gia/i)).not.toBeInTheDocument();

    // Action Buttons in Light Blue
    const chatBtn = screen.getByRole('button', { name: /Chat ngay với Kiehl/i });
    const storeBtn = screen.getByRole('button', { name: /Xem shop Kiehl/i });
    expect(chatBtn).toBeInTheDocument();
    expect(storeBtn).toBeInTheDocument();

    // Check light blue styling (WCAG AA contrast #0369a1)
    expect(chatBtn.className).toContain('border-[#38bdf8]');
    expect(chatBtn.className).toContain('text-[#0369a1]');
    expect(storeBtn.className).toContain('border-[#38bdf8]');
    expect(storeBtn.className).toContain('text-[#0369a1]');

    // Highly legible 2x2 metrics grid
    expect(screen.getByText('Đánh giá')).toBeInTheDocument();
    expect(screen.getByText('Sản phẩm')).toBeInTheDocument();
    expect(screen.getByText('Tỉ lệ phản hồi')).toBeInTheDocument();
    expect(screen.getByText('Thời gian phản hồi')).toBeInTheDocument();
  });

  it('triggers chat toast feedback when clicking Chat button', () => {
    const product = {
      id: 'prod-001',
      seller_name: "Kiehl's",
    };

    render(<ProductStoreBanner product={product} />);

    const chatBtn = screen.getByRole('button', { name: /Chat ngay với Kiehl's/i });
    fireEvent.click(chatBtn);

    expect(screen.getByText(/Đang kết nối trò chuyện với Kiehl's/i)).toBeInTheDocument();
  });

  it('triggers navigation when clicking Đến Gian Hàng button', () => {
    const pushStateSpy = vi.spyOn(window.history, 'pushState');
    const product = {
      id: 'prod-001',
      seller_id: 'usr-1234',
      seller_name: 'Organic Studio',
    };

    render(<ProductStoreBanner product={product} />);

    const storeBtn = screen.getByRole('button', { name: /Xem shop Organic Studio/i });
    fireEvent.click(storeBtn);

    expect(pushStateSpy).toHaveBeenCalledWith(
      {},
      '',
      expect.stringContaining('/stores/usr-1234')
    );
  });

  it('retrieves cached seller profile with 0ms delay from memory cache', () => {
    cacheSellerProfile('seller-mvk', {
      store_name: 'Mai Văn Khánh Official Store',
      avatar_url: 'https://example.com/mvk.jpg',
    });

    const product = {
      id: 'prod-s24',
      seller_id: 'seller-mvk',
    };

    const resolved = resolveSellerInfo(product);
    expect(resolved.hasExplicitName).toBe(true);
    expect(resolved.name).toBe('Mai Văn Khánh Official Store');
    expect(resolved.avatar).toBe('https://example.com/mvk.jpg');
    expect(resolved.initials).toBe('MV');
  });

  it('retrieves cached seller profile from sessionStorage if inMemory cache is cold', () => {
    inMemorySellerProfiles.clear();
    window.sessionStorage.setItem(
      'nexus_seller_profile_seller-cold',
      JSON.stringify({
        store_name: 'Bàn phím cơ Store',
        avatar_url: 'https://example.com/kb.jpg',
      })
    );

    const product = {
      id: 'prod-kb-cold',
      seller_id: 'seller-cold',
    };

    const resolved = resolveSellerInfo(product);
    expect(resolved.hasExplicitName).toBe(true);
    expect(resolved.name).toBe('Bàn phím cơ Store');
    expect(resolved.avatar).toBe('https://example.com/kb.jpg');
  });

  it('integrates GET /api/v1/products/{productId}/seller to render store name, metrics, and avatar', async () => {
    window.__TEST_ENABLE_STORE_BANNER_EFFECT__ = true;
    const productId = '18f6fc85-5060-4e71-bfec-7754443e1922';

    const getSellerInfoSpy = vi.spyOn(catalogApi, 'getProductSellerInfo').mockResolvedValue({
      seller: {
        id: '18f6fc85-5060-4e71-bfec-7754443e1922',
        name: 'Mai Văn Khánh',
        avatar: null,
      },
      store: {
        id: 'store-18f6fc85',
        name: 'Mai Văn Khánh Official Store',
        totalProducts: 1,
        rating: {
          averageRating: 0.0,
          totalReviews: 0,
        },
        responseRate: 100,
        responseTime: 'Trong 24h',
      },
    });

    const product = {
      id: productId,
      name: 'Bàn phím cơ Keychron Q1 Pro Wireless CNC Nhôm',
    };

    render(<ProductStoreBanner product={product} productId={productId} />);

    await waitFor(() => {
      expect(screen.getByText('Mai Văn Khánh Official Store')).toBeInTheDocument();
    });

    expect(getSellerInfoSpy).toHaveBeenCalledWith(productId);
    expect(screen.getByText('MV')).toBeInTheDocument();
    expect(screen.getByText('0.0 (0 đánh giá)')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByText('Trong 24h')).toBeInTheDocument();
  });

  it('renders average rating and total reviews without star icon', () => {
    render(
      <ProductStoreBanner
        product={{ id: 'prod-1', name: 'Test Product' }}
        initialSellerData={{
          store: {
            id: 'store-1',
            name: 'Mai Văn Khánh Official Store',
            totalProducts: 70,
            rating: { averageRating: 4.9, totalReviews: 145 },
          },
          seller: { id: 'seller-1', name: 'Mai Văn Khánh' },
        }}
      />
    );

    expect(screen.getByText('4.9 (145 đánh giá)')).toBeInTheDocument();
    expect(screen.queryByText(/\bsao\b/i)).not.toBeInTheDocument();
    expect(screen.getByText('70')).toBeInTheDocument();
  });

  it('shows full banner skeleton while fetching seller info instead of flashing fallback count 1 before 70', async () => {
    window.__TEST_ENABLE_STORE_BANNER_EFFECT__ = true;
    const productId = '18f6fc85-5060-4e71-bfec-7754443e1922';

    let resolveSellerInfo;
    const pendingPromise = new Promise((resolve) => {
      resolveSellerInfo = resolve;
    });
    vi.spyOn(catalogApi, 'getProductSellerInfo').mockReturnValue(pendingPromise);

    const product = {
      id: productId,
      name: 'Bàn phím cơ Keychron Q1 Pro',
      seller_name: 'Mai Văn Khánh Official Store',
    };

    render(<ProductStoreBanner product={product} productId={productId} />);

    // While loading, skeleton is shown and fallback "1" is NOT rendered
    expect(screen.getByTestId('product-store-banner-skeleton')).toBeInTheDocument();
    expect(screen.queryByText('1')).not.toBeInTheDocument();

    resolveSellerInfo({
      seller: {
        id: 'seller-mvk',
        name: 'Mai Văn Khánh',
        avatar: null,
      },
      store: {
        id: 'store-mvk',
        name: 'Mai Văn Khánh Official Store',
        totalProducts: 70,
        rating: { averageRating: 0, totalReviews: 0 },
        responseRate: 100,
        responseTime: 'Trong 24h',
      },
    });

    await waitFor(() => {
      expect(screen.getByText('70')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('product-store-banner-skeleton')).not.toBeInTheDocument();
    expect(screen.queryByText('1')).not.toBeInTheDocument();
  });

  it('renders immediately without skeleton or fetch when initialSellerData is provided', () => {
    window.__TEST_ENABLE_STORE_BANNER_EFFECT__ = true;
    const productId = '18f6fc85-5060-4e71-bfec-7754443e1922';
    const getSellerInfoSpy = vi.spyOn(catalogApi, 'getProductSellerInfo');

    render(
      <ProductStoreBanner
        product={{ id: productId, name: 'Keychron Q1 Pro' }}
        productId={productId}
        initialSellerData={{
          seller: { id: 'seller-mvk', name: 'Mai Văn Khánh', avatar: null },
          store: {
            id: 'store-mvk',
            name: 'Mai Văn Khánh Official Store',
            totalProducts: 70,
            rating: { averageRating: 0, totalReviews: 0 },
            responseRate: 100,
            responseTime: 'Trong 24h',
          },
        }}
      />
    );

    expect(screen.queryByTestId('product-store-banner-skeleton')).not.toBeInTheDocument();
    expect(screen.getByText('Mai Văn Khánh Official Store')).toBeInTheDocument();
    expect(screen.getByText('70')).toBeInTheDocument();
    expect(getSellerInfoSpy).not.toHaveBeenCalled();
  });
});
