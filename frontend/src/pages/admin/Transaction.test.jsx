import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import Transaction from './Transaction'
import * as ordersApi from '../../api/orders'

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
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.spyOn(ordersApi, 'fetchAdminOrders').mockResolvedValue(sampleOrders)
    vi.spyOn(ordersApi, 'updateAdminOrderStatus').mockResolvedValue({ ...sampleOrders[0], status: 'DELIVERED' })
  })

  it('loads real orders into VND ledger and dispatches DELIVERED / REFUNDED status updates', async () => {
    render(<Transaction />)

    expect(await screen.findByText('TXN-2026-501')).toBeInTheDocument()
    expect(screen.getAllByText('20.000.000 đ').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('1.000.000 đ').length).toBeGreaterThanOrEqual(1)

    fireEvent.click(screen.getByRole('button', { name: 'Giải ngân' }))

    await waitFor(() => {
      expect(ordersApi.updateAdminOrderStatus).toHaveBeenCalledWith(
        'ord-tx-1',
        'DELIVERED',
        expect.stringContaining('giải ngân'),
        false
      )
    })

    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tiền' }))

    await waitFor(() => {
      expect(ordersApi.updateAdminOrderStatus).toHaveBeenCalledWith(
        'ord-tx-1',
        'REFUNDED',
        expect.stringContaining('hoàn tiền'),
        false
      )
    })
  })
})

