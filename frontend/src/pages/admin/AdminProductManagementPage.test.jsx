import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import AdminProductManagementPage from './AdminProductManagementPage'
import * as clientModule from '../../api/client'
import * as userApi from '../../api/user'

vi.mock('../../components/layout/AdminHeader', () => ({
  default: ({ activeNav }) => (
    <header data-testid="admin-header" data-active-nav={activeNav}>
      AdminHeader
    </header>
  ),
}))

vi.mock('../../components/layout/AdminFooter', () => ({
  default: () => <footer data-testid="admin-footer">AdminFooter</footer>,
}))

describe('AdminProductManagementPage moderation API & UI standardization', () => {
  const sampleProducts = [
    {
      id: 'prod-uuid-active',
      name: 'Leica M11 Black',
      sku: 'NX-LEICA-01',
      displayPrice: 185000000,
      currency: 'VND',
      status: 'ACTIVE',
      isAuctionEnabled: false,
      category: { name: 'Máy ảnh' },
    },
    {
      id: 'prod-uuid-inactive',
      name: 'Sony Walkman NW-WM1ZM2',
      sku: 'NX-SONY-02',
      displayPrice: 75000000,
      currency: 'VND',
      status: 'INACTIVE',
      isAuctionEnabled: true,
      category: { name: 'Âm thanh' },
    },
    {
      id: 'prod-uuid-draft',
      name: 'Rolex Submariner Vintage',
      sku: 'NX-ROLEX-03',
      displayPrice: 320000000,
      currency: 'VND',
      status: 'DRAFT',
      isAuctionEnabled: true,
      category: { name: 'Đồng hồ' },
    },
  ]

  beforeEach(() => {
    vi.restoreAllMocks()
    window.history.replaceState({}, '', '/admin/products')
  })

  afterEach(() => {
    window.history.replaceState({}, '', '/admin/products')
  })

  it('calls ProductModerationController hide/unhide endpoints and DELETE /products/:id', async () => {
    const requestSpy = vi.spyOn(clientModule, 'request').mockImplementation(async (url, opts = {}) => {
      if (url.startsWith('/products?')) {
        return { data: { items: sampleProducts, pagination: { total_pages: 1 } } }
      }
      if (url === '/admin/products/prod-uuid-active/hide' && opts.method === 'POST') {
        return { data: { productId: 'prod-uuid-active', hidden: true } }
      }
      if (url === '/admin/products/prod-uuid-active/unhide' && opts.method === 'POST') {
        return { data: { productId: 'prod-uuid-active', hidden: false } }
      }
      if (url === '/admin/products/prod-uuid-inactive/unhide' && opts.method === 'POST') {
        return { data: { productId: 'prod-uuid-inactive', hidden: false } }
      }
      if (url === '/admin/products/prod-uuid-draft/unhide' && opts.method === 'POST') {
        return { data: { productId: 'prod-uuid-draft', hidden: false } }
      }
      if (url === '/products/prod-uuid-active' && opts.method === 'DELETE') {
        return { data: null }
      }
      return { data: {} }
    })

    render(<AdminProductManagementPage />)

    expect(await screen.findByText('Leica M11 Black')).toBeInTheDocument()
    expect(screen.getByText('Sony Walkman NW-WM1ZM2')).toBeInTheDocument()

    // Click Tạm Khóa Sản Phẩm (hide) on active Leica product
    const hideBtns = screen.getAllByTitle('Tạm Khóa Sản Phẩm')
    fireEvent.click(hideBtns[0])
    await waitFor(() => {
      expect(requestSpy).toHaveBeenCalledWith(
        '/admin/products/prod-uuid-active/hide',
        expect.objectContaining({ method: 'POST' })
      )
    })

    // Click Kích Hoạt / Mở Khóa (unhide) on inactive Sony Walkman (now 2nd button because Leica toggled to inactive)
    const unhideBtns = screen.getAllByTitle('Kích Hoạt / Mở Khóa')
    expect(unhideBtns.length).toBe(2)
    fireEvent.click(unhideBtns[1])
    await waitFor(() => {
      expect(requestSpy).toHaveBeenCalledWith(
        '/admin/products/prod-uuid-inactive/unhide',
        expect.objectContaining({ method: 'POST' })
      )
    })

    // Open delete confirmation and confirm DELETE
    const deleteBtns = screen.getAllByTitle('Xóa Sản Phẩm')
    fireEvent.click(deleteBtns[0])
    expect(screen.getByText('Xác Nhận Xóa Sản Phẩm')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Xóa Vĩnh Viễn/i }))

    await waitFor(() => {
      expect(requestSpy).toHaveBeenCalledWith('/products/prod-uuid-active', { method: 'DELETE' })
      expect(screen.queryByText('Leica M11 Black')).not.toBeInTheDocument()
    })
  })

  it('syncs filters with URL query parameters from Navbar (?status=draft, ?type=fixed) and popstate', async () => {
    window.history.replaceState({}, '', '/admin/products?status=draft')

    vi.spyOn(clientModule, 'request').mockResolvedValue({
      data: { items: sampleProducts, pagination: { total_pages: 1 } },
    })

    render(<AdminProductManagementPage />)

    expect(await screen.findByText('Rolex Submariner Vintage')).toBeInTheDocument()
    expect(screen.queryByText('Leica M11 Black')).not.toBeInTheDocument()
    expect(screen.queryByText('Sony Walkman NW-WM1ZM2')).not.toBeInTheDocument()
    expect(screen.getByTestId('admin-header')).toHaveAttribute('data-active-nav', 'products_draft')

    // Simulate clicking "Sản Phẩm Bán Thường" in Navbar (/admin/products?type=fixed)
    window.history.pushState({}, '', '/admin/products?type=fixed')
    fireEvent(window, new PopStateEvent('popstate'))

    await waitFor(() => {
      expect(screen.getByText('Leica M11 Black')).toBeInTheDocument()
      expect(screen.queryByText('Rolex Submariner Vintage')).not.toBeInTheDocument()
      expect(screen.getByTestId('admin-header')).toHaveAttribute('data-active-nav', 'products_fixed')
    })
  })

  it('supports custom Shadcn Select dropdowns, WCAG attributes, and dynamic pagination', async () => {
    const manyProducts = Array.from({ length: 15 }, (_, idx) => ({
      id: `prod-${idx + 1}`,
      name: `Sản phẩm Test ${idx + 1}`,
      sku: `NX-SKU-${String(idx + 1).padStart(2, '0')}`,
      displayPrice: (idx + 1) * 1000000,
      currency: 'VND',
      status: 'ACTIVE',
      isAuctionEnabled: idx % 2 === 1,
      category: { name: idx % 2 === 0 ? 'Máy ảnh' : 'Đồng hồ' },
    }))

    vi.spyOn(clientModule, 'request').mockResolvedValue({
      data: { items: manyProducts, pagination: { total_pages: 1 } },
    })

    const { container } = render(<AdminProductManagementPage />)

    expect(await screen.findByText('Sản phẩm Test 1')).toBeInTheDocument()
    expect(screen.queryByText('Sản phẩm Test 11')).not.toBeInTheDocument()

    // Check WCAG table & lazy image attributes
    const table = screen.getByRole('table', { name: /Bảng danh sách sản phẩm toàn sàn/i })
    expect(table).toBeInTheDocument()
    const firstImg = container.querySelector('tbody img')
    expect(firstImg).toHaveAttribute('loading', 'lazy')

    // Check pagination navigation
    const page2Btn = screen.getByRole('button', { name: 'Trang 2' })
    fireEvent.click(page2Btn)

    await waitFor(() => {
      expect(screen.getByText('Sản phẩm Test 11')).toBeInTheDocument()
      expect(screen.queryByText('Sản phẩm Test 1')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Trang 2' })).toHaveAttribute('aria-current', 'page')
    })

    // Test changing rowsPerPage via Shadcn Select to 25
    const rowsSelectContainer = container.querySelector('#rows-per-page-select')?.closest('[data-slot="select"]')
    const rowsTrigger = rowsSelectContainer?.querySelector('[data-slot="select-trigger"]')
    fireEvent.click(rowsTrigger)
    const option25 = Array.from(rowsSelectContainer.querySelectorAll('[data-slot="select-item"]')).find((el) =>
      el.textContent.includes('25 dòng')
    )
    fireEvent.click(option25)

    await waitFor(() => {
      expect(screen.getByText('Sản phẩm Test 1')).toBeInTheDocument()
      expect(screen.getByText('Sản phẩm Test 15')).toBeInTheDocument()
    })

    // Test filtering via Status Shadcn Select
    const statusSelectContainer = container.querySelector('#product-status-filter')?.closest('[data-slot="select"]')
    const statusTrigger = statusSelectContainer?.querySelector('[data-slot="select-trigger"]')
    fireEvent.click(statusTrigger)
    const optionInactive = Array.from(statusSelectContainer.querySelectorAll('[data-slot="select-item"]')).find((el) =>
      el.textContent.includes('Tạm ngưng / Khóa')
    )
    fireEvent.click(optionInactive)

    await waitFor(() => {
      expect(screen.getByText('Không tìm thấy sản phẩm phù hợp với bộ lọc.')).toBeInTheDocument()
    })
  })

  it('enriches seller_id with real store and seller names via getPublicUserProfile', async () => {
    const productWithSellerId = {
      id: 'prod-uuid-seller',
      name: 'Áo Phông Ba Lỗ Nam',
      sku: 'NX-03A05F35',
      displayPrice: 250000,
      currency: 'VND',
      status: 'ACTIVE',
      isAuctionEnabled: false,
      seller_id: 'e0965cb3-0e3f-49b9-acd7-b4ecf79b0c2d',
      category: { name: 'Áo Thun' },
    }

    vi.spyOn(clientModule, 'request').mockResolvedValue({
      data: { items: [productWithSellerId], pagination: { total_pages: 1 } },
    })
    vi.spyOn(userApi, 'getPublicUserProfile').mockResolvedValue({
      id: 'e0965cb3-0e3f-49b9-acd7-b4ecf79b0c2d',
      store_name: 'Thời Trang Đẹp',
      full_name: 'Nguyễn Đức Thắng',
    })

    render(<AdminProductManagementPage />)

    expect(await screen.findByText('Thời Trang Đẹp')).toBeInTheDocument()
    expect(screen.getByText('Nguyễn Đức Thắng')).toBeInTheDocument()
    expect(screen.queryByText('Người bán #e0965cb3')).not.toBeInTheDocument()
  })
})

