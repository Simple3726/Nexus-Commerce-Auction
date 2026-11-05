import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProductCard } from './ProductCard';
import { getCartItems } from '../../utils/cart';

vi.mock('../../api/catalog', async () => {
  const actual = await vi.importActual('../../api/catalog');
  return {
    ...actual,
    getProductVariants: vi.fn(async (id) => {
      if (id === 'prod-2-options') {
        return [
          {
            id: 'var-1',
            sku: 'VAR-BLACK-01',
            variantName: 'Bản Carbon Black - Red Switch',
            price: 4500000,
          },
          {
            id: 'var-2',
            sku: 'VAR-SILVER-02',
            variantName: 'Bản Silver Gray - Brown Switch',
            price: 4650000,
          },
        ];
      }
      return [];
    }),
  };
});

describe('ProductCard - Option Selection on Add to Cart', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  it('directly adds to cart for product without multiple variants', async () => {
    const singleProduct = {
      id: 'prod-single',
      name: 'Nến Thơm Organic Tinh Dầu',
      display_price: 250000,
      currency: 'VND',
      is_auction_enabled: false,
      variant_count: 1,
    };

    render(<ProductCard product={singleProduct} />);

    const addBtn = screen.getByRole('button', { name: /Add to Cart/i });
    fireEvent.click(addBtn);

    await waitFor(() => {
      const items = getCartItems();
      expect(items.length).toBe(1);
      expect(items[0].id).toBe('prod-single');
      expect(screen.getByText('Đã thêm vào giỏ!')).toBeInTheDocument();
    });

    // Modal should not open and page should stay (no navigation)
    expect(screen.queryByText(/Chọn phân loại sản phẩm/i)).not.toBeInTheDocument();
    expect(window.location.pathname).not.toBe('/cart');
  });

  it('prompts option modal when product has 2 options and allows selecting which option to add', async () => {
    const multiOptionProduct = {
      id: 'prod-2-options',
      name: 'Bàn phím cơ Custom Keychron Q1 Pro Wireless',
      display_price: 4500000,
      currency: 'VND',
      is_auction_enabled: false,
      variant_count: 2,
    };

    render(<ProductCard product={multiOptionProduct} />);

    const addBtn = screen.getByRole('button', { name: /Add to Cart/i });
    fireEvent.click(addBtn);

    // Modal should pop up showing both options
    await waitFor(() => {
      expect(screen.getByText('Chọn phân loại sản phẩm')).toBeInTheDocument();
      expect(screen.getByText('Bản Carbon Black - Red Switch')).toBeInTheDocument();
      expect(screen.getByText('Bản Silver Gray - Brown Switch')).toBeInTheDocument();
    });

    // Select Option 2: Bản Silver Gray - Brown Switch
    const option2Btn = screen.getByRole('button', { name: /Bản Silver Gray - Brown Switch/i });
    fireEvent.click(option2Btn);

    // Confirm add to cart
    const confirmAddBtn = screen.getByRole('button', { name: /Thêm vào giỏ hàng/i });
    fireEvent.click(confirmAddBtn);

    await waitFor(() => {
      const items = getCartItems();
      expect(items.length).toBe(1);
      expect(items[0].id).toBe('prod-2-options');
      expect(items[0].variantDescription).toBe('Bản Silver Gray - Brown Switch');
      expect(items[0].price).toBe(4650000);
    });
  });
});

