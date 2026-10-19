import Icon from '../../common/Icon';

export function OrdersSummaryHero({ stats, onExportExcel, onBatchPrint, onRefresh }) {
  return (
    <div className="bg-white border border-[#E5E2DA] rounded-xl p-5 shadow-xs space-y-4">
      {/* Upper row: Title & Global Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1A1A]">
            Quản lý Đơn hàng
          </h1>
          <p className="text-xs sm:text-sm text-[#666666] mt-0.5">
            Theo dõi trạng thái, xác nhận đơn và xử lý vận chuyển cho cửa hàng của bạn
          </p>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#444444] bg-[#FAF9F5] hover:bg-white border border-[#E5E2DA] rounded-lg transition-colors cursor-pointer"
            title="Làm mới dữ liệu"
          >
            <Icon name="refresh" className="size-4 text-[#666666]" />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#333333] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg transition-colors cursor-pointer"
          >
            <Icon name="file_download" className="size-4 text-[#666666]" />
            <span>Xuất Excel</span>
          </button>

          <button
            type="button"
            onClick={onBatchPrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Icon name="print" className="size-4 text-white" />
            <span>In vận đơn</span>
          </button>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
        {/* Total Orders */}
        <div className="bg-[#FAF9F5] border border-[#EBE8DF] rounded-lg p-3">
          <span className="text-[11px] font-medium text-[#737373] block">Tổng đơn hàng</span>
          <div className="mt-1 text-xl font-bold text-[#1A1A1A]">{stats.totalOrders}</div>
          <span className="text-[11px] text-[#888888] mt-0.5 block">Tất cả thời gian</span>
        </div>

        {/* Pending Confirmation */}
        <div className="bg-amber-50/80 border border-amber-200/90 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-amber-900">Chờ xác nhận</span>
            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
          </div>
          <div className="mt-1 text-xl font-bold text-amber-950">{stats.pendingConfirmation}</div>
          <span className="text-[11px] text-amber-800 mt-0.5 block">Cần xử lý sớm</span>
        </div>

        {/* Ready to Ship */}
        <div className="bg-blue-50/70 border border-blue-200/80 rounded-lg p-3">
          <span className="text-[11px] font-semibold text-blue-900 block">Chờ lấy hàng</span>
          <div className="mt-1 text-xl font-bold text-blue-950">{stats.readyToShip}</div>
          <span className="text-[11px] text-blue-800 mt-0.5 block">Chờ bưu tá nhận</span>
        </div>

        {/* In Transit */}
        <div className="bg-[#FAF9F5] border border-[#EBE8DF] rounded-lg p-3">
          <span className="text-[11px] font-medium text-[#737373] block">Đang giao hàng</span>
          <div className="mt-1 text-xl font-bold text-[#1A1A1A]">{stats.inTransit}</div>
          <span className="text-[11px] text-[#888888] mt-0.5 block">Đơn vị vận chuyển</span>
        </div>

        {/* Delivered */}
        <div className="bg-[#FAF9F5] border border-[#EBE8DF] rounded-lg p-3">
          <span className="text-[11px] font-medium text-emerald-800 block">Giao thành công</span>
          <div className="mt-1 text-xl font-bold text-emerald-900">{stats.delivered}</div>
          <span className="text-[11px] text-emerald-700 mt-0.5 block">Đã thanh toán</span>
        </div>

        {/* Revenue */}
        <div className="bg-[#FAF9F5] border border-[#EBE8DF] rounded-lg p-3">
          <span className="text-[11px] font-medium text-[#737373] block">Doanh thu đơn</span>
          <div className="mt-1 text-base font-bold text-[#1A1A1A] truncate" title={stats.totalRevenue}>
            {stats.totalRevenue}
          </div>
          <span className="text-[11px] text-emerald-700 font-medium mt-0.5 block">Đã ghi nhận</span>
        </div>
      </div>
    </div>
  );
}
