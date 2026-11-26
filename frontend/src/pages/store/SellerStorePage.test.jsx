import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SellerStorePage } from './SellerStorePage';
import * as userApi from '../../api/user';
import * as catalogApi from '../../api/catalog';
import * as sellerPromoApi from '../../api/sellerPromotions';

describe('SellerStorePage Component (100% Real API Driven)', () => {
  const mockSellerId = 'seller-12345';

  const mockProfile = {
    id: mockSellerId,
    store_name: 'DoDo Gear Official',
    avatar_url: 'https://example.com/avatar.jpg',
    address: 'Phường Định Công, TP. Hà Nội',
    following_count: 0,
    followers_count: 46500,
    response_rate: '100% (Trong Vài Giờ)',
    created_at: '2021-01-01T00:00:00Z',
    business_type: 'HKD Cá nhân',
    is_online: true,
  };

  const mockReputation = {
    trust_score: 98,
    total_reviews: 92800,
  };

  const mockProducts = [
    {
      id: 'p-1',
      name: 'Switch MMD Princess 5 PIN Linear 50-53g',
      display_price: 3899,
      sold: 200000,
      total_stock: 500,
      rating: 4.9,
      created_at: '2026-01-01T00:00:00Z',
      category: { id: 'cat-switch', name: 'Switch' },
      variants: [{ id: 'v-1', stock: 500 }],
    },
    {
      id: 'p-2',
      name: 'Switch TTC Silent Bluish White 3 PIN',
      display_price: 11999,
      sold: 120,
      total_stock: 300,
      rating: 4.9,
      created_at: '2026-11-01T00:00:00Z',
      category: { id: 'cat-switch', name: 'Switch' },
      isNewArrival: true,
      variants: [{ id: 'v-2', stock: 300 }],
    },
    {
      id: 'p-3',
      name: 'Bộ kit bàn phím cơ MonsGeek MG75 2 Mode',
      display_price: 558800,
      sold: 392,
      total_stock: 0,
      rating: 4.9,
      created_at: '2025-10-01T00:00:00Z',
      category: { id: 'cat-kit', name: 'Kit Bàn Phím' },
      variants: [
        { id: 'v-3', stock: 0 },
        { id: 'v-4', stock: 0 },
      ],
    },
  ];

  const mockPromotions = [
    {
      id: 'promo-1',
      code: 'DODO10K',
      sellerId: mockSellerId,
      discountLabel: 'Giảm 10%',
      minSpend: '100k₫',
      maxCap: '15k₫',
      limit: 200,
      usagePct: 97,
      endTime: '2026-11-30T23:59:59Z',
    },
  ];

  const mockCategories = [
    { id: 'cat-switch', name: 'Switch', count: 2 },
    { id: 'cat-kit', name: 'Kit Bàn Phím', count: 1 },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();

    vi.spyOn(userApi, 'getPublicUserProfile').mockResolvedValue(mockProfile);
    vi.spyOn(userApi, 'getUserReputation').mockResolvedValue(mockReputation);
    vi.spyOn(catalogApi, 'searchProducts').mockResolvedValue({
      data: { items: mockProducts },
    });
    vi.spyOn(catalogApi, 'getCategories').mockResolvedValue({
      data: mockCategories,
    });
    vi.spyOn(sellerPromoApi, 'fetchStorePromotions').mockResolvedValue(mockPromotions);
    vi.spyOn(sellerPromoApi, 'fetchSellerPromotions').mockResolvedValue(mockPromotions);
  });

  it('renders store header banner with 8 metrics from API and handles follow/chat (Image 1)', async () => {
    render(<SellerStorePage sellerId={mockSellerId} />);

    // Wait for skeleton to resolve and live API data to load
    await waitFor(() => {
      expect(screen.getAllByText('DoDo Gear Official').length).toBeGreaterThan(0);
    });

    // 8 Metrics from live API
    expect(screen.getByText(/Sản Phẩm:/i)).toBeInTheDocument();
    expect(screen.getByText(/Đang Theo:/i)).toBeInTheDocument();
    expect(screen.getByText(/Tỉ Lệ Phản Hồi Chat:/i)).toBeInTheDocument();
    expect(screen.getByText(/Địa Chỉ:/i)).toBeInTheDocument();
    expect(screen.getByText(/Người Theo Dõi:/i)).toBeInTheDocument();
    expect(screen.getByText(/Đánh Giá:/i)).toBeInTheDocument();
    expect(screen.getByText(/Tham Gia:/i)).toBeInTheDocument();
    expect(screen.getByText(/Công Ty\/HKD:/i)).toBeInTheDocument();

    // Values from API
    expect(screen.getByText('46.5k')).toBeInTheDocument();
    expect(screen.getByText(/Phường Định Công, TP. Hà Nội/i)).toBeInTheDocument();

    // Follow action
    const followBtn = screen.getByRole('button', { name: /Theo Dõi/i });
    fireEvent.click(followBtn);
    expect(screen.getByRole('button', { name: /Đang Theo Dõi/i })).toBeInTheDocument();

    // Chat action
    const chatBtn = screen.getByRole('button', { name: /Chat/i });
    fireEvent.click(chatBtn);
    expect(screen.getByText(/Đang kết nối trò chuyện với DoDo Gear Official/i)).toBeInTheDocument();
  });

  it('renders Store Vouchers section from promotions API (Image 1)', async () => {
    render(<SellerStorePage sellerId={mockSellerId} />);

    await waitFor(() => {
      expect(screen.getByText('VOUCHER')).toBeInTheDocument();
    });

    expect(screen.getByText('Giảm 10%')).toBeInTheDocument();
    expect(screen.getByText(/Đơn Tối Thiểu 100k₫/i)).toBeInTheDocument();

    const saveBtn = screen.getByRole('button', { name: /Lưu/i });
    fireEvent.click(saveBtn);
    expect(screen.getByRole('button', { name: /Đã Lưu/i })).toBeInTheDocument();
  });

  it('renders Best Sellers "GỢI Ý CHO BẠN" sorted by sales count (Image 2)', async () => {
    render(<SellerStorePage sellerId={mockSellerId} />);

    await waitFor(() => {
      expect(screen.getByText('GỢI Ý CHO BẠN')).toBeInTheDocument();
    });

    expect(screen.getAllByText(/Switch MMD Princess/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Xem Tất Cả/i })).toBeInTheDocument();
  });

  it('renders New Arrivals "HÀNG MỚI VỀ" (Image 3)', async () => {
    render(<SellerStorePage sellerId={mockSellerId} />);

    await waitFor(() => {
      expect(screen.getByText('HÀNG MỚI VỀ')).toBeInTheDocument();
    });

    expect(screen.getAllByText(/Switch TTC Silent Bluish White/i).length).toBeGreaterThan(0);
  });

  it('renders Out of Stock "HẾT HÀNG" with "Bán hết" overlay for variants stock 0 (Image 5)', async () => {
    render(<SellerStorePage sellerId={mockSellerId} />);

    await waitFor(() => {
      expect(screen.getByText('HẾT HÀNG')).toBeInTheDocument();
    });

    expect(screen.getByText(/MonsGeek MG75/i)).toBeInTheDocument();
    expect(screen.getByText('Bán hết')).toBeInTheDocument();
  });

  it('switches to "TẤT CẢ SẢN PHẨM" view with category hierarchy and sorting toolbar (Image 4)', async () => {
    render(<SellerStorePage sellerId={mockSellerId} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /TẤT CẢ SẢN PHẨM/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /TẤT CẢ SẢN PHẨM/i }));

    // Sidebar
    expect(screen.getAllByText('Danh Mục').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Kit Bàn Phím').length).toBeGreaterThan(0);

    // Toolbar
    expect(screen.getByText('Sắp xếp theo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Phổ Biến' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mới Nhất' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bán Chạy' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Sắp xếp theo giá/i)).toBeInTheDocument();
  });

  it('filters products when clicking category tab in top bar and clears filter when clicking TẤT CẢ SẢN PHẨM', async () => {
    render(<SellerStorePage sellerId={mockSellerId} />);

    await waitFor(() => {
      expect(screen.getAllByText('Kit Bàn Phím').length).toBeGreaterThan(0);
    });

    // 1. Click "Kit Bàn Phím" category tab on top bar
    const kitTab = screen.getAllByRole('button', { name: /Kit Bàn Phím/i })[0];
    fireEvent.click(kitTab);

    // Should switch to all view and only show Kit products (without active filter pill banner)
    await waitFor(() => {
      expect(screen.getByText(/Bộ kit bàn phím cơ MonsGeek/i)).toBeInTheDocument();
      expect(screen.queryByText(/Switch MMD Princess/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Đang lọc theo:/i)).not.toBeInTheDocument();
    });

    // 2. Click "TẤT CẢ SẢN PHẨM" tab to clear filter
    const allTab = screen.getByRole('button', { name: /TẤT CẢ SẢN PHẨM/i });
    fireEvent.click(allTab);

    // Should reset and show all products again
    await waitFor(() => {
      expect(screen.getByText(/Switch MMD Princess/i)).toBeInTheDocument();
      expect(screen.getByText(/Bộ kit bàn phím cơ MonsGeek/i)).toBeInTheDocument();
      expect(screen.queryByText(/Đang lọc theo:/i)).not.toBeInTheDocument();
    });
  });

  it('only displays categories the shop is selling (count > 0) in Parent - Child structure and excludes empty/corrupt categories', async () => {
    // Mock getCategories with empty categories, corrupted names, and valid categories
    vi.spyOn(catalogApi, 'getCategories').mockImplementation(async (params) => {
      if (params?.parentId === 'cat-parent-kb') {
        return {
          data: [
            { id: 'cat-switch', name: 'Switch', parentId: 'cat-parent-kb', level: 2 },
            { id: 'cat-kit', name: 'Kit Bàn Phím', parentId: 'cat-parent-kb', level: 2 },
            { id: 'cat-empty-sub', name: 'Chuột không dây', parentId: 'cat-parent-kb', level: 2 },
          ],
        };
      }
      return {
        data: [
          { id: 'cat-parent-kb', name: 'Bespoke Keyboards & Peripherals', level: 1 },
          { id: 'cat-empty-watch', name: 'Haute Horology & Timepieces', level: 1 },
          { id: 'cat-empty-audio', name: 'Precision Audio & Studio Gear', level: 1 },
          { id: 'cat-corrupt', name: 'Thi?t b? ?i?n t? & Cng ngh?', level: 1 },
          { id: 'cat-ai', name: 'Test Category AI', level: 1 },
        ],
      };
    });

    render(<SellerStorePage sellerId={mockSellerId} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /TẤT CẢ SẢN PHẨM/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /TẤT CẢ SẢN PHẨM/i }));

    // 1. Valid parent category should be visible
    expect(screen.getAllByText('Bespoke Keyboards & Peripherals').length).toBeGreaterThan(0);

    // 2. Valid children with products (count > 0) should be visible under parent
    expect(screen.getAllByText('Switch').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Kit Bàn Phím').length).toBeGreaterThan(0);

    // 3. Categories with 0 products or corrupt names must NOT be rendered in the document
    expect(screen.queryByText('Haute Horology & Timepieces')).not.toBeInTheDocument();
    expect(screen.queryByText('Precision Audio & Studio Gear')).not.toBeInTheDocument();
    expect(screen.queryByText('Test Category AI')).not.toBeInTheDocument();
    expect(screen.queryByText('Chuột không dây')).not.toBeInTheDocument();
    expect(screen.queryByText(/Thi\?t b\?/i)).not.toBeInTheDocument();

    // 4. Clicking a child category filters products specifically for that child
    const switchSubBtn = screen.getAllByRole('button', { name: /Switch/i })[0];
    fireEvent.click(switchSubBtn);

    await waitFor(() => {
      expect(screen.getByText(/Switch MMD Princess/i)).toBeInTheDocument();
      expect(screen.queryByText(/Bộ kit bàn phím cơ MonsGeek/i)).not.toBeInTheDocument();
    });
  });

  it('matches header product count with pagination totalElements and avoids cross-seller leaks', async () => {
    vi.spyOn(catalogApi, 'searchProducts').mockResolvedValue({
      data: {
        items: [
          { ...mockProducts[0], seller_id: mockSellerId },
          { id: 'other-p', name: 'Other Seller Item', seller_id: 'other-seller-999' },
        ],
        pagination: { page: 1, limit: 12, total: 1, totalElements: 1 },
      },
    });

    render(<SellerStorePage sellerId={mockSellerId} />);

    await waitFor(() => {
      expect(screen.getAllByText(/Switch MMD Princess/i).length).toBeGreaterThan(0);
    });

    expect(catalogApi.searchProducts).toHaveBeenCalledWith(
      expect.objectContaining({ sellerId: mockSellerId })
    );
    expect(screen.queryByText('Other Seller Item')).not.toBeInTheDocument();
    expect(screen.getByText(/Sản Phẩm:/i).parentElement.parentElement).toHaveTextContent('1');
  });
});
