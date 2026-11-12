import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CatalogHeader } from './CatalogHeader';
import * as recentStorage from '../../utils/recentSearchHistory';
import * as catalogApi from '../../api/catalog';

describe('CatalogHeader Search & Autocomplete', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it('renders search input with placeholder', () => {
    render(<CatalogHeader />);
    const input = screen.getByPlaceholderText(/Tìm kiếm sản phẩm/i);
    expect(input).toBeInTheDocument();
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
  });
});
