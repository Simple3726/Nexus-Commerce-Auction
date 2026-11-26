import { useEffect } from 'react'
import Icon from '../../common/Icon'
import { Button } from '../../ui'
import { formatVND } from '../../../utils/currency'

export default function TransactionDetailDrawer({
  transaction,
  submittingTxnId,
  copiedCode,
  onClose,
  onCopy,
  onRefund,
  onReleaseEscrow,
}) {
  useEffect(() => {
    if (!transaction) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [transaction, onClose])

  if (!transaction) return null

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden font-nimbus"
      role="dialog"
      aria-modal="true"
      aria-labelledby="txn-detail-drawer-title"
    >
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-lg bg-white shadow-2xl flex flex-col border-l border-[#E5E2DA]">
          {/* Header */}
          <div className="p-6 border-b border-[#E5E2DA] flex items-center justify-between bg-[#FAF9F5]">
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold"
                aria-hidden="true"
              >
                <Icon name="receipt" className="size-5" />
              </div>
              <div>
                <h2 id="txn-detail-drawer-title" className="text-sm font-bold text-[#222222]">
                  Chi Tiết Giao Dịch &amp; Đối Soát
                </h2>
                <p className="text-[11px] text-[#574239] font-mono">{transaction.id}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Đóng chi tiết giao dịch"
              className="text-[#574239] hover:text-[#222222] hover:bg-gray-100 rounded-lg"
            >
              <Icon name="close" className="size-5" aria-hidden="true" />
            </Button>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Total amount highlight */}
            <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-md">
              <span className="text-[11px] uppercase tracking-wider text-emerald-100 font-semibold">
                Tổng Giá Trị Giao Dịch
              </span>
              <div className="text-3xl font-black mt-1 font-mono tabular-nums">
                {formatVND(transaction.amount)}
              </div>
              <div className="mt-3 pt-3 border-t border-emerald-400/40 flex items-center justify-between text-xs text-emerald-100">
                <span>Mã đơn: <strong>{transaction.orderCode}</strong></span>
                <span>Cổng: <strong>{transaction.paymentMethod}</strong></span>
              </div>
            </div>

            {/* Ledger Breakdowns */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-[#574239] uppercase tracking-wider">
                Phân Bổ Dòng Tiền &amp; Thu Phí Sàn
              </h3>
              <div className="p-4 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl space-y-2.5 text-xs">
                <div className="flex justify-between py-1 border-b border-gray-200">
                  <span className="text-[#574239]">Khách hàng thanh toán:</span>
                  <span className="font-bold text-[#222222] tabular-nums">{formatVND(transaction.amount)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-200">
                  <span className="text-[#574239]">Phí hoa hồng sàn thu:</span>
                  <span className="font-bold text-purple-700 tabular-nums">- {formatVND(transaction.platformFee)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-200">
                  <span className="text-[#574239]">Cước vận chuyển:</span>
                  <span className="font-medium text-[#222222] tabular-nums">{formatVND(transaction.shippingFee)}</span>
                </div>
                <div className="flex justify-between py-1 pt-1.5 font-bold">
                  <span className="text-emerald-800">Thực nhận chuyển cho Người bán:</span>
                  <span className="font-mono text-emerald-700 text-sm tabular-nums">{formatVND(transaction.netPayout)}</span>
                </div>
              </div>
            </div>

            {/* Gateway Reference & Bank Code */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-[#574239] uppercase tracking-wider">
                Thông Tin Đối Soát Ngân Hàng
              </h3>
              <div className="p-4 bg-white border border-[#E5E2DA] rounded-xl space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#574239]">Mã tham chiếu ngân hàng:</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => onCopy(transaction.gatewayRef)}
                    className="text-[11px] text-[#E46E2E] font-semibold hover:underline gap-1 h-auto px-1.5 py-0.5"
                  >
                    <Icon name={copiedCode ? 'check' : 'content_copy'} className="size-3" aria-hidden="true" />
                    <span>{copiedCode ? 'Đã sao chép' : 'Sao chép'}</span>
                  </Button>
                </div>
                <div className="font-mono text-xs p-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-800 break-all">
                  {transaction.gatewayRef}
                </div>

                <div className="mt-2 text-[11px] text-[#574239] leading-relaxed">
                  {transaction.note}
                </div>
              </div>
            </div>

            {/* Parties details */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl text-xs">
                <span className="text-[10px] text-[#574239] uppercase font-bold">Người Mua</span>
                <p className="font-bold text-[#222222] mt-1">{transaction.buyer.name}</p>
                <p className="text-[11px] text-[#574239] truncate">{transaction.buyer.email}</p>
                <p className="text-[11px] text-[#574239]">{transaction.buyer.phone}</p>
              </div>

              <div className="p-3 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl text-xs">
                <span className="text-[10px] text-[#574239] uppercase font-bold">Người Bán</span>
                <p className="font-bold text-orange-700 mt-1">{transaction.seller.storeName}</p>
                <p className="text-[11px] text-[#574239]">{transaction.seller.name}</p>
                <p className="text-[10px] font-mono text-gray-600">{transaction.seller.storeId}</p>
              </div>
            </div>
          </div>

          {/* Drawer Footer Actions */}
          <div className="p-4 border-t border-[#E5E2DA] bg-[#FAF9F5] flex items-center justify-between gap-3">
            {transaction.status !== 'REFUNDED' ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={submittingTxnId === transaction.id}
                onClick={() => onRefund(transaction.id)}
                className="text-xs font-bold text-rose-700 hover:bg-rose-50 border-rose-200 rounded-xl gap-1.5"
              >
                <Icon name="replay" className="size-4" aria-hidden="true" />
                <span>Hoàn Tiền Cho Người Mua</span>
              </Button>
            ) : (
              <span className="text-xs font-semibold text-rose-700">Đã hoàn tiền cho Người mua</span>
            )}

            {transaction.status === 'ESCROW_HELD' && (
              <Button
                type="button"
                variant="default"
                size="sm"
                disabled={submittingTxnId === transaction.id}
                onClick={() => onReleaseEscrow(transaction.id)}
                className="text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs gap-1.5"
              >
                <Icon name="check_circle" className="size-4" aria-hidden="true" />
                <span>Giải Ngân Ngay</span>
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
