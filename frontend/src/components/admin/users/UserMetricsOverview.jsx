
export default function UserMetricsOverview({ metrics = {} }) {
  const totalUsers = metrics?.totalUsers || { total: '0', active: '0' }
  const sellers = metrics?.sellers || { total: '0', percentage: '0%' }
  const buyers = metrics?.buyers || { total: '0', percentage: '0%' }
  const staff = metrics?.staff || { total: '0', badge: '0 Tài khoản', activeSessions: '0 nhân sự trực tuyến' }

  return (
    <div className="pb-5 sm:pb-6">
      {/* Title & Version Meta Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-5">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#222222]">
              Quản Lý Người Dùng
            </h1>
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-[#FAF9F5] text-[#434343] border border-[#E5E5E0]">
              Hệ thống v4.18
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#434343]">
            Quản lý tài khoản, vai trò, hồ sơ người dùng và phân quyền truy cập hệ thống
          </p>
        </div>
      </div>

      {/* 4 Redesigned Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {/* Card 1: Total Users */}
        <div className="bg-white border border-[#E5E5E0] rounded-xl p-4 sm:p-5 flex flex-col justify-between shadow-2xs hover:shadow-xs hover:border-[#DEC0B4] transition-all cursor-default">
          {/* Top Label & Icon */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#434343]">
              Tổng Người Dùng
            </span>
            <div className="w-7 h-7 rounded-lg bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#434343]">
              <span className="material-symbols-outlined text-[17px]">
                group
              </span>
            </div>
          </div>

          {/* Main Metric Value & Trend */}
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-2xl sm:text-[28px] font-bold text-[#222222] tracking-tight">
              {totalUsers.total}
            </span>
            <span className="text-xs font-semibold text-emerald-700 flex items-center gap-0.5">
              <span>↑</span>
              <span>8.4%</span>
            </span>
          </div>

          {/* Sub-row: Left & Right Stats */}
          <div className="flex items-center justify-between text-xs text-[#434343] mt-3 pt-0.5">
            <span className="truncate">
              <strong className="text-[#222222] font-semibold">{totalUsers.active}</strong> Đang hoạt động trên sàn
            </span>
            <span className="text-[11px] text-[#434343]/80 shrink-0">
              Tăng trưởng tháng
            </span>
          </div>

          {/* Bottom Progress Bar */}
          <div className="w-full bg-[#f0eee9] h-1 rounded-full overflow-hidden mt-3">
            <div
              className="bg-[#222222] h-full rounded-full transition-all duration-500"
              style={{ width: '85%' }}
            ></div>
          </div>
        </div>

        {/* Card 2: Sellers */}
        <div className="bg-white border border-[#E5E5E0] rounded-xl p-4 sm:p-5 flex flex-col justify-between shadow-2xs hover:shadow-xs hover:border-amber-200 transition-all cursor-default">
          {/* Top Label & Icon */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#434343]">
              Người Bán (Seller)
            </span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
              <span className="material-symbols-outlined text-[17px]">
                gavel
              </span>
            </div>
          </div>

          {/* Main Metric Value & Percentage */}
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-2xl sm:text-[28px] font-bold text-[#222222] tracking-tight">
              {sellers.total}
            </span>
            <span className="text-xs font-medium text-amber-700">
              {sellers.percentage}
            </span>
          </div>

          {/* Sub-row: Left & Right Stats */}
          <div className="flex items-center justify-between text-xs text-[#434343] mt-3 pt-0.5">
            <span className="truncate">
              <strong className="text-[#222222] font-semibold">{sellers.total}</strong> Gian hàng đối tác
            </span>
            <span className="text-[11px] text-emerald-700 font-semibold shrink-0">
              Đã xác thực KYC
            </span>
          </div>

          {/* Bottom Progress Bar */}
          <div className="w-full bg-[#f0eee9] h-1 rounded-full overflow-hidden mt-3">
            <div
              className="bg-[#E46E2E] h-full rounded-full transition-all duration-500"
              style={{ width: '65%' }}
            ></div>
          </div>
        </div>

        {/* Card 3: Buyers */}
        <div className="bg-white border border-[#E5E5E0] rounded-xl p-4 sm:p-5 flex flex-col justify-between shadow-2xs hover:shadow-xs hover:border-blue-200 transition-all cursor-default">
          {/* Top Label & Icon */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#434343]">
              Người Mua (Buyer)
            </span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700">
              <span className="material-symbols-outlined text-[17px]">
                shopping_bag
              </span>
            </div>
          </div>

          {/* Main Metric Value & Percentage */}
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-2xl sm:text-[28px] font-bold text-[#222222] tracking-tight">
              {buyers.total}
            </span>
            <span className="text-xs font-medium text-blue-700">
              {buyers.percentage}
            </span>
          </div>

          {/* Sub-row: Left & Right Stats */}
          <div className="flex items-center justify-between text-xs text-[#434343] mt-3 pt-0.5">
            <span className="truncate text-blue-800 font-medium">
              94.0% Đã Xác Minh KYC
            </span>
            <span className="text-[11px] text-[#434343]/80 shrink-0">
              Đồng bộ SKU 3p trước
            </span>
          </div>

          {/* Bottom Progress Bar */}
          <div className="w-full bg-[#f0eee9] h-1 rounded-full overflow-hidden mt-3">
            <div
              className="bg-[#222222] h-full rounded-full transition-all duration-500"
              style={{ width: '92%' }}
            ></div>
          </div>
        </div>

        {/* Card 4: System Staff */}
        <div className="bg-white border border-[#E5E5E0] rounded-xl p-4 sm:p-5 flex flex-col justify-between shadow-2xs hover:shadow-xs hover:border-rose-200 transition-all cursor-default">
          {/* Top Label & Icon */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#434343]">
              Nhân Sự Hệ Thống
            </span>
            <div className="w-7 h-7 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-700">
              <span className="material-symbols-outlined text-[17px]">
                shield
              </span>
            </div>
          </div>

          {/* Main Metric Value & Flag */}
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-2xl sm:text-[28px] font-bold text-rose-700 tracking-tight">
              {staff.total}
            </span>
            <span className="text-xs font-semibold text-purple-700">
              {staff.badge || 'Tài khoản'}
            </span>
          </div>

          {/* Sub-row: Left & Right Stats */}
          <div className="flex items-center justify-between text-xs text-[#434343] mt-3 pt-0.5">
            <span className="text-rose-700 font-medium truncate">
              {staff.activeSessions || 'đang trực tuyến'}
            </span>
            <span className="text-[11px] text-[#434343]/80 shrink-0">
              SLA: còn 48p
            </span>
          </div>

          {/* Bottom Progress Bar */}
          <div className="w-full bg-[#f0eee9] h-1 rounded-full overflow-hidden mt-3">
            <div
              className="bg-rose-600 h-full rounded-full transition-all duration-500"
              style={{ width: '35%' }}
            ></div>
          </div>
        </div>
      </div>
    </div>
  )
}
