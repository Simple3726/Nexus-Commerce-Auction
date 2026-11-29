import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CatalogHeader } from './CatalogHeader';
import * as recentStorage from '../../utils/recentSearchHistory';
import * as catalogApi from '../../api/catalog';
import { saveCartItems, addToCart, updateCartQuantity, removeCartItem } from '../../utils/cart';

describe('CatalogHeader Search & Autocomplete', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it('renders search input with placeholder and right search icon without scope switcher', () => {
    render(<CatalogHeader />);
    const input = screen.getByPlaceholderText(/Tìm kiếm sản phẩm/i);
    expect(input).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Phạm vi tìm kiếm/i })).not.toBeInTheDocument();
    const submitBtn = screen.getByRole('button', { name: /Thực hiện tìm kiếm/i });
    expect(submitBtn).toHaveTextContent('search');
    expect(submitBtn).not.toHaveTextContent('↵');
  });

  it('shows Recent Searches and Recent Views when search input is focused', async () => {
    recentStorage.saveRecentSearch('tai nghe sony', true);
    recentStorage.saveRecentView({
      id: 'prod-watch-1',
      name: 'Seiko 5 Automatic',
      displayPrice: 2500000,
    });

    render(<CatalogHeader />);
    const input = screen.getByPlaceholderText(/Tìm kiếm sản phẩm/i);

    fireEvent.focus(input);

    await waitFor(() => {
      expect(screen.getByText(/Từ khóa vừa tìm/i)).toBeInTheDocument();
      expect(screen.getByText('tai nghe sony')).toBeInTheDocument();
      expect(screen.getByText(/Sản phẩm vừa xem/i)).toBeInTheDocument();
      expect(screen.getByText('Seiko 5 Automatic')).toBeInTheDocument();
      expect(screen.queryByTitle('Xóa từ khóa này')).not.toBeInTheDocument();
      expect(screen.queryByTitle('Xóa khỏi lịch sử xem')).not.toBeInTheDocument();
    });
  });

  it('triggers autocomplete suggestions when user types a query', async () => {
    vi.spyOn(catalogApi, 'getSearchAutocomplete').mockResolvedValue({
      keywords: ['đồng hồ seiko', 'seiko 5 automatic'],
      products: [
        {
          id: 'p1',
          name: 'Seiko Presage Cocktail',
          thumbnail: 'http://example.com/p1.jpg',
          displayPrice: 8500000,
          currency: 'VND',
          isAuction: false,
        },
      ],
    });

    render(<CatalogHeader />);
    const input = screen.getByPlaceholderText(/Tìm kiếm sản phẩm/i);

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'seiko' } });

    await waitFor(() => {
      expect(screen.getByText(/Gợi ý từ khóa/i)).toBeInTheDocument();
      expect(screen.getByText('đồng hồ seiko')).toBeInTheDocument();
      expect(screen.getByText(/Sản phẩm tiêu biểu/i)).toBeInTheDocument();
      expect(screen.getByText('Seiko Presage Cocktail')).toBeInTheDocument();
    });
  });

  it('highlights only "Mua Ngay" and not "Danh Mục" when on /products route', () => {
    window.history.pushState({}, '', '/products');

    render(<CatalogHeader />);

    const muaNgayLink = screen.getByRole('link', { name: /mua ngay/i });
    expect(muaNgayLink.className).toContain('text-primary');
    expect(muaNgayLink.className).toContain('border-b-2');

    const danhMucButton = screen.getByRole('button', { name: /danh mục/i });
    expect(danhMucButton.className).not.toContain('text-primary');
    expect(danhMucButton.className).toContain('text-secondary');

    expect(screen.queryByRole('link', { name: /^Trang Chủ$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Kho Voucher/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Kênh Người Bán/i })).not.toBeInTheDocument();
    expect(screen.queryByTitle('Danh sách yêu thích')).not.toBeInTheDocument();

    const navigateMock = vi.fn();
    window.nexusNavigate = navigateMock;
    fireEvent.click(screen.getByRole('link', { name: /NEXUS/i }));
    expect(navigateMock).toHaveBeenCalledWith('/');
    delete window.nexusNavigate;
  });
});

