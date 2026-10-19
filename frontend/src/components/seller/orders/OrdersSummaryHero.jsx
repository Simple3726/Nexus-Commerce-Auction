import Icon from '../../common/Icon';

export function OrdersSummaryHero({ stats, onExportExcel, onBatchPrint, onRefresh }) {
  return (
    <div className="bg-white border border-[#E5E2DA] rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
      {/* Upper row: Title & Global Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#222222]">
              Quản lý Đơn hàng & Xuất kho
            </h1>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-orange-50 text-[#E46E2E] border border-orange-200">
              SLA 99.8% Chuẩn
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#737373] mt-1">
            Theo dõi, xác nhận và xử lý đơn hàng bán lẻ và phiên đấu giá thành công từ Nexus Platform
          </p>
        </div>

        {/* Global Toolbar buttons */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#434343] bg-[#FAF9F5] hover:bg-white border border-[#E5E2DA] rounded-lg transition-colors cursor-pointer shadow-xs"
            title="Làm mới danh sách"
          >
            <Icon name="refresh" className="size-4 text-[#737373]" />
            <span>Đồng bộ</span>
          </button>

          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#222222] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Icon name="file_download" className="size-4 text-[#737373]" />
            <span>Xuất Excel / CSV</span>
          </button>

          <button
            type="button"
            onClick={onBatchPrint}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition-all cursor-pointer shadow-sm hover:shadow-md"
          >
            <Icon name="print" className="size-4 text-white" />
            <span>In vận đơn loạt</span>
          </button>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4 pt-1">
        {/* Total Orders */}
        <div className="bg-[#FAF9F5] border border-[#EBE8DF] rounded-xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#737373]">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Tổng đơn hàng</span>
            <Icon name="receipt_long" className="size-4 text-[#737373]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#222222]">{stats.totalOrders}</span>
            <span className="text-[11px] font-semibold text-emerald-600">+12%</span>
          </div>
          <span className="text-[10px] text-[#888888] mt-1">Tất cả thời gian</span>
        </div>

        {/* Pending Confirmation (Requires Attention) */}
        <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-3.5 flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between text-amber-800">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Chờ xác nhận</span>
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-amber-900">{stats.pendingConfirmation}</span>
            <span className="text-[11px] font-semibold text-amber-700">Cần xử lý</span>
          </div>
          <span className="text-[10px] text-amber-800 font-medium mt-1">SLA còn &lt; 6h</span>
        </div>

        {/* Ready to Ship */}
        <div className="bg-blue-50/60 border border-blue-200/70 rounded-xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-blue-700">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Chờ lấy hàng</span>
            <Icon name="inventory_2" className="size-4 text-blue-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-blue-900">{stats.readyToShip}</span>
            <span className="text-[11px] font-semibold text-blue-700">Đã in nhãn</span>
          </div>
          <span className="text-[10px] text-blue-800 mt-1">Shipper ghé chiều nay</span>
        </div>

        {/* In Transit */}
        <div className="bg-[#FAF9F5] border border-[#EBE8DF] rounded-xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#737373]">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Đang giao</span>
            <Icon name="local_shipping" className="size-4 text-indigo-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#222222]">{stats.inTransit}</span>
            <span className="text-[11px] text-[#737373]">kiện</span>
          </div>
          <span className="text-[10px] text-[#888888] mt-1">Qua GHN, GHTK, VTP</span>
        </div>

        {/* Delivered & Completed */}
        <div className="bg-[#FAF9F5] border border-[#EBE8DF] rounded-xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-emerald-700">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Đã giao</span>
            <Icon name="check_circle" className="size-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-800">{stats.delivered}</span>
            <span className="text-[11px] font-semibold text-emerald-600">Thành công</span>
          </div>
          <span className="text-[10px] text-emerald-700 mt-1">Đã tất toán Escrow</span>
        </div>

        {/* Dispatch SLA */}
        <div className="bg-[#FAF9F5] border border-[#EBE8DF] rounded-xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#737373]">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Tốc độ xuất kho</span>
            <Icon name="speed" className="size-4 text-[#E46E2E]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#222222]">{stats.avgDispatchTime}</span>
            <span className="text-[11px] font-semibold text-[#E46E2E]">/ đơn</span>
          </div>
          <span className="text-[10px] text-emerald-600 font-medium mt-1">Đạt chuẩn Top Merchant</span>
        </div>
      </div>
    </div>
  );
}
