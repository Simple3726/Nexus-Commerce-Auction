import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { SellerProductsPage } from './SellerProductsPage'

const { FIXTURE_PRODUCTS } = vi.hoisted(() => ({
  FIXTURE_PRODUCTS: [
    {
      id: 'prod-001',
      name: 'Rolex Submariner Date Ref. 126610LN',
      sku: 'NX-SUB-126610',
      category: 'Haute Horology',
      condition: 'USED',
      displayPrice: 350000000,
      compareAtPrice: 380000000,
      stock: 2,
      lowStockThreshold: 5,
      status: 'ACTIVE',
      isAuctionEnabled: true,
      currentBid: 355000000,
      bidCount: 12,
      thumbnail: 'https://images.unsplash.com/photo-1524805444758-089113d48a6d',
      salesCount: 4,
      createdAt: '2026-09-15T08:30:00Z',
      rating: 5.0,
    },
    {
      id: 'prod-002',
      name: 'Keychron Q1 Pro Custom Wireless Keyboard',
      sku: 'NX-Q1PRO-WHT',
      category: 'Keyboards',
      condition: 'NEW',
      displayPrice: 4900000,
      compareAtPrice: 5200000,
      stock: 0,
      lowStockThreshold: 5,
      status: 'ACTIVE',
      isAuctionEnabled: false,
      currentBid: null,
      bidCount: 0,
      thumbnail: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3',
      salesCount: 19,
      createdAt: '2026-09-18T10:15:00Z',
      rating: 4.8,
    },
  ],
}))

vi.mock('../../api/seller/products', () => ({
  getSellerProducts: vi.fn().mockImplementation(() => Promise.resolve([...FIXTURE_PRODUCTS])),
  getStoredSellerProducts: vi.fn().mockReturnValue([...FIXTURE_PRODUCTS]),
  updateStoredSellerProduct: vi.fn().mockResolvedValue({}),
  deleteStoredSellerProduct: vi.fn().mockResolvedValue({}),
  resetStoredSellerProducts: vi.fn().mockReturnValue([...FIXTURE_PRODUCTS]),
  getProductVariants: vi.fn().mockResolvedValue([
    {
      id: 'var-101',
      sku: 'NX-SUB-126610-BLK',
      variantName: 'Rolex Submariner - Black Dial',
      price: 350000000,
      status: 'ACTIVE',
      attributes: [{ name: 'Dial Color', value: 'Black' }],
    },
  ]),
  createProductVariant: vi.fn().mockResolvedValue({ id: 'var-new' }),
  updateProductVariant: vi.fn().mockResolvedValue({ success: true }),
  deleteProductVariant: vi.fn().mockResolvedValue({ success: true }),
}))

