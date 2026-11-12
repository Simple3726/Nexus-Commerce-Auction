import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import SellerPromotionManagementPage from './SellerPromotionManagementPage'
import * as sellerPromotionsApi from '../../api/sellerPromotions'

vi.mock('../../utils/navigation', () => ({
  navigate: vi.fn(),
}))

const MOCK_PROMOTIONS = [
  {
    id: 'promo-01',
    code: 'DISCOUNT10',
    name: 'Giảm giá 10% mùa hè',
    description: 'Áp dụng cho tất cả đơn hàng',
    scopeType: 'SHOP_ALL',
    status: 'ACTIVE',
    discountLabel: 'Giảm 10%',
    minSpend: '300.000 ₫',
    minOrderValue: 300000,
    maxDiscountAmount: 50000,
    usedCount: 20,
    usageLimitTotal: 100,
    dateRange: '01/06/2026 - 30/06/2026',
    isPublic: true,
  },
  {
    id: 'promo-02',
    code: 'PAUSED50K',
    name: 'Voucher tạm dừng',
    description: 'Voucher tạm thời không kích hoạt',
    scopeType: 'SHOP_PRODUCT',
    status: 'PAUSED',
    discountLabel: 'Giảm 50.000 ₫',
    minSpend: '500.000 ₫',
    minOrderValue: 500000,
    usedCount: 5,
    usageLimitTotal: 50,
    dateRange: '01/05/2026 - 31/05/2026',
    isPublic: false,
    targetProducts: ['prod-1'],
  },
  {
    id: 'promo-03',
    code: 'EXPIRED100',
    name: 'Voucher hết hạn',
    description: 'Chương trình đã kết thúc',
    scopeType: 'SHOP_ALL',
    status: 'EXPIRED',
    discountLabel: 'Giảm 100.000 ₫',
    minSpend: '1.000.000 ₫',
    minOrderValue: 1000000,
    usedCount: 50,
    usageLimitTotal: 50,
    dateRange: '01/01/2026 - 31/01/2026',
    isPublic: true,
  },
]

describe('SellerPromotionManagementPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(sellerPromotionsApi, 'fetchSellerPromotions').mockResolvedValue(MOCK_PROMOTIONS)
  })

  it('renders standardized hero summary metrics, status tabs, and promotion table', async () => {
    render(<SellerPromotionManagementPage />)

    // Heading and badge
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Quản lý voucher gian hàng/i })).toBeInTheDocument()
    })
    expect(screen.getByText('Voucher gian hàng')).toBeInTheDocument()
    expect(screen.getByText('+ Tạo voucher mới')).toBeInTheDocument()

    // Status tabs
    expect(screen.getByText('Tất cả voucher')).toBeInTheDocument()
    expect(screen.getByText('Đang hoạt động')).toBeInTheDocument()
    expect(screen.getByText('Đang tạm dừng')).toBeInTheDocument()
    expect(screen.getAllByText('Đã kết thúc').length).toBeGreaterThanOrEqual(1)

    // Table rows
    expect(screen.getByText('DISCOUNT10')).toBeInTheDocument()
    expect(screen.getByText('PAUSED50K')).toBeInTheDocument()
    expect(screen.getByText('EXPIRED100')).toBeInTheDocument()
  })

  it('filters vouchers when switching status tabs', async () => {
    render(<SellerPromotionManagementPage />)

    await waitFor(() => {
      expect(screen.getByText('DISCOUNT10')).toBeInTheDocument()
    })

    // Click 'Đang hoạt động' tab
    const activeTab = screen.getByText('Đang hoạt động').closest('button')
    fireEvent.click(activeTab)

    expect(screen.getByText('DISCOUNT10')).toBeInTheDocument()
    expect(screen.queryByText('PAUSED50K')).not.toBeInTheDocument()
    expect(screen.queryByText('EXPIRED100')).not.toBeInTheDocument()

    // Click 'Đang tạm dừng' tab
    const pausedTab = screen.getByText('Đang tạm dừng').closest('button')
    fireEvent.click(pausedTab)

    expect(screen.queryByText('DISCOUNT10')).not.toBeInTheDocument()
    expect(screen.getByText('PAUSED50K')).toBeInTheDocument()
    expect(screen.queryByText('EXPIRED100')).not.toBeInTheDocument()
  })

  it('filters vouchers using search input', async () => {
    render(<SellerPromotionManagementPage />)

    await waitFor(() => {
      expect(screen.getByText('DISCOUNT10')).toBeInTheDocument()
    })

    const searchInput = screen.getByPlaceholderText(/Tìm theo mã voucher hoặc tên chiến dịch/i)
    fireEvent.change(searchInput, { target: { value: 'mùa hè' } })

    expect(screen.getByText('DISCOUNT10')).toBeInTheDocument()
    expect(screen.queryByText('PAUSED50K')).not.toBeInTheDocument()
    expect(screen.queryByText('EXPIRED100')).not.toBeInTheDocument()
  })

  it('opens Create Modal when clicking + Tạo voucher mới button', async () => {
    render(<SellerPromotionManagementPage />)

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Quản lý voucher gian hàng/i })).toBeInTheDocument()
    })

    const createBtn = screen.getByText('+ Tạo voucher mới').closest('button')
    fireEvent.click(createBtn)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Tạo Voucher Khuyến Mãi Gian Hàng/i })).toBeInTheDocument()
    })
  })
})
