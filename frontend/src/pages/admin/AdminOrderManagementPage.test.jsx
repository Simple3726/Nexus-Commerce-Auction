import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import AdminOrderManagementPage from './AdminOrderManagementPage'
import * as ordersApi from '../../api/orders'
import * as userApi from '../../api/user'

vi.mock('../../components/layout/AdminHeader', () => ({
  default: () => <header data-testid="admin-header">AdminHeader</header>,
}))

vi.mock('../../components/layout/AdminFooter', () => ({
  default: () => <footer data-testid="admin-footer">AdminFooter</footer>,
}))

describe('AdminOrderManagementPage Escrow & Status Settlement integration', () => {
  const sampleOrder = {
    id: 'ord-uuid-100',
    orderId: 'ord-uuid-100',
    orderNumber: 'ORD-2026-100',
    source: 'CART',
    status: 'SHIPPED',
    statusLabel: 'Đang giao hàng',
    totalAmount: 10000000,
    subtotal: 10000000,
    shippingFee: 0,
    currency: 'VND',
    createdAt: '2026-11-14T08:00:00Z',
    receiver: { fullName: 'Trần Minh Quân', phone: '0901122334', address: 'Quận 1, TP.HCM' },
    items: [{ orderItemId: 'oi-1', sellerId: 'seller-uuid-mvk', productName: 'Loa Devialet Phantom II', skuCode: 'DEV-01', quantity: 1, unitPrice: 10000000 }],
  }

  beforeEach(() => {
    vi.restoreAllMocks()
    window.history.replaceState({}, '', '/admin/orders')
    vi.spyOn(ordersApi, 'fetchAdminOrders').mockResolvedValue([sampleOrder])
    vi.spyOn(ordersApi, 'fetchAllAdminOrders').mockResolvedValue([sampleOrder])
    vi.spyOn(ordersApi, 'updateAdminOrderStatus').mockResolvedValue({ ...sampleOrder, status: 'DELIVERED' })
    vi.spyOn(userApi, 'getPublicUserProfile').mockResolvedValue({
      id: 'seller-uuid-mvk',
      store_name: 'MaiVanKhanh Store',
      full_name: 'Mai Văn Khánh',
      avatar_url: 'https://cdn.example.com/mvk-avatar.png',
      trust_score: 98,
    })
    vi.spyOn(userApi, 'getAdminUserDetail').mockResolvedValue({
      data: {
        id: 'seller-uuid-mvk',
        email: 'maivankhanh@store.vn',
      },
    })
  })

  it('opens Escrow modal in VND and calls PATCH /admin/orders/:id/status when releasing escrow', async () => {
    render(<AdminOrderManagementPage />)

    expect(await screen.findByText('ORD-2026-100')).toBeInTheDocument()

    // Inspect order -> open Escrow modal
    fireEvent.click(screen.getByRole('button', { name: /Xử lý/i }))
    fireEvent.click(await screen.findByRole('button', { name: /Giải ngân ký quỹ/i }))

    expect(await screen.findByText('Phán Quyết Tất Toán Ký Quỹ Escrow')).toBeInTheDocument()
    expect(screen.getAllByText('10.000.000 đ').length).toBeGreaterThanOrEqual(4)
    expect(screen.getByText(/Chuyển 10\.000\.000 đ vào ví người bán/i)).toBeInTheDocument()

    fireEvent.change(
      screen.getByPlaceholderText(/Đã đối soát biên bản giao nhận của GHN/i),
      { target: { value: 'Người mua đã nhận đủ hàng' } }
    )
    fireEvent.click(screen.getByRole('button', { name: /Xác Nhận Phán Quyết/i }))

    await waitFor(() => {
      expect(ordersApi.updateAdminOrderStatus).toHaveBeenCalledWith(
        'ord-uuid-100',
        'DELIVERED',
        'Người mua đã nhận đủ hàng',
        false
      )
    })
  })

  it('displays real seller store name, avatar, and email instead of hardcoded NEXUS Official Store', async () => {
    render(<AdminOrderManagementPage />)

    expect(await screen.findByText('MaiVanKhanh Store')).toBeInTheDocument()
    expect(screen.queryByText('NEXUS Official Store')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Xử lý/i }))

    await waitFor(() => {
      expect(screen.getByText('maivankhanh@store.vn')).toBeInTheDocument()
    })
    expect(screen.getByAltText('MaiVanKhanh Store')).toHaveAttribute(
      'src',
      'https://cdn.example.com/mvk-avatar.png'
    )
    expect(screen.getByText('98/100 điểm')).toBeInTheDocument()
  })

  it('filters shipping orders from ?status=shipping, uses Nimbus Sans font, accessible table headers, and PaginationBar', async () => {
    const deliveredOrder = {
      ...sampleOrder,
      id: 'ord-uuid-200',
      orderId: 'ord-uuid-200',
      orderNumber: 'ORD-2026-200',
      status: 'DELIVERED',
      statusLabel: 'Đã giao thành công',
    }
    vi.spyOn(ordersApi, 'fetchAllAdminOrders').mockResolvedValue([sampleOrder, deliveredOrder])
    window.history.replaceState({}, '', '/admin/orders?status=shipping')

    const { container } = render(<AdminOrderManagementPage />)

    expect(await screen.findByText('ORD-2026-100')).toBeInTheDocument()
    expect(screen.queryByText('ORD-2026-200')).not.toBeInTheDocument()
    expect(container.firstChild).toHaveClass('font-nimbus')
    expect(screen.getByRole('navigation', { name: 'Phân trang danh sách đơn hàng' })).toBeInTheDocument()

    const headers = screen.getAllByRole('columnheader')
    headers.forEach((th) => {
      expect(th).toHaveAttribute('scope', 'col')
    })
  })
})

