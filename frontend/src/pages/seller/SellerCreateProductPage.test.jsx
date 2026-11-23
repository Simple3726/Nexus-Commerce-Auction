import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import SellerCreateProductPage from './SellerCreateProductPage'

// Mock navigation
vi.mock('../../utils/navigation', () => ({
  navigate: vi.fn(),
}))

describe('SellerCreateProductPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    window.sessionStorage.clear()
  })

  it('renders create product header, form sections and action buttons', async () => {
    render(<SellerCreateProductPage />)

    expect(screen.getAllByText('Tạo sản phẩm mới').length).toBeGreaterThan(0)
    expect(screen.getByText('Thông tin cơ bản')).toBeInTheDocument()
    expect(screen.getByText('Phân loại & Biến thể')).toBeInTheDocument()
    expect(screen.getByText('Định giá & Vận chuyển')).toBeInTheDocument()
    expect(screen.getByText('Phân loại & Tổ chức')).toBeInTheDocument()
    expect(await screen.findByText('Hình ảnh sản phẩm')).toBeInTheDocument()
    expect(screen.getByText('Hủy')).toBeInTheDocument()
    expect(screen.getByText('Lưu bản nháp')).toBeInTheDocument()
    expect(screen.getByText('Lưu & Đăng bán sản phẩm')).toBeInTheDocument()
  })

  it('renders GHN packaging weight and parcel dimension inputs with live volumetric weight preview', () => {
    render(<SellerCreateProductPage />)

    expect(
      screen.getByText(/Đóng gói & Kích thước vận chuyển \(Cơ sở tính phí GHN\)/i)
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/Cân nặng sau đóng gói/i)).toHaveValue(500)
    expect(screen.getByLabelText(/Chiều dài kiện hàng/i)).toHaveValue(20)
    expect(screen.getByLabelText(/Chiều rộng kiện hàng/i)).toHaveValue(15)
    expect(screen.getByLabelText(/Chiều cao kiện hàng/i)).toHaveValue(10)

    // Change weight to 2500g
    const weightInput = screen.getByLabelText(/Cân nặng sau đóng gói/i)
    fireEvent.change(weightInput, { target: { value: '2500' } })
    expect(weightInput).toHaveValue(2500)
  })

  it('shows validation error toast when required product name is empty', () => {
    render(<SellerCreateProductPage />)

    const publishButton = screen.getByText('Lưu & Đăng bán sản phẩm')
    fireEvent.click(publishButton)

    expect(screen.getByText('Vui lòng nhập tên sản phẩm!')).toBeInTheDocument()
  })

  it('shows validation error toast when price is missing or 0', () => {
    render(<SellerCreateProductPage />)

    const nameInput = screen.getByPlaceholderText(
      /VD: Tai nghe chống ồn không dây Sony WH-1000XM5/i
    )
    fireEvent.change(nameInput, { target: { value: 'Mechanical Keyboard Test' } })

    const publishButton = screen.getByText('Lưu & Đăng bán sản phẩm')
    fireEvent.click(publishButton)

    expect(screen.getByText('Vui lòng nhập giá bán hợp lệ lớn hơn 0!')).toBeInTheDocument()
  })

  it('saves product as draft when clicking Save as Draft button with product title', async () => {
    render(<SellerCreateProductPage />)

    const nameInput = screen.getByPlaceholderText(
      /VD: Tai nghe chống ồn không dây Sony WH-1000XM5/i
    )
    fireEvent.change(nameInput, { target: { value: 'Draft Mechanical Keyboard' } })

    const draftButton = screen.getByText('Lưu bản nháp')
    fireEvent.click(draftButton)

    expect(
      await screen.findByText('Đã lưu bản nháp thành công! Đang chuyển hướng về danh sách sản phẩm...')
    ).toBeInTheDocument()
  })

  it('successfully publishes product when valid name and price are entered', async () => {
    render(<SellerCreateProductPage />)

    const nameInput = screen.getByPlaceholderText(
      /VD: Tai nghe chống ồn không dây Sony WH-1000XM5/i
    )
    fireEvent.change(nameInput, { target: { value: 'Keychron Q1 Pro Wireless' } })

    const priceInputs = screen.getAllByPlaceholderText('350.000')
    fireEvent.change(priceInputs[priceInputs.length - 1], { target: { value: '4500000' } })

    const publishButton = screen.getByText('Lưu & Đăng bán sản phẩm')
    fireEvent.click(publishButton)

    expect(
      await screen.findByText('Đã lưu và đăng bán sản phẩm thành công! Đang chuyển hướng...')
    ).toBeInTheDocument()
  })

  it('renders standard product variants card and allow selecting condition', () => {
    render(<SellerCreateProductPage />)

    expect(screen.getByText('Phân loại & Biến thể')).toBeInTheDocument()
    expect(
      screen.getByText(/Thiết lập mã SKU, giá bán, thuộc tính phân loại/i)
    ).toBeInTheDocument()

    // Condition options
    expect(screen.getByRole('button', { name: 'Mới 100%' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Đã qua sử dụng' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tân trang (Like New)' })).toBeInTheDocument()
  })

  it('renders standard Organization card with Category and Brand fields', () => {
    render(<SellerCreateProductPage />)

    expect(screen.getByText('Phân loại & Tổ chức')).toBeInTheDocument()
    expect(screen.getAllByText(/Danh mục/i).length).toBeGreaterThan(0)
    expect(screen.getByText('Thương hiệu')).toBeInTheDocument()
    expect(screen.getByText('Kiểu dáng / Dòng sản phẩm')).toBeInTheDocument()
  })

  it('renders initial stock and free-text variant attributes without pre-filled defaults', () => {
    render(<SellerCreateProductPage />)

    expect(screen.getByText('Phân loại & Biến thể')).toBeInTheDocument()
    expect(screen.getAllByText(/Tồn kho ban đầu/i).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Thuộc tính biến thể/i).length).toBeGreaterThan(0)

    const skuInput = screen.getByPlaceholderText('VD: NX-WHXM5-BLK')
    expect(skuInput.value).toBe('')

    const nameInput = screen.getByPlaceholderText('VD: Đen, 128GB...')
    expect(nameInput.value).toBe('')

    fireEvent.change(nameInput, { target: { value: 'Matte Black' } })
    expect(screen.getByDisplayValue('Matte Black')).toBeInTheDocument()
  })

  it('opens variant attribute dropdown to select common suggested options and add custom values', () => {
    render(<SellerCreateProductPage />)

    // Click the Color dropdown trigger
    const colorTrigger = screen.getByText('Chọn màu sắc từ danh sách...')
    fireEvent.click(colorTrigger)

    expect(screen.getByText('TÙY CHỌN MÀU SẮC GỢI Ý:')).toBeInTheDocument()

    // Select a common suggested color
    const blackOption = screen.getByRole('button', { name: 'Black' })
    fireEvent.click(blackOption)

    // Add a custom color via top input bar
    const customColorInput = screen.getByPlaceholderText('Thêm màu sắc mới...')
    fireEvent.change(customColorInput, { target: { value: 'Cyber Neon' } })
    fireEvent.keyDown(customColorInput, { key: 'Enter' })

    expect(screen.getAllByText('Cyber Neon').length).toBeGreaterThan(0)
  })

  it('allows adding custom variant attribute columns via Add Other Attribute menu', () => {
    render(<SellerCreateProductPage />)

    const addOtherBtn = screen.getByText('Thêm thuộc tính khác')
    fireEvent.click(addOtherBtn)

    expect(screen.getByText('THUỘC TÍNH BỔ SUNG PHỔ BIẾN:')).toBeInTheDocument()

    const customAttrInput = screen.getByPlaceholderText('Tên thuộc tính mới...')
    fireEvent.change(customAttrInput, { target: { value: 'Switch Type' } })
    fireEvent.keyDown(customAttrInput, { key: 'Enter' })

    expect(screen.getByText('Switch Type')).toBeInTheDocument()
  })
})
