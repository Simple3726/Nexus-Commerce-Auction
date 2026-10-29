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

  it('renders create product header, form sections and action buttons', () => {
    render(<SellerCreateProductPage />)

    expect(screen.getByText('Create New Product')).toBeInTheDocument()
    expect(screen.getByText('Basic Information')).toBeInTheDocument()
    expect(screen.getByText('Variants')).toBeInTheDocument()
    expect(screen.getByText('Pricing')).toBeInTheDocument()
    expect(screen.getByText('Organization')).toBeInTheDocument()
    expect(screen.getByText('Product Media')).toBeInTheDocument()
    expect(screen.getByText('Cancel')).toBeInTheDocument()
    expect(screen.getByText('Save as Draft')).toBeInTheDocument()
    expect(screen.getByText('Save & Publish Product')).toBeInTheDocument()
  })

  it('shows validation error toast when required product name is empty', () => {
    render(<SellerCreateProductPage />)

    const publishButton = screen.getByText('Save & Publish Product')
    fireEvent.click(publishButton)

    expect(screen.getByText('Please enter product name!')).toBeInTheDocument()
  })

  it('shows validation error toast when price is missing or 0', () => {
    render(<SellerCreateProductPage />)

    const nameInput = screen.getByPlaceholderText(
      /e\.g\., Sony WH-1000XM5 Wireless Noise Cancelling Headphones/i
    )
    fireEvent.change(nameInput, { target: { value: 'Mechanical Keyboard Test' } })

    const publishButton = screen.getByText('Save & Publish Product')
    fireEvent.click(publishButton)

    expect(screen.getByText('Please enter a valid price greater than 0!')).toBeInTheDocument()
  })

  it('saves product as draft when clicking Save as Draft button with product title', async () => {
    render(<SellerCreateProductPage />)

    const nameInput = screen.getByPlaceholderText(
      /e\.g\., Sony WH-1000XM5 Wireless Noise Cancelling Headphones/i
    )
    fireEvent.change(nameInput, { target: { value: 'Draft Mechanical Keyboard' } })

    const draftButton = screen.getByText('Save as Draft')
    fireEvent.click(draftButton)

    expect(
      await screen.findByText('Draft saved successfully! Redirecting to products list...')
    ).toBeInTheDocument()
  })

  it('successfully publishes product when valid name and price are entered', async () => {
    render(<SellerCreateProductPage />)

    const nameInput = screen.getByPlaceholderText(
      /e\.g\., Sony WH-1000XM5 Wireless Noise Cancelling Headphones/i
    )
    fireEvent.change(nameInput, { target: { value: 'Keychron Q1 Pro Wireless' } })

    const priceInputs = screen.getAllByPlaceholderText('350.000')
    fireEvent.change(priceInputs[priceInputs.length - 1], { target: { value: '4500000' } })

    const publishButton = screen.getByText('Save & Publish Product')
    fireEvent.click(publishButton)

    expect(
      await screen.findByText('Product saved and published successfully! Redirecting...')
    ).toBeInTheDocument()
  })

  it('renders standard product variants card and allow selecting condition', () => {
    render(<SellerCreateProductPage />)

    expect(screen.getByText('Variants')).toBeInTheDocument()
    expect(screen.getByText(/Define SKUs, images, pricing, and options for each product variant/i)).toBeInTheDocument()

    // Condition options
    expect(screen.getByRole('button', { name: 'New' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Used' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Refurbished' })).toBeInTheDocument()
  })

  it('renders standard Organization card with Category and Brand fields', () => {
    render(<SellerCreateProductPage />)

    expect(screen.getByText('Organization')).toBeInTheDocument()
    expect(screen.getAllByText(/Category/i).length).toBeGreaterThan(0)
    expect(screen.getByText('Brand')).toBeInTheDocument()
    expect(screen.getByText('Type')).toBeInTheDocument()
  })

  it('renders quantity, color (optional/none), and size (optional/none) in the variant section', () => {
    render(<SellerCreateProductPage />)

    expect(screen.getByText('Variants')).toBeInTheDocument()
    expect(screen.getByText(/Quantity/i)).toBeInTheDocument()
    expect(screen.getByText('Color')).toBeInTheDocument()
    expect(screen.getByText('Size')).toBeInTheDocument()
    expect(screen.getAllByText(/Có thể None/i)).toHaveLength(2)

    // Check initial values
    expect(screen.getByDisplayValue('15')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Black')).toBeInTheDocument()
    expect(screen.getByDisplayValue('None')).toBeInTheDocument()

    // Test changing quantity
    const qtyInput = screen.getByDisplayValue('15')
    fireEvent.change(qtyInput, { target: { value: '25' } })
    expect(screen.getByDisplayValue('25')).toBeInTheDocument()
  })
})
