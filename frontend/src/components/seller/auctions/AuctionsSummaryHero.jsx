import Icon from '../../common/Icon'

export function AuctionsSummaryHero({
  kpis,
  onRefresh,
  onCreateAuction,
}) {
  return (
    <div className="bg-white border border-[#E5E2DA] rounded-xl p-5 shadow-xs space-y-4">
      {/* Top Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1A1A]">
              Quản lý đấu giá
            </h1>
            <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#FAF9F5] border border-[#E5E2DA] text-[#666666] rounded-full">
              Phòng đấu giá trực tiếp
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#666666] mt-0.5">
            Theo dõi lượt trả giá theo thời gian thực, điều chỉnh giá sàn và quản lý đối soát ký quỹ
          </p>
        </div>

        {/* Global Action CTAs */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#444444] bg-[#FAF9F5] hover:bg-white border border-[#E5E2DA] rounded-lg shadow-2xs transition-all active:scale-[0.99] cursor-pointer"
            title="Làm mới dữ liệu đấu giá"
          >
            <Icon name="refresh" className="size-3.5 text-[#666666]" />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            onClick={onCreateAuction}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D45E20] rounded-lg shadow-xs transition-all active:scale-[0.99] cursor-pointer"
          >
            <Icon name="gavel" className="size-3.5 text-white" />
            <span>+ Tạo phiên đấu giá</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
        {/* Total Auctions */}
        <div className="bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl p-3.5 transition-all hover:border-[#DDD8CE] shadow-2xs">
          <span className="text-[11px] font-medium text-[#737373] block">Tổng phiên đấu giá</span>
          <div className="mt-1 text-2xl font-bold tracking-tight text-[#1A1A1A]">{kpis.total}</div>
          <span className="text-[11px] text-[#888888] mt-0.5 block">Trên tất cả các lô</span>
        </div>

        {/* Live Auctions */}
        <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-xl p-3.5 transition-all hover:border-emerald-300 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-emerald-800">Đang diễn ra</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-emerald-900">{kpis.live}</div>
          <span className="text-[11px] text-emerald-700 mt-0.5 block">
            {kpis.activeBids} lượt đặt giá
          </span>
        </div>

        {/* Upcoming Lots */}
        <div className="bg-sky-50/60 border border-sky-200/80 rounded-xl p-3.5 transition-all hover:border-sky-300 shadow-2xs">
          <span className="text-[11px] font-semibold text-sky-800 block">Sắp diễn ra</span>
          <div className="mt-1 text-2xl font-bold tracking-tight text-sky-900">{kpis.upcoming}</div>
          <span className="text-[11px] text-sky-700 mt-0.5 block">Đã lên lịch chờ mở</span>
        </div>

        {/* Settled / Ended */}
        <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-3.5 transition-all hover:border-amber-300 shadow-2xs">
          <span className="text-[11px] font-semibold text-amber-800 block">Đã kết thúc</span>
          <div className="mt-1 text-2xl font-bold tracking-tight text-amber-900">{kpis.ended}</div>
          <span className="text-[11px] text-amber-700 mt-0.5 block">Đã đối soát ký quỹ</span>
        </div>

        {/* Total Volume */}
        <div className="bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl p-3.5 transition-all hover:border-[#DDD8CE] shadow-2xs col-span-2 sm:col-span-1">
          <span className="text-[11px] font-medium text-[#737373] block">Tổng giá trị đấu giá</span>
          <div className="mt-1 text-2xl font-bold tracking-tight text-[#E46E2E] truncate">
            {kpis.totalGMV}
          </div>
          <span className="text-[11px] text-[#888888] mt-0.5 block">Tổng giá gõ búa</span>
        </div>
      </div>
    </div>
  )
}
