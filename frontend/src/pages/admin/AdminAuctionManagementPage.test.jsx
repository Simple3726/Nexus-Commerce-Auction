import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import AdminAuctionManagementPage from './AdminAuctionManagementPage'
import * as adminAuctionsApi from '../../api/adminAuctions'

vi.mock('../../components/layout/AdminHeader', () => ({
  default: () => <header data-testid="admin-header">AdminHeader</header>,
}))

vi.mock('../../components/layout/AdminFooter', () => ({
  default: () => <footer data-testid="admin-footer">AdminFooter</footer>,
}))

describe('AdminAuctionManagementPage integration', () => {
  const sampleAuctions = [
    {
      id: 'auc-1',
      code: 'AUC-2026-01',
      title: 'Rolex Submariner Vintage 1968',
      sku: 'SKU-RLX-68',
      category: 'Watches',
      status: 'live',
      statusLabel: 'ĐANG DIỄN RA',
      currentBid: 250000000,
      currentBidFormatted: '250.000.000 đ',
      startPriceFormatted: '180.000.000 đ',
      reserveStatus: 'Đã đạt giá sàn',
      reserveMet: true,
      bidCount: 14,
      image: 'https://cdn.example.com/rolex.jpg',
      seller: { id: 'slr-1', name: 'Heritage Watch', badge: 'VIP', score: '99/100' },
    },
    {
      id: 'auc-2',
      code: 'AUC-2026-02',
      title: 'Leica M3 Classic',
      sku: 'SKU-LCA-M3',
      category: 'Cameras',
      status: 'ended',
      statusLabel: 'ĐÃ KẾT THÚC',
      currentBid: 95000000,
      currentBidFormatted: '95.000.000 đ',
      startPriceFormatted: '70.000.000 đ',
      reserveStatus: 'Đã đạt giá sàn',
      reserveMet: true,
      bidCount: 8,
      image: 'https://cdn.example.com/leica.jpg',
      seller: { id: 'slr-2', name: 'Saigon Optics', badge: 'Đã xác minh', score: '96/100' },
    },
    {
      id: 'auc-3',
      code: 'AUC-2026-03',
      title: 'Keychron Q1 Pro Custom',
      sku: 'SKU-KEY-Q1',
      category: 'Keyboards',
      status: 'upcoming',
      statusLabel: 'SẮP DIỄN RA',
      currentBid: 4500000,
      currentBidFormatted: '4.500.000 đ',
      startPriceFormatted: '4.500.000 đ',
      reserveStatus: 'Không đặt giá sàn',
      reserveMet: true,
      bidCount: 0,
      image: 'https://cdn.example.com/keychron.jpg',
      seller: { id: 'slr-3', name: 'Mech Studio', badge: 'VIP', score: '98/100' },
    },
  ]

  beforeEach(() => {
    vi.restoreAllMocks()
    window.history.replaceState({}, '', '/admin/auctions')
    vi.spyOn(adminAuctionsApi, 'fetchAdminAuctions').mockResolvedValue(sampleAuctions)
  })

  it('uses Nimbus Sans font, accessible table headers, PaginationBar, and lazy CreateAuctionModal', async () => {
    const { container } = render(<AdminAuctionManagementPage />)

    expect(await screen.findByText('Rolex Submariner Vintage 1968')).toBeInTheDocument()
    expect(container.firstChild).toHaveClass('font-nimbus')
    expect(screen.getByRole('navigation', { name: 'Phân trang danh sách phiên đấu giá' })).toBeInTheDocument()

    const headers = screen.getAllByRole('columnheader')
    headers.forEach((th) => {
      expect(th).toHaveAttribute('scope', 'col')
    })

    fireEvent.click(screen.getByRole('button', { name: /Tạo Lô Đấu Giá/i }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveClass('font-nimbus')
  })

  it('filters live auctions automatically when ?status=live is in URL', async () => {
    window.history.replaceState({}, '', '/admin/auctions?status=live')
    render(<AdminAuctionManagementPage />)

    expect(await screen.findByText('Rolex Submariner Vintage 1968')).toBeInTheDocument()
    expect(screen.queryByText('Leica M3 Classic')).not.toBeInTheDocument()
  })

  it('opens the selected auction ledger and preserves the list filters', async () => {
    window.history.replaceState({}, '', '/admin/auctions?status=ended')
    const navigate = vi.fn()
    window.nexusNavigate = navigate
    try {
      render(<AdminAuctionManagementPage />)
      fireEvent.click(await screen.findByRole('button', { name: 'Xem sổ cái quyết toán AUC-2026-02' }))
      expect(navigate).toHaveBeenCalledWith('/admin/auctions/auc-2?tab=deposits&list=status%3Dended')
      expect(window.location.search).toBe('?status=ended')
    } finally {
      delete window.nexusNavigate
    }
  })

  it('omits toast-only edit_calendar placeholder button on upcoming auctions', async () => {
    render(<AdminAuctionManagementPage />)

    expect(await screen.findByText('Keychron Q1 Pro Custom')).toBeInTheDocument()
    expect(screen.queryByLabelText(/Chỉnh sửa lịch trình/i)).not.toBeInTheDocument()
  })
})
