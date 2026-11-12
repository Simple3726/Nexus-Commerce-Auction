import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProductStoreBanner, inMemorySellerMetrics, METRICS_TTL_MS } from './ProductStoreBanner';
import { resolveSellerInfo, cacheSellerProfile, inMemorySellerProfiles } from '../../utils/seller';
import { getUserReputation, getPublicUserProfile } from '../../api/user';
import { searchProducts } from '../../api/catalog';

vi.mock('../../api/user', () => ({
  getPublicUserProfile: vi.fn().mockResolvedValue({
    store_name: 'Tech World Official',
    avatar_url: 'https://example.com/avatar.jpg',
  }),
  getUserReputation: vi.fn().mockResolvedValue({
    trust_score: 96,
    total_reviews: 45,
  }),
}));

vi.mock('../../api/catalog', () => ({
  searchProducts: vi.fn().mockResolvedValue({
    pagination: { total: 28 },
  }),
}));

describe('ProductStoreBanner Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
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
    const chatBtn = screen.getByRole('button', { name: /Trò chuyện với Kiehl/i });
    const storeBtn = screen.getByRole('button', { name: /Xem gian hàng của Kiehl/i });
    expect(chatBtn).toBeInTheDocument();
    expect(storeBtn).toBeInTheDocument();

    // Check light blue styling
    expect(chatBtn.className).toContain('border-[#38bdf8]');
    expect(chatBtn.className).toContain('text-[#0284c7]');
    expect(storeBtn.className).toContain('border-[#38bdf8]');
    expect(storeBtn.className).toContain('text-[#0284c7]');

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

    const chatBtn = screen.getByRole('button', { name: /Trò chuyện với Kiehl's/i });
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

    const storeBtn = screen.getByRole('button', { name: /Xem gian hàng của Organic Studio/i });
    fireEvent.click(storeBtn);

    expect(pushStateSpy).toHaveBeenCalledWith(
      {},
      '',
      expect.stringContaining('/products?sellerId=usr-1234')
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

  it('anti-loop: only invokes getUserReputation and searchProducts once across re-renders for the same seller', async () => {
    inMemorySellerMetrics.clear();
    const mockReputation = vi.mocked(getUserReputation);
    const mockSearch = vi.mocked(searchProducts);
    mockReputation.mockClear();
    mockSearch.mockClear();

    const product = {
      id: 'prod-001',
      seller_id: 'seller-dedup-99',
      seller_name: 'Tech World Official',
    };

    const { rerender } = render(<ProductStoreBanner product={product} enableFetchInTest={true} />);

    await screen.findByText('Tech World Official');

    expect(mockReputation).toHaveBeenCalledTimes(1);
    expect(mockSearch).toHaveBeenCalledTimes(1);

    // Trigger consecutive re-renders with new object references
    rerender(<ProductStoreBanner product={{ ...product, price: 999000 }} enableFetchInTest={true} />);
    rerender(<ProductStoreBanner product={{ ...product, selectedVariant: 'blue' }} enableFetchInTest={true} />);

    // Calls must strictly remain 1 (no re-fetching loop)
    expect(mockReputation).toHaveBeenCalledTimes(1);
    expect(mockSearch).toHaveBeenCalledTimes(1);
  });

  it('respects 5-minute TTL on inMemorySellerMetrics and re-fetches after expiry', async () => {
    inMemorySellerMetrics.clear();
    const mockReputation = vi.mocked(getUserReputation);
    const mockSearch = vi.mocked(searchProducts);
    mockReputation.mockClear();
    mockSearch.mockClear();

    const product = {
      id: 'prod-ttl-001',
      seller_id: 'seller-ttl-100',
      seller_name: 'TTL Store',
    };

    // Pre-populate with expired timestamp (6 minutes ago)
    inMemorySellerMetrics.set('seller-ttl-100', {
      metrics: { rating: '4.0', reviewCountFormatted: '5', productsCount: 2 },
      cachedAt: Date.now() - (METRICS_TTL_MS + 60000),
    });

    render(<ProductStoreBanner product={product} enableFetchInTest={true} />);

    await screen.findByText('TTL Store');

    // Because cache was older than 5 minutes, it re-fetched
    expect(mockReputation).toHaveBeenCalledTimes(1);
    expect(mockSearch).toHaveBeenCalledTimes(1);
  });
});
