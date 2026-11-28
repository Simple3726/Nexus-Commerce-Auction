import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { SellerInventoryPage } from './SellerInventoryPage'
import * as inventoryApi from '../../api/seller/inventory'

const FIXTURE_INVENTORY = [
  {
    id: 'sku-001',
    skuId: 'sku-001',
    productId: 'prod-001',
    name: 'Đồng hồ cơ cổ điển thập niên 1970',
    sku: 'NX-WATCH-70S',
    category: 'Đồng hồ cao cấp',
    displayPrice: 350000000,
    quantityOnHand: 7,
    quantityReserved: 2,
    quantityAvailable: 5,
    lowStockThreshold: 4,
    stock: 7,
    thumbnail: 'https://images.unsplash.com/photo-1524805444758-089113d48a6d',
  },
  {
    id: 'sku-002',
    skuId: 'sku-002',
    productId: 'prod-002',
    name: 'Tai nghe không dây Sony WH-1000XM5',
    sku: 'NX-WHXM5-BLK',
    category: 'Thiết bị âm thanh',
    displayPrice: 8490000,
    quantityOnHand: 4,
    quantityReserved: 1,
    quantityAvailable: 3,
    lowStockThreshold: 10,
    stock: 4,
    thumbnail: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b',
  },
  {
    id: 'sku-003',
    skuId: 'sku-003',
    productId: 'prod-003',
    name: 'Bàn phím cơ không dây Keychron Q1 Pro',
    sku: 'NX-Q1PRO-WHT',
    category: 'Bàn phím cơ',
    displayPrice: 4900000,
    quantityOnHand: 0,
    quantityReserved: 0,
    quantityAvailable: 0,
    lowStockThreshold: 5,
    stock: 0,
    thumbnail: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3',
  },
]

const FIXTURE_AUDIT_LOGS = [
  {
    id: 'audit-1',
    skuId: 'sku-001',
    productName: 'Đồng hồ cơ cổ điển thập niên 1970',
    sku: 'NX-WATCH-70S',
    movementType: 'INFLOW',
    previousStock: 2,
    newStock: 7,
    change: 5,
    reason: 'Nhập lô hàng mới từ nhà cung cấp',
    notes: 'Lô #01',
    user: 'Quản lý kho',
    timestamp: '2026-11-11T09:00:00Z',
  },
  {
    id: 'audit-2',
    skuId: 'sku-002',
    productName: 'Tai nghe không dây Sony WH-1000XM5',
    sku: 'NX-WHXM5-BLK',
    movementType: 'DAMAGED',
    previousStock: 5,
    newStock: 4,
    change: -1,
    reason: 'Xuất hủy hàng hư hỏng',
    notes: 'Móp hộp',
    user: 'Quản lý kho',
    timestamp: '2026-11-10T10:00:00Z',
  },
]

