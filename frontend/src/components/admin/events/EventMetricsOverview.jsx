export default function EventMetricsOverview({ metrics }) {
  if (!metrics) return null

  const { indicators, overview } = metrics

  return (
    <section className="flex flex-col gap-5 w-full mb-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-[#222222]">
              Nhật Ký Sự Kiện Hệ Thống
            </h1>
            <p className="text-[#434343] text-xs sm:text-sm">
              Giám sát luồng thông điệp sự kiện tự động, hoạt động thời gian thực trên nền tảng và hồ sơ truy vết kỹ thuật
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white shadow-xs border border-[#efeeea]">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600"></span>
              </span>
              <span className="text-xs font-medium text-[#222222]">
                Tốc độ ghi: <span className="font-semibold">{indicators.ingestionRate}</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white shadow-xs border border-[#efeeea]">
              <span className="material-symbols-outlined text-[16px] text-[#434343]">
                history
              </span>
              <span className="text-xs text-[#434343]">Lưu trữ:</span>
              <span className="text-xs font-semibold text-[#222222]">
                {indicators.retention}
              </span>
            </div>

            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white shadow-xs border border-[#efeeea]">
              <span className="material-symbols-outlined text-[16px] text-emerald-600">
                verified
              </span>
              <span className="text-xs text-[#434343]">Trạng thái luồng:</span>
              <span className="text-xs font-semibold text-emerald-700">
                {indicators.streamHealth}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-white border border-[#efeeea] shadow-xs flex flex-col justify-between transition-all hover:border-[#E46E2E]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] uppercase tracking-wider text-[#434343] font-semibold">
              {overview.totalEvents.title || 'Tổng Sự Kiện Hệ Thống'}
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#FAF9F5] border border-[#efeeea] flex items-center justify-center text-[#222222]">
              <span className="material-symbols-outlined text-[18px]">dataset</span>
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-2 mb-1">
              <span className="text-2xl font-bold tracking-tight text-[#222222]">
                {overview.totalEvents.count}
              </span>
              <span className="inline-flex items-center text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                {overview.totalEvents.badge}
              </span>
            </div>
            <p className="text-xs text-[#434343]">{overview.totalEvents.note}</p>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white border border-[#efeeea] shadow-xs flex flex-col justify-between transition-all hover:border-[#E46E2E]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] uppercase tracking-wider text-[#434343] font-semibold">
              Bảo Mật &amp; Xác Thực
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#FAF9F5] border border-[#efeeea] flex items-center justify-center text-[#222222]">
              <span className="material-symbols-outlined text-[18px]">security</span>
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-2 mb-1">
              <span className="text-2xl font-bold tracking-tight text-[#222222]">
                {overview.securityAuth.count}
              </span>
              <span className="inline-flex items-center text-[11px] font-medium text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                {overview.securityAuth.badge}
              </span>
            </div>
            <p className="text-xs text-[#434343]">{overview.securityAuth.note}</p>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white border border-[#efeeea] shadow-xs flex flex-col justify-between transition-all hover:border-[#E46E2E]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] uppercase tracking-wider text-[#434343] font-semibold">
              Thương Mại &amp; Đấu Giá
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#FAF9F5] border border-[#efeeea] flex items-center justify-center text-[#222222]">
              <span className="material-symbols-outlined text-[18px]">gavel</span>
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-2 mb-1">
              <span className="text-2xl font-bold tracking-tight text-[#222222]">
                {overview.commerceBidStream.count}
              </span>
              <span className="inline-flex items-center text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                {overview.commerceBidStream.badge}
              </span>
            </div>
            <p className="text-xs text-[#434343]">{overview.commerceBidStream.note}</p>
          </div>
        </div>

        <div
          className={`p-5 rounded-xl bg-white border border-[#efeeea] shadow-xs flex flex-col justify-between transition-all ${
            overview.deadLetterFailures.hasError
              ? 'hover:border-red-500'
              : 'hover:border-emerald-600'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] uppercase tracking-wider text-[#434343] font-semibold">
              Hàng Đợi Lỗi / Thất Bại
            </span>
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                overview.deadLetterFailures.hasError
                  ? 'bg-red-50 text-red-600'
                  : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">
                {overview.deadLetterFailures.hasError ? 'warning' : 'check_circle'}
              </span>
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-2 mb-1">
              <span
                className={`text-2xl font-bold tracking-tight ${
                  overview.deadLetterFailures.hasError
                    ? 'text-red-600'
                    : 'text-emerald-700'
                }`}
              >
                {overview.deadLetterFailures.count}
              </span>
              <span
                className={`inline-flex items-center text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                  overview.deadLetterFailures.hasError
                    ? 'text-red-700 bg-red-100'
                    : 'text-emerald-700 bg-emerald-100'
                }`}
              >
                {overview.deadLetterFailures.badge}
              </span>
            </div>
            <p className="text-xs text-[#434343]">{overview.deadLetterFailures.note}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
