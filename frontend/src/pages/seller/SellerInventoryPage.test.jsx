import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { SellerInventoryPage } from './SellerInventoryPage'

const { FIXTURE_PRODUCTS } = vi.hoisted(() => ({
  FIXTURE_PRODUCTS: [
    {
      id: 'prod-001',
      name: 'Vintage Chrono Mechanical Watch 1970s',
      sku: 'NX-WATCH-70S',
      category: 'Haute Horology',
      condition: 'USED',
      displayPrice: 350000000,
      stock: 7,
      lowStockThreshold: 5,
      status: 'ACTIVE',
      thumbnail: 'https://images.unsplash.com/photo-1524805444758-089113d48a6d',
    },
    {
      id: 'prod-002',
      name: 'Sony WH-1000XM5 Wireless Headphones',
      sku: 'NX-WHXM5-BLK',
      category: 'Audio Gear',
      condition: 'NEW',
      displayPrice: 8490000,
      stock: 4,
      lowStockThreshold: 10,
      status: 'ACTIVE',
      thumbnail: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b',
    },
    {
      id: 'prod-003',
      name: 'Keychron Q1 Pro Custom Wireless Keyboard',
      sku: 'NX-Q1PRO-WHT',
      category: 'Keyboards',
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

    expect(screen.getByText('Inventory & Stock Management')).toBeInTheDocument()
    expect(screen.getByText('Total SKUs')).toBeInTheDocument()
    expect(screen.getAllByText('In Stock').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Low Stock/i).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Out of Stock/i).length).toBeGreaterThan(0)
    expect(screen.getByText('Inventory Valuation')).toBeInTheDocument()
  })

  it('renders inventory table with SKUs and stock steppers', () => {
    render(<SellerInventoryPage />)

    expect(screen.getByText('NX-WATCH-70S')).toBeInTheDocument()
    expect(screen.getByText('Vintage Chrono Mechanical Watch 1970s')).toBeInTheDocument()
    expect(screen.getByText('Sony WH-1000XM5 Wireless Headphones')).toBeInTheDocument()
    expect(screen.getByText('NX-WHXM5-BLK')).toBeInTheDocument()
  })

  it('filters inventory items by clicking status tabs', () => {
    render(<SellerInventoryPage />)

    // Click on "Low Stock Alerts" tab
    const lowStockTab = screen.getByRole('button', { name: /Low Stock Alerts/i })
    fireEvent.click(lowStockTab)

    // Sony headphones has stock 4, threshold 10 -> Low Stock
    expect(screen.getByText('Sony WH-1000XM5 Wireless Headphones')).toBeInTheDocument()

    // Click on "Out of Stock" tab
    const outOfStockTab = screen.getByRole('button', { name: /^Out of Stock/i })
    fireEvent.click(outOfStockTab)

    // Keychron Q1 Pro Custom Wireless Keyboard has stock 0 -> Out of Stock
    expect(
      screen.getByText('Keychron Q1 Pro Custom Wireless Keyboard')
    ).toBeInTheDocument()

    // Vintage watch has stock 7 -> Should not be in Out of Stock
    expect(
      screen.queryByText('Vintage Chrono Mechanical Watch 1970s')
    ).not.toBeInTheDocument()
  })

  it('filters products using the search input', () => {
    render(<SellerInventoryPage />)

    const searchInput = screen.getByPlaceholderText(
      /Search by product name, SKU, or category.../i
    )
    fireEvent.change(searchInput, { target: { value: 'NX-WHXM5' } })

    expect(screen.getByText('Sony WH-1000XM5 Wireless Headphones')).toBeInTheDocument()
    expect(
      screen.queryByText('Vintage Chrono Mechanical Watch 1970s')
    ).not.toBeInTheDocument()
  })

  it('adjusts stock using inline stepper buttons', async () => {
    render(<SellerInventoryPage />)

    // Find increase stock button for Vintage watch
    const increaseBtn = screen.getByRole('button', {
      name: 'Increase stock for Vintage Chrono Mechanical Watch 1970s',
    })
    expect(increaseBtn).toBeInTheDocument()

    await act(async () => {
      fireEvent.click(increaseBtn)
    })

    // Value increments from 7 to 8
    const stockInput = screen.getByLabelText(
      'Current stock for Vintage Chrono Mechanical Watch 1970s'
    )
    expect(stockInput.value).toBe('8')
  })

  it('opens Adjust Stock modal, submits new stock count, and updates the table', async () => {
    render(<SellerInventoryPage />)

    // Click Adjust on first row
    const adjustButtons = screen.getAllByRole('button', { name: /Adjust/i })
    fireEvent.click(adjustButtons[0])

    expect(screen.getByText('Adjust Stock Level')).toBeInTheDocument()
    expect(screen.getByText('Record stock change with audit reason')).toBeInTheDocument()

    // Switch mode to '= Set Exact Count'
    const setExactBtn = screen.getByRole('button', { name: /= Set Exact Count/i })
    fireEvent.click(setExactBtn)

    // Set count to 45
    const qtyInput = screen.getByDisplayValue('10')
    fireEvent.change(qtyInput, { target: { value: '45' } })

    // Confirm adjustment
    const confirmBtn = screen.getByRole('button', {
      name: /Confirm Stock Adjustment/i,
    })
    await act(async () => {
      fireEvent.click(confirmBtn)
    })

    // Modal closed
    expect(screen.queryByText('Adjust Stock Level')).not.toBeInTheDocument()
  })

  it('opens and closes the stock audit movement trail modal', () => {
    render(<SellerInventoryPage />)

    const historyBtn = screen.getByRole('button', { name: /Stock History/i })
    fireEvent.click(historyBtn)

    expect(
      screen.getByText('Inventory Audit & Movement Trail')
    ).toBeInTheDocument()
    expect(screen.getByText('New Shipment Received')).toBeInTheDocument()

    const closeBtn = screen.getByRole('button', { name: 'Close' })
    fireEvent.click(closeBtn)

    expect(
      screen.queryByText('Inventory Audit & Movement Trail')
    ).not.toBeInTheDocument()
  })

  it('handles multi-select and batch restock modal', async () => {
    render(<SellerInventoryPage />)

    // Select all items on page
    const selectAllCheckbox = screen.getByLabelText('Select all products on page')
    fireEvent.click(selectAllCheckbox)

    // Floating batch banner appears
    expect(screen.getByText('Deselect all')).toBeInTheDocument()

    // Click "+10 to each"
    const plus10Btn = screen.getByRole('button', { name: /\+10 to each/i })
    await act(async () => {
      fireEvent.click(plus10Btn)
    })

    // Banner clears after bulk action
    expect(screen.queryByText(/\+10 to each/i)).not.toBeInTheDocument()
  })
})
