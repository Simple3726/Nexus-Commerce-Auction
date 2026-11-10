import { useState, useEffect } from 'react'
import { updateAdminOrderStatus, ORDER_STATUS_LABELS_VI } from '../../../api/orders'

function formatVND(amount) {
  if (!amount && amount !== 0) return '0 đ';
  return new Intl.NumberFormat('vi-VN').format(amount) + ' đ';
}

const ADMIN_STATUS_OPTIONS = [
  { value: 'PENDING_PAYMENT', label: 'Chờ thanh toán' },
  { value: 'PAID', label: 'Đã thanh toán – chờ xác nhận' },
  { value: 'CONFIRMED', label: 'Đã xác nhận – chờ tạo vận đơn' },
  { value: 'PROCESSING', label: 'Đang chuẩn bị hàng – chờ GHN lấy' },
  { value: 'SHIPPED', label: 'Đang giao hàng' },
  { value: 'DELIVERED', label: 'Đã giao thành công' },
  { value: 'CANCELLED', label: 'Đã hủy' },
  { value: 'REFUNDED', label: 'Đã hoàn tiền' },
];

export default function OrderDetailDrawer({
  order,
  isOpen,
  onClose,
  onOpenEscrowModal,
  onCopyTracking,
  onShowToast,
  onStatusChanged,
}) {
  const [adminStatus, setAdminStatus] = useState('PAID')
  const [adminNote, setAdminNote] = useState('')
  const [resumeCarrierSync, setResumeCarrierSync] = useState(false)
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [statusFeedback, setStatusFeedback] = useState(null)

  useEffect(() => {
    if (order?.status) {
      let active = true
      Promise.resolve().then(() => {
        if (!active) return
        setAdminStatus(order.status)
        setAdminNote('')
        setResumeCarrierSync(false)
        setStatusFeedback(null)
      })
      return () => { active = false }
    }
  }, [order?.id, order?.status])

  if (!isOpen || !order) return null

  const firstItem = order.items?.[0]
  const currentStatusLabel = ORDER_STATUS_LABELS_VI[order.status] || order.statusLabel || order.status

  const handleUpdateStatus = async (e) => {
    e.preventDefault()
    if (!adminNote || !adminNote.trim()) {
      setStatusFeedback({ type: 'error', message: 'Vui lòng nhập lý do điều chỉnh trạng thái (bắt buộc)!' })
      return
    }
    setUpdatingStatus(true)
    setStatusFeedback(null)
    try {
      await updateAdminOrderStatus(order.id, adminStatus, adminNote.trim(), resumeCarrierSync)
      setStatusFeedback({ type: 'success', message: 'Đã cập nhật trạng thái đơn hàng thành công!' })
      setAdminNote('')
      onStatusChanged?.()
      onShowToast?.(`Đã cập nhật đơn #${order.orderNumber} sang: ${ORDER_STATUS_LABELS_VI[adminStatus] || adminStatus}`)
    } catch (err) {
      setStatusFeedback({ type: 'error', message: err?.message || 'Không thể cập nhật trạng thái đơn hàng.' })
    } finally {
      setUpdatingStatus(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-2xl bg-white shadow-2xl border-l border-[#efeeea] flex flex-col animate-in slide-in-from-right duration-300">
          {/* Drawer Header */}
          <div className="p-6 border-b border-[#efeeea] bg-[#faf9f5] flex items-center justify-between">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold text-[#E46E2E] bg-[#E46E2E]/10 px-2 py-0.5 rounded">
                  {order.orderNumber}
                </span>
                <span className="text-xs font-semibold uppercase px-2 py-0.5 rounded bg-white border border-[#dec0b4] text-[#1b1c1a]">
                  {order.type === 'AUCTION_WIN' || order.type === 'auction' ? 'Đấu giá thắng' : 'Mua trực tiếp'}
                </span>
                <span className="text-xs text-[#574239]">{order.displayTime || order.createdAt}</span>
              </div>
              <h2 className="text-lg font-bold text-[#1b1c1a] mt-1">
                Chi tiết đơn hàng &amp; Trọng tài Admin
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-[#574239] hover:text-[#1b1c1a] hover:bg-white rounded-xl transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs text-[#1b1c1a]">
            {/* Status & Lock Indicator Banner */}
            <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center text-blue-700 shrink-0">
                  <span className="material-symbols-outlined text-[22px]">verified</span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-sm text-blue-950">
                      Trạng thái hiện tại: {currentStatusLabel}
                    </h4>
                    {order.statusLockedByAdmin && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                        <span className="material-symbols-outlined text-[12px]">lock</span>
                        Khóa tự động bởi Admin
                      </span>
                    )}
                  </div>
                  <p className="text-blue-800 text-[11px] mt-0.5">
                    Được bảo vệ bởi hợp đồng Escrow NEXUS. Admin có toàn quyền can thiệp và điều chỉnh trạng thái.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenEscrowModal(order)}
                className="px-3.5 py-1.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors shadow-xs shrink-0 cursor-pointer"
              >
                Quản lý ký quỹ
              </button>
            </div>

            {/* ADMIN STATUS OVERRIDE SECTION */}
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-amber-700 text-base">admin_panel_settings</span>
                  <h3 className="font-bold text-xs uppercase tracking-wider text-amber-950">
                    Điều chỉnh trạng thái đơn hàng (Admin Arbitration)
                  </h3>
                </div>
                <span className="text-[10px] text-amber-800 italic">
                  Ghi nhật ký lịch sử bắt buộc
                </span>
              </div>

              <form onSubmit={handleUpdateStatus} className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#574239] mb-1">
                      Chọn trạng thái mới:
                    </label>
                    <select
                      value={adminStatus}
                      onChange={(e) => setAdminStatus(e.target.value)}
                      className="w-full bg-white border border-[#DDD8CE] rounded-lg px-2.5 py-2 text-xs font-semibold text-[#1A1A1A] focus:outline-none focus:ring-1 focus:ring-[#E46E2E]"
                    >
                      {ADMIN_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label} ({opt.value})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#574239] mb-1">
                      Chế độ đồng bộ GHN:
                    </label>
                    <div className="flex items-center gap-2 pt-2">
                      <input
                        type="checkbox"
                        id="resumeCarrierSync"
                        checked={resumeCarrierSync}
                        onChange={(e) => setResumeCarrierSync(e.target.checked)}
                        className="rounded border-[#dec0b4] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer size-4"
                      />
                      <label htmlFor="resumeCarrierSync" className="text-[11px] text-[#574239] cursor-pointer select-none">
                        Tiếp tục đồng bộ tự động từ GHN (bỏ khóa Admin)
                      </label>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#574239] mb-1">
                    Lý do thay đổi trạng thái <span className="text-rose-600">*</span>:
                  </label>
                  <input
                    type="text"
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    placeholder="VD: Khách hàng khiếu nại chưa nhận hàng / Đã hòa giải và hoàn tiền..."
                    className="w-full bg-white border border-[#DDD8CE] rounded-lg px-3 py-2 text-xs text-[#1A1A1A] placeholder-[#888888] focus:outline-none focus:ring-1 focus:ring-[#E46E2E]"
                  />
                </div>

                {statusFeedback && (
                  <div
                    className={`p-2.5 rounded-lg text-xs flex items-center gap-2 ${
                      statusFeedback.type === 'success'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-rose-50 text-rose-800 border border-rose-200'
                    }`}
                  >
                    <span className="material-symbols-outlined text-sm">
                      {statusFeedback.type === 'success' ? 'check_circle' : 'error'}
                    </span>
                    <span>{statusFeedback.message}</span>
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={updatingStatus}
                    className="px-4 py-2 bg-[#E46E2E] hover:bg-[#D05C1E] text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    {updatingStatus ? 'Đang cập nhật...' : 'Áp dụng trạng thái (Admin Override)'}
                  </button>
                </div>
              </form>
            </div>

            {/* Product Item Card */}
            <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-3">
              <h3 className="font-bold text-xs uppercase tracking-wider text-[#574239]">
                Sản phẩm đặt mua ({order.items?.length || 1})
              </h3>
              <div className="flex items-start gap-4">
                <img
                  src={firstItem?.thumbnail || firstItem?.imageUrl || firstItem?.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80'}
                  alt={firstItem?.title}
                  className="w-16 h-16 rounded-xl object-cover border border-[#efeeea] shrink-0"
                  onError={(e) => {
                    const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';
                    if (e.target.src !== placeholder) {
                      e.target.src = placeholder;
                    }
                  }}
                />
                <div className="flex-1 min-w-0">
                  <h4 className="font-bold text-sm text-[#1b1c1a] leading-tight">
                    {firstItem?.title}
                  </h4>
                  <p className="text-[11px] text-[#574239] mt-1 font-mono">
                    SKU: {firstItem?.sku || 'NEXUS-SKU'} • Phân loại: {firstItem?.condition || 'Chính hãng'}
                  </p>
                  <div className="flex items-baseline justify-between mt-2 pt-2 border-t border-[#f4f4f0]">
                    <span className="text-[#574239]">
                      Số lượng: {firstItem?.quantity} × {formatVND(firstItem?.unitPrice || firstItem?.price)}
                    </span>
                    <span className="text-sm font-bold text-[#E46E2E]">
                      {formatVND((firstItem?.quantity || 1) * (firstItem?.unitPrice || firstItem?.price || order.financials?.totalAmount || 0))}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Buyer & Seller Dual Profile */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Buyer */}
              <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[11px] uppercase tracking-wider text-[#574239]">
                    Thông tin người mua
                  </span>
                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                    Xác thực
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <img
                    src={order.buyer?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80'}
                    alt={order.buyer?.name}
                    className="w-9 h-9 rounded-full object-cover"
                  />
                  <div>
                    <h5 className="font-bold text-[#1b1c1a]">{order.buyer?.name}</h5>
                    <p className="text-[10px] text-[#574239]">{order.buyer?.email}</p>
                  </div>
                </div>
                <div className="pt-2 text-[11px] text-[#574239] space-y-1">
                  <p><strong>Điện thoại:</strong> {order.buyer?.phone}</p>
                  <p><strong>Địa chỉ:</strong> {order.buyer?.address}</p>
                </div>
              </div>

              {/* Seller */}
              <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[11px] uppercase tracking-wider text-[#574239]">
                    Thông tin người bán
                  </span>
                  <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                    Đối tác Nexus
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <img
                    src={order.seller?.avatar || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80'}
                    alt={order.seller?.name}
                    className="w-9 h-9 rounded-full object-cover"
                  />
                  <div>
                    <h5 className="font-bold text-[#1b1c1a]">{order.seller?.name || 'Nexus Verified Merchant'}</h5>
                    <p className="text-[10px] text-[#574239]">{order.seller?.email || 'seller@nexus.com'}</p>
                  </div>
                </div>
                <div className="pt-2 text-[11px] text-[#574239] space-y-1">
                  <p><strong>Cấp bậc:</strong> Diamond Merchant</p>
                  <p><strong>Đánh giá:</strong> 99.8% Tích cực</p>
                </div>
              </div>
            </div>

            {/* Financial Ledger & Fees Breakdown */}
            <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-2.5">
              <h3 className="font-bold text-xs uppercase tracking-wider text-[#574239]">
                Bảng đối soát tài chính
              </h3>
              <div className="space-y-1.5 text-xs text-[#574239]">
                <div className="flex justify-between">
                  <span>Tiền hàng:</span>
                  <span className="font-medium text-[#1b1c1a]">
                    {formatVND(order.financials?.subtotal || order.financials?.totalAmount)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Phí vận chuyển GHN:</span>
                  <span className="font-medium text-[#1b1c1a]">
                    {formatVND(order.financials?.shippingFee || 0)}
                  </span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Phí hoa hồng sàn Nexus (5%):</span>
                  <span className="font-medium">
                    + {formatVND(order.financials?.platformFee || Math.round((order.financials?.totalAmount || 0) * 0.05))}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#efeeea] flex justify-between text-sm font-bold text-[#1b1c1a]">
                  <span>Tổng tiền ký quỹ Escrow:</span>
                  <span className="text-[#E46E2E]">
                    {formatVND(order.financials?.totalAmount || order.financials?.escrowTotal)}
                  </span>
                </div>
              </div>
            </div>

            {/* Carrier Logistics & Tracking */}
            <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-xs uppercase tracking-wider text-[#574239]">
                  Vận chuyển &amp; Vận đơn GHN
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                  {order.fulfillment?.status || 'GHN Sandbox'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-[11px]">
                <div>
                  <span className="text-[#574239]">Đơn vị vận chuyển:</span>
                  <p className="font-bold text-[#1b1c1a]">{order.fulfillment?.carrier || 'Giao Hàng Nhanh (GHN Express)'}</p>
                </div>
                <div>
                  <span className="text-[#574239]">Mã vận đơn GHN:</span>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span className="font-mono font-bold text-[#E46E2E]">
                      {order.fulfillment?.trackingNumber || order.trackingNumber || 'Chưa tạo vận đơn'}
                    </span>
                    {order.fulfillment?.trackingNumber && order.fulfillment.trackingNumber !== 'Chưa tạo vận đơn' && (
                      <button
                        type="button"
                        onClick={() => onCopyTracking(order.fulfillment.trackingNumber)}
                        className="text-[#574239] hover:text-[#1b1c1a]"
                        title="Sao chép"
                      >
                        <span className="material-symbols-outlined text-[13px]">content_copy</span>
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <span className="text-[#574239]">Kho gửi hàng:</span>
                  <p className="font-medium text-[#1b1c1a]">72 Lê Thánh Tôn, Bến Nghé, Quận 1, TP. HCM</p>
                </div>
                <div>
                  <span className="text-[#574239]">Nơi nhận:</span>
                  <p className="font-medium text-[#1b1c1a]">{order.buyer?.address}</p>
                </div>
              </div>
            </div>

            {/* STATUS HISTORY AUDIT LOG */}
            <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-3">
              <h3 className="font-bold text-xs uppercase tracking-wider text-[#574239]">
                Lịch sử chuyển trạng thái (Audit Trail)
              </h3>
              {Array.isArray(order.statusHistory) && order.statusHistory.length > 0 ? (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {order.statusHistory.map((item, idx) => (
                    <div key={idx} className="p-2.5 bg-[#FAF9F5] rounded-lg border border-[#EBE8DF] text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 font-medium">
                          <span className="text-[#666666]">{item.fromStatusLabel || item.fromStatus || 'Bắt đầu'}</span>
                          <span>→</span>
                          <span className="font-bold text-[#1A1A1A]">{item.toStatusLabel || item.toStatus}</span>
                        </div>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          item.actorRole === 'ADMIN'
                            ? 'bg-purple-100 text-purple-900'
                            : item.actorRole === 'SELLER'
                            ? 'bg-blue-100 text-blue-900'
                            : item.actorRole === 'CARRIER'
                            ? 'bg-orange-100 text-orange-900'
                            : 'bg-neutral-200 text-neutral-800'
                        }`}>
                          {item.actorRole || 'SYSTEM'}
                        </span>
                      </div>
                      {item.note && (
                        <p className="text-[11px] text-[#555555]">
                          Ghi chú: {item.note}
                        </p>
                      )}
                      <div className="text-[10px] text-[#888888] text-right">
                        {item.createdAt ? new Date(item.createdAt).toLocaleString('vi-VN') : ''}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[#888888] italic">Chưa có bản ghi lịch sử trạng thái nào.</p>
              )}
            </div>
          </div>

          {/* Drawer Footer Actions */}
          <div className="p-4 border-t border-[#efeeea] bg-[#faf9f5] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-[#574239] bg-white border border-[#e3e2df] rounded-xl hover:text-[#1b1c1a] transition-colors cursor-pointer"
            >
              Đóng
            </button>

            <button
              type="button"
              onClick={() => onOpenEscrowModal(order)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors shadow-xs cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">verified</span>
              <span>Giải ngân ký quỹ</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}