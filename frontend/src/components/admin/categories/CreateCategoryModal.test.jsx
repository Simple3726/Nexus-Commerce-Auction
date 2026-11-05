import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import CreateCategoryModal from './CreateCategoryModal'

describe('CreateCategoryModal Component (+ New Category Button Flow)', () => {
  const mockCategories = [
    {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Haute Horology & Timepieces',
      slug: '/haute-horology-timepieces',
      level: 1,
      children: [],
    },
    {
      id: '00000000-0000-0000-0000-000000000002',
      name: 'Precision Audio & Studio Gear',
      slug: '/precision-audio-studio-gear',
      level: 1,
      children: [
        {
          id: 'sub-1',
          name: 'Audiophile Headphones',
          slug: '/precision-audio-studio-gear/headphones',
          level: 2,
        },
      ],
    },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('does not render when isOpen is false', () => {
    const { container } = render(
      <CreateCategoryModal
        isOpen={false}
        onClose={vi.fn()}
        onSaveCategory={vi.fn()}
        allCategories={mockCategories}
      />
    )
    expect(container.firstChild).toBeNull()
  })

  it('renders modal in "Create New Category" mode with form fields when opened', () => {
    render(
      <CreateCategoryModal
        isOpen={true}
        onClose={vi.fn()}
        onSaveCategory={vi.fn()}
        allCategories={mockCategories}
      />
    )

    expect(screen.getByText('Create New Category')).toBeInTheDocument()
    expect(screen.getByText(/Category Name \*/i)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/e\.g\. Mechanical Keyboards/i)).toBeInTheDocument()
    expect(screen.getByText('Auto-generate')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Create Category/i })).toBeInTheDocument()
  })

  it('auto-generates clean kebab slug for Vietnamese category names with diacritics', () => {
    render(
      <CreateCategoryModal
        isOpen={true}
        onClose={vi.fn()}
        onSaveCategory={vi.fn()}
        allCategories={mockCategories}
      />
    )

    const nameInput = screen.getByPlaceholderText(/e\.g\. Mechanical Keyboards/i)
    fireEvent.change(nameInput, { target: { value: 'Thiết bị Điện tử & Công nghệ' } })

    const slugInput = screen.getByPlaceholderText('/electronics/computing/keyboards')
    expect(slugInput.value).toBe('/thiet-bi-dien-tu-cong-nghe')

    const parentSelect = screen.getByRole('combobox')
    expect(parentSelect.value).toBe('')
    expect(screen.getByRole('option', { name: /None \(Root Category - Level 1\)/i })).toBeInTheDocument()
  })

  it('auto-generates slug when typing category name', () => {
    render(
      <CreateCategoryModal
        isOpen={true}
        onClose={vi.fn()}
        onSaveCategory={vi.fn()}
        allCategories={mockCategories}
      />
    )

    const nameInput = screen.getByPlaceholderText(/e\.g\. Mechanical Keyboards/i)
    fireEvent.change(nameInput, { target: { value: 'Mechanical Keyboards & Switches' } })

    const slugInput = screen.getByPlaceholderText('/electronics/computing/keyboards')
    expect(slugInput.value).toBe('/mechanical-keyboards-switches')
  })

  it('submits valid category data and triggers onSaveCategory callback', () => {
    const handleSave = vi.fn()
    const handleClose = vi.fn()

    render(
      <CreateCategoryModal
        isOpen={true}
        onClose={handleClose}
        onSaveCategory={handleSave}
        allCategories={mockCategories}
      />
    )

    const nameInput = screen.getByPlaceholderText(/e\.g\. Mechanical Keyboards/i)
    fireEvent.change(nameInput, { target: { value: 'Vintage Mechanical Keyboards' } })

    const submitBtn = screen.getByRole('button', { name: /Create Category/i })
    fireEvent.click(submitBtn)

    expect(handleSave).toHaveBeenCalledTimes(1)
    const savedCategory = handleSave.mock.calls[0][0]
    const isEdit = handleSave.mock.calls[0][1]

    expect(isEdit).toBe(false)
    expect(savedCategory.name).toBe('Vintage Mechanical Keyboards')
    expect(savedCategory.slug).toBe('/vintage-mechanical-keyboards')
    expect(savedCategory.level).toBe(1)
    expect(savedCategory.parentId).toBeNull()
    expect(savedCategory.ruleText).toBe('Empty • Deletable')
    expect(handleClose).toHaveBeenCalledTimes(1)
  })

  it('updates hierarchy level and slug when selecting a parent category', () => {
    const handleSave = vi.fn()

    render(
      <CreateCategoryModal
        isOpen={true}
        onClose={vi.fn()}
        onSaveCategory={handleSave}
        allCategories={mockCategories}
      />
    )

    const nameInput = screen.getByPlaceholderText(/e\.g\. Mechanical Keyboards/i)
    fireEvent.change(nameInput, { target: { value: 'Studio Reference Cables' } })

    const parentSelect = screen.getByRole('combobox')
    fireEvent.change(parentSelect, { target: { value: '00000000-0000-0000-0000-000000000002' } })

    expect(screen.getByText('Depth: Level 2')).toBeInTheDocument()

    const submitBtn = screen.getByRole('button', { name: /Create Category/i })
    fireEvent.click(submitBtn)

    const savedCategory = handleSave.mock.calls[0][0]
    expect(savedCategory.parentId).toBe('00000000-0000-0000-0000-000000000002')
    expect(savedCategory.level).toBe(2)
  })
})
