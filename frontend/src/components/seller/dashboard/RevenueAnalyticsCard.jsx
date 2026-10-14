import { useState } from 'react'
import { REVENUE_ANALYTICS_DATA } from '../../../data/sellerDashboardData'

function RevenueAnalyticsCard() {
  const {
    title,
    subtitle,
    totalRevenue,
    growthBadge,
    previousPeriodBenchmark,
    currentPeriodTotal,
    previousPeriodTotal,
    timeRanges,
    defaultTimeRange,
    tooltip,
    axisLabels,
    syncedText,
  } = REVENUE_ANALYTICS_DATA

  const [selectedRange, setSelectedRange] = useState(defaultTimeRange)

  return (
    <div className="lg:col-span-8 bg-white border border-[#E5E2DA] rounded-lg p-6 shadow-sm flex flex-col justify-between">
      {/* Header row & Time Range Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#FAF9F5]">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-[#222222]">{title}</h2>
            <span className="text-xs text-[#737373] font-normal">{subtitle}</span>
          </div>
          <div className="flex items-baseline gap-2.5 mt-1 flex-wrap">
            <span className="text-2xl font-bold text-[#222222]">{totalRevenue}</span>
            <span className="inline-flex items-center text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
              {growthBadge}
            </span>
            <span className="text-xs text-[#737373] hidden md:inline">
              {previousPeriodBenchmark}
            </span>
          </div>
        </div>

        {/* Time range pill selector */}
        <div className="flex items-center p-1 bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg text-xs self-start sm:self-center">
          {timeRanges.map((range) => {
            const isSelected = selectedRange === range
            return (
              <button
                key={range}
                type="button"
                onClick={() => setSelectedRange(range)}
                className={`px-3 py-1 rounded transition cursor-pointer ${
                  isSelected
                    ? 'font-semibold text-white bg-[#222222] shadow-sm'
                    : 'font-medium text-[#434343] hover:text-[#222222]'
                }`}
              >
                {range}
              </button>
            )
          })}
        </div>
      </div>

      {/* SVG Revenue Line/Area Chart Container */}
      <div className="relative w-full h-[280px] my-4 select-none" data-purpose="svg-chart-container">
        {/* Tooltip Simulation positioned on Day 24 */}
        <div className="absolute left-[70%] top-[25%] -translate-x-1/2 -translate-y-full mb-3 pointer-events-none z-10 hidden sm:block">
          <div className="bg-[#222222] text-white text-[11px] rounded-md px-3 py-2 shadow-xl whitespace-nowrap">
            <div className="font-semibold text-gray-200">{tooltip.dayLabel}</div>
            <div className="font-bold text-sm text-white mt-0.5">Revenue: {tooltip.revenue}</div>
            <div className="flex items-center gap-2 text-[10px] text-gray-300 mt-1 border-t border-neutral-700 pt-1">
              <span>
                Direct: <span className="text-amber-400 font-semibold">{tooltip.direct}</span>
              </span>
              <span>•</span>
              <span>
                Auction: <span className="text-orange-400 font-semibold">{tooltip.auction}</span>
              </span>
            </div>
          </div>
          {/* Arrow tip */}
          <div className="w-2 h-2 bg-[#222222] rotate-45 mx-auto -mt-1"></div>
        </div>

        {/* SVG Chart Graphics */}
        <svg className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 700 240">
          <defs>
            <linearGradient id="nexusRevenueGradient" x1="0%" x2="0%" y1="0%" y2="100%">
              <stop offset="0%" stopColor="#E46E2E" stopOpacity="0.25" />
              <stop offset="85%" stopColor="#E46E2E" stopOpacity="0.01" />
              <stop offset="100%" stopColor="#E46E2E" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid lines */}
          <g className="stroke-[#FAF9F5] stroke-1" strokeDasharray="0">
            <line stroke="#F0EFEA" x1="40" x2="690" y1="20" y2="20" />
            <line stroke="#F0EFEA" x1="40" x2="690" y1="65" y2="65" />
            <line stroke="#F0EFEA" x1="40" x2="690" y1="110" y2="110" />
            <line stroke="#F0EFEA" x1="40" x2="690" y1="155" y2="155" />
            <line stroke="#E5E2DA" x1="40" x2="690" y1="200" y2="200" />
          </g>

          {/* Y-Axis Labels */}
          <text className="text-[10px] fill-[#737373]" textAnchor="end" x="32" y="24">
            $25k
          </text>
          <text className="text-[10px] fill-[#737373]" textAnchor="end" x="32" y="69">
            $20k
          </text>
          <text className="text-[10px] fill-[#737373]" textAnchor="end" x="32" y="114">
            $15k
          </text>
          <text className="text-[10px] fill-[#737373]" textAnchor="end" x="32" y="159">
            $10k
          </text>
          <text className="text-[10px] fill-[#737373]" textAnchor="end" x="32" y="204">
            $0k
          </text>

          {/* Benchmark Line: Previous Period (Dashed Gray) */}
          <path
            d="M 50 165 C 100 170, 150 140, 210 145 C 270 150, 320 120, 380 130 C 440 140, 500 100, 560 95 C 620 90, 650 80, 680 75"
            fill="none"
            stroke="#A8A29E"
            strokeDasharray="5 5"
            strokeWidth="2"
          />

          {/* Area Fill for Current Period */}
          <path
            d="M 50 180 C 110 160, 150 130, 210 135 C 270 140, 320 100, 380 95 C 440 90, 480 60, 540 50 C 600 40, 640 45, 680 30 L 680 200 L 50 200 Z"
            fill="url(#nexusRevenueGradient)"
          />

          {/* Primary Crisp Solid Line: Current Period (#E46E2E) */}
          <path
            d="M 50 180 C 110 160, 150 130, 210 135 C 270 140, 320 100, 380 95 C 440 90, 480 60, 540 50 C 600 40, 640 45, 680 30"
            fill="none"
            stroke="#E46E2E"
            strokeLinecap="round"
            strokeWidth="2.75"
          />

          {/* Indicator Pin on Current Period Day 24 (~x=540, y=50) */}
          <line
            stroke="#E46E2E"
            strokeDasharray="3 3"
            strokeWidth="1.5"
            x1="540"
            x2="540"
            y1="50"
            y2="200"
          />
          <circle cx="540" cy="50" fill="#E46E2E" r="5" stroke="#FFFFFF" strokeWidth="2.5" />
        </svg>

        {/* X-Axis Labels */}
        <div className="flex justify-between pl-10 pr-2 pt-1 text-[11px] text-[#737373] font-medium">
          {axisLabels.map((lbl) => (
            <span key={lbl}>{lbl}</span>
          ))}
        </div>
      </div>

      {/* Legend and summary footer */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#FAF9F5] text-xs">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-[#E46E2E]"></span>
            <span className="font-medium text-[#222222]">Current Period</span>
            <span className="text-[#737373] font-mono font-normal">({currentPeriodTotal})</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-0.5 border-b-2 border-dashed border-gray-400"></span>
            <span className="font-medium text-[#434343]">Previous Period</span>
            <span className="text-[#737373] font-mono font-normal">({previousPeriodTotal})</span>
          </div>
        </div>
        <span className="text-[11px] text-[#737373]">{syncedText}</span>
      </div>
    </div>
  )
}

export default RevenueAnalyticsCard
