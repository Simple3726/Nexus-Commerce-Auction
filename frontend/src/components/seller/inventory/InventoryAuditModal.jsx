import Icon from '../../common/Icon'
import { MOVEMENT_TYPE_META } from '../../../api/seller/inventory'

const MOVEMENT_FILTER_OPTIONS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'Inflow', label: 'Inflow' },
  { id: 'Outflow', label: 'Outflow' },
  { id: 'Damaged', label: 'Damaged' },
  { id: 'Restock', label: 'Restock' },
]

export function InventoryAuditModal({
  isOpen,
  onClose,
  logs = [],
  page = 1,
  totalPages = 1,
  totalElements = logs.length,
  movementType = 'ALL',
  search = '',
  isLoading = false,
  error = null,
  onPageChange,
  onMovementTypeChange,
  onSearchChange,
}) {
  if (!isOpen) return null

  const formatTimestamp = (isoString) => {
    if (!isoString) return 'Vừa xong'
    try {
      const d = new Date(isoString)
      if (Number.isNaN(d.getTime())) return String(isoString)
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
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Lịch sử kiểm kê & Biến động kho"
        className="bg-white border border-[#E5E2DA] rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden max-h-[85vh] flex flex-col animate-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E2DA] bg-[#FAF9F5] shrink-0">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-orange-100 text-[#E46E2E] rounded-lg">
              <Icon name="history" className="size-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1A1A1A]">
                Lịch sử kiểm kê &amp; Biến động kho
              </h2>
              <p className="text-xs text-[#666666]">
                Theo dõi biến động Inflow, Outflow, Damaged và Restock từ máy chủ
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

        {/* Filter & Search bar */}
        <div className="p-3 border-b border-[#E5E2DA] bg-white shrink-0 space-y-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            {MOVEMENT_FILTER_OPTIONS.map((opt) => {
              const isActive = movementType === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onMovementTypeChange?.(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#E46E2E] text-white border-[#E46E2E]'
                      : 'bg-[#FAF9F5] text-[#555555] border-[#DDD8CE] hover:bg-white'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>

          <div className="relative">
            <Icon
              name="search"
              className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#888888]"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange?.(e.target.value)}
              placeholder="Tìm lịch sử theo mã SKU, tên sản phẩm hoặc lý do kiểm kê..."
              className="w-full pl-9 pr-8 py-1.5 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#1A1A1A] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E]"
            />
          </div>
        </div>

        {/* Content list */}
        <div className="overflow-y-auto flex-1 divide-y divide-[#F0ECE1]">
          {isLoading ? (
            <div className="py-12 text-center text-[#737373]">
              <div className="w-6 h-6 border-2 border-[#E46E2E] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              <div className="text-xs font-medium text-[#666666]">
                Đang tải lịch sử biến động kho...
              </div>
            </div>
          ) : error ? (
            <div className="py-12 text-center text-[#737373] px-4">
              <Icon name="cloud_off" className="size-8 text-rose-400 mx-auto mb-2" />
              <div className="text-xs font-semibold text-[#1A1A1A]">
                Không thể tải lịch sử biến động kho
              </div>
              <p className="text-xs text-[#888888] mt-1">{error}</p>
            </div>
          ) : logs.length === 0 ? (
            <div className="py-12 text-center text-[#737373]">
              <Icon name="manage_search" className="size-8 text-[#CCCCCC] mx-auto mb-2" />
              <div className="text-xs font-semibold text-[#1A1A1A]">
                Chưa có bản ghi kiểm kê phù hợp
              </div>
            </div>
          ) : (
            logs.map((log) => {
              const isPositive = log.change > 0
              const isNegative = log.change < 0
              const movementMeta =
                MOVEMENT_TYPE_META[String(log.movementType || '').toUpperCase()] ||
                MOVEMENT_TYPE_META.INFLOW

              return (
                <div
                  key={log.id}
                  className="p-4 hover:bg-[#FAF9F5]/80 transition-colors text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[#1A1A1A] truncate max-w-[260px]">
                        {log.productName}
                      </span>
                      <span className="font-mono text-[11px] bg-[#FAF9F5] border border-[#DDD8CE] px-1.5 py-0.2 rounded text-[#555555]">
                        {log.sku}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold text-[10px] border ${movementMeta.tone}`}
                      >
                        {movementMeta.label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[11px] tabular-nums ${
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
                        {log.reason || 'Điều chỉnh tồn kho'}
                      </span>
                      <span>•</span>
                      <span className="text-[#888888] tabular-nums">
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
                    <div className="font-medium text-[#444444]">
                      {formatTimestamp(log.timestamp)}
                    </div>
                    <div className="text-[#888888]">Bởi {log.user || 'Đối tác bán hàng'}</div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Footer with Pagination */}
        <div className="px-5 py-3 border-t border-[#E5E2DA] bg-[#FAF9F5] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-xs text-[#737373]">
            Tổng cộng {totalElements} bản ghi • Trang {page} / {totalPages}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || isLoading}
              onClick={() => onPageChange?.(Math.max(1, page - 1))}
              aria-label="Trang trước"
              className="px-2.5 py-1 text-xs font-medium text-[#444444] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Trang trước
            </button>
            <button
              type="button"
              disabled={page >= totalPages || isLoading}
              onClick={() => onPageChange?.(Math.min(totalPages, page + 1))}
              aria-label="Trang tiếp"
              className="px-2.5 py-1 text-xs font-medium text-[#444444] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Trang tiếp
            </button>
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
    </div>
  )
}