describe('SellerInventoryPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear()
    }

    vi.spyOn(inventoryApi, 'getSellerInventory').mockResolvedValue({
      items: FIXTURE_INVENTORY.map((x) => ({ ...x })),
      page: 1,
      size: 20,
      totalElements: FIXTURE_INVENTORY.length,
      totalPages: 1,
    })
    vi.spyOn(inventoryApi, 'adjustInventoryStock').mockImplementation(
      async ({ skuId, newStock }) => ({
        item: { skuId, quantityOnHand: newStock, stock: newStock },
        previousStock: 7,
        newStock,
        change: newStock - 7,
      })
    )
    vi.spyOn(inventoryApi, 'batchAdjustInventoryStock').mockResolvedValue([])
    vi.spyOn(inventoryApi, 'getInventoryAuditLogs').mockResolvedValue({
      items: FIXTURE_AUDIT_LOGS,
      page: 1,
      size: 10,
      totalElements: 12,
      totalPages: 2,
    })
  })

  it('renders inventory management hub and SKU quantities (on-hand, reserved, threshold)', async () => {
    render(<SellerInventoryPage />)

    await waitFor(() => {
      expect(screen.getByText('NX-WATCH-70S')).toBeInTheDocument()
    })

    expect(screen.getByText('Quản lý kho & Tồn kho')).toBeInTheDocument()
    expect(screen.getByText('Tồn thực tế')).toBeInTheDocument()
    expect(screen.getByText('Đang giữ')).toBeInTheDocument()
    expect(screen.getByText('Ngưỡng cảnh báo')).toBeInTheDocument()
    expect(screen.getByText('≤ 10')).toBeInTheDocument()
    expect(screen.getByText('2')).toBeInTheDocument() // quantityReserved for sku-001
  })

  it('filters inventory items by clicking status tabs', async () => {
    render(<SellerInventoryPage />)
    await waitFor(() => expect(screen.getByText('NX-WATCH-70S')).toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: /Cảnh báo sắp hết/i }))
    expect(screen.getByText('Tai nghe không dây Sony WH-1000XM5')).toBeInTheDocument()
    expect(screen.queryByText('Đồng hồ cơ cổ điển thập niên 1970')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^Hết hàng/i }))
    expect(screen.getByText('Bàn phím cơ không dây Keychron Q1 Pro')).toBeInTheDocument()
    expect(screen.queryByText('Tai nghe không dây Sony WH-1000XM5')).not.toBeInTheDocument()
  })

  it('filters products using the search input', async () => {
    render(<SellerInventoryPage />)
    await waitFor(() => expect(screen.getByText('NX-WATCH-70S')).toBeInTheDocument())

    const searchInput = screen.getByPlaceholderText(
      /Tìm theo tên sản phẩm, mã SKU hoặc danh mục.../i
    )
    fireEvent.change(searchInput, { target: { value: 'NX-WHXM5' } })

    expect(screen.getByText('Tai nghe không dây Sony WH-1000XM5')).toBeInTheDocument()
    expect(screen.queryByText('Đồng hồ cơ cổ điển thập niên 1970')).not.toBeInTheDocument()
  })

  it('adjusts stock via POST /seller/inventory/adjust when clicking inline stepper', async () => {
    render(<SellerInventoryPage />)
    await waitFor(() => expect(screen.getByText('NX-WATCH-70S')).toBeInTheDocument())

    const increaseBtn = screen.getByRole('button', {
      name: 'Tăng tồn kho cho Đồng hồ cơ cổ điển thập niên 1970',
    })
    fireEvent.click(increaseBtn)

    await waitFor(() => {
      expect(inventoryApi.adjustInventoryStock).toHaveBeenCalledWith({
        skuId: 'sku-001',
        newStock: 8,
        reason: 'Điều chỉnh nhanh trực tiếp trên bảng',
        notes: 'Cập nhật tồn kho cho mã NX-WATCH-70S',
      })
    })

    const stockInput = screen.getByLabelText(
      'Tồn kho hiện tại của Đồng hồ cơ cổ điển thập niên 1970'
    )
    expect(stockInput.value).toBe('8')
  })

  it('opens AdjustStockModal and submits { skuId, newStock, reason, notes } without localStorage', async () => {
    render(<SellerInventoryPage />)
    await waitFor(() => expect(screen.getByText('NX-WATCH-70S')).toBeInTheDocument())

    const adjustButtons = screen.getAllByRole('button', { name: /Điều chỉnh/i })
    fireEvent.click(adjustButtons[0])

    expect(screen.getByText('Điều chỉnh mức tồn kho')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /= Đặt số lượng cụ thể/i }))

    const qtyInput = screen.getByLabelText(/Tổng số lượng mới/i)
    fireEvent.change(qtyInput, { target: { value: '45' } })

    const notesInput = screen.getByLabelText(/Ghi chú kho nội bộ/i)
    fireEvent.change(notesInput, { target: { value: 'Kiểm đếm kho tháng 11' } })

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận điều chỉnh kho/i }))

    await waitFor(() => {
      expect(inventoryApi.adjustInventoryStock).toHaveBeenCalledWith({
        skuId: 'sku-003',
        newStock: 45,
        reason: 'Nhập lô hàng mới từ nhà cung cấp',
        notes: 'Kiểm đếm kho tháng 11',
      })
    })

    await waitFor(() => {
      expect(screen.queryByText('Điều chỉnh mức tồn kho')).not.toBeInTheDocument()
    })
    expect(window.localStorage.getItem('nexus_inventory_audit_log')).toBeNull()
  })

  it('loads paginated audit logs (Inflow, Damaged, etc.) from GET /seller/inventory/audit-logs', async () => {
    render(<SellerInventoryPage />)
    await waitFor(() => expect(screen.getByText('NX-WATCH-70S')).toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: /Lịch sử kho/i }))

    await waitFor(() => {
      expect(inventoryApi.getInventoryAuditLogs).toHaveBeenCalledWith({
        page: 1,
        size: 10,
        type: 'ALL',
        search: '',
      })
      expect(screen.getByText('Nhập kho (Inflow)')).toBeInTheDocument()
      expect(screen.getByText('Hư hỏng (Damaged)')).toBeInTheDocument()
    })

    const dialog = screen.getByRole('dialog', { name: /Lịch sử kiểm kê/i })

    // Pagination next page inside audit dialog
    fireEvent.click(within(dialog).getByRole('button', { name: 'Trang tiếp' }))
    await waitFor(() => {
      expect(inventoryApi.getInventoryAuditLogs).toHaveBeenCalledWith({
        page: 2,
        size: 10,
        type: 'ALL',
        search: '',
      })
    })

    // Filter by Damaged movement type resets to page 1
    fireEvent.click(within(dialog).getByRole('button', { name: 'Damaged' }))
    await waitFor(() => {
      expect(inventoryApi.getInventoryAuditLogs).toHaveBeenCalledWith({
        page: 1,
        size: 10,
        type: 'Damaged',
        search: '',
      })
    })

    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }))
    expect(screen.queryByText('Lịch sử kiểm kê & Biến động kho')).not.toBeInTheDocument()
  })

  it('handles multi-select and calls POST /seller/inventory/batch-adjust with { items }', async () => {
    render(<SellerInventoryPage />)
    await waitFor(() => expect(screen.getByText('NX-WATCH-70S')).toBeInTheDocument())

    fireEvent.click(screen.getByLabelText('Chọn tất cả sản phẩm trên trang'))
    expect(screen.getByText('Bỏ chọn tất cả')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /\+10 mỗi mã/i }))

    await waitFor(() => {
      expect(inventoryApi.batchAdjustInventoryStock).toHaveBeenCalledWith([
        { skuId: 'sku-003', delta: 10, reason: 'Nhập nhanh +10 đơn vị' },
        { skuId: 'sku-002', delta: 10, reason: 'Nhập nhanh +10 đơn vị' },
        { skuId: 'sku-001', delta: 10, reason: 'Nhập nhanh +10 đơn vị' },
      ])
    })

    // Batch modal custom submit
    fireEvent.click(screen.getByLabelText('Chọn tất cả sản phẩm trên trang'))
    fireEvent.click(screen.getByRole('button', { name: /Tùy chỉnh điều chỉnh hàng loạt/i }))
    expect(screen.getByText('Nhập kho & Điều chỉnh hàng loạt')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '+25' }))
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận cho 3 mã SKU/i }))

    await waitFor(() => {
      expect(inventoryApi.batchAdjustInventoryStock).toHaveBeenCalledWith([
        { skuId: 'sku-001', delta: 25, reason: 'Nhập kho hàng loạt từ nhà cung cấp' },
        { skuId: 'sku-002', delta: 25, reason: 'Nhập kho hàng loạt từ nhà cung cấp' },
        { skuId: 'sku-003', delta: 25, reason: 'Nhập kho hàng loạt từ nhà cung cấp' },
      ])
    })
  })

  it('classifies SKU with on-hand > 0 but reserved == on-hand (available = 0) as Hết hàng', async () => {
    vi.spyOn(inventoryApi, 'getSellerInventory').mockResolvedValueOnce({
      items: [
        {
          id: 'sku-reserved-all',
          skuId: 'sku-reserved-all',
          productId: 'prod-reserved-all',
          name: 'Sản phẩm đang giữ hết toàn bộ tồn kho',
          sku: 'NX-RSV-01',
          category: 'Phụ kiện',
          displayPrice: 500000,
          quantityOnHand: 5,
          quantityReserved: 5,
          quantityAvailable: 0,
          lowStockThreshold: 5,
          stock: 5,
        },
      ],
      page: 1,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    })

    render(<SellerInventoryPage />)
    await waitFor(() => expect(screen.getByText('NX-RSV-01')).toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: /^Hết hàng/i }))
    expect(screen.getByText('Sản phẩm đang giữ hết toàn bộ tồn kho')).toBeInTheDocument()
  })
})
