import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProductListPage } from './ProductListPage';

describe('ProductListPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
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

    // Type "vin tage" with space (the exact case Thang mentioned)
    fireEvent.change(searchInput, { target: { value: 'vin tage' } });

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
      expect(screen.getByText('All Products')).toBeInTheDocument();
    });

    // Click "Haute Horology & Timepieces" category button
    const categoryBtn = screen.getByRole('button', { name: /Haute Horology & Timepieces/i });
    fireEvent.click(categoryBtn);

    // Active pill should appear
    await waitFor(() => {
      expect(screen.getByText(/Category: cat_01/i)).toBeInTheDocument();
    });
  });
});
