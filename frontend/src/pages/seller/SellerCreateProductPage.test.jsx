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
})
