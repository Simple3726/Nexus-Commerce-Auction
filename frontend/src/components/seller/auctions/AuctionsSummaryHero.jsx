import Icon from '../../common/Icon'
import { Badge, Button, Card, CardContent } from '../../ui'

export function AuctionsSummaryHero({
  kpis,
  onRefresh,
  onCreateAuction,
}) {
  return (
    <Card className="border-[#E5E2DA] bg-white rounded-xl shadow-xs">
      <CardContent className="p-5 space-y-4">
        {/* Top Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1A1A]">
                Quản lý đấu giá
              </h1>
              <Badge
                variant="secondary"
                className="bg-[#FAF9F5] border-[#E5E2DA] text-[#52525B]"
              >
                Phòng đấu giá trực tiếp
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-[#52525B] mt-0.5">
              Theo dõi lượt trả giá theo thời gian thực, điều chỉnh giá sàn và quản lý đối soát ký quỹ
            </p>
          </div>

          {/* Global Action CTAs */}
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefresh}
              aria-label="Làm mới dữ liệu đấu giá"
              className="gap-1.5 text-xs font-medium text-[#3F3F46] bg-[#FAF9F5] hover:bg-white border-[#E5E2DA] shadow-2xs"
            >
              <Icon name="refresh" className="size-3.5 text-[#52525B]" aria-hidden="true" />
              <span>Làm mới</span>
            </Button>

            <Button
              type="button"
              variant="brand"
              size="sm"
              onClick={onCreateAuction}
              className="gap-1.5 text-xs font-semibold shadow-xs"
            >
              <Icon name="gavel" className="size-3.5 text-white" aria-hidden="true" />
              <span>+ Tạo phiên đấu giá</span>
            </Button>
          </div>
        </div>

        {/* KPI Cards Grid */}
        <div
          role="region"
          aria-label="Thống kê tổng quan đấu giá"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1"
        >
          {/* Total Auctions */}
          <Card className="bg-[#FAF9F5] border-[#E5E2DA] rounded-xl shadow-2xs hover:border-[#DDD8CE] transition-colors">
            <CardContent className="p-3.5">
              <span className="text-[11px] font-medium text-[#52525B] block">
                Tổng phiên đấu giá
              </span>
              <div className="mt-1 text-2xl font-bold tracking-tight text-[#1A1A1A] tabular-nums">
                {kpis.total}
              </div>
              <span className="text-[11px] text-[#52525B] mt-0.5 block">
                Trên tất cả các lô
              </span>
            </CardContent>
          </Card>

          {/* Live Auctions */}
          <Card className="bg-emerald-50/60 border-emerald-200/80 rounded-xl shadow-2xs hover:border-emerald-300 transition-colors">
            <CardContent className="p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-emerald-900">Đang diễn ra</span>
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"
                />
              </div>
              <div className="mt-1 text-2xl font-bold tracking-tight text-emerald-950 tabular-nums">
                {kpis.live}
              </div>
              <span className="text-[11px] text-emerald-800 mt-0.5 block">
                {kpis.activeBids} lượt đặt giá
              </span>
            </CardContent>
          </Card>

          {/* Upcoming Lots */}
          <Card className="bg-sky-50/60 border-sky-200/80 rounded-xl shadow-2xs hover:border-sky-300 transition-colors">
            <CardContent className="p-3.5">
              <span className="text-[11px] font-semibold text-sky-900 block">Sắp diễn ra</span>
              <div className="mt-1 text-2xl font-bold tracking-tight text-sky-950 tabular-nums">
                {kpis.upcoming}
              </div>
              <span className="text-[11px] text-sky-800 mt-0.5 block">
                Đã lên lịch chờ mở
              </span>
            </CardContent>
          </Card>

          {/* Settled / Ended */}
          <Card className="bg-amber-50/60 border-amber-200/80 rounded-xl shadow-2xs hover:border-amber-300 transition-colors">
            <CardContent className="p-3.5">
              <span className="text-[11px] font-semibold text-amber-900 block">Đã kết thúc</span>
              <div className="mt-1 text-2xl font-bold tracking-tight text-amber-950 tabular-nums">
                {kpis.ended}
              </div>
              <span className="text-[11px] text-amber-800 mt-0.5 block">
                Đã đối soát ký quỹ
              </span>
            </CardContent>
          </Card>

          {/* Total Volume */}
          <Card className="bg-[#FAF9F5] border-[#E5E2DA] rounded-xl shadow-2xs hover:border-[#DDD8CE] transition-colors col-span-2 sm:col-span-1">
            <CardContent className="p-3.5">
              <span className="text-[11px] font-medium text-[#52525B] block">
                Tổng giá trị đấu giá
              </span>
              <div className="mt-1 text-2xl font-bold tracking-tight text-[#C8561B] truncate tabular-nums">
                {kpis.totalGMV}
              </div>
              <span className="text-[11px] text-[#52525B] mt-0.5 block">Tổng giá gõ búa</span>
            </CardContent>
          </Card>
        </div>
      </CardContent>
    </Card>
  )
}
