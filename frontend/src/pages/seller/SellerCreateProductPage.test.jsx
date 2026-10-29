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

    expect(screen.getByText('Please enter product name!')).toBeInTheDocument()
  })

  it('saves product as draft when clicking Save as Draft button', () => {
    render(<SellerCreateProductPage />)

    const draftButton = screen.getByText('Save as Draft')
    fireEvent.click(draftButton)

    expect(
      screen.getByText(
        'Draft saved successfully! Redirecting to products list...'
      )
    ).toBeInTheDocument()
  })

  it('successfully publishes product and displays success notification', () => {
    render(<SellerCreateProductPage />)

    const publishButton = screen.getByText('Save & Publish Product')
    fireEvent.click(publishButton)

    expect(
      screen.getByText(
        'Product saved and published successfully! Redirecting...'
      )
    ).toBeInTheDocument()
  })

  it('renders specialized Real Estate card and hides variants when Real Estate category is selected', () => {
    render(<SellerCreateProductPage />)

    // Open category dropdown
    const categoryBtn = screen.getByText(/Electronics > Audio > Headphones/i)
    fireEvent.click(categoryBtn)

    // Select Real Estate category
    const realEstateOption = screen.getByText(/Real Estate > Properties & Apartments/i)
    fireEvent.click(realEstateOption)

    // Expect Real Estate specs card to appear
    expect(
      screen.getByText('Property Specifications & Details')
    ).toBeInTheDocument()
    expect(screen.getByText('Real Estate')).toBeInTheDocument()
    expect(screen.getByText(/Usable Area \(m²\)/i)).toBeInTheDocument()

    // Variants section should be hidden for real estate
    expect(screen.queryByText('Variants')).not.toBeInTheDocument()
  })

  it('renders specialized Job card when Jobs category is selected', () => {
    render(<SellerCreateProductPage />)

    // Open category dropdown
    const categoryBtn = screen.getByText(/Electronics > Audio > Headphones/i)
    fireEvent.click(categoryBtn)

    // Select Job category
    const jobOption = screen.getByText(/Jobs & Careers > Recruitment & Employment/i)
    fireEvent.click(jobOption)

    // Expect Job specs card to appear
    expect(
      screen.getByText('Job & Compensation Details')
    ).toBeInTheDocument()
    expect(screen.getByText('Careers & Recruitment')).toBeInTheDocument()
    expect(screen.getByText(/Salary Range \/ Compensation/i)).toBeInTheDocument()
  })

  it('dynamically adapts right sidebar cards (status, organization, media) for Real Estate and Jobs', () => {
    render(<SellerCreateProductPage />)

    // Initially standard product
    expect(screen.getByText('Product Status')).toBeInTheDocument()
    expect(screen.getByText('Organization')).toBeInTheDocument()
    expect(screen.getByText('Product Media')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Sony')).toBeInTheDocument()

    // Switch to Real Estate via listing type pill
    const realEstateTab = screen.getByRole('button', { name: /Real Estate & Properties/i })
    fireEvent.click(realEstateTab)

    expect(screen.getByText('Listing Status')).toBeInTheDocument()
    expect(screen.getByText('Developer & Classification')).toBeInTheDocument()
    expect(screen.getByText('Property & Floorplan Media')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Masterise Homes')).toBeInTheDocument()

    // Switch to Jobs via listing type pill
    const jobTab = screen.getByRole('button', { name: /Jobs & Careers/i })
    fireEvent.click(jobTab)

    expect(screen.getByText('Job Posting Status')).toBeInTheDocument()
    expect(screen.getByText('Company & Industry Classification')).toBeInTheDocument()
    expect(screen.getByText('Company & Workplace Media')).toBeInTheDocument()
    expect(screen.getAllByDisplayValue('NEXUS ENTERPRISE GROUP INC.')).toHaveLength(2)

    // Switch back to Products
    const productTab = screen.getByRole('button', { name: /Products & Auctions/i })
    fireEvent.click(productTab)

    expect(screen.getByText('Product Status')).toBeInTheDocument()
    expect(screen.getByText('Organization')).toBeInTheDocument()
    expect(screen.getByText('Product Media')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Sony')).toBeInTheDocument()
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

