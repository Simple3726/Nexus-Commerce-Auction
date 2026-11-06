import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProductConfigPanel } from './ProductConfigPanel';
import * as productsApi from '../../api/seller/products';
import * as cartUtils from '../../utils/cart';

vi.mock('../../api/seller/products', () => ({
  getFulfillmentInventory: vi.fn(),
  getProductVariants: vi.fn(),
}));

const mockProductWithVariants = {
  id: 'prod-variants-01',
  name: 'iPhone 15 Pro Max Titanium',
  sku: 'IP15PM-BASE',
  display_price: 30000000,
  original_price: 35000000,
  currency: 'VND',
  rating: 4.9,
  warehouse: 'WH_HANOI',
  variants: [
    {
      id: 'var-black-256',
      sku: 'IP15PM-BLK-256',
      variantName: 'Titan Đen - 256GB',
      price: 31000000,
      status: 'ACTIVE',
      attributes: [
        { name: 'Màu sắc', value: 'Titan Đen' },
        { name: 'Dung lượng', value: '256GB' },
      ],
      images: ['https://example.com/black.jpg'],
    },
    {
      id: 'var-natural-512',
      sku: 'IP15PM-NAT-512',
      variantName: 'Titan Tự Nhiên - 512GB',
      price: 36000000,
      status: 'ACTIVE',
      attributes: [
        { name: 'Màu sắc', value: 'Titan Tự Nhiên' },
        { name: 'Dung lượng', value: '512GB' },
      ],
      images: ['https://example.com/natural.jpg'],
    },
  ],
};

