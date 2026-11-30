import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import Transaction from './Transaction'
import { FeedbackProvider } from '../../context/FeedbackContext'
import * as ordersApi from '../../api/orders'
import * as userApi from '../../api/user'

vi.mock('../../components/layout/AdminHeader', () => ({
  default: () => <header data-testid="admin-header">AdminHeader</header>,
}))

vi.mock('../../components/layout/AdminFooter', () => ({
  default: () => <footer data-testid="admin-footer">AdminFooter</footer>,
}))

describe('Transaction Ledger & Escrow page integration', () => {
  const sampleOrders = [
    {
      id: 'ord-tx-1',
      orderId: 'ord-tx-1',
      orderNumber: 'ORD-2026-501',
      source: 'CART',
      status: 'PROCESSING',
      statusLabel: 'Đang chuẩn bị hàng',
      paymentMethod: 'VNPAY',
      totalAmount: 20000000,
      shippingFee: 30000,
      createdAt: '2026-11-15T09:00:00Z',
      receiver: { fullName: 'Lê Hoàng Nam', phone: '0987654321' },
      sellerReview: { sellerName: 'Hanoi Vintage Store' },
      items: [{ sellerId: 'slr-99' }],
    },
  ]

  beforeEach(() => {
    vi.restoreAllMocks()
    window.history.replaceState({}, '', '/admin/transactions')
    vi.spyOn(ordersApi, 'fetchAdminOrders').mockResolvedValue(sampleOrders)
    vi.spyOn(ordersApi, 'updateAdminOrderStatus').mockResolvedValue({ ...sampleOrders[0], status: 'DELIVERED' })
    vi.spyOn(userApi, 'getPublicUserProfile').mockResolvedValue({
      id: 'slr-99',
      store_name: 'Hanoi Vintage Store',
      full_name: 'Nguyễn Minh Quân',
    })
    vi.spyOn(userApi, 'getAdminUserDetail').mockResolvedValue({
      data: { id: 'slr-99', email: 'hanoivintage@store.vn', phone: '0909888777' },
    })
  })

  it('loads real orders into VND ledger and dispatches DELIVERED / REFUNDED status updates', async () => {
    render(<Transaction />, { wrapper: FeedbackProvider })

    expect(await screen.findByText('TXN-2026-501')).toBeInTheDocument()
    expect(screen.getAllByText('20.000.000 đ').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText(/Thực nhận:\s*20\.000\.000 đ/i)).toBeInTheDocument()
    expect(screen.queryByText('1.000.000 đ')).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: /Phí Sàn/i })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Giải ngân' }))
    const releaseDialog = screen.getByRole('dialog', { name: 'Xác nhận giải ngân' })
    expect(within(releaseDialog).getByText(/TXN-2026-501/)).toBeInTheDocument()
    expect(ordersApi.updateAdminOrderStatus).not.toHaveBeenCalled()
    fireEvent.click(within(releaseDialog).getByRole('button', { name: 'Giải ngân' }))

    await waitFor(() => {
      expect(ordersApi.updateAdminOrderStatus).toHaveBeenCalledWith(
        'ord-tx-1',
        'DELIVERED',
        expect.stringContaining('giải ngân'),
        false
      )
    })

    expect(await screen.findByText('Đã giải ngân thành công giao dịch TXN-2026-501')).toBeInTheDocument()
    const refundButton = await screen.findByRole('button', { name: 'Hoàn tiền' })
    await waitFor(() => expect(refundButton).toBeEnabled())
    fireEvent.click(refundButton)
    const refundDialog = screen.getByRole('dialog', { name: 'Xác nhận hoàn tiền' })
    fireEvent.click(within(refundDialog).getByRole('button', { name: 'Hoàn tiền' }))

    await waitFor(() => {
      expect(ordersApi.updateAdminOrderStatus).toHaveBeenCalledWith(
        'ord-tx-1',
        'REFUNDED',
        expect.stringContaining('hoàn tiền'),
        false
      )
    })
    expect(await screen.findByText('Đã hoàn tiền thành công giao dịch TXN-2026-501')).toBeInTheDocument()
  })

  it('cancels without updating and displays a failure when a confirmed refund is rejected', async () => {
    vi.mocked(ordersApi.updateAdminOrderStatus).mockRejectedValueOnce(new Error('Giao dịch đã thay đổi trạng thái'))
    render(<Transaction />, { wrapper: FeedbackProvider })

    fireEvent.click(await screen.findByRole('button', { name: 'Hoàn tiền' }))
    const dialog = screen.getByRole('dialog', { name: 'Xác nhận hoàn tiền' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(ordersApi.updateAdminOrderStatus).not.toHaveBeenCalled()

    fireEvent.click(await screen.findByRole('button', { name: 'Hoàn tiền' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hoàn tiền' }))
    expect(await screen.findByText(/Không thể hoàn tiền giao dịch TXN-2026-501.*Giao dịch đã thay đổi trạng thái/)).toBeInTheDocument()
    expect(ordersApi.updateAdminOrderStatus).toHaveBeenCalledTimes(1)
  })

  it('uses Nimbus Sans font, accessible table headers, PaginationBar, and lazy detail drawer', async () => {
    const { container } = render(<Transaction />)

    expect(await screen.findByText('TXN-2026-501')).toBeInTheDocument()
    expect(container.firstChild).toHaveClass('font-nimbus')
    expect(screen.getByRole('navigation', { name: 'Phân trang lịch sử giao dịch' })).toBeInTheDocument()

    const headers = screen.getAllByRole('columnheader')
    headers.forEach((th) => {
      expect(th).toHaveAttribute('scope', 'col')
    })

    fireEvent.click(screen.getByRole('button', { name: /Chi tiết/i }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveClass('font-nimbus')
  })

  it('enriches real seller store name, deduplicates buyer phone, hides raw UUID, and localizes WALLET_ESCROW', async () => {
    const orderWithoutSellerReview = {
      id: 'ord-tx-2',
      orderId: 'ord-tx-2',
      orderNumber: 'ORD-2026-4C012BE1',
      userId: 'buyer-uuid-1',
      source: 'CART',
      status: 'PROCESSING',
      statusLabel: 'Đang chuẩn bị hàng',
      paymentMethod: 'WALLET',
      totalAmount: 310500,
      subtotal: 250000,
      shippingFee: 60500,
      createdAt: '2026-11-28T09:00:00Z',
      receiver: { fullName: 'Nguyễn Thắng', phone: '0967567061' },
      items: [{ sellerId: 'e0965cb3-0e3f-49b9-acd7-b4ecf79b0c2d' }],
    }

    vi.spyOn(ordersApi, 'fetchAdminOrders').mockResolvedValue([orderWithoutSellerReview])
    vi.spyOn(userApi, 'getPublicUserProfile').mockImplementation(async (uid) => {
      if (uid === 'e0965cb3-0e3f-49b9-acd7-b4ecf79b0c2d') {
        return { id: uid, store_name: 'Thời Trang Đẹp', full_name: 'Bảo Yến' }
      }
      if (uid === 'buyer-uuid-1') {
        return { id: uid, full_name: 'Nguyễn Thắng' }
      }
      return null
    })
    vi.spyOn(userApi, 'getAdminUserDetail').mockImplementation(async (uid) => {
      if (uid === 'buyer-uuid-1') {
        return { data: { id: uid, email: 'thang@nexus.vn', phone: '0967567061' } }
      }
      if (uid === 'e0965cb3-0e3f-49b9-acd7-b4ecf79b0c2d') {
        return { data: { id: uid, email: 'yen@store.vn', phone: '0369164678' } }
      }
      return null
    })

    render(<Transaction />)

    expect(await screen.findByText('Thời Trang Đẹp')).toBeInTheDocument()
    expect(screen.queryByText('Đối tác NEXUS')).not.toBeInTheDocument()
    expect(screen.getByText('Ví NEXUS')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Chi tiết/i }))
    expect(await screen.findByText('Bảo Yến')).toBeInTheDocument()
    expect(screen.getByText('thang@nexus.vn')).toBeInTheDocument()
    // Buyer phone should only appear once (not duplicated as email + phone)
    expect(screen.getAllByText('0967567061')).toHaveLength(1)
    expect(screen.getByText('Mã shop: #e0965cb3')).toBeInTheDocument()
    expect(screen.queryByText('e0965cb3-0e3f-49b9-acd7-b4ecf79b0c2d')).not.toBeInTheDocument()
  })

  it('pre-filters to ESCROW_HELD when opened via ?status=ESCROW_HELD and syncs on popstate', async () => {
    window.history.replaceState({}, '', '/admin/transactions?status=ESCROW_HELD')

    const escrowOrder = { ...sampleOrders[0], id: 'ord-escrow-1', orderId: 'ord-escrow-1', orderNumber: 'ORD-ESCROW-01', status: 'PROCESSING' }
    const completedOrder = { ...sampleOrders[0], id: 'ord-done-1', orderId: 'ord-done-1', orderNumber: 'ORD-DONE-01', status: 'DELIVERED' }
    vi.spyOn(ordersApi, 'fetchAdminOrders').mockResolvedValue([escrowOrder, completedOrder])

    render(<Transaction />)

    expect(await screen.findByText('TXN-ESCROW-01')).toBeInTheDocument()
    expect(screen.queryByText('TXN-DONE-01')).not.toBeInTheDocument()

    window.history.pushState({}, '', '/admin/transactions')
    fireEvent(window, new PopStateEvent('popstate'))

    await waitFor(() => {
      expect(screen.getByText('TXN-ESCROW-01')).toBeInTheDocument()
      expect(screen.getByText('TXN-DONE-01')).toBeInTheDocument()
    })
  })
})

