import { useCallback } from 'react'
import { Button } from '../../ui'
import { fetchAdminAuctionDossier, fetchAdminAuctionWalletEntries } from '../../../api/adminAuctions'
import { formatVND } from '../../../utils/currency'
import useAuctionResource from './useAuctionResource'

const depositStatuses = {
  HELD: 'Đang giữ',
  REFUNDED: 'Đã hoàn',
  FORFEITED: 'Đã xử lý vi phạm',
  SETTLED: 'Đã cấn trừ',
}
const walletTypes = {
  AUCTION_DEPOSIT: 'Giữ ký quỹ',
  AUCTION_DEPOSIT_HOLD: 'Giữ ký quỹ',
  AUCTION_DEPOSIT_RELEASE: 'Giải tỏa ký quỹ',
  AUCTION_DEPOSIT_SETTLE: 'Cấn trừ ký quỹ',
  AUCTION_DEPOSIT_FORFEIT_SETTLE: 'Khấu trừ ký quỹ do vi phạm',
  AUCTION_DEPOSIT_FORFEIT_CREDIT: 'Ghi có cho người bán',
  ORDER_PAYMENT: 'Thanh toán đơn hàng có cấn trừ ký quỹ',
}
const walletStatuses = { COMPLETED: 'Hoàn tất', PENDING: 'Đang xử lý', FAILED: 'Thất bại', CANCELLED: 'Đã hủy' }
const date = (value) => value ? new Date(value).toLocaleString('vi-VN') : '—'

function depositEvidence(deposit, auctionId, entries) {
  const reference = `${auctionId}:${deposit.id}`
  const related = entries.filter((entry) => (
    entry.referenceId === reference || entry.holdReferenceId === reference || entry.id === deposit.walletTxId
    || (entry.userId === deposit.bidderId && [entry.referenceId, entry.holdReferenceId].includes(auctionId))
  ))
  const confirmed = (type, userId) => related.some((entry) => {
    if (entry.type !== type || entry.status !== 'COMPLETED' || (userId && entry.userId !== userId)) return false
    // Order payments include the remaining price, so the hold delta is the deposit evidence.
    const value = type === 'ORDER_PAYMENT' ? Number(entry.holdBefore) - Number(entry.holdAfter) : Number(entry.amount)
    return value === Number(deposit.amount)
  })
  const held = confirmed('AUCTION_DEPOSIT_HOLD', deposit.bidderId) || confirmed('AUCTION_DEPOSIT', deposit.bidderId)
  const released = confirmed('AUCTION_DEPOSIT_RELEASE', deposit.bidderId)
  const settled = confirmed('AUCTION_DEPOSIT_SETTLE', deposit.bidderId) || confirmed('ORDER_PAYMENT', deposit.bidderId)
  const forfeited = confirmed('AUCTION_DEPOSIT_FORFEIT_SETTLE', deposit.bidderId) && confirmed('AUCTION_DEPOSIT_FORFEIT_CREDIT')
  return held && ({
    HELD: !released && !settled && !related.some((entry) => entry.status === 'COMPLETED'
      && entry.type === 'AUCTION_DEPOSIT_FORFEIT_SETTLE'),
    REFUNDED: released,
    SETTLED: settled,
    FORFEITED: forfeited,
  })[deposit.status]
}

export default function AuctionDepositLedger({ auctionId, auctionStatus }) {
  const loadDeposits = useCallback((signal) => fetchAdminAuctionDossier(auctionId, { section: 'deposits', signal }), [auctionId])
  const loadWallet = useCallback((signal) => fetchAdminAuctionWalletEntries(auctionId, signal), [auctionId])
  const deposits = useAuctionResource(loadDeposits)
  const wallet = useAuctionResource(loadWallet)
  const isClosed = ['CANCELLED', 'FAILED', 'UNPAID', 'COMPLETED'].includes(auctionStatus)

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="font-semibold">Sổ cái quyết toán ký quỹ</h2>
        {deposits.loading && <p role="status">Đang tải khoản ký quỹ…</p>}
        {deposits.error && (
          <div role="alert" className="space-y-2">
            <p>Không thể tải khoản ký quỹ.</p>
            <Button variant="outline" onClick={deposits.retry}>Thử lại</Button>
          </div>
        )}
        {deposits.data?.length === 0 && <p className="text-secondary">
          {wallet.data?.length > 0 ? 'Thiếu hồ sơ khoản ký quỹ cho giao dịch ví bên dưới.' : 'Chưa ghi nhận khoản ký quỹ trong hồ sơ phiên.'}
        </p>}
        {deposits.data?.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-line text-secondary">
                <tr><th scope="col" className="py-2 pr-4">Người tham gia</th><th scope="col" className="pr-4">Số tiền</th>
                  <th scope="col" className="pr-4">Trạng thái</th><th scope="col" className="pr-4">Cập nhật</th><th scope="col">Đối soát ví</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {deposits.data.map((deposit) => {
                  let reconciliation = 'Đang tải giao dịch ví'
                  if (wallet.error) reconciliation = 'Chưa tải được giao dịch ví'
                  if (wallet.data) {
                    const matches = depositEvidence(deposit, auctionId, wallet.data)
                    reconciliation = matches ? 'Đã đối chiếu' : 'Thiếu giao dịch khớp'
                    if (matches && deposit.status === 'HELD' && isClosed) reconciliation = 'Đã giữ tiền · Chờ xử lý'
                  }
                  return (
                    <tr key={deposit.id}>
                      <td className="py-3 pr-4 font-mono text-xs">{deposit.bidderId}</td>
                      <td className="pr-4 whitespace-nowrap tabular-nums">{formatVND(deposit.amount)}</td>
                      <td className="pr-4">{depositStatuses[deposit.status] ?? deposit.status}</td>
                      <td className="pr-4 whitespace-nowrap tabular-nums">{date(deposit.updatedAt)}</td>
                      <td>{reconciliation}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="space-y-3 border-t border-line pt-4">
        <h2 className="font-semibold">Giao dịch ví của phiên</h2>
        {wallet.loading && <p role="status">Đang tải giao dịch ví…</p>}
        {wallet.error && (
          <div role="alert" className="space-y-2">
            <p>Không thể tải giao dịch ví để đối soát.</p>
            <Button variant="outline" onClick={wallet.retry}>Thử lại giao dịch ví</Button>
          </div>
        )}
        {wallet.data?.length === 0 && <p className="text-secondary">Chưa có giao dịch ví tham chiếu đến phiên này.</p>}
        {wallet.data?.length > 0 && (
          <ul className="divide-y divide-line">
            {wallet.data.map((entry) => (
              <li key={entry.id} className="py-3 text-sm">
                <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                  <strong>{walletTypes[entry.type] ?? entry.type}</strong>
                  <span className="tabular-nums">{formatVND(entry.amount)} · {walletStatuses[entry.status] ?? entry.status} · {date(entry.createdAt)}</span>
                </div>
                <p className="mt-1 break-all text-secondary">Mã giao dịch {entry.id}</p>
                <p className="break-all text-secondary">Chủ ví {entry.userId} · Tham chiếu {entry.holdReferenceId || entry.referenceId}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