describe('SellerProductsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders products management hub title and metric statistics', () => {
    render(<SellerProductsPage />)

    expect(screen.getByText('Product Management')).toBeInTheDocument()
    expect(screen.getByText('Total Products')).toBeInTheDocument()
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0)
    expect(screen.getAllByText('In Auction').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Low Stock').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Out of Stock').length).toBeGreaterThan(0)
  })

  it('renders products table with mock products and SKUs on current page', () => {
    render(<SellerProductsPage />)

    expect(
      screen.getByText('Rolex Submariner Date Ref. 126610LN')
    ).toBeInTheDocument()
    expect(screen.getByText('NX-SUB-126610')).toBeInTheDocument()
    expect(
      screen.getByText('Keychron Q1 Pro Custom Wireless Keyboard')
    ).toBeInTheDocument()
    expect(screen.getByText('NX-Q1PRO-WHT')).toBeInTheDocument()
  })

  it('filters products by clicking status tabs', () => {
    render(<SellerProductsPage />)

    // Click on "In Auction" tab
    const auctionTab = screen.getByRole('button', { name: /In Auction/i })
    fireEvent.click(auctionTab)

    // Auction product should be visible
    expect(
      screen.getByText('Rolex Submariner Date Ref. 126610LN')
    ).toBeInTheDocument()
    // Non-auction product should not be visible
    expect(
      screen.queryByText('Keychron Q1 Pro Custom Wireless Keyboard')
    ).not.toBeInTheDocument()

    // Click on "Out of Stock" tab with exact regex match
    const outOfStockTab = screen.getByRole('button', { name: /^Out of Stock/i })
    fireEvent.click(outOfStockTab)

    expect(
      screen.getByText('Keychron Q1 Pro Custom Wireless Keyboard')
    ).toBeInTheDocument()
    expect(
      screen.queryByText('Rolex Submariner Date Ref. 126610LN')
    ).not.toBeInTheDocument()
  })

  it('filters products using the search input', () => {
    render(<SellerProductsPage />)

    const searchInput = screen.getByPlaceholderText(
      /Search by product name, SKU/i
    )

    // Search for "Rolex"
    fireEvent.change(searchInput, { target: { value: 'Rolex' } })

    expect(
      screen.getByText('Rolex Submariner Date Ref. 126610LN')
    ).toBeInTheDocument()
    expect(
      screen.queryByText('Keychron Q1 Pro Custom Wireless Keyboard')
    ).not.toBeInTheDocument()
  })

  it('toggles product status between active and draft', () => {
    render(<SellerProductsPage />)

    // Find status buttons
    const activeButtons = screen.getAllByTitle(/Click to set to Draft/i)
    expect(activeButtons.length).toBeGreaterThan(0)

    // Click to toggle status of first active product
    fireEvent.click(activeButtons[0])

    // Should now show toast or status changed
    expect(
      screen.getAllByTitle(/Click to set to Active/i).length
    ).toBeGreaterThan(0)
  })

  it('opens delete confirmation modal and confirms product deletion', () => {
    render(<SellerProductsPage />)

    // Find delete button
    const deleteButtons = screen.getAllByTitle('Delete product')
    expect(deleteButtons.length).toBeGreaterThan(0)

    // Click delete on first product
    fireEvent.click(deleteButtons[0])

    // Modal should appear
    expect(screen.getByText('Confirm deleting product?')).toBeInTheDocument()
    expect(screen.getByText('Confirm Delete')).toBeInTheDocument()

    // Confirm deletion
    fireEvent.click(screen.getByText('Confirm Delete'))

    // Modal should close
    expect(screen.queryByText('Confirm deleting product?')).not.toBeInTheDocument()
  })

  it('triggers editing existing product when clicking pencil edit button', () => {
    const pushStateSpy = vi.spyOn(window.history, 'pushState')
    render(<SellerProductsPage />)

    const editButtons = screen.getAllByTitle('Edit product')
    expect(editButtons.length).toBeGreaterThan(0)

    fireEvent.click(editButtons[0])
    expect(pushStateSpy).toHaveBeenCalledWith(
      {},
      '',
      expect.stringMatching(/\/seller\/product\/create\?id=prod-.*&mode=edit/)
    )
  })

  it('renders variant count badge and expands accordion row to show variants sub-table', () => {
    render(<SellerProductsPage />)

    // Variant count badges should be rendered
    const variantBadges = screen.getAllByText(/phân loại/i)
    expect(variantBadges.length).toBeGreaterThan(0)

    // Click "Xem biến thể" button
    const toggleButtons = screen.getAllByRole('button', { name: /Xem biến thể/i })
    expect(toggleButtons.length).toBeGreaterThan(0)
    fireEvent.click(toggleButtons[0])

    // Accordion should expand and show sub-table
    expect(screen.getByText(/Danh sách biến thể của/i)).toBeInTheDocument()
    expect(screen.getByText('Tồn kho ban đầu')).toBeInTheDocument()

    // Clicking again collapses
    const collapseButton = screen.getByRole('button', { name: /Thu gọn/i })
    fireEvent.click(collapseButton)
    expect(screen.queryByText(/Danh sách biến thể của/i)).not.toBeInTheDocument()
  })

  it('opens manage variants modal when clicking tune icon button', () => {
    render(<SellerProductsPage />)

    const manageButtons = screen.getAllByTitle('Quản lý biến thể (Variants)')
    expect(manageButtons.length).toBeGreaterThan(0)

    fireEvent.click(manageButtons[0])

    expect(screen.getByText('Quản lý Biến thể sản phẩm')).toBeInTheDocument()
    expect(screen.getByText('+ Thêm biến thể mới')).toBeInTheDocument()
  })
})

