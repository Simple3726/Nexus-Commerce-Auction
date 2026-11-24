import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import AdminDisputeManagementPage from './AdminDisputeManagementPage'
import * as disputesApi from '../../api/adminDisputes'

vi.mock('../../components/layout/AdminHeader', () => ({
  default: () => <header data-testid="admin-header">AdminHeader</header>,
}))

vi.mock('../../components/layout/AdminFooter', () => ({
  default: () => <footer data-testid="admin-footer">AdminFooter</footer>,
}))

describe('AdminDisputeManagementPage VND & Arbitration integration', () => {
  const sampleDisputes = [
    {
      id: 'DSP-8821',
      createdTime: '2026-11-15',
      priority: 'high',
      type: 'non_delivery',
      typeBadge: 'NON-DELIVERY',
      typeBadgeColor: 'bg-amber-50 text-amber-800',
      buyer: { name: 'Khánh Văn', id: 'USR-1', trustScore: 94, initials: 'KV', bg: 'bg-blue-100', textColor: 'text-blue-800' },
      seller: { name: 'Nexus Audio', id: 'SLR-1', trustScore: 88, initials: 'NA', bg: 'bg-amber-100', textColor: 'text-amber-800' },
      item: { title: 'Sony WH-1000XM5', escrowAmount: '8.725.000 đ', escrowAmountValue: 8725000, escrowState: 'locked' },
      status: 'OPEN',
      reason: { title: 'Chưa nhận được hàng', description: 'Đơn vị vận chuyển giao nhầm' },
    },
  ]

  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
    vi.spyOn(disputesApi, 'fetchAdminDisputes').mockResolvedValue(sampleDisputes)
    vi.spyOn(disputesApi, 'arbitrateAdminDispute').mockResolvedValue({
      ...sampleDisputes[0],
      status: 'RESOLVED',
      item: { ...sampleDisputes[0].item, escrowState: 'released' },
    })
  })

  it('requires 2-step confirmation modal with amount, recipient, and irreversible warning before calling arbitrateAdminDispute on release', async () => {
    render(<AdminDisputeManagementPage />)

    expect(await screen.findByText('#DSP-8821')).toBeInTheDocument()
    expect(screen.getAllByText('8.725.000 đ').length).toBeGreaterThanOrEqual(1)
    expect(localStorage.getItem('nexus_admin_disputes')).toBeNull()

    // Step 1: Click release escrow button -> MUST NOT fire API in 1 click
    fireEvent.click(screen.getByRole('button', { name: /Giải phóng quỹ Escrow \/ Hoàn tiền/i }))
    expect(disputesApi.arbitrateAdminDispute).not.toHaveBeenCalled()

    // Confirmation modal opens with escrow amount, recipient, and irreversible warning
    const warningBox = await screen.findByTestId('escrow-confirmation-warning')
    expect(warningBox).toHaveTextContent('8.725.000 đ')
    expect(warningBox).toHaveTextContent('Nexus Audio')
    expect(warningBox).toHaveTextContent('KHÔNG THỂ HOÀN TÁC')

    // Step 2: Confirm inside modal -> now calls API
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Phán quyết/i }))

    await waitFor(() => {
      expect(disputesApi.arbitrateAdminDispute).toHaveBeenCalledWith(
        expect.objectContaining({
          disputeId: 'DSP-8821',
          resolutionType: 'release_seller',
        })
      )
    })
  })
})

