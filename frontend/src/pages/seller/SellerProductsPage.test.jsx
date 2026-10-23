import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { SellerProductsPage } from './SellerProductsPage'

describe('SellerProductsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders products management hub title and metric statistics', () => {
    render(<SellerProductsPage />)

    expect(screen.getByText('Quản lý Sản phẩm')).toBeInTheDocument()
    expect(screen.getByText('Tổng sản phẩm')).toBeInTheDocument()
    expect(screen.getAllByText('Đang bán').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Đang đấu giá').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Sắp hết hàng').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Hết hàng').length).toBeGreaterThan(0)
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

    // Click on "Đang đấu giá" tab
    const auctionTab = screen.getByRole('button', { name: /Đang đấu giá/i })
    fireEvent.click(auctionTab)

    // Auction product should be visible
    expect(
      screen.getByText('Rolex Submariner Date Ref. 126610LN')
    ).toBeInTheDocument()
    // Non-auction product should not be visible
    expect(
      screen.queryByText('Keychron Q1 Pro Custom Wireless Keyboard')
    ).not.toBeInTheDocument()

    // Click on "Hết hàng" tab with exact regex match
    const outOfStockTab = screen.getByRole('button', { name: /^Hết hàng/i })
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
      /Tìm theo tên sản phẩm, mã SKU/i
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
    const activeButtons = screen.getAllByTitle(/Click để chuyển thành Bản nháp/i)
    expect(activeButtons.length).toBeGreaterThan(0)

    // Click to toggle status of first active product
    fireEvent.click(activeButtons[0])

    // Should now show toast or status changed
    expect(
      screen.getAllByTitle(/Click để kích hoạt Đang bán/i).length
    ).toBeGreaterThan(0)
  })

  it('opens delete confirmation modal and confirms product deletion', () => {
    render(<SellerProductsPage />)

    // Find delete button
    const deleteButtons = screen.getAllByTitle('Xóa sản phẩm')
    expect(deleteButtons.length).toBeGreaterThan(0)

    // Click delete on first product
    fireEvent.click(deleteButtons[0])

    // Modal should appear
    expect(screen.getByText('Xác nhận xóa sản phẩm?')).toBeInTheDocument()
    expect(screen.getByText('Đồng ý xóa')).toBeInTheDocument()

    // Confirm deletion
    fireEvent.click(screen.getByText('Đồng ý xóa'))

    // Modal should close
    expect(screen.queryByText('Xác nhận xóa sản phẩm?')).not.toBeInTheDocument()
  })
})
