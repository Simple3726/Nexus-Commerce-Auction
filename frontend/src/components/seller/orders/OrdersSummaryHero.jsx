import Icon from '../../common/Icon';
import { Badge, Button, Card, CardContent } from '../../ui';

export function OrdersSummaryHero({ stats, onExportExcel, onBatchPrint, onRefresh }) {
  return (
    <Card className="bg-white border-[#E5E2DA] rounded-xl shadow-xs">
      <CardContent className="p-5 space-y-4">
        {/* Upper row: Title & Global Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1A1A]">
                Quản lý đơn hàng
              </h1>
              <Badge
                variant="secondary"
                className="bg-[#FAF9F5] border-[#E5E2DA] text-[#52525B] text-[11px] font-semibold"
              >
                Kênh đơn hàng
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-[#52525B] mt-0.5">
              Theo dõi tiến độ đơn hàng, xác nhận đơn và tạo vận đơn GHN
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefresh}
              className="gap-1.5 text-xs font-medium text-[#3F3F46] bg-[#FAF9F5] hover:bg-white border-[#E5E2DA] shadow-2xs"
              title="Làm mới dữ liệu"
            >
              <Icon name="refresh" aria-hidden="true" className="size-4 text-[#52525B]" />
              <span>Làm mới</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onExportExcel}
              className="gap-1.5 text-xs font-medium text-[#333333] bg-white hover:bg-[#FAF9F5] border-[#DDD8CE] shadow-2xs"
            >
              <Icon name="file_download" aria-hidden="true" className="size-4 text-[#52525B]" />
              <span>Xuất bảng kê</span>
            </Button>

            <Button
              type="button"
              variant="brand"
              size="sm"
              onClick={onBatchPrint}
              className="gap-1.5 text-xs font-semibold shadow-xs"
            >
              <Icon name="print" aria-hidden="true" className="size-4 text-white" />
              <span>In tem vận đơn</span>
            </Button>
          </div>
        </div>

        {/* Metric Cards Grid */}
        <div
          role="region"
          aria-label="Thống kê tổng quan đơn hàng"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1"
        >
          {/* Total Orders */}
          <Card className="bg-[#FAF9F5] border-[#E5E2DA] rounded-xl transition-all hover:border-[#DDD8CE] shadow-2xs">
            <CardContent className="p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#52525B] block">Tổng đơn hàng</span>
                <Icon name="receipt_long" aria-hidden="true" className="size-3.5 text-[#52525B]" />
              </div>
              <div className="mt-1 text-2xl font-bold tracking-tight text-[#1A1A1A] tabular-nums">
                {stats.totalOrders}
              </div>
              <span className="text-[11px] text-[#52525B] mt-0.5 block">Tất cả thời gian</span>
            </CardContent>
          </Card>

          {/* Pending Confirmation */}
          <Card className="bg-amber-50/60 border-amber-200/80 rounded-xl transition-all hover:border-amber-300 shadow-2xs">
            <CardContent className="p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-amber-900">Chờ xác nhận</span>
                <span aria-hidden="true" className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
              </div>
              <div className="mt-1 text-2xl font-bold tracking-tight text-amber-950 tabular-nums">
                {stats.pendingConfirmation}
              </div>
              <span className="text-[11px] text-amber-800 mt-0.5 block">Cần xử lý</span>
            </CardContent>
          </Card>

          {/* Ready to Ship */}
          <Card className="bg-blue-50/60 border-blue-200/80 rounded-xl transition-all hover:border-blue-300 shadow-2xs">
            <CardContent className="p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-blue-900 block">Chờ tạo vận đơn</span>
                <Icon name="local_shipping" aria-hidden="true" className="size-3.5 text-blue-700" />
              </div>
              <div className="mt-1 text-2xl font-bold tracking-tight text-blue-950 tabular-nums">
                {stats.readyToShip}
              </div>
              <span className="text-[11px] text-blue-800 mt-0.5 block">Đã xác nhận</span>
            </CardContent>
          </Card>

          {/* In Transit */}
          <Card className="bg-purple-50/60 border-purple-200/80 rounded-xl transition-all hover:border-purple-300 shadow-2xs">
            <CardContent className="p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-purple-900 block">Đang giao hàng</span>
                <Icon name="schedule" aria-hidden="true" className="size-3.5 text-purple-700" />
              </div>
              <div className="mt-1 text-2xl font-bold tracking-tight text-purple-950 tabular-nums">
                {stats.inTransit}
              </div>
              <span className="text-[11px] text-purple-800 mt-0.5 block">GHN xử lý</span>
            </CardContent>
          </Card>

          {/* Delivered */}
          <Card className="bg-emerald-50/60 border-emerald-200/80 rounded-xl transition-all hover:border-emerald-300 shadow-2xs">
            <CardContent className="p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-emerald-900 block">Đã giao</span>
                <Icon name="check_circle" aria-hidden="true" className="size-3.5 text-emerald-700" />
              </div>
              <div className="mt-1 text-2xl font-bold tracking-tight text-emerald-950 tabular-nums">
                {stats.delivered}
              </div>
              <span className="text-[11px] text-emerald-800 mt-0.5 block">Thành công</span>
            </CardContent>
          </Card>

          {/* Revenue */}
          <Card className="bg-[#FAF9F5] border-[#E5E2DA] rounded-xl transition-all hover:border-[#DDD8CE] shadow-2xs">
            <CardContent className="p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#52525B] block">Doanh thu</span>
                <Icon name="payments" aria-hidden="true" className="size-3.5 text-[#52525B]" />
              </div>
              <div className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-[#1A1A1A] truncate tabular-nums" title={stats.totalRevenue}>
                {stats.totalRevenue}
              </div>
              <span className="text-[11px] text-emerald-800 font-medium mt-0.5 block">Thực nhận (đơn đã giao)</span>
            </CardContent>
          </Card>
        </div>
      </CardContent>
    </Card>
  );
}
