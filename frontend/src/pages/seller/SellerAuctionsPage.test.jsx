import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { SellerAuctionsPage } from './SellerAuctionsPage'

const SAMPLE_SELLER_AUCTIONS = [
  {
    id: 'auc-01',
    lotNumber: 'LÔ #4412',
    sku: 'RLX-SUB-126610',
    title: 'Đồng hồ Rolex Submariner Date 126610LN (Đầy đủ hộp sổ 2023)',
    category: 'Watches',
    image: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=400&q=80',
    startingPrice: 220000000,
    currentBid: 285000000,
    reservePrice: 260000000,
    isReserveMet: true,
    bidIncrement: 5000000,
    totalBids: 42,
    uniqueBidders: 18,
    status: 'LIVE',
    timeRemainingSeconds: 15480,
    startTime: '2026-10-20T00:00:00Z',
    endTime: '2026-10-20T18:00:00Z',
    topBidder: {
      alias: 'NhaSuuTam_VN88',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
      tier: 'Thành viên Kim cương',
      escrowVerified: true,
    },
    bids: [
      { id: 'b-101', alias: 'NhaSuuTam_VN88', amount: 285000000, timeAgo: '2 phút trước', isWinning: true, escrowSecured: true },
    ],
  },
  {
    id: 'auc-02',
    lotNumber: 'LÔ #4413',
    sku: 'HCS-BRK-25GOLD',
    title: 'Túi Hermès Birkin 25 da Togo khóa vàng nguyên bản',
    category: 'Luxury Bags',
    image: 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=400&q=80',
    startingPrice: 380000000,
    currentBid: 495000000,
    reservePrice: 450000000,
    isReserveMet: true,
    bidIncrement: 10000000,
    totalBids: 38,
    uniqueBidders: 14,
    status: 'LIVE',
    timeRemainingSeconds: 7620,
    startTime: '2026-10-19T14:00:00Z',
    endTime: '2026-10-20T16:00:00Z',
    topBidder: {
      alias: 'QuyBa_SaiGon',
      avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80',
      tier: 'Khách hàng VIP',
      escrowVerified: true,
    },
    bids: [
      { id: 'b-201', alias: 'QuyBa_SaiGon', amount: 495000000, timeAgo: '5 phút trước', isWinning: true, escrowSecured: true },
    ],
  },
  {
    id: 'auc-03',
    lotNumber: 'LÔ #4414',
    sku: 'PTK-NAU-5711',
    title: 'Đồng hồ Patek Philippe Nautilus 5711/1A-010 mặt xanh',
    category: 'Watches',
    image: 'https://images.unsplash.com/photo-1547996160-71dfabb1d4e6?auto=format&fit=crop&w=400&q=80',
    startingPrice: 1800000000,
    currentBid: 0,
    reservePrice: 2100000000,
    isReserveMet: false,
    bidIncrement: 20000000,
    totalBids: 0,
    uniqueBidders: 0,
    status: 'UPCOMING',
    timeRemainingSeconds: 86400,
    startTime: '2026-10-22T10:00:00Z',
    endTime: '2026-10-24T18:00:00Z',
    topBidder: null,
    bids: [],
  },
  {
    id: 'auc-13',
    lotNumber: 'LÔ #4410',
    sku: 'KWS-CMP-4FT',
    title: 'Mô hình sưu tầm KAWS Companion 4FT bản giới hạn',
    category: 'Art & Collectibles',
    image: 'https://images.unsplash.com/photo-1563245372-f21724e3856d?auto=format&fit=crop&w=400&q=80',
    startingPrice: 250000000,
    currentBid: 320000000,
    reservePrice: 300000000,
    isReserveMet: true,
    bidIncrement: 5000000,
    totalBids: 35,
    uniqueBidders: 15,
    status: 'ENDED',
    timeRemainingSeconds: 0,
    startTime: '2026-10-14T00:00:00Z',
    endTime: '2026-10-18T18:00:00Z',
    topBidder: {
      alias: 'SuuTamNgheThuat_HN',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80',
      tier: 'Nhà sưu tầm danh dự',
      escrowVerified: true,
    },
    bids: [
      { id: 'b-1301', alias: 'SuuTamNgheThuat_HN', amount: 320000000, timeAgo: '4 ngày trước', isWinning: true, escrowSecured: true },
    ],
  },
]

