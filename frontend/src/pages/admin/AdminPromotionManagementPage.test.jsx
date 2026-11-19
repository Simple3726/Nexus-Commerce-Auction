import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import AdminPromotionManagementPage from './AdminPromotionManagementPage'
import * as adminPromotionsApi from '../../api/adminPromotions'

vi.mock('../../components/layout/AdminHeader', () => ({
  default: ({ activeNav }) => (
    <header data-testid="admin-header" data-active-nav={activeNav}>
      AdminHeader
    </header>
  ),
}))

vi.mock('../../components/layout/AdminFooter', () => ({
  default: () => <footer data-testid="admin-footer">AdminFooter</footer>,
}))

vi.mock('../../context/NotificationContext', () => ({
  useNotifications: () => ({
    addNotification: vi.fn(),
  }),
}))

function buildSamplePromotions() {
  const scopes = ['GLOBAL', 'SHIPPING', 'CATEGORY']
  const statuses = ['ACTIVE', 'PAUSED', 'EXPIRED']
  const discountTypes = ['PERCENT', 'FIXED', 'SHIPPING']
  const audiences = ['ALL', 'FIRST_TIME', 'VIP', 'HIGH_LTV']

  return Array.from({ length: 12 }, (_, idx) => {
    const n = idx + 1
    const scope = scopes[idx % scopes.length]
    const status = statuses[idx % statuses.length]
    const discountType = scope === 'SHIPPING' ? 'SHIPPING' : discountTypes[idx % 2]
    const audience = audiences[idx % audiences.length]
    const discountValue = discountType === 'PERCENT' ? 15 : 50000
    const discountLabel =
      discountType === 'PERCENT'
        ? `${discountValue}%`
        : discountType === 'SHIPPING'
          ? 'Freeship 30.000₫'
          : '50.000₫'

    return {
      id: `promo-${n}`,
      code: `NEXUS${String(n).padStart(2, '0')}`,
      name: `Chiến dịch Khuyến mãi ${n}`,
      description: `Ưu đãi thử nghiệm số ${n}`,
      scope,
      discountType,
      discountValue,
      discountLabel,
      minSpend: '200.000₫',
      minSpendValue: 200000,
      maxCap: '100.000₫',
      maxCapValue: 100000,
      used: n * 10,
      limit: 500,
      usagePct: Math.min(100, Math.round(((n * 10) / 500) * 100)),
      status,
      dateRange: '01/01/2026 - 31/12/2026',
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      timeStatus: status === 'EXPIRED' ? 'Đã kết thúc' : 'Đang diễn ra',
      timeColor: status === 'EXPIRED' ? 'red' : 'emerald',
      categoryTargets: scope === 'CATEGORY' ? ['Đồng hồ', 'Trang sức'] : [],
      categories: scope === 'CATEGORY' ? ['Đồng hồ', 'Trang sức'] : [],
      shippingOptions: scope === 'SHIPPING' ? ['STANDARD', 'EXPRESS'] : [],
      targetAudience: audience,
      audience,
    }
  })
}

