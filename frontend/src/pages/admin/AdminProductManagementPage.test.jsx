import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import AdminProductManagementPage from './AdminProductManagementPage'
import * as clientModule from '../../api/client'

vi.mock('../../components/layout/AdminHeader', () => ({
  default: () => <header data-testid="admin-header">AdminHeader</header>,
}))

vi.mock('../../components/layout/AdminFooter', () => ({
  default: () => <footer data-testid="admin-footer">AdminFooter</footer>,
}))

describe('AdminProductManagementPage moderation API integration', () => {
  const sampleProducts = [
    {
      id: 'prod-uuid-active',
      name: 'Leica M11 Black',
      sku: 'NX-LEICA-01',
      displayPrice: 185000000,
      currency: 'VND',
      status: 'ACTIVE',
      category: { name: 'Máy ảnh' },
    },
    {
      id: 'prod-uuid-inactive',
      name: 'Sony Walkman NW-WM1ZM2',
      sku: 'NX-SONY-02',
      displayPrice: 75000000,
      currency: 'VND',
      status: 'INACTIVE',
      category: { name: 'Âm thanh' },
    },
  ]

  beforeEach(() => {
    vi.restoreAllMocks()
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
      if (url === '/products/prod-uuid-active' && opts.method === 'DELETE') {
        return { data: null }
      }
      return { data: {} }
    })

    render(<AdminProductManagementPage />)

    expect(await screen.findByText('Leica M11 Black')).toBeInTheDocument()
    expect(screen.getByText('Sony Walkman NW-WM1ZM2')).toBeInTheDocument()

    // Click Tạm Khóa Sản Phẩm (hide) on active Leica product
    fireEvent.click(screen.getByTitle('Tạm Khóa Sản Phẩm'))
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
})

