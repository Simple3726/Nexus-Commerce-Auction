import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import OrdersAttentionCard from './OrdersAttentionCard'
import * as ordersApi from '../../../api/orders'

describe('OrdersAttentionCard', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('formats raw UUID order IDs into friendly codes and renders real customer, status, and price', async () => {
    const rawUuid = 'e702cee7-24d3-4a59-8018-9a45f44d4cf9'
    vi.spyOn(ordersApi, 'fetchSellerOrders').mockResolvedValueOnce([
      {
        id: rawUuid,
        orderNumber: rawUuid,
        status: 'PAID',
        totalAmount: 1545170,
        createdAt: '2026-11-29T10:15:00Z',
        receiver: { fullName: 'Nguyễn Văn A' },
        items: [{ title: 'Bàn phím cơ Keychron Q1 Pro' }],
      },
      {
        id: 'order-2',
        orderCode: '#NX-10492',
        status: 'CONFIRMED',
        totalAmount: 2400000,
        receiver: { fullName: 'Trần Thị B' },
        items: [],
      },
    ])

    render(<OrdersAttentionCard />)

    expect(await screen.findByText('#NX-E702CEE7')).toBeInTheDocument()
    expect(screen.queryByText(rawUuid)).not.toBeInTheDocument()
    expect(screen.getByText(/Nguyễn Văn A/)).toBeInTheDocument()
    expect(screen.getByText('Chờ xác nhận')).toBeInTheDocument()
    expect(screen.getByText(/Bàn phím cơ Keychron Q1 Pro/)).toBeInTheDocument()

    expect(screen.getByText('#NX-10492')).toBeInTheDocument()
    expect(screen.getByText('Chờ gửi hàng')).toBeInTheDocument()
    expect(screen.getByText(/Trần Thị B/)).toBeInTheDocument()
    expect(screen.queryByText(/Tiến độ: Ổn định/)).not.toBeInTheDocument()
  })

  it('opens the exact order detail via deep link when clicking "Xử lý đơn"', async () => {
    const navSpy = vi.fn()
    window.nexusNavigate = navSpy
    vi.spyOn(ordersApi, 'fetchSellerOrders').mockResolvedValueOnce([
      { id: 'uuid-1', orderNumber: 'ORD-1', status: 'PAID', totalAmount: 1000, items: [] },
    ])

    render(<OrdersAttentionCard />)
    fireEvent.click(await screen.findByRole('button', { name: 'Xử lý đơn' }))

    expect(navSpy).toHaveBeenCalledWith('/seller/orders?order=uuid-1')
    delete window.nexusNavigate
  })
})
