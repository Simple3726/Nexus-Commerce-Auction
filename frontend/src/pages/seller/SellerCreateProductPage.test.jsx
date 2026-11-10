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
    expect(
      screen.getByText(/Configure unique SKU, pricing, category attributes/i)
    ).toBeInTheDocument()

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

  it('renders initial stock and free-text variant attributes without pre-filled defaults', () => {
    render(<SellerCreateProductPage />)

    expect(screen.getByText('Variants')).toBeInTheDocument()
    expect(screen.getByText(/Initial Stock/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Variant Attributes/i).length).toBeGreaterThan(0)

    const skuInput = screen.getByPlaceholderText('e.g., NX-WHXM5-BLK')
    expect(skuInput.value).toBe('')

    const nameInput = screen.getByPlaceholderText('e.g., Black, 128GB...')
    expect(nameInput.value).toBe('')

    fireEvent.change(nameInput, { target: { value: 'Matte Black' } })
    expect(screen.getByDisplayValue('Matte Black')).toBeInTheDocument()
  })

  it('opens variant attribute dropdown to select common suggested options and add custom values', () => {
    render(<SellerCreateProductPage />)

    // Click the Color dropdown trigger
    const colorTrigger = screen.getByText('Select color from dropdown...')
    fireEvent.click(colorTrigger)

    expect(screen.getByText('AVAILABLE COLOR OPTIONS:')).toBeInTheDocument()

    // Select a common suggested color
    const blackOption = screen.getByRole('button', { name: 'Black' })
    fireEvent.click(blackOption)

    // Add a custom color via top input bar
    const customColorInput = screen.getByPlaceholderText('Add new color...')
    fireEvent.change(customColorInput, { target: { value: 'Cyber Neon' } })
    fireEvent.keyDown(customColorInput, { key: 'Enter' })

    expect(screen.getAllByText('Cyber Neon').length).toBeGreaterThan(0)
  })

  it('allows adding custom variant attribute columns via Add Other Attribute menu', () => {
    render(<SellerCreateProductPage />)

    const addOtherBtn = screen.getByText('Add Other Attribute')
    fireEvent.click(addOtherBtn)

    expect(screen.getByText('COMMON EXTRA ATTRIBUTES:')).toBeInTheDocument()

    const customAttrInput = screen.getByPlaceholderText('Add new attribute...')
    fireEvent.change(customAttrInput, { target: { value: 'Switch Type' } })
    fireEvent.keyDown(customAttrInput, { key: 'Enter' })

    expect(screen.getByText('Switch Type')).toBeInTheDocument()
  })
})