describe('CatalogHeader Category Mega-Menu', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
    delete window.nexusNavigate;
  });

  it('fetches real Level-1 categories without mock data when opening Danh Mục', async () => {
    const getRootsSpy = vi
      .spyOn(catalogApi, 'getGlobalCategoriesByParent')
      .mockResolvedValue([
        { id: 'cat-l1-tech', name: 'Công Nghệ Thật', level: 1, parentId: null },
        { id: 'cat-l1-art', name: 'Nghệ Thuật Sưu Tầm', level: 1, parentId: null },
      ]);
    vi.spyOn(catalogApi, 'getGlobalCategoryMegaMenuTree').mockResolvedValue([]);

    render(<CatalogHeader />);
    fireEvent.click(screen.getByRole('button', { name: /Danh Mục/i }));

    await waitFor(() => {
      expect(getRootsSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('button', { name: /Công Nghệ Thật/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Nghệ Thuật Sưu Tầm/i })).toBeInTheDocument();
      // First category is automatically selected
      expect(screen.getByRole('button', { name: /Công Nghệ Thật/i })).toHaveAttribute('aria-pressed', 'true');
    });

    // Zero hardcoded mock categories
    expect(screen.queryByText(/Laptop & Máy Tính/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Đồng Hồ & Haute Horology/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Chọn một ngành hàng bên trái/i)).not.toBeInTheDocument();
  });

  it('automatically selects first Level-1 category on open and selects on hover or click', async () => {
    vi.spyOn(catalogApi, 'getGlobalCategoriesByParent').mockResolvedValue([
      { id: 'l1-1', name: 'Điện Tử', level: 1, parentId: null },
      { id: 'l1-2', name: 'Thời Trang', level: 1, parentId: null },
    ]);
    const getTreeSpy = vi
      .spyOn(catalogApi, 'getGlobalCategoryMegaMenuTree')
      .mockResolvedValue([
        {
          id: 'l2-1',
          name: 'Máy Ảnh',
          level: 2,
          parentId: 'l1-1',
          children: [
            { id: 'l3-1', name: 'Mirrorless', level: 3, parentId: 'l2-1' },
          ],
        },
        {
          id: 'l2-2',
          name: 'Ống Kính',
          level: 2,
          parentId: 'l1-1',
          children: [{ id: 'l3-2', name: 'Prime Lens', level: 3, parentId: 'l2-2' }],
        },
        {
          id: 'l2-3',
          name: 'Phụ Kiện Studio',
          level: 2,
          parentId: 'l1-1',
          children: [{ id: 'l3-3', name: 'Chân Máy', level: 3, parentId: 'l2-3' }],
        },
        {
          id: 'l2-4',
          name: 'Flycam',
          level: 2,
          parentId: 'l1-1',
          children: [{ id: 'l3-4', name: 'Drone Mini', level: 3, parentId: 'l2-4' }],
        },
      ]);

    render(<CatalogHeader />);
    fireEvent.click(screen.getByRole('button', { name: /Danh Mục/i }));

    const l1Btn = await screen.findByRole('button', { name: /Điện Tử/i });
    // First category is automatically selected on open
    await waitFor(() => {
      expect(l1Btn).toHaveAttribute('aria-pressed', 'true');
      expect(getTreeSpy).toHaveBeenCalledWith('l1-1');
    });

    // Hover on second category switches active category
    const l2Btn = screen.getByRole('button', { name: /Thời Trang/i });
    fireEvent.mouseEnter(l2Btn);

    await waitFor(() => {
      expect(l2Btn).toHaveAttribute('aria-pressed', 'true');
      expect(getTreeSpy).toHaveBeenCalledWith('l1-2');
    });

    const grid = await screen.findByTestId('mega-menu-l2-grid');
    expect(grid.className).toContain('lg:grid-cols-4');

    const card1 = screen.getByTestId('mega-menu-l2-card-l2-1');
    const card1Anchors = Array.from(card1.querySelectorAll('a'));
    const linksInCard1 = card1Anchors.map((a) => a.textContent?.trim());
    expect(linksInCard1[0]).toContain('Máy Ảnh');
    expect(linksInCard1[1]).toBe('Mirrorless');

    // Ensure full text is displayed without truncate/overflow-hidden clipping
    expect(l1Btn.querySelector('span')?.className).not.toContain('truncate');
    expect(card1Anchors[0].querySelector('span')?.className).not.toContain('truncate');
    expect(card1Anchors[1].className).not.toContain('truncate');

    expect(screen.getByText('Ống Kính')).toBeInTheDocument();
    expect(screen.getByText('Prime Lens')).toBeInTheDocument();
    expect(screen.getByText('Phụ Kiện Studio')).toBeInTheDocument();
    expect(screen.getByText('Flycam')).toBeInTheDocument();
  });

  it('navigates to SEO category URL and closes menu when clicking Xem tất cả, Level-2 or Level-3 links', async () => {
    const navigateMock = vi.fn();
    window.nexusNavigate = navigateMock;

    vi.spyOn(catalogApi, 'getGlobalCategoriesByParent').mockResolvedValue([
      { id: 'l1-watch', name: 'Đồng Hồ Thật', slug: 'dong-ho-that', level: 1, parentId: null },
    ]);
    vi.spyOn(catalogApi, 'getGlobalCategoryMegaMenuTree').mockResolvedValue([
      {
        id: 'l2-mech',
        name: 'Đồng Hồ Cơ',
        slug: 'dong-ho-co',
        level: 2,
        parentId: 'l1-watch',
        children: [{ id: 'l3-auto', name: 'Automatic Thụy Sĩ', slug: 'automatic-thuy-si', level: 3, parentId: 'l2-mech' }],
      },
    ]);

    render(<CatalogHeader />);
    fireEvent.click(screen.getByRole('button', { name: /Danh Mục/i }));

    const l1Btn = await screen.findByRole('button', { name: /Đồng Hồ Thật/i });
    fireEvent.click(l1Btn);

    const viewAllLink = await screen.findByRole('link', { name: /Xem tất cả/i });
    expect(viewAllLink).toHaveAttribute('href', '/danh-muc/dong-ho-that');

    const l3Link = await screen.findByRole('link', { name: /Automatic Thụy Sĩ/i });
    expect(l3Link).toHaveAttribute('href', '/danh-muc/automatic-thuy-si');

    fireEvent.click(l3Link);
    expect(navigateMock).toHaveBeenCalledWith('/danh-muc/automatic-thuy-si');
    expect(screen.queryByRole('menu', { name: /Danh Mục Sản Phẩm/i })).not.toBeInTheDocument();

    // Re-open and click "Xem tất cả"
    fireEvent.click(screen.getByRole('button', { name: /Danh Mục/i }));
    const viewAllAgain = await screen.findByRole('link', { name: /Xem tất cả/i });
    fireEvent.click(viewAllAgain);
    expect(navigateMock).toHaveBeenCalledWith('/danh-muc/dong-ho-that');
    expect(screen.queryByRole('menu', { name: /Danh Mục Sản Phẩm/i })).not.toBeInTheDocument();
  });

  it('opens category mega-menu and auto-selects first category when hovering on Danh Mục navbar button', async () => {
    vi.spyOn(catalogApi, 'getGlobalCategoriesByParent').mockResolvedValue([
      { id: 'cat-hover-1', name: 'Trang Sức', level: 1, parentId: null },
    ]);
    const getTreeSpy = vi.spyOn(catalogApi, 'getGlobalCategoryMegaMenuTree').mockResolvedValue([]);

    render(<CatalogHeader />);
    const danhMucBtn = screen.getByRole('button', { name: /Danh Mục/i });
    fireEvent.mouseEnter(danhMucBtn.parentElement);

    await waitFor(() => {
      expect(screen.getByRole('menu', { name: /Danh Mục Sản Phẩm/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Trang Sức/i })).toHaveAttribute('aria-pressed', 'true');
      expect(getTreeSpy).toHaveBeenCalledWith('cat-hover-1');
    });
  });

  it('defers category hierarchy fetches until opening Danh Mục and loads hovered subtrees on demand', async () => {
    const getRootsSpy = vi.spyOn(catalogApi, 'getGlobalCategoriesByParent').mockResolvedValue([
      { id: 'cat-keyboard', name: 'Bàn phím cơ & Phụ kiện', level: 1, parentId: null },
      { id: 'cat-realestate', name: 'Bất động sản', level: 1, parentId: null },
    ]);
    const getTreeSpy = vi.spyOn(catalogApi, 'getGlobalCategoryMegaMenuTree').mockImplementation(async (id) => {
      if (id === 'cat-realestate') {
        return [
          {
            id: 'l2-condo',
            name: 'Căn hộ cao cấp',
            level: 2,
            parentId: 'cat-realestate',
            children: [{ id: 'l3-penthouse', name: 'Penthouse', level: 3, parentId: 'l2-condo' }],
          },
        ];
      }
      return [
        {
          id: 'l2-keycaps',
          name: 'Keycap Artisan',
          level: 2,
          parentId: 'cat-keyboard',
          children: [],
        },
      ];
    });

    render(<CatalogHeader />);

    // Must not flood network with category requests on initial mount
    expect(getRootsSpy).not.toHaveBeenCalled();
    expect(getTreeSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Danh Mục/i }));
    const realEstateBtn = await screen.findByRole('button', { name: /Bất động sản/i });
    expect(getRootsSpy).toHaveBeenCalledTimes(1);
    expect(getTreeSpy).toHaveBeenCalledWith('cat-keyboard');
    expect(getTreeSpy).not.toHaveBeenCalledWith('cat-realestate');

    fireEvent.mouseEnter(realEstateBtn);

    expect(await screen.findByText('Căn hộ cao cấp')).toBeInTheDocument();
    expect(screen.getByText('Penthouse')).toBeInTheDocument();
    expect(getTreeSpy).toHaveBeenCalledWith('cat-realestate');
    expect(getTreeSpy).toHaveBeenCalledTimes(2);
  });

  it('displays distinct product count (not total quantity) in cart badge across add, quantity change, and remove', async () => {
    saveCartItems([
      { id: 'prod-1', name: 'Sản phẩm A', price: 100000, quantity: 3 },
      { id: 'prod-2', name: 'Sản phẩm B', price: 200000, quantity: 2 },
    ]);

    render(<CatalogHeader />);

    // 2 distinct products despite 5 total units
    expect(screen.getByText('2')).toBeInTheDocument();

    // Increasing quantity of existing product keeps badge at 2
    updateCartQuantity('prod-1', 7);
    await waitFor(() => {
      expect(screen.getByText('2')).toBeInTheDocument();
      expect(screen.queryByText('9')).not.toBeInTheDocument();
    });

    // Adding a 3rd distinct product increments badge to 3
    addToCart({ id: 'prod-3', name: 'Sản phẩm C', price: 300000 }, 4);
    await waitFor(() => {
      expect(screen.getByText('3')).toBeInTheDocument();
    });

    // Removing one product decrements badge back to 2
    removeCartItem('prod-2');
    await waitFor(() => {
      expect(screen.getByText('2')).toBeInTheDocument();
    });
  });

  it('shows Đăng Nhập and Đăng Ký when unauthenticated and clears all auth storage on Đăng Xuất', async () => {
    window.sessionStorage.clear();
    window.localStorage.clear();

    const { unmount } = render(<CatalogHeader />);
    expect(screen.getByRole('link', { name: /Đăng Nhập/i })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /Đăng Ký/i })).toHaveAttribute('href', '/signup');
    expect(screen.queryByTitle('Menu tài khoản')).not.toBeInTheDocument();
    unmount();

    window.localStorage.setItem(
      'nexus_user',
      JSON.stringify({ id: 'usr-99', name: 'Test User', email: 'test@example.com', role: 'BUYER' })
    );
    window.localStorage.setItem('nexus_user_profile', JSON.stringify({ id: 'usr-99', email: 'test@example.com' }));
    window.localStorage.setItem('nexus_access_token', 'fake-token');
    window.sessionStorage.setItem('nexus_user', JSON.stringify({ id: 'usr-99', email: 'test@example.com' }));

    render(<CatalogHeader />);
    fireEvent.click(screen.getByTitle('Menu tài khoản'));
    fireEvent.click(screen.getByRole('button', { name: /Đăng Xuất/i }));

    await waitFor(() => {
      expect(window.localStorage.getItem('nexus_user')).toBeNull();
      expect(window.localStorage.getItem('nexus_user_profile')).toBeNull();
      expect(window.localStorage.getItem('nexus_access_token')).toBeNull();
      expect(window.sessionStorage.getItem('nexus_user')).toBeNull();
      expect(screen.getByRole('link', { name: /Đăng Nhập/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Đăng Ký/i })).toBeInTheDocument();
    });
  });
});
