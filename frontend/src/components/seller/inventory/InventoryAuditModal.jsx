import { useState, useMemo } from 'react'
import Icon from '../../common/Icon'

const AUDIT_REASON_LABELS_VI = {
  'New Shipment Received': 'Nhập lô hàng mới từ nhà cung cấp',
  'Damaged Goods Write-off': 'Xuất hủy hàng hư hỏng',
  'Inventory Count Audit': 'Chênh lệch kiểm kê kho thực tế',
  'Physical Warehouse Count Discrepancy': 'Chênh lệch kiểm kê kho thực tế',
  'Customer Return Restocked': 'Nhập lại hàng khách hoàn trả',
  'Promotional Sample / Demo': 'Hàng mẫu trưng bày / Khuyến mãi',
  'Other Manual Adjustment': 'Điều chỉnh thủ công khác',
  'Quick Stepper Stock Adjustment': 'Điều chỉnh nhanh trực tiếp trên bảng',
  'Bulk Supplier Delivery': 'Nhập kho hàng loạt từ nhà cung cấp',
  'Order Fulfillment': 'Xuất kho giao đơn hàng',
  'Initial Stock Setup': 'Khởi tạo tồn kho ban đầu',
}

const AUDIT_USER_LABELS_VI = {
  'Seller Partner': 'Đối tác bán hàng',
  'Warehouse Manager': 'Quản lý kho',
  System: 'Hệ thống',
}

function translateAuditReason(reason) {
  if (!reason) return 'Điều chỉnh tồn kho'
  if (AUDIT_REASON_LABELS_VI[reason]) return AUDIT_REASON_LABELS_VI[reason]
  const quickMatch = String(reason).match(/^Quick \+(\d+) Units Restock$/i)
  if (quickMatch) return `Nhập nhanh +${quickMatch[1]} đơn vị`
  return reason
}

function translateAuditUser(user) {
  if (!user) return 'Đối tác bán hàng'
  return AUDIT_USER_LABELS_VI[user] || user
}

export function InventoryAuditModal({ isOpen, onClose, logs = [] }) {
  const [search, setSearch] = useState('')

  const filteredLogs = useMemo(() => {
    if (!search.trim()) return logs
    const q = search.toLowerCase().trim()
    return logs.filter((l) => {
      const reasonVi = translateAuditReason(l.reason).toLowerCase()
      const userVi = translateAuditUser(l.user).toLowerCase()
      return (
        l.productName?.toLowerCase().includes(q) ||
        l.sku?.toLowerCase().includes(q) ||
        l.reason?.toLowerCase().includes(q) ||
        reasonVi.includes(q) ||
        l.notes?.toLowerCase().includes(q) ||
        userVi.includes(q)
      )
    })
  }, [logs, search])

  if (!isOpen) return null

  const formatTimestamp = (isoString) => {
    if (!isoString) return 'Vừa xong'
    try {
      const d = new Date(isoString)
      return d.toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return isoString
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-[#E5E2DA] rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden max-h-[85vh] flex flex-col animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E2DA] bg-[#FAF9F5] shrink-0">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-orange-100 text-[#E46E2E] rounded-lg">
              <Icon name="history" className="size-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1A1A1A]">Lịch sử kiểm kê &amp; Biến động kho</h2>
              <p className="text-xs text-[#666666]">
                Nhật ký chi tiết các đợt thay đổi tồn kho, nhập hàng và kiểm kê kho
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ lịch sử kho"
            className="p-1.5 text-[#888888] hover:text-[#1A1A1A] hover:bg-[#EBE8DF] rounded-lg transition-colors cursor-pointer"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>

        {/* Search bar */}
        <div className="p-3 border-b border-[#E5E2DA] bg-white shrink-0">
          <div className="relative">
            <Icon
              name="search"
              className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#888888]"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm lịch sử theo mã SKU, tên sản phẩm hoặc lý do kiểm kê..."
              className="w-full pl-9 pr-8 py-1.5 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#1A1A1A] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E]"
            />
          </div>
        </div>

        {/* Content list */}
        <div className="overflow-y-auto flex-1 divide-y divide-[#F0ECE1]">
          {filteredLogs.length === 0 ? (
            <div className="py-12 text-center text-[#737373]">
              <Icon name="manage_search" className="size-8 text-[#CCCCCC] mx-auto mb-2" />
              <div className="text-xs font-semibold text-[#1A1A1A]">Không có bản ghi kiểm kê phù hợp</div>
            </div>
          ) : (
            filteredLogs.map((log) => {
              const isPositive = log.change > 0
              const isNegative = log.change < 0

              return (
                <div
                  key={log.id}
                  className="p-4 hover:bg-[#FAF9F5]/80 transition-colors text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[#1A1A1A] truncate max-w-[280px]">
                        {log.productName}
                      </span>
                      <span className="font-mono text-[11px] bg-[#FAF9F5] border border-[#DDD8CE] px-1.5 py-0.2 rounded text-[#555555]">
                        {log.sku}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                          isPositive
                            ? 'bg-emerald-100 text-emerald-800'
                            : isNegative
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {isPositive ? `+${log.change}` : log.change} đơn vị
                      </span>
                    </div>

                    <div className="text-[#666666] flex items-center gap-1.5 flex-wrap">
                      <span className="font-medium text-[#333333]">
                        {translateAuditReason(log.reason)}
                      </span>
                      <span>•</span>
                      <span className="text-[#888888]">
                        Số lượng: {log.previousStock} → {log.newStock} đơn vị
                      </span>
                      {log.notes && (
                        <>
                          <span>•</span>
                          <span className="italic text-[#777777] truncate max-w-[220px]">
                            &ldquo;{log.notes}&rdquo;
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0 text-[11px] text-[#737373]">
                    <div className="font-medium text-[#444444]">{formatTimestamp(log.timestamp)}</div>
                    <div className="text-[#888888]">Bởi {translateAuditUser(log.user)}</div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#E5E2DA] bg-[#FAF9F5] flex items-center justify-between shrink-0">
          <span className="text-xs text-[#737373]">
            Tổng cộng {filteredLogs.length} bản ghi kiểm kê
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-[#444444] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg transition-colors cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  )
}
