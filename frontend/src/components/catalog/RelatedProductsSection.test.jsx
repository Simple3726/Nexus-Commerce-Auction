import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { RelatedProductsSection } from './RelatedProductsSection';
import * as catalogApi from '../../api/catalog';

describe('RelatedProductsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockCurrentProduct = {
    id: 'prod-current-123',
    name: 'Bàn phím cơ Custom Keychron Q1 Pro Wireless',
    category: { id: 'cat-keyboards', name: 'Bàn phím cơ' },
  };

  const mockRelatedProducts = [
    {
      id: 'prod-related-1',
      name: 'Chuột công thái học Keychron M6',
      display_price: 1200000,
      currency: 'VND',
      category: { id: 'cat-keyboards', name: 'Bàn phím cơ' },
    },
    {
      id: 'prod-related-2',
      name: 'Set Keycap PBT Dye-Sub Retro',
      display_price: 650000,
      currency: 'VND',
      category: { id: 'cat-keyboards', name: 'Bàn phím cơ' },
    },
    {
      id: 'prod-current-123', // Same as current product, should be filtered out
      name: 'Bàn phím cơ Custom Keychron Q1 Pro Wireless',
      display_price: 4500000,
      currency: 'VND',
      category: { id: 'cat-keyboards', name: 'Bàn phím cơ' },
    },
  ];

  it('renders section title, "Xem tất cả" link, and shows skeleton loader while fetching data', () => {
    // Return a pending promise to inspect skeleton loading state
    vi.spyOn(catalogApi, 'getProducts').mockReturnValue(new Promise(() => {}));

    render(<RelatedProductsSection currentProduct={mockCurrentProduct} />);

    expect(screen.getByText('Sản phẩm liên quan')).toBeInTheDocument();
    expect(screen.getByText('Xem tất cả')).toBeInTheDocument();

    // Verify skeleton elements are present
    const skeleton = screen.getByTestId('related-products-skeleton');
    expect(skeleton).toBeInTheDocument();
    expect(skeleton.querySelectorAll('.animate-pulse').length).toBe(4);
  });

  it('renders related products grid after successful load and filters out current product', async () => {
    vi.spyOn(catalogApi, 'getProducts').mockResolvedValue({
      success: true,
      data: {
        items: mockRelatedProducts,
      },
    });

    render(<RelatedProductsSection currentProduct={mockCurrentProduct} />);

    // Wait until skeleton disappears and grid is rendered
    await waitFor(() => {
      expect(screen.queryByTestId('related-products-skeleton')).not.toBeInTheDocument();
    });

    expect(screen.getByTestId('related-products-grid')).toBeInTheDocument();
    expect(screen.getByText('Chuột công thái học Keychron M6')).toBeInTheDocument();
    expect(screen.getByText('Set Keycap PBT Dye-Sub Retro')).toBeInTheDocument();

    // Product with id 'prod-current-123' must be filtered out
    expect(screen.getAllByRole('article').length).toBe(2);
  });

  it('falls back to mock product items when API throws an error', async () => {
    vi.spyOn(catalogApi, 'getProducts').mockRejectedValue(new Error('Network failure'));

    render(<RelatedProductsSection currentProduct={mockCurrentProduct} />);

    await waitFor(() => {
      expect(screen.queryByTestId('related-products-skeleton')).not.toBeInTheDocument();
    });

    // Successfully recovers and renders products from fallback
    expect(screen.getByTestId('related-products-grid')).toBeInTheDocument();
  });
});
