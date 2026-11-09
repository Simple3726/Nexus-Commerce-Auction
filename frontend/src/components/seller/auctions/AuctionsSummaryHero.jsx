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
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#444444] bg-[#FAF9F5] hover:bg-white border border-[#E5E2DA] rounded-lg transition-colors cursor-pointer"
            title="Làm mới dữ liệu đấu giá"
          >
            <Icon name="refresh" className="size-4 text-[#666666]" />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            onClick={onCreateAuction}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Icon name="gavel" className="size-4 text-white" />
            <span>+ Tạo phiên đấu giá</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
        {/* Total Auctions */}
        <div className="bg-[#FAF9F5] border border-[#EBE8DF] rounded-lg p-3">
          <span className="text-[11px] font-medium text-[#737373] block">Tổng phiên đấu giá</span>
          <div className="mt-1 text-xl font-bold text-[#1A1A1A]">{kpis.total}</div>
          <span className="text-[11px] text-[#888888] mt-0.5 block">Trên tất cả các lô</span>
        </div>

        {/* Live Auctions */}
        <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-emerald-800">Đang diễn ra</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
          </div>
          <div className="mt-1 text-xl font-bold text-emerald-900">{kpis.live}</div>
          <span className="text-[11px] text-emerald-700 mt-0.5 block">
            {kpis.activeBids} lượt đặt giá
          </span>
        </div>

        {/* Upcoming Lots */}
        <div className="bg-sky-50/70 border border-sky-200/80 rounded-lg p-3">
          <span className="text-[11px] font-semibold text-sky-800 block">Sắp diễn ra</span>
          <div className="mt-1 text-xl font-bold text-sky-900">{kpis.upcoming}</div>
          <span className="text-[11px] text-sky-700 mt-0.5 block">Đã lên lịch chờ mở</span>
        </div>

        {/* Settled / Ended */}
        <div className="bg-amber-50/70 border border-amber-200/80 rounded-lg p-3">
          <span className="text-[11px] font-semibold text-amber-800 block">Đã kết thúc</span>
          <div className="mt-1 text-xl font-bold text-amber-900">{kpis.ended}</div>
          <span className="text-[11px] text-amber-700 mt-0.5 block">Đã đối soát ký quỹ</span>
        </div>

        {/* Total Volume */}
        <div className="bg-neutral-50 border border-[#E5E2DA] rounded-lg p-3 col-span-2 sm:col-span-1">
          <span className="text-[11px] font-medium text-[#737373] block">Tổng giá trị đấu giá</span>
          <div className="mt-1 text-base sm:text-lg font-bold text-[#E46E2E] truncate">
            {kpis.totalGMV}
          </div>
          <span className="text-[11px] text-[#888888] mt-0.5 block">Tổng giá gõ búa</span>
        </div>
      </div>
    </div>
  )
}
