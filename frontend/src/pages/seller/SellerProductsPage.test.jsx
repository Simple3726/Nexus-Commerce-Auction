import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { SellerProductsPage } from './SellerProductsPage'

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
})
