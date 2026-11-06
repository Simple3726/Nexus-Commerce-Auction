import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProductListPage } from './ProductListPage';

describe('ProductListPage', () => {
  beforeEach(() => {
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
    const searchInput = screen.getByPlaceholderText(/Search products, verified lots/i);
    expect(searchInput).toBeInTheDocument();

    // Type "vin tage" with space and press Enter
    fireEvent.change(searchInput, { target: { value: 'vin tage' } });
    fireEvent.keyDown(searchInput, { key: 'Enter', code: 'Enter' });

    // Should find the Vintage watch and NOT show "No matching products found"
    await waitFor(() => {
      expect(
        screen.getAllByText(/Vintage Chrono Mechanical Watch 1970s/i).length
      ).toBeGreaterThanOrEqual(1);
      expect(screen.queryByText(/No matching products found/i)).not.toBeInTheDocument();
    });
  });

  it('filters by category and shows active category badge', async () => {
    render(<ProductListPage />);

    await waitFor(() => {
      expect(screen.getByText('Buy Now Products')).toBeInTheDocument();
      expect(screen.queryByText('Browse verified authentic products with secure buyer protection.')).not.toBeInTheDocument();
      expect(screen.queryByText('Direct Atelier Consignment')).not.toBeInTheDocument();
    });

    // Click "Haute Horology & Timepieces" category button
    const categoryBtn = screen.getByRole('button', { name: /Haute Horology & Timepieces/i });
    fireEvent.click(categoryBtn);

    // Active pill should appear
    await waitFor(() => {
      expect(screen.getByText(/Category: cat_01/i)).toBeInTheDocument();
    });
  });

  it('handles typo "headfone", unaccented "tai nghe", and SKU "planarstd01" without client filter dropping results', async () => {
    render(<ProductListPage />);

    await waitFor(() => {
      expect(screen.getAllByText(/Studio Reference Planar Headphones/i).length).toBeGreaterThanOrEqual(1);
    });

    const searchInput = screen.getByPlaceholderText(/Search products, verified lots/i);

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
      expect(screen.getByText('Sort by: Best Match (Relevance)')).toBeInTheDocument();
    });
  });

  it('hides pagination on All Products / All Categories and shows pagination when searching or selecting a category', async () => {
    render(<ProductListPage />);

    // In All Products & All Categories mode: pagination nav bar should NOT exist
    await waitFor(() => {
      expect(screen.getByText('Buy Now Products')).toBeInTheDocument();
      expect(screen.queryByText('Browse verified authentic products with secure buyer protection.')).not.toBeInTheDocument();
      expect(screen.queryByText('Direct Atelier Consignment')).not.toBeInTheDocument();
    });
    expect(screen.queryByRole('navigation', { name: /pagination/i })).not.toBeInTheDocument();

    // Type a specific search keyword and press Enter
    const searchInput = screen.getByPlaceholderText(/Search products, verified lots/i);
    fireEvent.change(searchInput, { target: { value: 'vintage' } });
    fireEvent.keyDown(searchInput, { key: 'Enter', code: 'Enter' });

    // Pagination nav bar SHOULD now be displayed for specific search
    await waitFor(() => {
      expect(screen.getByRole('navigation', { name: /pagination/i })).toBeInTheDocument();
    });

    // Clear search and select a specific category
    fireEvent.change(searchInput, { target: { value: '' } });
    fireEvent.keyDown(searchInput, { key: 'Enter', code: 'Enter' });
    const categoryBtn = screen.getByRole('button', { name: /Haute Horology & Timepieces/i });
    fireEvent.click(categoryBtn);

    // Pagination nav bar SHOULD be displayed for a specific category
    await waitFor(() => {
      expect(screen.getByRole('navigation', { name: /pagination/i })).toBeInTheDocument();
    });

    // Return to All Categories
    const allCategoriesBtn = screen.getByRole('button', { name: /^All Categories/i });
    fireEvent.click(allCategoriesBtn);

    // Pagination nav bar should be removed again
    await waitFor(() => {
      expect(screen.queryByRole('navigation', { name: /pagination/i })).not.toBeInTheDocument();
    });
  });

  it('toggles custom styled sort dropdown and selects a sort option', async () => {
    render(<ProductListPage />);

    const sortBtn = screen.getByRole('button', { name: /Sort products/i });
    expect(sortBtn).toBeInTheDocument();

    // Click to open dropdown
    fireEvent.click(sortBtn);
    expect(sortBtn).toHaveAttribute('aria-expanded', 'true');

    // Click "Price: Low to High" option
    const priceAscOption = screen.getByRole('option', { name: /Price: Low to High/i });
    fireEvent.click(priceAscOption);

    // Dropdown closes and trigger button reflects selected sort option
    expect(sortBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getAllByText('Price: Low to High').length).toBeGreaterThanOrEqual(1);
  });

  it('displays "Sản phẩm liên quan [sản phẩm được tìm kiếm]" when search is active upon pressing Enter', async () => {
    render(<ProductListPage />);

    // Initially search headline is not displayed
    expect(screen.queryByText(/Sản phẩm liên quan/i)).not.toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Search products, verified lots/i);
    // Typing alone does not trigger search
    fireEvent.change(searchInput, { target: { value: 'tai nghe' } });
    expect(screen.queryByText(/Sản phẩm liên quan/i)).not.toBeInTheDocument();

    // Pressing Enter triggers search and displays headline
    fireEvent.keyDown(searchInput, { key: 'Enter', code: 'Enter' });

    await waitFor(() => {
      const heading = screen.getByRole('heading', { level: 1, name: /Sản phẩm liên quan/i });
      expect(heading).toBeInTheDocument();
      expect(heading).toHaveTextContent('tai nghe');
    });

    // Clicking "Xóa tìm kiếm" resets search and hides headline
    const clearBtn = screen.getByRole('button', { name: /Xóa tìm kiếm/i });
    fireEvent.click(clearBtn);

    await waitFor(() => {
      expect(screen.queryByText(/Sản phẩm liên quan/i)).not.toBeInTheDocument();
    });
  });
});
