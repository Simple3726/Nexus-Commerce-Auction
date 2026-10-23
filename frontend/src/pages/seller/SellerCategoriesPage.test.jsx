import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { SellerCategoriesPage } from './SellerCategoriesPage'
import * as categoriesApi from '../../api/seller/categories'

// Mock navigation
vi.mock('../../utils/navigation', () => ({
  navigate: vi.fn(),
}))

describe('SellerCategoriesPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    categoriesApi.resetSellerCategories()
  })

  it('renders page header, metrics summary cards, and category table', () => {
    render(<SellerCategoriesPage />)

    // Header & breadcrumbs
    expect(screen.getAllByText('Store Categories').length).toBeGreaterThan(0)
    expect(
      screen.getByText(/Organize store products, map to global catalog taxonomy/i)
    ).toBeInTheDocument()

    // Metrics cards
    expect(screen.getByText(/Storefront Nodes/i)).toBeInTheDocument()
    expect(screen.getByText(/Nexus Catalog Alignment/i)).toBeInTheDocument()

    // Table rows from seed
    expect(screen.getByText('Studio Reference Headphones')).toBeInTheDocument()
    expect(screen.getByText('Custom Mechanical Keyboards')).toBeInTheDocument()

    // Primary CTA
    expect(screen.getByText('+ Add Category')).toBeInTheDocument()
  })

  it('filters store categories when typing in search input', () => {
    render(<SellerCategoriesPage />)

    const searchInput = screen.getByPlaceholderText('Search categories...')
    fireEvent.change(searchInput, { target: { value: 'Mechanical' } })

    expect(screen.getByText('Custom Mechanical Keyboards')).toBeInTheDocument()
    expect(screen.queryByText('Studio Reference Headphones')).toBeNull()
  })

  it('filters store categories by status dropdown', () => {
    render(<SellerCategoriesPage />)

    const selects = screen.getAllByRole('combobox')
    const statusSelect = selects[0]
    fireEvent.change(statusSelect, { target: { value: 'PENDING' } })

    expect(screen.getByText('High-Tech Engineering Careers')).toBeInTheDocument()
    expect(screen.queryByText('Studio Reference Headphones')).toBeNull()
  })

  it('opens Add Category modal when clicking + Add Category button', () => {
    render(<SellerCategoriesPage />)

    const addBtn = screen.getByRole('button', { name: /\+ Add Category/i })
    fireEvent.click(addBtn)

    expect(screen.getByText('Add New Category')).toBeInTheDocument()
    expect(
      screen.getByPlaceholderText(/e\.g\. Vintage Planar Headphones/i)
    ).toBeInTheDocument()
    expect(screen.getByText('Create Category')).toBeInTheDocument()
  })

  it('creates a new category and displays it in the categories list', async () => {
    render(<SellerCategoriesPage />)

    // Open modal
    const addBtn = screen.getByRole('button', { name: /\+ Add Category/i })
    fireEvent.click(addBtn)

    // Fill form
    const nameInput = screen.getByPlaceholderText(/e\.g\. Vintage Planar Headphones/i)
    fireEvent.change(nameInput, { target: { value: 'Rare Vinyl Records' } })

    const submitBtn = screen.getByRole('button', { name: /Create Category/i })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(screen.getByText('Rare Vinyl Records')).toBeInTheDocument()
    })
  })

  it('opens delete confirmation modal and removes category when confirmed', async () => {
    render(<SellerCategoriesPage />)

    expect(screen.getByText('Studio Reference Headphones')).toBeInTheDocument()

    // Find delete button for the first row
    const deleteButtons = screen.getAllByTitle('Delete Category')
    fireEvent.click(deleteButtons[0])

    expect(screen.getByText('Delete Store Category?')).toBeInTheDocument()

    const confirmBtn = screen.getByRole('button', { name: /Confirm Delete/i })
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(screen.queryByText('Studio Reference Headphones')).toBeNull()
    })
  })
})
