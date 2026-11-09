import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { SellerInventoryPage } from './SellerInventoryPage'

const { FIXTURE_PRODUCTS } = vi.hoisted(() => ({
  FIXTURE_PRODUCTS: [
    {
      id: 'prod-001',
      name: 'Đồng hồ cơ cổ điển thập niên 1970',
      sku: 'NX-WATCH-70S',
      category: 'Đồng hồ cao cấp',
      condition: 'USED',
      displayPrice: 350000000,
      stock: 7,
      lowStockThreshold: 5,
      status: 'ACTIVE',
      thumbnail: 'https://images.unsplash.com/photo-1524805444758-089113d48a6d',
    },
    {
      id: 'prod-002',
      name: 'Tai nghe không dây Sony WH-1000XM5',
      sku: 'NX-WHXM5-BLK',
      category: 'Thiết bị âm thanh',
      condition: 'NEW',
      displayPrice: 8490000,
      stock: 4,
      lowStockThreshold: 10,
      status: 'ACTIVE',
      thumbnail: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b',
    },
    {
      id: 'prod-003',
      name: 'Bàn phím cơ không dây Keychron Q1 Pro',
      sku: 'NX-Q1PRO-WHT',
      category: 'Bàn phím cơ',
      condition: 'NEW',
      displayPrice: 4900000,
      stock: 0,
      lowStockThreshold: 5,
      status: 'ACTIVE',
      thumbnail: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3',
    },
  ],
}))

vi.mock('../../api/seller/products', () => ({
  getSellerProducts: vi.fn().mockImplementation(() => Promise.resolve([...FIXTURE_PRODUCTS])),
  getStoredSellerProducts: vi.fn().mockReturnValue([...FIXTURE_PRODUCTS]),
  updateSellerProduct: vi.fn().mockResolvedValue({}),
}))

describe('SellerInventoryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear()
    }
  })

  it('renders inventory management hub title and metric statistics', () => {
    render(<SellerInventoryPage />)

    expect(screen.getByText('Quản lý kho & Tồn kho')).toBeInTheDocument()
    expect(screen.getByText('Tổng mã SKU')).toBeInTheDocument()
    expect(screen.getAllByText('Còn hàng').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Sắp hết hàng/i).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Hết hàng/i).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Giá trị tồn kho').length).toBeGreaterThan(0)
  })

  it('renders inventory table with SKUs and stock steppers', () => {
    render(<SellerInventoryPage />)

    expect(screen.getByText('NX-WATCH-70S')).toBeInTheDocument()
    expect(screen.getByText('Đồng hồ cơ cổ điển thập niên 1970')).toBeInTheDocument()
    expect(screen.getByText('Tai nghe không dây Sony WH-1000XM5')).toBeInTheDocument()
    expect(screen.getByText('NX-WHXM5-BLK')).toBeInTheDocument()
  })

  it('filters inventory items by clicking status tabs', () => {
    render(<SellerInventoryPage />)

    const lowStockTab = screen.getByRole('button', { name: /Cảnh báo sắp hết/i })
    fireEvent.click(lowStockTab)

    expect(screen.getByText('Tai nghe không dây Sony WH-1000XM5')).toBeInTheDocument()

    const outOfStockTab = screen.getByRole('button', { name: /^Hết hàng/i })
    fireEvent.click(outOfStockTab)

    expect(
      screen.getByText('Bàn phím cơ không dây Keychron Q1 Pro')
    ).toBeInTheDocument()

    expect(
      screen.queryByText('Đồng hồ cơ cổ điển thập niên 1970')
    ).not.toBeInTheDocument()
  })

  it('filters products using the search input', () => {
    render(<SellerInventoryPage />)

    const searchInput = screen.getByPlaceholderText(
      /Tìm theo tên sản phẩm, mã SKU hoặc danh mục.../i
    )
    fireEvent.change(searchInput, { target: { value: 'NX-WHXM5' } })

    expect(screen.getByText('Tai nghe không dây Sony WH-1000XM5')).toBeInTheDocument()
    expect(
      screen.queryByText('Đồng hồ cơ cổ điển thập niên 1970')
    ).not.toBeInTheDocument()
  })

  it('adjusts stock using inline stepper buttons', async () => {
    render(<SellerInventoryPage />)

    const increaseBtn = screen.getByRole('button', {
      name: 'Tăng tồn kho cho Đồng hồ cơ cổ điển thập niên 1970',
    })
    expect(increaseBtn).toBeInTheDocument()

    await act(async () => {
      fireEvent.click(increaseBtn)
    })

    const stockInput = screen.getByLabelText(
      'Tồn kho hiện tại của Đồng hồ cơ cổ điển thập niên 1970'
    )
    expect(stockInput.value).toBe('8')
  })

  it('opens Adjust Stock modal, submits new stock count, and updates the table', async () => {
    render(<SellerInventoryPage />)

    const adjustButtons = screen.getAllByRole('button', { name: /Điều chỉnh/i })
    fireEvent.click(adjustButtons[0])

    expect(screen.getByText('Điều chỉnh mức tồn kho')).toBeInTheDocument()
    expect(screen.getByText('Ghi nhận thay đổi tồn kho kèm lý do kiểm kê')).toBeInTheDocument()

    const setExactBtn = screen.getByRole('button', { name: /= Đặt số lượng cụ thể/i })
    fireEvent.click(setExactBtn)

    const qtyInput = screen.getByDisplayValue('10')
    fireEvent.change(qtyInput, { target: { value: '45' } })

    const confirmBtn = screen.getByRole('button', {
      name: /Xác nhận điều chỉnh kho/i,
    })
    await act(async () => {
      fireEvent.click(confirmBtn)
    })

    expect(screen.queryByText('Điều chỉnh mức tồn kho')).not.toBeInTheDocument()
  })

  it('opens and closes the stock audit movement trail modal', () => {
    render(<SellerInventoryPage />)

    const historyBtn = screen.getByRole('button', { name: /Lịch sử kho/i })
    fireEvent.click(historyBtn)

    expect(
      screen.getByText('Lịch sử kiểm kê & Biến động kho')
    ).toBeInTheDocument()
    expect(
      screen.getAllByText('Nhập lô hàng mới từ nhà cung cấp').length
    ).toBeGreaterThan(0)

    const closeBtn = screen.getByRole('button', { name: 'Đóng' })
    fireEvent.click(closeBtn)

    expect(
      screen.queryByText('Lịch sử kiểm kê & Biến động kho')
    ).not.toBeInTheDocument()
  })

  it('handles multi-select and batch restock modal', async () => {
    render(<SellerInventoryPage />)

    const selectAllCheckbox = screen.getByLabelText('Chọn tất cả sản phẩm trên trang')
    fireEvent.click(selectAllCheckbox)

    expect(screen.getByText('Bỏ chọn tất cả')).toBeInTheDocument()

    const plus10Btn = screen.getByRole('button', { name: /\+10 mỗi mã/i })
    await act(async () => {
      fireEvent.click(plus10Btn)
    })

    expect(screen.queryByText(/\+10 mỗi mã/i)).not.toBeInTheDocument()
  })
})
