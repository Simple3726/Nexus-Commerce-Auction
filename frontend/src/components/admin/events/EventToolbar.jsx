import { useEffect, useRef } from 'react'

export default function EventToolbar({
  searchQuery,
  onSearchChange,
  actionFilter,
  onActionFilterChange,
  serviceFilter,
  onServiceFilterChange,
  severityFilter,
  onSeverityFilterChange,
  dateRangeFilter,
  onDateRangeFilterChange,
  isTailing,
  onToggleTail,
  onRefresh,
  onExport,
  onResetFilters,
  availableActions = [],
  availableServices = [],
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
    <section className="p-4 rounded-xl bg-white border border-[#efeeea] shadow-xs mb-4 flex flex-col gap-3">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-xl">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#5f5e5e]">
            <span className="material-symbols-outlined text-[18px]">search</span>
          </div>
          <input
            ref={searchInputRef}
            type="text"
            id="eventSearch"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm nhật ký sự kiện theo hành động, nội dung hoặc tác nhân..."
            className="w-full pl-10 pr-16 py-2 rounded-lg bg-[#FAF9F5] border border-[#efeeea] text-xs text-[#222222] placeholder:text-[#434343] focus:outline-none focus:bg-white focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-colors"
          />
          <div className="absolute inset-y-0 right-0 pr-2.5 flex items-center pointer-events-none">
            <kbd className="px-1.5 py-0.5 text-[10px] font-semibold text-[#434343] bg-[#e9e8e4] rounded shadow-2xs font-mono">
              ⌘K
            </kbd>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#f4f4f0] hover:bg-[#efeeea] text-[#434343] hover:text-[#222222] text-xs font-semibold transition-all cursor-pointer border border-[#e3e2df] ${
              isRefreshing ? 'opacity-70 cursor-not-allowed' : ''
            }`}
          >
            <span className={`material-symbols-outlined text-[16px] ${isRefreshing ? 'animate-spin' : ''}`}>
              refresh
            </span>
            <span>{isRefreshing ? 'Đang tải...' : 'Làm mới'}</span>
          </button>

          <button
            type="button"
            onClick={onExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#f4f4f0] hover:bg-[#efeeea] text-[#434343] hover:text-[#222222] text-xs font-semibold transition-all cursor-pointer border border-[#e3e2df]"
          >
            <span className="material-symbols-outlined text-[16px]">file_download</span>
            <span>Xuất dữ liệu (JSON)</span>
          </button>

          <button
            type="button"
            onClick={onToggleTail}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer ${
              isTailing
                ? 'bg-[#E46E2E] text-white hover:opacity-95'
                : 'bg-[#f4f4f0] text-[#434343] hover:text-[#222222] border border-[#e3e2df]'
            }`}
          >
            <span className="relative flex h-2 w-2">
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-80 ${
                  isTailing ? 'bg-white' : 'bg-gray-400'
                }`}
              ></span>
              <span
                className={`relative inline-flex rounded-full h-2 w-2 ${
                  isTailing ? 'bg-white' : 'bg-gray-500'
                }`}
              ></span>
            </span>
            <span>{isTailing ? 'Đang theo dõi trực tiếp' : 'Đã tạm dừng luồng'}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[#efeeea]">
        <div className="flex items-center gap-1 text-[#434343] text-xs font-semibold mr-1">
          <span className="material-symbols-outlined text-[14px]">tune</span>
          <span>Bộ lọc:</span>
        </div>

        <div className="relative">
          <select
            value={actionFilter}
            onChange={(e) => onActionFilterChange(e.target.value)}
            className="appearance-none bg-[#f4f4f0] hover:bg-[#efeeea] text-[#222222] text-xs rounded-lg py-1.5 pl-2.5 pr-7 focus:outline-none cursor-pointer border border-[#e3e2df]"
          >
            <option value="all">Tất cả hành động {availableActions.length > 0 ? `(${availableActions.length})` : ''}</option>
            {availableActions.length > 0
              ? availableActions.map((act) => (
                  <option key={act} value={act}>
                    {act}
                  </option>
                ))
              : (
                <>
                  <option value="OrderCreated">Tạo đơn hàng (OrderCreated)</option>
                  <option value="BidPlaced">Đặt giá đấu (BidPlaced)</option>
                  <option value="UserLoggedIn">Đăng nhập (UserLoggedIn)</option>
                  <option value="UserRegistered">Đăng ký mới (UserRegistered)</option>
                  <option value="AuctionSettled">Quyết toán đấu giá (AuctionSettled)</option>
                  <option value="EscrowLocked">Khóa ký quỹ (EscrowLocked)</option>
                  <option value="DisputeRaised">Tạo khiếu nại (DisputeRaised)</option>
                  <option value="PayoutDispatched">Giải ngân (PayoutDispatched)</option>
                </>
              )}
          </select>
          <span className="material-symbols-outlined absolute right-1.5 top-1/2 -translate-y-1/2 text-[14px] text-[#434343] pointer-events-none">
            expand_more
          </span>
        </div>

        <div className="relative">
          <select
            value={serviceFilter}
            onChange={(e) => onServiceFilterChange(e.target.value)}
            className="appearance-none bg-[#f4f4f0] hover:bg-[#efeeea] text-[#222222] text-xs rounded-lg py-1.5 pl-2.5 pr-7 focus:outline-none cursor-pointer border border-[#e3e2df]"
          >
            <option value="all">Tất cả phân hệ {availableServices.length > 0 ? `(${availableServices.length})` : ''}</option>
            {availableServices.length > 0
              ? availableServices.map((svc) => (
                  <option key={svc} value={svc}>
                    {svc}
                  </option>
                ))
              : (
                <>
                  <option value="auth-service">auth-service</option>
                  <option value="commerce-engine">commerce-engine</option>
                  <option value="live-auction-broker">live-auction-broker</option>
                  <option value="escrow-vault">escrow-vault</option>
                  <option value="notification-worker">notification-worker</option>
                </>
              )}
          </select>
          <span className="material-symbols-outlined absolute right-1.5 top-1/2 -translate-y-1/2 text-[14px] text-[#434343] pointer-events-none">
            expand_more
          </span>
        </div>

        <div className="relative">
          <select
            value={severityFilter}
            onChange={(e) => onSeverityFilterChange(e.target.value)}
            className="appearance-none bg-[#f4f4f0] hover:bg-[#efeeea] text-[#222222] text-xs rounded-lg py-1.5 pl-2.5 pr-7 focus:outline-none cursor-pointer border border-[#e3e2df]"
          >
            <option value="all">Tất cả mức độ</option>
            <option value="CRITICAL">Nghiêm trọng (CRITICAL)</option>
            <option value="WARN">Cảnh báo (WARN)</option>
            <option value="INFO">Thông tin (INFO)</option>
            <option value="SUCCESS">Thành công (SUCCESS)</option>
            <option value="AUDIT">Kiểm toán (AUDIT)</option>
          </select>
          <span className="material-symbols-outlined absolute right-1.5 top-1/2 -translate-y-1/2 text-[14px] text-[#434343] pointer-events-none">
            expand_more
          </span>
        </div>

        <div className="relative">
          <select
            value={dateRangeFilter}
            onChange={(e) => onDateRangeFilterChange(e.target.value)}
            className="appearance-none bg-[#f4f4f0] hover:bg-[#efeeea] text-[#222222] text-xs rounded-lg py-1.5 pl-2.5 pr-7 focus:outline-none cursor-pointer border border-[#e3e2df]"
          >
            <option value="all">Toàn bộ thời gian</option>
            <option value="24h">24 giờ qua</option>
            <option value="today">Hôm nay</option>
            <option value="7d">7 ngày qua</option>
            <option value="30d">30 ngày qua</option>
          </select>
          <span className="material-symbols-outlined absolute right-1.5 top-1/2 -translate-y-1/2 text-[14px] text-[#434343] pointer-events-none">
            calendar_today
          </span>
        </div>

        <button
          type="button"
          onClick={onResetFilters}
          className="text-xs text-[#E46E2E] hover:underline font-semibold ml-auto cursor-pointer"
        >
          Đặt lại bộ lọc
        </button>
      </div>
    </section>
  )
}
