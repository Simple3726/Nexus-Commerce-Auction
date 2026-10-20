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
  })

  it('renders create product header, form sections and action buttons', () => {
    render(<SellerCreateProductPage />)

    expect(screen.getByText('Create New Product')).toBeInTheDocument()
    expect(screen.getByText('Basic Information')).toBeInTheDocument()
    expect(screen.getByText('Variants')).toBeInTheDocument()
    expect(screen.getByText('Pricing')).toBeInTheDocument()
    expect(screen.getByText('Cancel')).toBeInTheDocument()
    expect(screen.getByText('Save as Draft')).toBeInTheDocument()
    expect(screen.getByText('Save & Publish Product')).toBeInTheDocument()
  })

  it('shows validation error toast when required product name is empty', () => {
    render(<SellerCreateProductPage />)

    const nameInput = screen.getByPlaceholderText(
      /e\.g\., Sony WH-1000XM5 Wireless Noise Cancelling Headphones/i
    )

    // Clear product name
    fireEvent.change(nameInput, { target: { value: '' } })

    const publishButton = screen.getByText('Save & Publish Product')
    fireEvent.click(publishButton)

    expect(screen.getByText('Vui lòng nhập Tên sản phẩm!')).toBeInTheDocument()
  })

  it('saves product as draft when clicking Save as Draft button', () => {
    render(<SellerCreateProductPage />)

    const draftButton = screen.getByText('Save as Draft')
    fireEvent.click(draftButton)

    expect(
      screen.getByText(
        'Bản nháp đã được lưu thành công! Đang chuyển hướng về danh sách...'
      )
    ).toBeInTheDocument()
  })

  it('successfully publishes product and displays success notification', () => {
    render(<SellerCreateProductPage />)

    const publishButton = screen.getByText('Save & Publish Product')
    fireEvent.click(publishButton)

    expect(
      screen.getByText(
        'Sản phẩm đã được lưu và đăng bán thành công! Đang chuyển hướng...'
      )
    ).toBeInTheDocument()
  })

  it('renders specialized Real Estate card and hides variants when Real Estate category is selected', () => {
    render(<SellerCreateProductPage />)

    // Open category dropdown
    const categoryBtn = screen.getByText(/Electronics > Audio > Headphones/i)
    fireEvent.click(categoryBtn)

    // Select Real Estate category
    const realEstateOption = screen.getByText(/Bất động sản > Mua bán Nhà đất & Căn hộ/i)
    fireEvent.click(realEstateOption)

    // Expect Real Estate specs card to appear
    expect(
      screen.getByText('Thông Tin Bất Động Sản (Chuẩn Nhà Tốt / Chợ Tốt)')
    ).toBeInTheDocument()
    expect(screen.getByText('Chuyên mục BĐS')).toBeInTheDocument()
    expect(screen.getByText(/Diện tích \(m²\)/i)).toBeInTheDocument()

    // Variants section should be hidden for real estate
    expect(screen.queryByText('Variants')).not.toBeInTheDocument()
  })

  it('renders specialized Job card when Jobs category is selected', () => {
    render(<SellerCreateProductPage />)

    // Open category dropdown
    const categoryBtn = screen.getByText(/Electronics > Audio > Headphones/i)
    fireEvent.click(categoryBtn)

    // Select Job category
    const jobOption = screen.getByText(/Việc làm > Tuyển dụng & Nghề nghiệp/i)
    fireEvent.click(jobOption)

    // Expect Job specs card to appear
    expect(
      screen.getByText('Thông Tin Tuyển Dụng (Chuẩn Việc Làm Tốt / Chợ Tốt)')
    ).toBeInTheDocument()
    expect(screen.getByText('Chuyên mục Việc làm')).toBeInTheDocument()
    expect(screen.getByText(/Mức lương \/ Thu nhập dự kiến/i)).toBeInTheDocument()
  })
})
