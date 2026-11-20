import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProductListPage } from './ProductListPage';
import * as catalogApi from '../../api/catalog';

describe('ProductListPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    window.localStorage.clear();
    window.history.replaceState({}, '', '/products');
  });

  it('renders products and handles fuzzy / space-split search term "vin tage"', async () => {
    render(<ProductListPage />);

    // Initial load should display products
    await waitFor(() => {
      expect(
        screen.getAllByText(/Vintage Chrono Mechanical Watch 1970s/i).length
      ).toBeGreaterThanOrEqual(1);
    });

    // Find the search input in the header
    const searchInput = screen.getByPlaceholderText(/Tìm kiếm sản phẩm/i);
    expect(searchInput).toBeInTheDocument();

    // Type "vin tage" with space and press Enter
    fireEvent.change(searchInput, { target: { value: 'vin tage' } });
    fireEvent.keyDown(searchInput, { key: 'Enter', code: 'Enter' });

    // Should find the Vintage watch and NOT show "Không tìm thấy sản phẩm phù hợp"
    await waitFor(() => {
      expect(
        screen.getAllByText(/Vintage Chrono Mechanical Watch 1970s/i).length
      ).toBeGreaterThanOrEqual(1);
      expect(screen.queryByText(/Không tìm thấy sản phẩm phù hợp|No matching products found/i)).not.toBeInTheDocument();
    });
  });

  it('filters by category and updates URL slug without active chip strip', async () => {
    render(<ProductListPage />);

    await waitFor(() => {
      expect(screen.getAllByText(/Sản phẩm Mua ngay|Buy Now Products/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.queryByText('Browse verified authentic products with secure buyer protection.')).not.toBeInTheDocument();
      expect(screen.queryByText('Direct Atelier Consignment')).not.toBeInTheDocument();
    });

    // Click "Đồng hồ cao cấp & Chế tác" category button
    const categoryBtn = screen.getByRole('button', { name: /Đồng hồ cao cấp & Chế tác|Haute Horology/i });
    fireEvent.click(categoryBtn);

    await waitFor(() => {
      expect(window.location.search).toContain('category=');
      expect(screen.queryByText(/Bộ lọc:/i)).not.toBeInTheDocument();
    });
  });

  it('handles typo "headfone", unaccented "tai nghe", and SKU "planarstd01" without client filter dropping results', async () => {
    render(<ProductListPage />);

    await waitFor(() => {
      expect(screen.getAllByText(/Studio Reference Planar Headphones/i).length).toBeGreaterThanOrEqual(1);
    });

    const searchInput = screen.getByPlaceholderText(/Tìm kiếm sản phẩm/i);

    // Search typo "headfone"
    fireEvent.change(searchInput, { target: { value: 'headfone' } });
    fireEvent.keyDown(searchInput, { key: 'Enter', code: 'Enter' });
    await waitFor(() => {
      expect(screen.getAllByText(/Studio Reference Planar Headphones/i).length).toBeGreaterThanOrEqual(1);
    });

    // Search SKU "planarstd01"
    fireEvent.change(searchInput, { target: { value: 'planarstd01' } });
    fireEvent.keyDown(searchInput, { key: 'Enter', code: 'Enter' });
    await waitFor(() => {
      expect(screen.getAllByText(/Studio Reference Planar Headphones/i).length).toBeGreaterThanOrEqual(1);
    });

    // Search unaccented Vietnamese "tai nghe"
    fireEvent.change(searchInput, { target: { value: 'tai nghe' } });
    fireEvent.keyDown(searchInput, { key: 'Enter', code: 'Enter' });
    await waitFor(() => {
      expect(screen.getAllByText(/Studio Reference Planar Headphones/i).length).toBeGreaterThanOrEqual(1);
    });
  });

  it('provides Best Match (Relevance) sort option', async () => {
    render(<ProductListPage />);

    await waitFor(() => {
      expect(screen.getByText(/Sắp xếp: Phù hợp nhất|Best Match/i)).toBeInTheDocument();
    });
  });

  it('renders clean PaginationBar (without redundant summary/page-size block) across All Products and switches pages cleanly', async () => {
    const makeItems = (prefix, count, startIdx = 1) =>
      Array.from({ length: count }, (_, idx) => ({
        id: `${prefix}-${startIdx + idx}`,
        name: `${prefix} Sản phẩm #${startIdx + idx}`,
        display_price: 1500000 + idx * 100000,
        currency: 'VND',
        condition: 'NEW',
        status: 'ACTIVE',
        is_auction_enabled: false,
        category: { id: 'cat_01', name: 'Đồng hồ cao cấp & Chế tác' },
        rating: 4.8,
        review_count: 5,
      }));

    const searchSpy = vi.spyOn(catalogApi, 'searchProducts').mockImplementation(async (params = {}) => {
      const limit = Number(params.limit) || 12;
      const page = Number(params.page) || 1;
      const total = 15;
      const totalPages = Math.ceil(total / limit);
      const count = page === 1 ? Math.min(limit, total) : Math.max(0, total - (page - 1) * limit);
      return {
        success: true,
        message: 'Request processed successfully',
        data: {
          items: makeItems(`P${page}`, count, (page - 1) * limit + 1),
          pagination: {
            page,
            limit,
            total,
            total_pages: totalPages,
            totalPages,
          },
        },
      };
    });

    render(<ProductListPage />);

    // Unified PaginationBar is shown on All Products & omits redundant summary / "Mỗi trang:" selector
    const paginationNav = await screen.findByRole('navigation', {
      name: /Phân trang danh sách sản phẩm/i,
    });
    expect(paginationNav).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xem thêm/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Mỗi trang:/i)).not.toBeInTheDocument();

    // Verify page 1 range and go to page 2
    expect(screen.getByRole('button', { name: 'Trang 2' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Trang 2' }));

    await waitFor(() => {
      expect(searchSpy).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2, limit: 12 })
      );
      expect(window.location.search).toContain('page=2');
      expect(screen.getByText('P2 Sản phẩm #13')).toBeInTheDocument();
      expect(screen.getByText('13–15')).toBeInTheDocument();
    });

    // Return to page 1 via "Trang trước"
    fireEvent.click(screen.getByRole('button', { name: 'Trang trước' }));

    await waitFor(() => {
      expect(searchSpy).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, limit: 12 })
      );
      expect(window.location.search).not.toContain('page=2');
      expect(screen.getByText('P1 Sản phẩm #1')).toBeInTheDocument();
    });
  });

  it('toggles custom styled sort dropdown and selects a sort option', async () => {
    render(<ProductListPage />);

    const sortBtn = screen.getByRole('button', { name: /Sắp xếp sản phẩm|Sort products/i });
    expect(sortBtn).toBeInTheDocument();

    // Click to open dropdown
    fireEvent.click(sortBtn);
    expect(sortBtn).toHaveAttribute('aria-expanded', 'true');

    // Click "Price: Low to High" option
    const priceAscOption = screen.getByRole('option', { name: /Giá: Thấp đến Cao|Price: Low to High/i });
    fireEvent.click(priceAscOption);

    // Dropdown closes and trigger button reflects selected sort option
    expect(sortBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getAllByText(/Giá: Thấp đến Cao|Price: Low to High/).length).toBeGreaterThanOrEqual(1);
  });

  it('displays "Sản phẩm liên quan [sản phẩm được tìm kiếm]" when search is active upon pressing Enter', async () => {
    render(<ProductListPage />);

    // Initially search headline is not displayed
    expect(screen.queryByText(/Sản phẩm liên quan/i)).not.toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Tìm kiếm sản phẩm/i);
    // Typing alone does not trigger search
    fireEvent.change(searchInput, { target: { value: 'tai nghe' } });
    expect(screen.queryByText(/Sản phẩm liên quan/i)).not.toBeInTheDocument();

    // Pressing Enter triggers search and displays headline (without "Xóa tìm kiếm" or filter chip strip)
    fireEvent.keyDown(searchInput, { key: 'Enter', code: 'Enter' });

    await waitFor(() => {
      const heading = screen.getByRole('heading', { level: 1, name: /Sản phẩm liên quan/i });
      expect(heading).toBeInTheDocument();
      expect(heading).toHaveTextContent('tai nghe');
      const highlightedQuery = heading.querySelector('span');
      expect(highlightedQuery).toHaveClass('text-[#C2410C]');
      expect(highlightedQuery).toHaveTextContent('tai nghe');
    });

    expect(screen.queryByRole('button', { name: /Xóa tìm kiếm/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Từ khóa:/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Đặt lại tất cả/i })).not.toBeInTheDocument();
  });

  it('initializes filter from URL search param ?category and ?categoryName', async () => {
    window.history.pushState(
      {},
      '',
      '/products?category=70000001-5060-4e71-bfec-7754443e0001&categoryName=B%C3%A0n%20ph%C3%ADm%20c%C6%A1%20%26%20Ph%E1%BB%A5%20ki%E1%BB%87n%20Store'
    );

    render(<ProductListPage />);

    // Should resolve "Bàn phím cơ & Phụ kiện Store" to active sidebar category "Bàn phím cơ & Phụ kiện"
    await waitFor(() => {
      const keyboardBtn = screen.getByRole('button', { name: /Bàn phím cơ/i });
      expect(keyboardBtn.className).toMatch(/bg-|text-primary|font-bold|font-semibold/);
    });
  });

  it('sorts products by highest sold count and highest star rating when opened via ?sort=popular', async () => {
    window.history.pushState({}, '', '/products?sort=popular');

    const searchSpy = vi.spyOn(catalogApi, 'searchProducts').mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            id: 'prod-low',
            name: 'Sản phẩm Ít Bán 3 Sao',
            display_price: 1000000,
            currency: 'VND',
            condition: 'NEW',
            status: 'ACTIVE',
            sold: 2,
            rating: 3.5,
            review_count: 2,
            category: { id: 'cat_01', name: 'Đồng hồ' },
          },
          {
            id: 'prod-best-bestseller',
            name: 'Sản phẩm Bán Chạy 5 Sao',
            display_price: 2500000,
            currency: 'VND',
            condition: 'NEW',
            status: 'ACTIVE',
            sold: 45,
            rating: 4.9,
            review_count: 20,
            category: { id: 'cat_01', name: 'Đồng hồ' },
          },
          {
            id: 'prod-tied-sold-higher-rating',
            name: 'Sản phẩm Bán 45 Sao Cao Hơn',
            display_price: 2000000,
            currency: 'VND',
            condition: 'NEW',
            status: 'ACTIVE',
            sold: 45,
            rating: 5.0,
            review_count: 15,
            category: { id: 'cat_01', name: 'Đồng hồ' },
          },
        ],
        pagination: { page: 1, limit: 12, total: 3, total_pages: 1, totalPages: 1 },
      },
    });

    render(<ProductListPage />);

    await waitFor(() => {
      expect(searchSpy).toHaveBeenCalledWith(expect.objectContaining({ sort: 'popular' }));
      expect(screen.getAllByText('Bán chạy & Đánh giá cao').length).toBeGreaterThanOrEqual(1);
    });

    const headings = await screen.findAllByRole('heading', { level: 3 });
    const orderedNames = headings.map((h) => h.textContent);
    expect(orderedNames.indexOf('Sản phẩm Bán 45 Sao Cao Hơn')).toBeLessThan(
      orderedNames.indexOf('Sản phẩm Bán Chạy 5 Sao')
    );
    expect(orderedNames.indexOf('Sản phẩm Bán Chạy 5 Sao')).toBeLessThan(
      orderedNames.indexOf('Sản phẩm Ít Bán 3 Sao')
    );
  });
});