describe('SellerAuctionsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders auction management hub title and metric statistics', () => {
    render(<SellerAuctionsPage initialAuctions={SAMPLE_SELLER_AUCTIONS} />)

    expect(screen.getByText('Quản lý đấu giá')).toBeInTheDocument()
    expect(screen.getByText('Tổng phiên đấu giá')).toBeInTheDocument()
    expect(screen.getAllByText('Đang diễn ra').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Sắp diễn ra').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Đã kết thúc').length).toBeGreaterThan(0)
    expect(screen.getByText('Tổng giá trị đấu giá')).toBeInTheDocument()
  })

  it('renders auctions table with luxury lots and bidders', () => {
    render(<SellerAuctionsPage initialAuctions={SAMPLE_SELLER_AUCTIONS} />)

    expect(
      screen.getByText(/Rolex Submariner Date 126610LN/i)
    ).toBeInTheDocument()
    expect(screen.getByText('LÔ #4412')).toBeInTheDocument()
    expect(
      screen.getByText(/Hermès Birkin 25/i)
    ).toBeInTheDocument()
    expect(screen.getByText('LÔ #4413')).toBeInTheDocument()
  })

  it('filters auctions by clicking status tabs', () => {
    render(<SellerAuctionsPage initialAuctions={SAMPLE_SELLER_AUCTIONS} />)

    const endedTab = screen.getByRole('button', { name: /Đã kết thúc/i })
    fireEvent.click(endedTab)

    expect(screen.getByText('LÔ #4410')).toBeInTheDocument()
    expect(
      screen.getByText(/KAWS Companion 4FT/i)
    ).toBeInTheDocument()

    expect(screen.queryByText('LÔ #4412')).not.toBeInTheDocument()

    const liveTab = screen.getByRole('button', { name: /Đang diễn ra/i })
    fireEvent.click(liveTab)

    expect(screen.getByText('LÔ #4412')).toBeInTheDocument()
    expect(screen.queryByText('LÔ #4410')).not.toBeInTheDocument()
  })

  it('filters auctions using the search input', () => {
    render(<SellerAuctionsPage initialAuctions={SAMPLE_SELLER_AUCTIONS} />)

    const searchInput = screen.getByPlaceholderText(
      /Tìm theo mã lô, tiêu đề, mã SKU hoặc người dẫn đầu/i
    )

    fireEvent.change(searchInput, { target: { value: 'Birkin' } })

    expect(screen.getByText('LÔ #4413')).toBeInTheDocument()
    expect(screen.queryByText('LÔ #4412')).not.toBeInTheDocument()
  })

  it('opens and closes the slide-over bid history drawer', () => {
    render(<SellerAuctionsPage initialAuctions={SAMPLE_SELLER_AUCTIONS} />)

    const viewBidsButtons = screen.getAllByRole('button', {
      name: /Xem toàn bộ lịch sử đặt giá/i,
    })
    fireEvent.click(viewBidsButtons[0])

    expect(screen.getByText(/Dòng thời gian đặt giá/i)).toBeInTheDocument()
    expect(screen.getByText(/Bảo đảm ký quỹ 100%/i)).toBeInTheDocument()

    const closeBtn = screen.getByTitle('Đóng ngăn chi tiết')
    fireEvent.click(closeBtn)

    expect(screen.queryByText(/Dòng thời gian đặt giá/i)).not.toBeInTheDocument()
  })

  it('opens Create Auction modal and submits a new lot', () => {
    render(<SellerAuctionsPage initialAuctions={SAMPLE_SELLER_AUCTIONS} />)

    const createBtn = screen.getByRole('button', { name: /\+ Tạo phiên đấu giá/i })
    fireEvent.click(createBtn)

    expect(screen.getByText('Tạo phiên đấu giá mới')).toBeInTheDocument()

    const titleInput = screen.getByPlaceholderText(
      /Rolex Submariner Date/i
    )
    fireEvent.change(titleInput, {
      target: { value: 'Đồng hồ Audemars Piguet Royal Oak Chính hãng' },
    })

    const submitBtn = screen.getByRole('button', { name: /Mở phiên đấu giá/i })
    fireEvent.click(submitBtn)

    expect(
      screen.getByText('Đồng hồ Audemars Piguet Royal Oak Chính hãng')
    ).toBeInTheDocument()
  })
})
