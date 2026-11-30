import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import AdminAuctionDossierPage from './AdminAuctionDossierPage'
import * as api from '../../api/adminAuctions'

vi.mock('../../components/layout/AdminHeader', () => ({ default: () => null }))
vi.mock('../../components/layout/AdminFooter', () => ({ default: () => null }))

const auctionId = 'a9977d2d-aa59-4c1f-93a7-6c9d2b7530ed'
const auction = { id: auctionId, status: 'CANCELLED', product_name: 'Nexus Test Lot', cancel_reason: 'Sai thông tin lô' }

describe('Admin auction dossier', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('shows a cancelled auction and retries creating a report with the same request ID', async () => {
    vi.spyOn(api, 'fetchAdminAuctionDossier').mockResolvedValue({ auction })
    vi.spyOn(api, 'fetchAdminAuctionIncidents').mockResolvedValue([])
    const report = vi.spyOn(api, 'reportAdminAuctionIncident')
      .mockRejectedValueOnce({ status: 503 })
      .mockResolvedValueOnce({ ticketNumber: 'INC-42' })

    render(<AdminAuctionDossierPage auctionId={auctionId} search="?tab=incidents&report=1" />)
    expect(await screen.findByText('Sai thông tin lô')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Tiêu đề'), { target: { value: 'Sai thông tin' } })
    fireEvent.change(screen.getByLabelText('Mô tả'), { target: { value: 'Cần kiểm tra lại sản phẩm' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi báo cáo' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể gửi báo cáo')
    fireEvent.click(screen.getByRole('button', { name: 'Gửi báo cáo' }))
    expect(await screen.findByRole('link', { name: 'INC-42' })).toHaveAttribute('href', '/admin/tickets/INC-42')
    expect(report.mock.calls[1]).toEqual(report.mock.calls[0])
  })

  it('marks a cancelled auction deposit as pending when the wallet confirms only the hold', async () => {
    vi.spyOn(api, 'fetchAdminAuctionDossier').mockImplementation(async (_, options) => (
      options.section === 'deposits'
        ? [{ id: 'dep-1', bidderId: 'buyer-1', amount: 50000, status: 'HELD' }]
        : { auction }
    ))
    vi.spyOn(api, 'fetchAdminAuctionWalletEntries').mockResolvedValue([{
      id: 'tx-1', userId: 'buyer-1', amount: 50000, status: 'COMPLETED',
      type: 'AUCTION_DEPOSIT_HOLD', referenceId: `${auctionId}:dep-1`,
    }])

    render(<AdminAuctionDossierPage auctionId={auctionId} search="?tab=deposits" />)
    expect(await screen.findByText('Đã giữ tiền · Chờ xử lý')).toBeInTheDocument()
    expect(screen.getByText('Mã giao dịch tx-1')).toBeInTheDocument()
  })
})
