import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import AdminAuctionManagementPage from './AdminAuctionManagementPage'
import * as adminAuctionsApi from '../../api/adminAuctions'
import * as auctionApi from '../../api/auction'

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
    {
      id: 'auc-4',
      code: 'AUC-2026-04',
      title: 'Sony WH-1000XM5 Limited',
      sku: 'SKU-SNY-XM5',
      category: 'Audio',
      status: 'cancelled',
      statusLabel: 'ĐÃ HỦY',
      cancelReason: 'Vi phạm quy chế sàn',
      currentBid: 8000000,
      currentBidFormatted: '8.000.000 đ',
      startPriceFormatted: '6.000.000 đ',
      reserveStatus: 'Không đặt giá sàn',
      reserveMet: true,
      bidCount: 2,
      image: 'https://cdn.example.com/sony.jpg',
      seller: { id: 'slr-4', name: 'Audio Lab', badge: 'Đã xác minh', score: '95/100' },
    },
  ]

  beforeEach(() => {
    vi.restoreAllMocks()
    window.history.replaceState({}, '', '/admin/auctions')
    vi.spyOn(adminAuctionsApi, 'fetchAdminAuctions').mockResolvedValue(sampleAuctions)
    vi.spyOn(auctionApi, 'getAuctionDetail').mockResolvedValue({
      success: true,
      data: {
        id: 'auc-1',
        title: 'Rolex Submariner Vintage 1968',
        startingPrice: 180000000,
        currentPrice: 250000000,
        bidIncrement: 5000000,
        bidCount: 14,
      },
    })
    vi.spyOn(auctionApi, 'getAuctionBids').mockResolvedValue([
      {
        id: 'bid-1',
        bidderName: 'Nguyen***',
        amount: 250000000,
        timestamp: '16:30:00',
        isWinning: true,
      },
    ])
    vi.spyOn(auctionApi, 'getAuctionSettlement').mockResolvedValue({
      success: true,
      data: null,
    })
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

  it('opens AdminAuctionDetailModal on view action and omits removed placeholder action buttons', async () => {
    render(<AdminAuctionManagementPage />)

    expect(await screen.findByText('Rolex Submariner Vintage 1968')).toBeInTheDocument()

    // Placeholder toast-only buttons must not be rendered for upcoming / ended / cancelled rows
    expect(screen.queryByLabelText(/Chỉnh sửa lịch trình/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Xem sổ cái quyết toán/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Nhật ký kiểm toán/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Xem biên bản hủy phiên/i)).not.toBeInTheDocument()

    // Clicking the eye icon opens the real detail modal instead of showing placeholder toast
    fireEvent.click(screen.getByRole('button', { name: 'Xem chi tiết phiên đấu giá AUC-2026-01' }))

    expect(await screen.findByText('Chi Tiết Phiên Đấu Giá')).toBeInTheDocument()
    expect(await screen.findByText('Nguyen***')).toBeInTheDocument()
    expect(screen.queryByText(/Đang xem hồ sơ lô đấu giá/i)).not.toBeInTheDocument()
  })
})
