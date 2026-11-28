import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import CategoryMappingTable from './CategoryMappingTable'

function buildMockMappings(count) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `map-${idx + 1}`,
    storeCategoryId: `map-${idx + 1}`,
    name: `Danh mục gian hàng ${idx + 1}`,
    storeCategoryName: `Danh mục gian hàng ${idx + 1}`,
    slug: `danh-muc-${idx + 1}`,
    globalCategoryName: 'Điện tử & Công nghệ',
    suggestedTypes: ['Phụ kiện', 'Chính hãng'],
    sellerId: `seller-${idx + 1}`,
    status: idx % 3 === 0 ? 'APPROVED' : idx % 3 === 1 ? 'REJECTED' : 'PENDING',
    requestedAt: '2026-11-10T08:00:00Z',
  }))
}

describe('CategoryMappingTable Component', () => {
  it('supports dynamic pagination across pages and rows-per-page changes', () => {
    const mappings = buildMockMappings(12)
    render(
      <CategoryMappingTable
        mappings={mappings}
        isLoading={false}
        onRefresh={vi.fn()}
        onApproveQuick={vi.fn()}
        onRejectQuick={vi.fn()}
      />
    )

    // Default rowsPerPage = 10 -> items 1..10 shown, item 11 on page 2
    expect(screen.getByText('Danh mục gian hàng 1')).toBeInTheDocument()
    expect(screen.getByText('Danh mục gian hàng 10')).toBeInTheDocument()
    expect(screen.queryByText('Danh mục gian hàng 11')).not.toBeInTheDocument()

    // Navigate to page 2
    fireEvent.click(screen.getByRole('button', { name: 'Trang 2' }))
    expect(screen.getByText('Danh mục gian hàng 11')).toBeInTheDocument()
    expect(screen.getByText('Danh mục gian hàng 12')).toBeInTheDocument()
    expect(screen.queryByText('Danh mục gian hàng 1')).not.toBeInTheDocument()

    // Change rowsPerPage to 5 -> resets to page 1 and creates 3 pages
    const rowsSelect = screen.getByRole('combobox', { name: 'Số dòng yêu cầu ánh xạ mỗi trang' })
    fireEvent.change(rowsSelect, { target: { value: '5' } })
    expect(screen.getByText('Danh mục gian hàng 1')).toBeInTheDocument()
    expect(screen.queryByText('Danh mục gian hàng 6')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Trang 3' })).toBeInTheDocument()
  })

  it('filters by status tab and resets current page to 1', () => {
    const mappings = buildMockMappings(12)
    render(
      <CategoryMappingTable
        mappings={mappings}
        isLoading={false}
        onRefresh={vi.fn()}
        onApproveQuick={vi.fn()}
        onRejectQuick={vi.fn()}
      />
    )

    // Go to page 2 first
    fireEvent.click(screen.getByRole('button', { name: 'Trang 2' }))
    expect(screen.getByText('Danh mục gian hàng 11')).toBeInTheDocument()

    // Filter by "Chờ duyệt" -> 4 PENDING items (indices 2, 5, 8, 11 -> numbers 3, 6, 9, 12)
    fireEvent.click(screen.getByRole('button', { name: 'Chờ duyệt' }))
    expect(screen.getByText('Danh mục gian hàng 3')).toBeInTheDocument()
    expect(screen.getByText('Danh mục gian hàng 12')).toBeInTheDocument()
    expect(screen.queryByText('Danh mục gian hàng 1')).not.toBeInTheDocument()
  })
})