describe('AdminPromotionManagementPage', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/admin/promotions')
    vi.spyOn(adminPromotionsApi, 'fetchAdminPromotions').mockResolvedValue(
      buildSamplePromotions(),
    )
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('applies Nimbus Sans typography to root container and main heading', async () => {
    const { container } = render(<AdminPromotionManagementPage />)

    const heading = await screen.findByRole('heading', {
      name: /Quản Lý Khuyến Mãi & Mã Giảm Giá/i,
    })

    expect(heading).toBeInTheDocument()
    expect(heading.style.fontFamily).toContain('Nimbus Sans')
    expect(container.firstChild).toHaveClass('font-nimbus')
    expect(container.firstChild.style.fontFamily).toContain('Nimbus Sans')
  })

  it('paginates dynamically by rowsPerPage, bounds Next button, and supports filter reset', async () => {
    render(<AdminPromotionManagementPage />)

    await screen.findByText('Chiến dịch Khuyến mãi 1')

    const table = screen.getByRole('table', {
      name: /Danh sách chiến dịch khuyến mãi/i,
    })

    const paginationNav = screen.getByRole('navigation', {
      name: /Phân trang chiến dịch khuyến mãi/i,
    })

    // Page 1 shows 10 items, item 11 is not yet rendered
    expect(within(table).getByText('Chiến dịch Khuyến mãi 10')).toBeInTheDocument()
    expect(within(table).queryByText('Chiến dịch Khuyến mãi 11')).not.toBeInTheDocument()
    expect(paginationNav).toHaveTextContent(/Hiển thị 1-10 trong tổng số 12 chiến dịch/i)

    const prevButton = screen.getByRole('button', { name: 'Trang trước' })
    const nextButton = screen.getByRole('button', { name: 'Trang sau' })
    expect(prevButton).toBeDisabled()
    expect(nextButton).not.toBeDisabled()

    // Navigate to page 2 -> shows remaining 2 items and disables Next
    fireEvent.click(nextButton)
    expect(await within(table).findByText('Chiến dịch Khuyến mãi 11')).toBeInTheDocument()
    expect(within(table).getByText('Chiến dịch Khuyến mãi 12')).toBeInTheDocument()
    expect(within(table).queryByText('Chiến dịch Khuyến mãi 1')).not.toBeInTheDocument()
    expect(paginationNav).toHaveTextContent(/Hiển thị 11-12 trong tổng số 12 chiến dịch/i)
    expect(nextButton).toBeDisabled()

    // Change rows per page to 5 -> resets to page 1 with 3 total pages
    const rowsSelect = screen.getByRole('combobox', {
      name: 'Số dòng hiển thị mỗi trang',
    })
    fireEvent.change(rowsSelect, { target: { value: '5' } })

    await waitFor(() => {
      expect(within(table).getByText('Chiến dịch Khuyến mãi 5')).toBeInTheDocument()
      expect(within(table).queryByText('Chiến dịch Khuyến mãi 6')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Trang 3' })).toBeInTheDocument()
    })

    // Search filter and reset
    const searchInput = screen.getByPlaceholderText(
      /Tìm voucher theo mã code hoặc tên chiến dịch/i,
    )
    fireEvent.change(searchInput, { target: { value: 'NEXUS12' } })

    await waitFor(() => {
      expect(within(table).getByText('Chiến dịch Khuyến mãi 12')).toBeInTheDocument()
      expect(within(table).queryByText('Chiến dịch Khuyến mãi 1')).not.toBeInTheDocument()
    })

    const resetButton = screen.getByRole('button', { name: /Đặt lại lọc/i })
    fireEvent.click(resetButton)

    await waitFor(() => {
      expect(searchInput).toHaveValue('')
      expect(within(table).getByText('Chiến dịch Khuyến mãi 1')).toBeInTheDocument()
    })
  })

  it('syncs ?status=active URL query param into status filter and filters campaigns', async () => {
    window.history.replaceState({}, '', '/admin/promotions?status=active')

    render(<AdminPromotionManagementPage />)

    await screen.findByText('Chiến dịch Khuyến mãi 1')

    const statusSelect = screen.getByRole('combobox', {
      name: 'Lọc theo trạng thái chiến dịch',
    })
    expect(statusSelect).toHaveValue('active')

    const table = screen.getByRole('table')
    // Promo 1 is ACTIVE, Promo 2 is PAUSED, Promo 3 is EXPIRED
    expect(within(table).getByText('Chiến dịch Khuyến mãi 1')).toBeInTheDocument()
    expect(within(table).queryByText('Chiến dịch Khuyến mãi 2')).not.toBeInTheDocument()
    expect(within(table).queryByText('Chiến dịch Khuyến mãi 3')).not.toBeInTheDocument()
  })

  it('provides WCAG accessible controls, nav landmarks, and current page indicator', async () => {
    render(<AdminPromotionManagementPage />)

    await screen.findByText('Chiến dịch Khuyến mãi 1')

    const searchInput = screen.getByLabelText(
      /Tìm voucher theo mã code hoặc tên chiến dịch/i,
    )
    expect(searchInput).toHaveAttribute('id', 'promotion-search-input')

    const paginationNav = screen.getByRole('navigation', {
      name: /Phân trang chiến dịch khuyến mãi/i,
    })
    expect(paginationNav).toBeInTheDocument()

    const activePageBtn = within(paginationNav).getByRole('button', {
      name: 'Trang 1',
    })
    expect(activePageBtn).toHaveAttribute('aria-current', 'page')
  })

  it('lazy-loads CreatePromotionModal and PromotionDetailDrawer and closes them on Escape', async () => {
    render(<AdminPromotionManagementPage />)

    await screen.findByText('Chiến dịch Khuyến mãi 1')

    // Open CreatePromotionModal
    const createBtn = screen.getByRole('button', {
      name: /Tạo Mới Voucher Khuyến Mãi/i,
    })
    fireEvent.click(createBtn)

    const createDialog = await screen.findByRole('dialog', {
      name: /Tạo|Voucher|Khuyến Mãi/i,
    })
    expect(createDialog).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    // Open PromotionDetailDrawer by clicking campaign name/detail trigger
    const detailTrigger = screen.getByRole('button', {
      name: /Chiến dịch Khuyến mãi 1$/i,
    })
    fireEvent.click(detailTrigger)

    const drawerDialog = await screen.findByRole('dialog')
    expect(drawerDialog).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })
})

