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

    // Attribute group names should be displayed (Màu sắc)
    expect(screen.getByText(/Màu sắc/i)).toBeInTheDocument();
    expect(screen.getByText(/Dung lượng/i)).toBeInTheDocument();

    // Attribute option buttons should be rendered
    expect(screen.getByRole('button', { name: 'Titan Đen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Titan Tự Nhiên' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '256GB' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '512GB' })).toBeInTheDocument();

    // Initial variant price (31,000,000 đ)
    expect(screen.getAllByText(/31[.,]000[.,]000/i).length).toBeGreaterThanOrEqual(1);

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
    expect(screen.getAllByText(/36[.,]000[.,]000/i).length).toBeGreaterThanOrEqual(1);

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
    productsApi.getFulfillmentInventory.mockResolvedValue({
      quantity_available: 0,
      warehouse: 'WH_HANOI',
      status: 'OUT_OF_STOCK',
    });

    render(<ProductConfigPanel product={mockProductWithVariants} />);

    await waitFor(() => {
      expect(screen.getAllByText(/Hết hàng/i).length).toBeGreaterThan(0);
    });

    // Add to cart button should be disabled
    const [outOfStockBtn] = screen.getAllByRole('button', { name: /Hết hàng/i });
    expect(outOfStockBtn).toBeDisabled();

    // Buy now button should be disabled
    const tempUnavailableBtn = screen.getByRole('button', { name: /Tạm thời hết hàng/i });
    expect(tempUnavailableBtn).toBeDisabled();
  });

  it('adds selected variant details into cart when in stock', async () => {
    const addToCartSpy = vi.spyOn(cartUtils, 'addToCart');

    render(<ProductConfigPanel product={mockProductWithVariants} />);

    await waitFor(() => {
      expect(screen.getByText(/Chỉ còn 8 sản phẩm/i)).toBeInTheDocument();
    });

    const addBtn = screen.getByRole('button', { name: /Thêm vào giỏ hàng/i });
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

    // Button remains "Thêm vào giỏ hàng"
    expect(screen.getByRole('button', { name: /Thêm vào giỏ hàng/i })).toBeInTheDocument();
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
      const stockBadge = screen.getByText('Chỉ còn 5 sản phẩm trong kho');
      expect(stockBadge).toBeInTheDocument();
      // Verifies red text and no border/background container
      expect(stockBadge.closest('div').className).toContain('text-red-600');
      expect(stockBadge.closest('div').className).not.toContain('bg-[#FFF8F5]');
      expect(stockBadge.closest('div').className).not.toContain('border');
    });

    // Verifies "Số lượng" label in front of quantity counter
    expect(screen.getByText('Số lượng')).toBeInTheDocument();

    const buyNowBtn = screen.getByRole('button', { name: /Mua ngay/i });
    expect(buyNowBtn).toBeInTheDocument();
    expect(buyNowBtn.className).toContain('bg-[#E46E2E]');
    expect(buyNowBtn.className).toContain('text-white');

    const addBtn = screen.getByRole('button', { name: /Thêm vào giỏ hàng/i });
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
      expect(screen.queryByText(/Chỉ còn 25 sản phẩm/i)).not.toBeInTheDocument();
      expect(screen.queryByText('Còn hàng')).not.toBeInTheDocument();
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
    expect(screen.queryByText('Màu sắc')).not.toBeInTheDocument();
    expect(screen.queryByText('Kích cỡ')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Đen' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'M' })).not.toBeInTheDocument();

    // Mock inventory line "In Stock at WH_MAIN" should NOT be present
    expect(screen.queryByText(/WH_MAIN/i)).not.toBeInTheDocument();

    // Real product address should be rendered with location icon
    expect(screen.getByText('208 Nguyen Huu Canh, Binh Thanh, TP.HCM')).toBeInTheDocument();
    expect(screen.getByText('location_on')).toBeInTheDocument();
  });

  it('renders Màu sắc and Kích cỡ labels for products with real apparel variants', async () => {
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

    // Labels should be normalized to Màu sắc and Kích cỡ
    expect(screen.getByText('Màu sắc')).toBeInTheDocument();
    expect(screen.getByText('Kích cỡ')).toBeInTheDocument();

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
    expect(screen.getByText(/Đã bán 28/i)).toBeInTheDocument();
  });
  it('renders dedicated seller view mode when authenticated user has SELLER role and owns the product', () => {
    localStorage.setItem('nexus_user', JSON.stringify({ id: 'seller-01', role: 'SELLER' }));

    render(<ProductConfigPanel product={{ ...mockProductWithVariants, seller_id: 'seller-01' }} />);

    // Assert seller owner banner and actions
    expect(screen.getByText('Sản phẩm của bạn')).toBeInTheDocument();
    expect(screen.getByText('Chủ sở hữu')).toBeInTheDocument();
    expect(
      screen.getByText(/Đây là sản phẩm do bạn đăng bán. Bạn không thể tự mua sản phẩm của chính mình./i)
    ).toBeInTheDocument();
    expect(screen.getByText('Quay lại Sản phẩm')).toBeInTheDocument();

    // Assert buyer purchase buttons are NOT present for own product
    expect(screen.queryByRole('button', { name: /Thêm vào giỏ hàng/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mua ngay/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Tăng số lượng/i)).not.toBeInTheDocument();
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

    const buyNowBtn = screen.getByRole('button', { name: /Mua ngay/i });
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

  it('disables cart and buy buttons and shows 0 quantity when product is out of stock via stock_quantity or status', () => {
    const oosProduct = {
      id: 'prod-oos-sonnet',
      name: 'Bàn phím cơ Custom Mode Sonnet 75 High-End',
      display_price: 8500000,
      stock_quantity: 0,
      status: 'OUT_OF_STOCK',
    };

    const { rerender } = render(<ProductConfigPanel product={oosProduct} />);

    expect(screen.getAllByText('Hết hàng').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Tạm thời hết hàng')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Thêm vào giỏ hàng/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mua ngay/i })).not.toBeInTheDocument();

    const inStockProductWithStaleTotal = {
      id: '30000001-0000-4000-8000-000000000001',
      name: 'Bàn phím cơ Keychron Q1 Pro Wireless CNC Nhôm',
      display_price: 4500000,
      status: 'ACTIVE',
      total_stock: 0,
      variants: [
        {
          id: '1b9387e0-d93f-4f89-b75d-c3f2e97247ab',
          sku: 'SKU-30000001-4353d1-V1',
          variant_name: 'Phiên bản Tiêu chuẩn (Standard)',
          price: 4500000,
          status: 'ACTIVE',
          stock_quantity: 99,
        },
      ],
    };

    rerender(<ProductConfigPanel product={inStockProductWithStaleTotal} />);

    expect(screen.queryByText('Tạm thời hết hàng')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Thêm vào giỏ hàng/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Mua ngay/i })).toBeEnabled();
  });

  it('disables out-of-stock variant buttons and auto-selects the first available in-stock variant', () => {
    const mixedStockProduct = {
      id: '30000001-0000-4000-8000-000000000002',
      name: 'Bàn phím cơ Custom Mode Sonnet 75% High-End',
      display_price: 12500000,
      status: 'ACTIVE',
      variants: [
        {
          id: 'e542f339-c3f1-4c5f-9054-04b9f4ae61b9',
          sku: 'SKU-30000001-19a482-V2',
          variantName: 'Phiên bản Nâng cấp (Special Edition)',
          price: 14375000,
          status: 'ACTIVE',
          stock_quantity: 0,
        },
        {
          id: 'e02acd9f-6c28-442b-93d6-d79326f3fe55',
          sku: 'SKU-30000001-7abf08-V1',
          variantName: 'Phiên bản Tiêu chuẩn (Standard)',
          price: 12500000,
          status: 'ACTIVE',
          stock_quantity: 1,
        },
      ],
    };

    render(<ProductConfigPanel product={mixedStockProduct} />);

    const oosVariantBtn = screen.getByRole('button', { name: 'Phiên bản Nâng cấp (Special Edition)' });
    const inStockVariantBtn = screen.getByRole('button', { name: 'Phiên bản Tiêu chuẩn (Standard)' });

    expect(oosVariantBtn).toBeDisabled();
    expect(inStockVariantBtn).toBeEnabled();
    expect(screen.getByText('Chỉ còn 1 sản phẩm trong kho')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Thêm vào giỏ hàng/i })).toBeEnabled();

    // Clicking disabled out-of-stock variant does not switch to it
    fireEvent.click(oosVariantBtn);
    expect(screen.getByText('Chỉ còn 1 sản phẩm trong kho')).toBeInTheDocument();
  });

  it('prefers in-stock variant by default when first variant has 0 stock, and avoids placeholder NX- SKU lookup', async () => {
    productsApi.getFulfillmentInventory.mockResolvedValue({
      quantity_available: 1,
      warehouse: 'WH_MAIN',
      status: 'IN_STOCK',
    });

    const multiVariantProduct = {
      id: '30000001-0000-4000-8000-000000000001',
      name: 'Bàn phím cơ Keychron Q1 Pro Wireless CNC Nhôm',
      sku: 'NX-30000001',
      display_price: 4850000,
      variants: [
        {
          id: 'var-v1-oos',
          sku: 'SKU-30000001-V1',
          variantName: 'Tiêu chuẩn',
          price: 4850000,
          status: 'ACTIVE',
          initialStock: 0,
          attributes: [{ name: 'Phiên bản', value: 'Tiêu chuẩn' }],
        },
        {
          id: 'var-v2-instock',
          sku: 'SKU-30000001-V2',
          variantName: 'Nâng cấp',
          price: 5250000,
          status: 'ACTIVE',
          initialStock: 1,
          attributes: [{ name: 'Phiên bản', value: 'Nâng cấp' }],
        },
      ],
    };

    const onStockStatusChange = vi.fn();
    render(
      <ProductConfigPanel
        product={multiVariantProduct}
        onStockStatusChange={onStockStatusChange}
      />
    );

    await waitFor(() => {
      expect(productsApi.getFulfillmentInventory).toHaveBeenCalledWith('var-v2-instock');
    });
    expect(screen.getByRole('button', { name: /Thêm vào giỏ hàng/i })).not.toBeDisabled();
    expect(onStockStatusChange).toHaveBeenLastCalledWith(false);
  });

  it('uses product.id instead of generated NX-xxxxxxxx placeholder sku when querying fulfillment inventory', async () => {
    productsApi.getFulfillmentInventory.mockResolvedValue({
      quantity_available: 12,
      warehouse: 'WH_MAIN',
      status: 'IN_STOCK',
    });

    render(
      <ProductConfigPanel
        product={{
          id: '30000001-0000-4000-8000-000000000003',
          name: 'Chuột Logitech G Pro X Superlight 2',
          sku: 'NX-30000001',
          display_price: 3690000,
        }}
      />
    );

    await waitFor(() => {
      expect(productsApi.getFulfillmentInventory).toHaveBeenCalledWith(
        '30000001-0000-4000-8000-000000000003'
      );
    });
  });

  it('hides inline quantity on mobile and opens bottom sheet with variants and quantity on Thêm vào giỏ hàng click', () => {
    const originalInnerWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 375,
    });

    try {
      render(<ProductConfigPanel product={mockProductWithVariants} />);

      const inlineQuantityLabel = screen.getByText('Số lượng');
      expect(inlineQuantityLabel.closest('div').className).toContain('hidden sm:flex');

      const addBtn = screen.getByRole('button', { name: /Thêm vào giỏ hàng/i });
      fireEvent.click(addBtn);

      expect(cartUtils.addToCart).not.toHaveBeenCalled();

      const sheetDialog = screen.getByRole('dialog', { name: /Chọn phân loại và số lượng/i });
      expect(sheetDialog).toBeInTheDocument();
      expect(screen.getByTestId('mobile-sheet-variant-group-Màu sắc')).toBeInTheDocument();
      expect(screen.getByTestId('mobile-sheet-variant-group-Dung lượng')).toBeInTheDocument();

      const confirmBtn = screen.getByRole('button', { name: /Xác nhận thêm vào giỏ hàng/i });
      fireEvent.click(confirmBtn);

      expect(cartUtils.addToCart).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('dialog', { name: /Chọn phân loại và số lượng/i })).not.toBeInTheDocument();
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        writable: true,
        configurable: true,
        value: originalInnerWidth,
      });
    }
  });
});