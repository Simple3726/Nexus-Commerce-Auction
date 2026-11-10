import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { SellerCategoriesPage } from './SellerCategoriesPage'
import * as categoriesApi from '../../api/seller/categories'

// Mock navigation
vi.mock('../../utils/navigation', () => ({
  navigate: vi.fn(),
}))

const FIXTURE_CATEGORIES = [
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Studio Reference Headphones',
    slug: 'studio-reference-headphones',
    globalCategoryId: '22222222-2222-4222-8222-222222222222',
    globalCategoryName: 'Electronics > Audio > Headphones',
    status: 'APPROVED',
    productCount: 14,
    description: 'High-fidelity planar and dynamic driver headphones for audiophiles and producers.',
    suggestedTypes: ['Noise-Cancelling', 'Wireless', 'Over-Ear', 'Studio Monitor'],
    createdAt: '2026-09-15T08:30:00Z',
  },
  {
    id: '44444444-4444-4444-8444-111111111111',
    name: 'Custom Mechanical Keyboards',
    slug: 'custom-mechanical-keyboards',
    globalCategoryId: 'c2b3c4d5-e6f7-8a9b-0c1d-2e3f4a5b6c7d',
    globalCategoryName: 'Electronics > Computers > Peripherals',
    status: 'APPROVED',
    productCount: 8,
    description: 'Enthusiast aluminum keyboards, hot-swap PCB kits, and premium tactile switches.',
    suggestedTypes: ['Mechanical', 'Wireless', 'RGB Backlit', 'Ergonomic'],
    createdAt: '2026-09-18T10:15:00Z',
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    name: 'High-Tech Engineering Careers',
    slug: 'high-tech-engineering-careers',
    globalCategoryId: 'cat_jobs',
    globalCategoryName: 'Jobs & Careers > Recruitment & Employment',
    status: 'PENDING',
    productCount: 2,
    description: 'Senior software engineering, system architecture, and AI research opportunities.',
    suggestedTypes: ['Information Technology', 'Operations & Architecture'],
    createdAt: '2026-10-12T16:00:00Z',
  },
]

describe('SellerCategoriesPage Component', () => {
  let currentCategories = [...FIXTURE_CATEGORIES]

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    currentCategories = [...FIXTURE_CATEGORIES]

    vi.spyOn(categoriesApi, 'getSellerStoreCategories').mockImplementation(async () => [...currentCategories])
    vi.spyOn(categoriesApi, 'getStoredSellerCategories').mockImplementation(() => [...currentCategories])
    vi.spyOn(categoriesApi, 'saveSellerCategory').mockImplementation(async (input) => {
      const created = {
        id: '99999999-9999-4999-8999-999999999999',
        name: input.name,
        slug: input.name.toLowerCase().replace(/\s+/g, '-'),
        globalCategoryId: input.globalCategoryId || '22222222-2222-4222-8222-222222222222',
        globalCategoryName: 'Electronics',
        status: 'APPROVED',
        productCount: 0,
        suggestedTypes: [],
        createdAt: new Date().toISOString(),
      }
      currentCategories = [created, ...currentCategories]
      window.dispatchEvent(new CustomEvent('nexus_seller_categories_updated', { detail: currentCategories }))
      return created
    })
    vi.spyOn(categoriesApi, 'deleteSellerCategory').mockImplementation(async (id) => {
      currentCategories = currentCategories.filter((c) => c.id !== id)
      window.dispatchEvent(new CustomEvent('nexus_seller_categories_updated', { detail: currentCategories }))
      return true
    })
  })

  it('renders page header, metrics summary cards, and category table', () => {
    render(<SellerCategoriesPage />)

    // Header & breadcrumbs
    expect(screen.getAllByText('Danh mục cửa hàng').length).toBeGreaterThan(0)
    expect(
      screen.getByText(/Tổ chức sản phẩm trong cửa hàng, liên kết với danh mục hệ thống/i)
    ).toBeInTheDocument()

    // Metrics cards
    expect(screen.getByText(/Nhánh danh mục đang hoạt động/i)).toBeInTheDocument()
    expect(screen.getByText(/Đồng bộ danh mục Nexus/i)).toBeInTheDocument()

    // Table rows from seed
    expect(screen.getByText('Studio Reference Headphones')).toBeInTheDocument()
    expect(screen.getByText('Custom Mechanical Keyboards')).toBeInTheDocument()

    // Primary CTA
    expect(screen.getByText('+ Thêm danh mục')).toBeInTheDocument()
  })

  it('filters store categories when typing in search input', () => {
    render(<SellerCategoriesPage />)

    const searchInput = screen.getByPlaceholderText('Tìm kiếm danh mục...')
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

    const addBtn = screen.getByRole('button', { name: /\+ Thêm danh mục/i })
    fireEvent.click(addBtn)

    expect(screen.getByText('Thêm danh mục mới')).toBeInTheDocument()
    expect(
      screen.getByPlaceholderText(/VD: Tai nghe từ phẳng cổ điển/i)
    ).toBeInTheDocument()
    expect(screen.getByText('Tạo danh mục')).toBeInTheDocument()
  })

  it('creates a new category and displays it in the categories list', async () => {
    render(<SellerCategoriesPage />)

    // Open modal
    const addBtn = screen.getByRole('button', { name: /\+ Thêm danh mục/i })
    fireEvent.click(addBtn)

    // Fill form
    const nameInput = screen.getByPlaceholderText(/VD: Tai nghe từ phẳng cổ điển/i)
    fireEvent.change(nameInput, { target: { value: 'Rare Vinyl Records' } })

    const submitBtn = screen.getByRole('button', { name: /Tạo danh mục/i })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(screen.getByText('Rare Vinyl Records')).toBeInTheDocument()
    })
  })

  it('opens delete confirmation modal and removes category when confirmed', async () => {
    render(<SellerCategoriesPage />)

    expect(screen.getByText('Studio Reference Headphones')).toBeInTheDocument()

    // Find delete button for the first row
    const deleteButtons = screen.getAllByTitle('Xóa danh mục')
    fireEvent.click(deleteButtons[0])

    expect(screen.getByText('Xóa danh mục cửa hàng?')).toBeInTheDocument()

    const confirmBtn = screen.getByRole('button', { name: /Xác nhận xóa/i })
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(screen.queryByText('Studio Reference Headphones')).toBeNull()
    })
  })
})
