import Icon from '../../common/Icon';

export function OrdersSummaryHero({ stats, onExportExcel, onBatchPrint, onRefresh }) {
  return (
    <div className="bg-white border border-[#E5E2DA] rounded-xl p-5 shadow-xs space-y-4">
      {/* Upper row: Title & Global Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1A1A]">
              Quản lý đơn hàng
            </h1>
            <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#FAF9F5] border border-[#E5E2DA] text-[#666666] rounded-full">
              Kênh đơn hàng
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#666666] mt-0.5">
            Theo dõi tiến độ đơn hàng, xác nhận đơn và tạo vận đơn GHN
          </p>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#444444] bg-[#FAF9F5] hover:bg-white border border-[#E5E2DA] rounded-lg shadow-2xs transition-all active:scale-[0.99] cursor-pointer"
            title="Làm mới dữ liệu"
          >
            <Icon name="refresh" className="size-4 text-[#666666]" />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#333333] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg shadow-2xs transition-all active:scale-[0.99] cursor-pointer"
          >
            <Icon name="file_download" className="size-4 text-[#666666]" />
            <span>Xuất bảng kê</span>
          </button>

          <button
            type="button"
            onClick={onBatchPrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D45E20] rounded-lg shadow-xs transition-all active:scale-[0.99] cursor-pointer"
          >
            <Icon name="print" className="size-4 text-white" />
            <span>In tem vận đơn</span>
          </button>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
        {/* Total Orders */}
        <div className="bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl p-3.5 transition-all hover:border-[#DDD8CE] shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#737373] block">Tổng đơn hàng</span>
            <Icon name="receipt_long" className="size-3.5 text-[#888888]" />
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-[#1A1A1A]">{stats.totalOrders}</div>
          <span className="text-[11px] text-[#888888] mt-0.5 block">Tất cả thời gian</span>
        </div>

        {/* Pending Confirmation */}
        <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-3.5 transition-all hover:border-amber-300 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-amber-900">Chờ xác nhận</span>
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-amber-950">{stats.pendingConfirmation}</div>
          <span className="text-[11px] text-amber-800 mt-0.5 block">Cần xử lý</span>
        </div>

        {/* Ready to Ship */}
        <div className="bg-blue-50/60 border border-blue-200/80 rounded-xl p-3.5 transition-all hover:border-blue-300 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-blue-900 block">Chờ tạo vận đơn</span>
            <Icon name="local_shipping" className="size-3.5 text-blue-600" />
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-blue-950">{stats.readyToShip}</div>
          <span className="text-[11px] text-blue-800 mt-0.5 block">Đã xác nhận</span>
        </div>

        {/* In Transit */}
        <div className="bg-purple-50/60 border border-purple-200/80 rounded-xl p-3.5 transition-all hover:border-purple-300 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-purple-900 block">Đang giao hàng</span>
            <Icon name="schedule" className="size-3.5 text-purple-600" />
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-purple-950">{stats.inTransit}</div>
          <span className="text-[11px] text-purple-800 mt-0.5 block">GHN xử lý</span>
        </div>

        {/* Delivered */}
        <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-xl p-3.5 transition-all hover:border-emerald-300 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-emerald-800 block">Đã giao</span>
            <Icon name="check_circle" className="size-3.5 text-emerald-600" />
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-emerald-900">{stats.delivered}</div>
          <span className="text-[11px] text-emerald-700 mt-0.5 block">Thành công</span>
        </div>

        {/* Revenue */}
        <div className="bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl p-3.5 transition-all hover:border-[#DDD8CE] shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#737373] block">Doanh thu</span>
            <Icon name="payments" className="size-3.5 text-[#888888]" />
          </div>
          <div className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-[#1A1A1A] truncate" title={stats.totalRevenue}>
            {stats.totalRevenue}
          </div>
          <span className="text-[11px] text-emerald-700 font-medium mt-0.5 block">Thực nhận</span>
        </div>
      </div>
    </div>
  );
}
