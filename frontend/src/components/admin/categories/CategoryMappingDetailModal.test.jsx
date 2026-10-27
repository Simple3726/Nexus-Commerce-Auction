import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import CategoryMappingDetailModal from './CategoryMappingDetailModal'
import * as adminCategoriesApi from '../../../api/adminCategories'

describe('CategoryMappingDetailModal Component', () => {
  const mockMapping = {
    id: 'store-cat-uuid-1',
    storeCategoryId: 'store-cat-uuid-1',
    name: 'Studio Reference Headphones',
    storeCategoryName: 'Studio Reference Headphones',
    slug: 'studio-reference-headphones',
    globalCategoryId: '22222222-2222-4222-8222-222222222222',
    globalCategoryName: 'Electronics > Audio > Headphones',
    description: 'High-end reference planar magnetic headphones for mixing engineers.',
    suggestedTypes: ['Open-Back', 'Studio Monitor', 'Planar Magnetic'],
    sellerId: '33333333-3333-4333-8333-333333333333',
    status: 'PENDING',
    requestedAt: '2026-10-24T10:00:00Z',
    requestReason: 'We manufacture pro-grade reference monitors requiring strict global audio mapping.',
  }

  it('renders all form data from seller Add Category correctly', () => {
    render(
      <CategoryMappingDetailModal
        mapping={mockMapping}
        onClose={vi.fn()}
        onDecisionComplete={vi.fn()}
      />
    )

    expect(screen.getByText('Studio Reference Headphones')).toBeInTheDocument()
    expect(screen.getByText('/studio-reference-headphones')).toBeInTheDocument()
    expect(screen.getByText('Electronics > Audio > Headphones')).toBeInTheDocument()
    expect(
      screen.getByText('High-end reference planar magnetic headphones for mixing engineers.')
    ).toBeInTheDocument()
    expect(screen.getByText('Open-Back')).toBeInTheDocument()
    expect(screen.getByText('Studio Monitor')).toBeInTheDocument()
    expect(screen.getByText('Planar Magnetic')).toBeInTheDocument()
    expect(screen.getByText('33333333-3333-4333-8333-333333333333')).toBeInTheDocument()
    expect(screen.getByText('PENDING')).toBeInTheDocument()
  })

  it('submits approve API (F35) with complete category form data JSON', async () => {
    const approveSpy = vi
      .spyOn(adminCategoriesApi, 'approveAdminCategoryMapping')
      .mockResolvedValue({ status: 'APPROVED' })
    const onDecisionComplete = vi.fn()
    const onClose = vi.fn()

    render(
      <CategoryMappingDetailModal
        mapping={mockMapping}
        onClose={onClose}
        onDecisionComplete={onDecisionComplete}
      />
    )

    const approveButton = screen.getByRole('button', { name: /Approve Mapping \(F35\)/i })
    fireEvent.click(approveButton)

    await waitFor(() => {
      expect(approveSpy).toHaveBeenCalledWith('store-cat-uuid-1', {
        name: 'Studio Reference Headphones',
        storeCategoryName: 'Studio Reference Headphones',
        slug: 'studio-reference-headphones',
        globalCategoryId: '22222222-2222-4222-8222-222222222222',
        description: 'High-end reference planar magnetic headphones for mixing engineers.',
        suggestedTypes: ['Open-Back', 'Studio Monitor', 'Planar Magnetic'],
        sellerId: '33333333-3333-4333-8333-333333333333',
        reason: 'Approved by platform administrator.',
      })
      expect(onDecisionComplete).toHaveBeenCalledWith({
        storeCategoryId: 'store-cat-uuid-1',
        status: 'APPROVED',
        reason: 'Approved by platform administrator.',
      })
      expect(onClose).toHaveBeenCalled()
    })
  })

  it('submits reject API (F36) with reason and complete category form data JSON', async () => {
    const rejectSpy = vi
      .spyOn(adminCategoriesApi, 'rejectAdminCategoryMapping')
      .mockResolvedValue({ status: 'REJECTED' })
    const onDecisionComplete = vi.fn()
    const onClose = vi.fn()

    render(
      <CategoryMappingDetailModal
        mapping={mockMapping}
        onClose={onClose}
        onDecisionComplete={onDecisionComplete}
      />
    )

    const textarea = screen.getByPlaceholderText(/Enter approval note or mandatory rejection reason/i)
    fireEvent.change(textarea, { target: { value: 'Product items do not match high-end audio standards.' } })

    const rejectButton = screen.getByRole('button', { name: /Reject \(F36\)/i })
    fireEvent.click(rejectButton)

    await waitFor(() => {
      expect(rejectSpy).toHaveBeenCalledWith('store-cat-uuid-1', {
        name: 'Studio Reference Headphones',
        storeCategoryName: 'Studio Reference Headphones',
        slug: 'studio-reference-headphones',
        globalCategoryId: '22222222-2222-4222-8222-222222222222',
        description: 'High-end reference planar magnetic headphones for mixing engineers.',
        suggestedTypes: ['Open-Back', 'Studio Monitor', 'Planar Magnetic'],
        sellerId: '33333333-3333-4333-8333-333333333333',
        reason: 'Product items do not match high-end audio standards.',
      })
      expect(onDecisionComplete).toHaveBeenCalledWith({
        storeCategoryId: 'store-cat-uuid-1',
        status: 'REJECTED',
        reason: 'Product items do not match high-end audio standards.',
      })
      expect(onClose).toHaveBeenCalled()
    })
  })
})