describe('ProductConfigPanel - Variant Selection & Fulfillment Inventory', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    productsApi.getFulfillmentInventory.mockResolvedValue({
      quantity_available: 8,
      warehouse: 'WH_HANOI',
      status: 'IN_STOCK',
    });
  });

  it('renders attribute groups dynamically and displays initial variant details', async () => {
    const onSelectVariant = vi.fn();

    render(
      <ProductConfigPanel
        product={mockProductWithVariants}
        onSelectVariant={onSelectVariant}
      />
    );

    // Attribute group names should be displayed (Màu sắc normalized to Color)
    expect(screen.getByText(/Color/i)).toBeInTheDocument();
    expect(screen.getByText(/Dung lượng/i)).toBeInTheDocument();

    // Attribute option buttons should be rendered
    expect(screen.getByRole('button', { name: 'Titan Đen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Titan Tự Nhiên' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '256GB' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '512GB' })).toBeInTheDocument();

    // Initial variant price (31,000,000 đ)
    expect(screen.getAllByText(/31,000,000/i).length).toBeGreaterThanOrEqual(1);

    // Inventory query was called with initial variant
    await waitFor(() => {
      expect(productsApi.getFulfillmentInventory).toHaveBeenCalledWith('var-black-256');
    });

    // Parent should be notified with initial variant
    expect(onSelectVariant).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'var-black-256' })
    );
  });

  it('switches price and notifies parent when changing attribute selection', async () => {
    const onSelectVariant = vi.fn();

    render(
      <ProductConfigPanel
        product={mockProductWithVariants}
        onSelectVariant={onSelectVariant}
      />
    );

    // Select "Titan Tự Nhiên" and "512GB"
    fireEvent.click(screen.getByRole('button', { name: 'Titan Tự Nhiên' }));
    fireEvent.click(screen.getByRole('button', { name: '512GB' }));

    // Price should now reflect second variant: 36,000,000 đ
    expect(screen.getAllByText(/36,000,000/i).length).toBeGreaterThanOrEqual(1);

    // Inventory queried for second variant
    await waitFor(() => {
      expect(productsApi.getFulfillmentInventory).toHaveBeenCalledWith('var-natural-512');
    });

    // Parent notified of second variant
    expect(onSelectVariant).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'var-natural-512' })
    );
  });

  it('disables Add to Cart and Buy Now buttons when variant is out of stock', async () => {
    productsApi.getFulfillmentInventory.mockResolvedValueOnce({
      quantity_available: 0,
      warehouse: 'WH_HANOI',
      status: 'OUT_OF_STOCK',
    });

    render(<ProductConfigPanel product={mockProductWithVariants} />);

    await waitFor(() => {
      expect(screen.getAllByText(/Out of Stock/i).length).toBeGreaterThan(0);
    });

    // Add to cart button should be disabled
    const [outOfStockBtn] = screen.getAllByRole('button', { name: /Out of Stock/i });
    expect(outOfStockBtn).toBeDisabled();

    // Buy now button should be disabled
    const tempUnavailableBtn = screen.getByRole('button', { name: /Temporarily Out of Stock/i });
    expect(tempUnavailableBtn).toBeDisabled();
  });

  it('adds selected variant details into cart when in stock', async () => {
    const addToCartSpy = vi.spyOn(cartUtils, 'addToCart');

    render(<ProductConfigPanel product={mockProductWithVariants} />);

    await waitFor(() => {
      expect(screen.getByText(/Only 8 left in stock/i)).toBeInTheDocument();
    });

    const addBtn = screen.getByRole('button', { name: /Add to Cart/i });
    fireEvent.click(addBtn);

    expect(addToCartSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'prod-variants-01',
        display_price: 31000000,
      }),
      1,
      expect.objectContaining({
        variantId: 'var-black-256',
        variantName: 'Titan Đen - 256GB',
        price: 31000000,
      })
    );

    // Button remains "Add to Cart" and no Added to Cart banner/animation is displayed
    expect(screen.getByRole('button', { name: /Add to Cart/i })).toBeInTheDocument();
    expect(screen.queryByText('Added to Cart!')).not.toBeInTheDocument();
    expect(screen.queryByText(/item\(s\) added to your cart/i)).not.toBeInTheDocument();
  });

  it('renders Buy now button and only shows low-stock warning when stock <= 10', async () => {
    // When stock is 5 (<= 10)
    productsApi.getFulfillmentInventory.mockResolvedValueOnce({
      quantity_available: 5,
      warehouse: 'WH_MAIN',
      status: 'IN_STOCK',
    });

    const { rerender } = render(<ProductConfigPanel product={mockProductWithVariants} />);

    await waitFor(() => {
      const stockBadge = screen.getByText('Only 5 left in stock');
      expect(stockBadge).toBeInTheDocument();
      // Verifies red text and no border/background container
      expect(stockBadge.closest('div').className).toContain('text-red-600');
      expect(stockBadge.closest('div').className).not.toContain('bg-[#FFF8F5]');
      expect(stockBadge.closest('div').className).not.toContain('border');
    });

    // Verifies "Số lượng" label in front of quantity counter
    expect(screen.getByText('Quantity')).toBeInTheDocument();

    const buyNowBtn = screen.getByRole('button', { name: /Buy now/i });
    expect(buyNowBtn).toBeInTheDocument();
    expect(buyNowBtn.className).toContain('bg-[#E46E2E]');
    expect(buyNowBtn.className).toContain('text-white');

    const addBtn = screen.getByRole('button', { name: /Add to Cart/i });
    expect(addBtn.className).toContain('bg-white');
    expect(addBtn.className).toContain('border-[#E46E2E]');
    expect(addBtn.className).toContain('text-[#E46E2E]');

    // When stock is 25 (> 10)
    productsApi.getFulfillmentInventory.mockResolvedValueOnce({
      quantity_available: 25,
      warehouse: 'WH_MAIN',
      status: 'IN_STOCK',
    });

    rerender(<ProductConfigPanel product={{ ...mockProductWithVariants, id: 'prod-variants-02' }} />);

    await waitFor(() => {
      expect(screen.queryByText(/Only 25 left in stock/i)).not.toBeInTheDocument();
      expect(screen.getByText('In Stock')).toBeInTheDocument();
    });
  });

  it('does not render mock variant options when product has no variants, and renders real product address', async () => {
    const singleProduct = {
      id: 'prod-single-candle-01',
      name: 'Nến Thơm Organic Tinh Dầu Bưởi',
      display_price: 250000,
      currency: 'VND',
      address: '208 Nguyen Huu Canh, Binh Thanh, TP.HCM',
    };

    render(<ProductConfigPanel product={singleProduct} />);

    // Mock color & size buttons should NOT be in the document
    expect(screen.queryByText('Color')).not.toBeInTheDocument();
    expect(screen.queryByText('Size')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Đen' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'M' })).not.toBeInTheDocument();

    // Mock inventory line "In Stock at WH_MAIN" should NOT be present
    expect(screen.queryByText(/WH_MAIN/i)).not.toBeInTheDocument();

    // Real product address should be rendered with location icon
    expect(screen.getByText('208 Nguyen Huu Canh, Binh Thanh, TP.HCM')).toBeInTheDocument();
    expect(screen.getByText('location_on')).toBeInTheDocument();
  });

  it('renders Color and Size labels for products with real apparel variants', async () => {
    const apparelProductWithRealVariants = {
      id: 'prod-apparel-01',
      name: 'Quần Suông Ống Rộng Premium',
      display_price: 350000,
      currency: 'VND',
      address: 'Quận 1, TP. Hồ Chí Minh',
      variants: [
        {
          id: 'v-black-m',
          sku: 'QS-BLK-M',
          variantName: 'Đen - M',
          price: 350000,
          status: 'ACTIVE',
          attributes: [
            { name: 'Màu Sắc', value: 'Đen' },
            { name: 'Kích cỡ', value: 'M' },
          ],
        },
        {
          id: 'v-black-l',
          sku: 'QS-BLK-L',
          variantName: 'Đen - L',
          price: 350000,
          status: 'ACTIVE',
          attributes: [
            { name: 'Màu Sắc', value: 'Đen' },
            { name: 'Kích cỡ', value: 'L' },
          ],
        },
      ],
    };

    render(<ProductConfigPanel product={apparelProductWithRealVariants} />);

    // Labels should be normalized to Color and Size
    expect(screen.getByText('Color')).toBeInTheDocument();
    expect(screen.getByText('Size')).toBeInTheDocument();

    // Real options should be rendered
    expect(screen.getByRole('button', { name: 'Đen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'M' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'L' })).toBeInTheDocument();

    // Real address rendered
    expect(screen.getByText('Quận 1, TP. Hồ Chí Minh')).toBeInTheDocument();
  });

  it('renders rating, review count, and sold count directly above the price', () => {
    const productWithRatingAndSold = {
      id: 'prod-rating-test',
      name: 'Nến Thơm Organic Tinh Dầu Bưởi',
      display_price: 250000,
      rating: 4.5,
      review_count: 11,
      sold_count: 28,
    };

    render(<ProductConfigPanel product={productWithRatingAndSold} />);

    expect(screen.getByText('4.5')).toBeInTheDocument();
    expect(screen.getByText('(11)')).toBeInTheDocument();
    expect(screen.getByText(/28 sold/i)).toBeInTheDocument();
  });
  it('renders dedicated seller view mode when authenticated user has SELLER role', () => {
    localStorage.setItem('nexus_user', JSON.stringify({ id: 'seller-01', role: 'SELLER' }));

    render(<ProductConfigPanel product={mockProductWithVariants} />);

    // Assert seller preview banner and actions
    expect(screen.getByText('Seller View Mode')).toBeInTheDocument();
    expect(screen.getByText('View Only')).toBeInTheDocument();
    expect(
      screen.getByText(/You are viewing this product in Seller Partner mode. Purchasing is disabled for sellers./i)
    ).toBeInTheDocument();
    expect(screen.getByText('Back to Products')).toBeInTheDocument();

    // Assert buyer purchase buttons are NOT present
    expect(screen.queryByRole('button', { name: /Add to Cart/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Buy now/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Increase quantity/i)).not.toBeInTheDocument();
  });

  it('automatically adds single product to cart and navigates to /checkout when clicking Buy now', async () => {
    const buyNowSpy = vi.spyOn(cartUtils, 'buyNowSingleProduct');
    const navMock = vi.fn();
    window.nexusNavigate = navMock;

    const singleProduct = {
      id: '11111111-1111-4111-8111-222222222222',
      name: 'Bàn phím cơ Custom Keychron Q1 Pro Wireless',
      display_price: 4500000,
      currency: 'VND',
      sku: 'KEYCHRON-Q1-PRO',
    };

    render(<ProductConfigPanel product={singleProduct} />);

    const buyNowBtn = screen.getByRole('button', { name: /Buy now/i });
    fireEvent.click(buyNowBtn);

    await waitFor(() => {
      expect(buyNowSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          id: '11111111-1111-4111-8111-222222222222',
          sku: 'KEYCHRON-Q1-PRO',
        }),
        1,
        expect.objectContaining({
          price: 4500000,
          sku: 'KEYCHRON-Q1-PRO',
        })
      );
      expect(navMock).toHaveBeenCalledWith('/checkout');
    });

    delete window.nexusNavigate;
  });
});