import { useEffect, useRef } from 'react'

export default function AuditToolbar({
  searchQuery,
  onSearchChange,
  categoryFilter,
  onCategoryFilterChange,
  actorFilter,
  onActorFilterChange,
  recordTypeFilter,
  onRecordTypeFilterChange,
  dateRangeFilter,
  onDateRangeFilterChange,
  onVerifyIntegrity,
  isVerifyingIntegrity = false,
  onExportCsv,
  onRefresh,
  isRefreshing = false,
}) {
  const searchInputRef = useRef(null)

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (searchInputRef.current) {
          searchInputRef.current.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-[#efeeea] shadow-xs">
      <div className="flex flex-1 flex-wrap items-center gap-2">
        <div className="relative flex-1 w-full sm:min-w-[260px] max-w-md">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#5f5e5e] text-[18px]">
            search
          </span>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm nhật ký kiểm toán theo hành động, mã người dùng hoặc IP..."
            className="w-full bg-[#f4f4f0] text-[#1b1c1a] placeholder:text-[#5f5e5e] pl-9 pr-14 py-2 rounded-lg text-xs outline-none focus:bg-[#efeeea] focus:ring-1 focus:ring-black transition-colors"
          />
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center pointer-events-none">
            <kbd className="px-1.5 py-0.5 rounded bg-[#e3e2df] text-[#5f5e5e] text-[10px] font-mono font-medium">
              ⌘K
            </kbd>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <select
              value={categoryFilter}
              onChange={(e) => onCategoryFilterChange(e.target.value)}
              className="appearance-none bg-[#f4f4f0] hover:bg-[#efeeea] text-[#1b1c1a] text-xs pl-3 pr-8 py-2 rounded-lg outline-none cursor-pointer transition-colors"
            >
              <option value="all">Tất cả phân mục</option>
              <option value="auth">Xác thực &amp; Phân quyền</option>
              <option value="order">Vòng đời đơn hàng</option>
              <option value="payment">Thanh toán &amp; Ký quỹ</option>
              <option value="auction">Điều phối đấu giá</option>
              <option value="rbac">Thay đổi vai trò &amp; đặc quyền</option>
            </select>
            <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[#5f5e5e] text-[16px] pointer-events-none">
              expand_more
            </span>
          </div>

          <div className="relative">
            <select
              value={actorFilter}
              onChange={(e) => onActorFilterChange(e.target.value)}
              className="appearance-none bg-[#f4f4f0] hover:bg-[#efeeea] text-[#1b1c1a] text-xs pl-3 pr-8 py-2 rounded-lg outline-none cursor-pointer transition-colors"
            >
              <option value="all">Tất cả tác nhân</option>
              <option value="Superuser">Quản trị tối cao</option>
              <option value="System Daemon">Tiến trình hệ thống</option>
              <option value="Merchant">Người bán</option>
              <option value="Collector">Nhà sưu tầm</option>
              <option value="Buyer">Người mua</option>
            </select>
            <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[#5f5e5e] text-[16px] pointer-events-none">
              expand_more
            </span>
          </div>

          <div className="relative">
            <select
              value={recordTypeFilter}
              onChange={(e) => onRecordTypeFilterChange(e.target.value)}
              className="appearance-none bg-[#f4f4f0] hover:bg-[#efeeea] text-[#1b1c1a] text-xs pl-3 pr-8 py-2 rounded-lg outline-none cursor-pointer transition-colors"
            >
              <option value="all">Tất cả bản ghi (Bất biến)</option>
              <option value="consensus">Đã đóng dấu đồng thuận</option>
              <option value="notarized">Đã công chứng chéo</option>
            </select>
            <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[#5f5e5e] text-[16px] pointer-events-none">
              expand_more
            </span>
          </div>

          <div className="relative">
            <select
              value={dateRangeFilter}
              onChange={(e) => onDateRangeFilterChange(e.target.value)}
              className="appearance-none bg-[#f4f4f0] hover:bg-[#efeeea] text-[#1b1c1a] text-xs pl-3 pr-8 py-2 rounded-lg outline-none cursor-pointer transition-colors"
            >
              <option value="all">Toàn bộ thời gian</option>
              <option value="today">Hôm nay</option>
              <option value="24h">24 giờ qua</option>
              <option value="7d">7 ngày qua</option>
              <option value="30d">30 ngày qua</option>
              <option value="q2">Quý tài chính hiện tại</option>
              <option value="custom">Khoảng thời gian tùy chỉnh</option>
            </select>
            <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[#5f5e5e] text-[16px] pointer-events-none">
              calendar_today
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 self-end lg:self-auto shrink-0">
        <button
          type="button"
          onClick={onVerifyIntegrity}
          disabled={isVerifyingIntegrity}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#f4f4f0] hover:bg-[#efeeea] disabled:opacity-50 text-[#1b1c1a] text-xs font-semibold transition-colors cursor-pointer"
        >
          <span className={`material-symbols-outlined text-[16px] text-emerald-700 ${isVerifyingIntegrity ? 'animate-spin' : ''}`}>
            {isVerifyingIntegrity ? 'sync' : 'verified'}
          </span>
          <span className="hidden sm:inline">Kiểm Tra Toàn Vẹn Sổ Cái</span>
          <span className="sm:hidden">Kiểm tra</span>
        </button>

        <button
          type="button"
          onClick={onExportCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E46E2E] hover:opacity-90 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">file_download</span>
          <span>Xuất Bản Ghi Kiểm Toán</span>
        </button>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className={`p-2 rounded-lg bg-[#f4f4f0] hover:bg-[#efeeea] text-[#1b1c1a] transition-colors cursor-pointer ${
            isRefreshing ? 'opacity-70 cursor-not-allowed' : ''
          }`}
          title="Làm mới dữ liệu"
          aria-label="Làm mới dữ liệu"
        >
          <span className={`material-symbols-outlined text-[18px] ${isRefreshing ? 'animate-spin' : ''}`}>
            sync
          </span>
        </button>
      </div>
    </div>
  )
}
