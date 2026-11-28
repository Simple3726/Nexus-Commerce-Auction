
import { Badge, Card, Skeleton } from '../../ui'

export default function UserMetricsOverview({ metrics = {}, isLoading = false }) {
  const totalUsers = metrics?.totalUsers || { total: '0', active: '0' }
  const sellers = metrics?.sellers || { total: '0', percentage: '0%' }
  const buyers = metrics?.buyers || { total: '0', percentage: '0%' }
  const staff = metrics?.staff || { total: '0', badge: '0 Tài khoản', activeSessions: '0 nhân sự trực tuyến' }
  const activeRatio = metrics?.activeNow?.percentage || '0%'

  return (
    <section aria-label="Tổng quan người dùng" className="pb-5 sm:pb-6">
      {/* Title & Version Meta Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-5">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1B1C1A]">
              Quản Lý Người Dùng
            </h1>
            <Badge className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white text-[#574239] border border-[#E5E2DA]">
              Hệ thống RBAC
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-[#574239]">
            Quản lý tài khoản, vai trò, hồ sơ KYC và phân quyền truy cập toàn hệ thống
          </p>
        </div>
      </div>

      {/* 4 Redesigned Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {isLoading ? (
          [...Array(4)].map((_, idx) => (
            <Card
              key={idx}
              className="bg-white border-[#E5E2DA] rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-h-[136px] shadow-2xs"
              aria-busy="true"
            >
              <div className="flex items-center justify-between">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="w-8 h-8 rounded-lg" />
              </div>
              <div className="mt-3 space-y-2">
                <Skeleton className="h-7 w-24" />
                <Skeleton className="h-3.5 w-36" />
              </div>
              <Skeleton className="h-1 w-full rounded-full mt-3" />
            </Card>
          ))
        ) : (
          <>
            {/* Card 1: Total Users */}
            <Card className="bg-white border-[#E5E2DA] rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-2xs hover:shadow-xs hover:border-[#DEC0B4] transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#574239]">
                  Tổng Người Dùng
                </span>
                <div className="w-8 h-8 rounded-lg bg-[#FAF9F5] border border-[#E5E2DA] flex items-center justify-center text-[#1B1C1A]" aria-hidden="true">
                  <span className="material-symbols-outlined text-[18px]">group</span>
                </div>
              </div>

              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-2xl sm:text-[28px] font-bold text-[#1B1C1A] tracking-tight tabular-nums">
                  {totalUsers.total}
                </span>
                <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                  {activeRatio} hoạt động
                </span>
              </div>

              <div className="flex items-center justify-between text-xs text-[#574239] mt-3 pt-0.5">
                <span className="truncate">
                  <strong className="text-[#1B1C1A] font-semibold tabular-nums">{totalUsers.active}</strong> tài khoản đang hoạt động
                </span>
              </div>

              <div className="w-full bg-[#F0EEE9] h-1 rounded-full overflow-hidden mt-3" aria-hidden="true">
                <div
                  className="bg-[#1B1C1A] h-full rounded-full transition-all duration-500"
                  style={{ width: activeRatio }}
                />
              </div>
            </Card>

            {/* Card 2: Sellers */}
            <Card className="bg-white border-[#E5E2DA] rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-2xs hover:shadow-xs hover:border-amber-200 transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#574239]">
                  Người Bán (Seller)
                </span>
                <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700" aria-hidden="true">
                  <span className="material-symbols-outlined text-[18px]">gavel</span>
                </div>
              </div>

              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-2xl sm:text-[28px] font-bold text-[#1B1C1A] tracking-tight tabular-nums">
                  {sellers.total}
                </span>
                <span className="text-xs font-semibold text-amber-700 tabular-nums">
                  {sellers.percentage}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs text-[#574239] mt-3 pt-0.5">
                <span className="truncate">
                  <strong className="text-[#1B1C1A] font-semibold tabular-nums">{sellers.total}</strong> gian hàng đối tác
                </span>
                <span className="text-[11px] text-emerald-700 font-semibold shrink-0">
                  Kênh bán hàng
                </span>
              </div>

              <div className="w-full bg-[#F0EEE9] h-1 rounded-full overflow-hidden mt-3" aria-hidden="true">
                <div
                  className="bg-[#E46E2E] h-full rounded-full transition-all duration-500"
                  style={{ width: sellers.percentage }}
                />
              </div>
            </Card>

            {/* Card 3: Buyers */}
            <Card className="bg-white border-[#E5E2DA] rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-2xs hover:shadow-xs hover:border-blue-200 transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#574239]">
                  Người Mua (Buyer)
                </span>
                <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700" aria-hidden="true">
                  <span className="material-symbols-outlined text-[18px]">shopping_bag</span>
                </div>
              </div>

              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-2xl sm:text-[28px] font-bold text-[#1B1C1A] tracking-tight tabular-nums">
                  {buyers.total}
                </span>
                <span className="text-xs font-semibold text-blue-700 tabular-nums">
                  {buyers.percentage}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs text-[#574239] mt-3 pt-0.5">
                <span className="truncate">
                  Tài khoản mua sắm &amp; đấu giá
                </span>
              </div>

              <div className="w-full bg-[#F0EEE9] h-1 rounded-full overflow-hidden mt-3" aria-hidden="true">
                <div
                  className="bg-blue-600 h-full rounded-full transition-all duration-500"
                  style={{ width: buyers.percentage }}
                />
              </div>
            </Card>

            {/* Card 4: System Staff */}
            <Card className="bg-white border-[#E5E2DA] rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-2xs hover:shadow-xs hover:border-purple-200 transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#574239]">
                  Nhân Sự Hệ Thống
                </span>
                <div className="w-8 h-8 rounded-lg bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-700" aria-hidden="true">
                  <span className="material-symbols-outlined text-[18px]">shield</span>
                </div>
              </div>

              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-2xl sm:text-[28px] font-bold text-purple-800 tracking-tight tabular-nums">
                  {staff.total}
                </span>
                <span className="text-xs font-semibold text-purple-700">
                  {staff.badge || 'Tài khoản'}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs text-[#574239] mt-3 pt-0.5">
                <span className="text-purple-800 font-medium truncate">
                  {staff.activeSessions || 'Đang hoạt động'}
                </span>
              </div>

              <div className="w-full bg-[#F0EEE9] h-1 rounded-full overflow-hidden mt-3" aria-hidden="true">
                <div
                  className="bg-purple-600 h-full rounded-full transition-all duration-500"
                  style={{ width: Number(staff.total) > 0 ? '100%' : '0%' }}
                />
              </div>
            </Card>
          </>
        )}
      </div>
    </section>
  )
}
