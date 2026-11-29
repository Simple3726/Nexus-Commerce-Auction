import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { SellerAuctionsPage } from './SellerAuctionsPage'
import * as sellerAuctionsApi from '../../api/seller/auctions'
import * as auctionApi from '../../api/auction'
import * as sellerProductsApi from '../../api/seller/products'
import * as sellerInventoryApi from '../../api/seller/inventory'
import * as sellerCategoriesApi from '../../api/seller/categories'
import * as mediaApi from '../../api/media'
import * as navUtils from '../../utils/navigation'

const SAMPLE_SELLER_AUCTIONS = [
  {
    id: 'auc-01',
    productId: 'prod-01',
    skuId: 'sku-01',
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
    rawStatus: 'ACTIVE',
    canEdit: false,
    canCancel: false,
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
    productId: 'prod-02',
    skuId: 'sku-02',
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
    rawStatus: 'ACTIVE',
    canEdit: false,
    canCancel: false,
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
    productId: 'prod-03',
    skuId: 'sku-03',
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
    rawStatus: 'SCHEDULED',
    canEdit: true,
    canCancel: true,
    visibility: 'PUBLIC',
    timeRemainingSeconds: 86400,
    startTime: '2026-11-22T10:00:00Z',
    endTime: '2026-11-24T18:00:00Z',
    topBidder: null,
    bids: [],
  },
  {
    id: 'auc-13',
    productId: 'prod-13',
    skuId: 'sku-13',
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
    rawStatus: 'ENDED',
    canEdit: false,
    canCancel: false,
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
    vi.restoreAllMocks()
    vi.spyOn(sellerProductsApi, 'getSellerProducts').mockResolvedValue([
      {
        id: 'prod-uuid-99',
        skuId: 'sku-uuid-99',
        sku: 'AP-RO-15500',
        name: 'Đồng hồ Audemars Piguet Royal Oak Chính hãng',
        category: 'Watches',
        displayPrice: 950000000,
        thumbnail: 'https://cdn.nexus.io/ap.jpg',
      },
    ])
    vi.spyOn(sellerProductsApi, 'getProductVariants').mockResolvedValue([
      {
        id: 'sku-uuid-99',
        sku: 'AP-RO-15500',
        variantName: 'Mặt xanh 41mm',
      },
    ])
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

  it('loads paginated seller auctions from GET /seller/auctions when mounted without fixture', async () => {
    const items = [...SAMPLE_SELLER_AUCTIONS]
    Object.defineProperty(items, 'pagination', {
      value: { page: 0, size: 10, totalElements: 20, totalPages: 2, hasNext: true },
      enumerable: false,
    })
    const listSpy = vi.spyOn(sellerAuctionsApi, 'getSellerAuctions').mockResolvedValue(items)

    render(<SellerAuctionsPage />)

    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith({ page: 0, size: 10, status: undefined, keyword: undefined })
      expect(screen.getByText('LÔ #4412')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Trang tiếp' }))
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith({ page: 1, size: 10, status: undefined, keyword: undefined })
    })
  })

  it('filters auctions by clicking status tabs and search input', () => {
    render(<SellerAuctionsPage initialAuctions={SAMPLE_SELLER_AUCTIONS} />)

    fireEvent.click(screen.getByRole('button', { name: /Đã kết thúc/i }))
    expect(screen.getByText('LÔ #4410')).toBeInTheDocument()
    expect(screen.queryByText('LÔ #4412')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Đang diễn ra/i }))
    expect(screen.getByText('LÔ #4412')).toBeInTheDocument()

    const searchInput = screen.getByPlaceholderText(
      /Tìm theo mã lô, tiêu đề, mã SKU hoặc người dẫn đầu/i
    )
    fireEvent.change(searchInput, { target: { value: 'Birkin' } })

    expect(screen.getByText('LÔ #4413')).toBeInTheDocument()
    expect(screen.queryByText('LÔ #4412')).not.toBeInTheDocument()
  })

  it('opens and closes the slide-over bid history drawer', async () => {
    render(<SellerAuctionsPage initialAuctions={SAMPLE_SELLER_AUCTIONS} />)

    const viewBidsButtons = screen.getAllByRole('button', {
      name: /Xem toàn bộ lịch sử đặt giá/i,
    })
    fireEvent.click(viewBidsButtons[0])

    expect(await screen.findByText(/Dòng thời gian đặt giá/i)).toBeInTheDocument()
    fireEvent.click(screen.getByTitle('Đóng ngăn chi tiết'))
    expect(screen.queryByText(/Dòng thời gian đặt giá/i)).not.toBeInTheDocument()
  })

  it('fetches bid history from GET /auctions/{id}/bids when lot.bids is empty', async () => {
    const serverLots = [
      {
        ...SAMPLE_SELLER_AUCTIONS[0],
        id: 'auc-server-bids-1',
        totalBids: 2,
        topBidder: null,
        bids: [],
      },
    ]
    vi.spyOn(sellerAuctionsApi, 'getSellerAuctions').mockResolvedValue(serverLots)
    const bidsSpy = vi.spyOn(auctionApi, 'getAuctionBids').mockResolvedValue([
      {
        id: 'bid-1',
        bidderName: 'Khách***01',
        amount: 285000000,
        placedAt: '2026-11-28T10:00:00Z',
        timestamp: '17:00:00',
        isWinning: true,
      },
      {
        id: 'bid-2',
        bidderName: 'Khách***02',
        amount: 280000000,
        placedAt: '2026-11-28T09:55:00Z',
        timestamp: '16:55:00',
        isWinning: false,
      },
    ])

    render(<SellerAuctionsPage />)

    const viewBidsButton = await screen.findByRole('button', {
      name: /Xem lịch sử đặt giá cho LÔ #4412 \(2 lượt đặt\)/i,
    })
    expect(screen.getByRole('button', { name: 'Xem người đặt (2)' })).toBeInTheDocument()
    fireEvent.click(viewBidsButton)

    await waitFor(() => {
      expect(bidsSpy).toHaveBeenCalledWith('auc-server-bids-1', { sort: 'TIME_DESC', size: 50 })
      expect(screen.getByText('Khách***01')).toBeInTheDocument()
      expect(screen.getByText('Khách***02')).toBeInTheDocument()
      expect(screen.getByText('Dòng thời gian đặt giá (2 lượt)')).toBeInTheDocument()
    })
  })

  it('submits CreateAuctionModal to POST /seller/auctions with full server payload', async () => {
    const createSpy = vi.spyOn(sellerAuctionsApi, 'createSellerAuction').mockResolvedValue({
      ...SAMPLE_SELLER_AUCTIONS[2],
      id: 'server-auc-777',
      lotNumber: 'LÔ #7777',
      title: 'Đồng hồ Audemars Piguet Royal Oak Chính hãng',
      status: 'UPCOMING',
      rawStatus: 'SCHEDULED',
    })

    render(<SellerAuctionsPage initialAuctions={SAMPLE_SELLER_AUCTIONS} />)

    fireEvent.click(screen.getByRole('button', { name: /\+ Tạo phiên đấu giá/i }))
    const dialog = await screen.findByRole('dialog', { name: /Tạo phiên đấu giá mới/i })

    await waitFor(() => {
      expect(within(dialog).getByLabelText(/Chọn sản phẩm có sẵn từ kho/i)).toBeInTheDocument()
    })

    fireEvent.change(within(dialog).getByLabelText(/Chọn sản phẩm có sẵn từ kho/i), {
      target: { value: 'prod-uuid-99' },
    })

    fireEvent.change(within(dialog).getByLabelText(/Phạm vi hiển thị/i), {
      target: { value: 'RESTRICTED' },
    })
    fireEvent.change(within(dialog).getByLabelText(/Danh sách User ID được phép đặt giá/i), {
      target: { value: 'user-1, user-2' },
    })
    fireEvent.change(within(dialog).getByLabelText(/Mã hồ sơ kiểm định/i), {
      target: { value: 'NX-CERT-99' },
    })

    fireEvent.click(within(dialog).getByRole('button', { name: /Mở phiên đấu giá/i }))

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          productId: 'prod-uuid-99',
          skuId: 'sku-uuid-99',
          startingPrice: 950000000,
          visibilityType: 'RESTRICTED',
          allowedBidderIds: ['user-1', 'user-2'],
          inspectionCertificate: { certificateCode: 'NX-CERT-99' },
        })
      )
      expect(screen.getByText('Đồng hồ Audemars Piguet Royal Oak Chính hãng')).toBeInTheDocument()
    })
  })

  it('edits a scheduled auction before start via PUT /seller/auctions/{id}', async () => {
    const updateSpy = vi.spyOn(sellerAuctionsApi, 'updateSellerAuction').mockResolvedValue({
      ...SAMPLE_SELLER_AUCTIONS[2],
      startingPrice: 1900000000,
    })

    render(<SellerAuctionsPage initialAuctions={SAMPLE_SELLER_AUCTIONS} />)

    fireEvent.click(screen.getByRole('button', { name: 'Chỉnh sửa' }))
    const dialog = await screen.findByRole('dialog', { name: /Chỉnh sửa phiên đấu giá/i })

    const priceInput = within(dialog).getByLabelText(/Giá khởi điểm/i)
    fireEvent.change(priceInput, { target: { value: '1900000000' } })

    fireEvent.click(within(dialog).getByRole('button', { name: /Lưu thay đổi cấu hình/i }))

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        'auc-03',
        expect.objectContaining({
          startingPrice: 1900000000,
        })
      )
    })
  })

  it('cancels an unbid auction with reason via POST /seller/auctions/{id}/cancel', async () => {
    const cancelSpy = vi.spyOn(sellerAuctionsApi, 'cancelSellerAuction').mockResolvedValue({
      ...SAMPLE_SELLER_AUCTIONS[2],
      status: 'ENDED',
      rawStatus: 'CANCELLED',
      isCancelled: true,
    })

    render(<SellerAuctionsPage initialAuctions={SAMPLE_SELLER_AUCTIONS} />)

    fireEvent.click(screen.getByRole('button', { name: 'Hủy phiên' }))
    const dialog = await screen.findByRole('dialog', { name: /Hủy phiên đấu giá/i })

    fireEvent.change(within(dialog).getByLabelText(/Lý do hủy phiên đấu giá/i), {
      target: { value: 'Sai thông tin kiểm định' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: /Xác nhận hủy phiên/i }))

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalledWith('auc-03', 'Sai thông tin kiểm định')
      expect(screen.getByText('ĐÃ HỦY')).toBeInTheDocument()
    })
  })

  it('navigates to /auctions/{lot.slug || lot.id} when clicking "Vào phòng đấu giá"', () => {
    const navSpy = vi.spyOn(navUtils, 'navigate').mockImplementation(() => {})
    const withSlug = SAMPLE_SELLER_AUCTIONS.map((lot) =>
      lot.id === 'auc-02' ? { ...lot, slug: 'tui-hermes-birkin-25-da-togo' } : lot
    )
    render(<SellerAuctionsPage initialAuctions={withSlug} />)

    const enterButtons = screen.getAllByRole('button', { name: /Vào phòng đấu giá/i })
    fireEvent.click(enterButtons[0])

    expect(navSpy).toHaveBeenCalledWith('/auctions/tui-hermes-birkin-25-da-togo')
  })

  it('renders inventory picker immediately while loading and lazy-loads subsequent pages on demand', async () => {
    const page1Items = Array.from({ length: 15 }, (_, idx) => ({
      id: `prod-p1-${idx + 1}`,
      sku: `SKU-P1-${idx + 1}`,
      name: `Sản phẩm kho trang 1 #${idx + 1}`,
      category: 'Watches',
      displayPrice: 10000000,
    }))
    Object.defineProperty(page1Items, 'pagination', {
      value: { page: 1, limit: 15, total: 20, totalPages: 2, hasNext: true },
      enumerable: false,
    })

    const page2Items = Array.from({ length: 5 }, (_, idx) => ({
      id: `prod-p2-${idx + 1}`,
      sku: `SKU-P2-${idx + 1}`,
      name: `Sản phẩm kho trang 2 #${idx + 1}`,
      category: 'Watches',
      displayPrice: 15000000,
    }))
    Object.defineProperty(page2Items, 'pagination', {
      value: { page: 2, limit: 15, total: 20, totalPages: 2, hasNext: false },
      enumerable: false,
    })

    let resolvePage1
    const page1Promise = new Promise((resolve) => {
      resolvePage1 = resolve
    })

    const getProductsSpy = vi
      .spyOn(sellerProductsApi, 'getSellerProducts')
      .mockReturnValueOnce(page1Promise)
      .mockResolvedValueOnce(page2Items)

    render(<SellerAuctionsPage initialAuctions={SAMPLE_SELLER_AUCTIONS} />)
    fireEvent.click(screen.getByRole('button', { name: /\+ Tạo phiên đấu giá/i }))

    const dialog = await screen.findByRole('dialog', { name: /Tạo phiên đấu giá mới/i })

    // Renders immediately while page 1 is still loading (no waiting for all items)
    expect(within(dialog).getByText(/Chọn sản phẩm có sẵn từ kho \(Đang tải\.\.\.\)/i)).toBeInTheDocument()
    expect(getProductsSpy).toHaveBeenCalledWith({
      page: 1,
      limit: 15,
      lightweight: true,
      skipInventorySync: true,
    })

    resolvePage1(page1Items)

    expect(
      await within(dialog).findByText(/Chọn sản phẩm có sẵn từ kho \(15\/20\)/i)
    ).toBeInTheDocument()

    // Open custom combobox
    const trigger = within(dialog).getByRole('button', {
      name: /Chọn sản phẩm còn hàng từ kho của bạn/i,
    })
    fireEvent.click(trigger)

    expect(await within(dialog).findByText('Sản phẩm kho trang 1 #1')).toBeInTheDocument()
    expect(within(dialog).queryByText('Sản phẩm kho trang 2 #1')).not.toBeInTheDocument()

    // Lazy-load page 2
    fireEvent.click(within(dialog).getByRole('button', { name: /Tải thêm sản phẩm từ kho/i }))

    await waitFor(() => {
      expect(getProductsSpy).toHaveBeenCalledWith({
        page: 2,
        limit: 15,
        lightweight: true,
        skipInventorySync: true,
      })
      expect(within(dialog).getByText('Sản phẩm kho trang 2 #1')).toBeInTheDocument()
    })
  })

  it('blocks fake UUID submission without real SKU, marks stock=0 items out of stock, and allows quick create + stock=1', async () => {
    const createAuctionSpy = vi.spyOn(sellerAuctionsApi, 'createSellerAuction').mockResolvedValue({
      ...SAMPLE_SELLER_AUCTIONS[2],
      id: 'auc-real-1',
    })
    vi.spyOn(sellerProductsApi, 'getSellerProducts').mockResolvedValue([
      {
        id: 'prod-zero-stock',
        skuId: 'sku-zero-stock',
        sku: 'SKU-ZERO',
        name: 'Đồng hồ Hết Hàng',
        category: 'Watches',
        displayPrice: 50000000,
        quantityAvailable: 0,
        stock: 0,
      },
    ])
    vi.spyOn(sellerInventoryApi, 'getSellerInventory').mockResolvedValue({
      items: [
        {
          id: 'sku-zero-stock',
          skuId: 'sku-zero-stock',
          productId: 'prod-zero-stock',
          sku: 'SKU-ZERO',
          quantityAvailable: 0,
          stock: 0,
        },
      ],
    })
    vi.spyOn(sellerCategoriesApi, 'getSellerStoreCategories').mockResolvedValue([
      { id: 'store-cat-1', name: 'Đồng hồ Luxury' },
    ])
    const createProdSpy = vi.spyOn(sellerProductsApi, 'createSellerProduct').mockResolvedValue({
      id: 'prod-created-real-1',
      name: 'Omega Speedmaster Mới Nhập',
      displayPrice: 75000000,
      variants: [{ id: 'sku-created-real-1', sku: 'NX-OMG-01', stock: 1 }],
    })
    vi.spyOn(sellerProductsApi, 'getProductVariants').mockResolvedValue([
      { id: 'sku-created-real-1', sku: 'NX-OMG-01', variantName: 'Mặc định', stock: 1, quantityAvailable: 1 },
    ])
    const adjustStockSpy = vi.spyOn(sellerInventoryApi, 'adjustInventoryStock').mockResolvedValue({
      newStock: 1,
    })
    const uploadImagesSpy = vi.spyOn(mediaApi, 'uploadProductImages').mockResolvedValue([
      { url: 'https://cdn.nexus.vn/quick-omega.jpg', originalFilename: 'omega.jpg' },
    ])

    render(<SellerAuctionsPage initialAuctions={SAMPLE_SELLER_AUCTIONS} />)
    fireEvent.click(screen.getByRole('button', { name: /\+ Tạo phiên đấu giá/i }))
    const dialog = await screen.findByRole('dialog', { name: /Tạo phiên đấu giá mới/i })

    // Wait for inventory list to load
    await waitFor(() => {
      expect(within(dialog).getByText(/Chọn sản phẩm có sẵn từ kho \(1\)/i)).toBeInTheDocument()
    })

    // Cannot submit with empty title or without selecting a real SKU
    fireEvent.change(within(dialog).getByLabelText(/Tiêu đề lô đấu giá/i), {
      target: { value: 'Lô tự nhập chưa có SKU' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: /Mở phiên đấu giá/i }))
    expect(await within(dialog).findByText(/Sản phẩm chưa có SKU thật trong kho/i)).toBeInTheDocument()
    expect(createAuctionSpy).not.toHaveBeenCalled()

    // Open dropdown -> verifies stock === 0 shows "Hết hàng trong kho" disabled option
    fireEvent.click(within(dialog).getByRole('button', { name: /Chọn sản phẩm còn hàng từ kho/i }))
    expect(await within(dialog).findByText('Hết hàng trong kho')).toBeInTheDocument()
    const outOfStockOpt = within(dialog).getByRole('option', { name: /Đồng hồ Hết Hàng/i })
    expect(outOfStockOpt).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(outOfStockOpt)
    expect(within(dialog).queryByDisplayValue('sku-zero-stock')).not.toBeInTheDocument()

    // Quick create product & stock = 1 when missing from inventory, including product image upload
    fireEvent.click(within(dialog).getByRole('button', { name: /\+ Tạo sản phẩm & Nhập kho ngay/i }))
    fireEvent.change(within(dialog).getByLabelText(/Tên sản phẩm/i), {
      target: { value: 'Omega Speedmaster Mới Nhập' },
    })
    fireEvent.change(within(dialog).getByLabelText(/Giá niêm yết/i), {
      target: { value: '75000000' },
    })
    const quickImgInput = within(dialog).getByLabelText(/Thêm ảnh sản phẩm tạo nhanh/i)
    const testFile = new File(['img-bytes'], 'omega.jpg', { type: 'image/jpeg' })
    fireEvent.change(quickImgInput, { target: { files: [testFile] } })

    await waitFor(() => {
      expect(uploadImagesSpy).toHaveBeenCalledWith([testFile])
      expect(within(dialog).getByAltText('omega.jpg')).toBeInTheDocument()
    })

    fireEvent.click(within(dialog).getByRole('button', { name: /Lưu & Gắn vào đấu giá/i }))

    await waitFor(() => {
      expect(createProdSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Omega Speedmaster Mới Nhập',
          categoryId: 'store-cat-1',
          status: 'ACTIVE',
          stock: 1,
          images: [{ url: 'https://cdn.nexus.vn/quick-omega.jpg', isPrimary: true }],
        })
      )
      expect(adjustStockSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          skuId: 'sku-created-real-1',
          newStock: 1,
        })
      )
      expect(within(dialog).getByDisplayValue('sku-created-real-1')).toBeInTheDocument()
      expect(within(dialog).getByAltText('Xem trước ảnh đấu giá')).toHaveAttribute(
        'src',
        'https://cdn.nexus.vn/quick-omega.jpg'
      )
    })
  })
})
