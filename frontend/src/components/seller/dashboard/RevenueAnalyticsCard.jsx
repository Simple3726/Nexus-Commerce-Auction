import { useState } from 'react'

const TIME_RANGES = ['7 ngày', '30 ngày', '3 tháng', '12 tháng']

const REAL_TIMEFRAMES = {
  '7 ngày': {
    type: 'bar',
    title: 'Tổng quan doanh thu',
    subtitle: 'Bán trực tiếp & Đấu giá',
    totalRevenue: '0 đ',
    growthBadge: '0.0% so với 7 ngày trước',
    previousPeriodBenchmark: 'so với 0 đ kỳ trước',
    currentPeriodTotal: '0 đ',
    previousPeriodTotal: '0 đ',
    axisLabels: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
    yLabels: ['10tr', '7.5tr', '5tr', '2.5tr', '0'],
    yMax: 10,
    highlightIndex: 6,
    defaultTooltip: {
      dayLabel: 'Chưa có giao dịch phát sinh',
      revenue: '0 đ',
      direct: '0 đ',
      auction: '0 đ',
    },
    items: [
      { label: 'Thứ 2', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Thứ 3', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Thứ 4', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Thứ 5', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Thứ 6', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Thứ 7', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Chủ nhật', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ', isHighlight: true, dayLabel: 'Hôm nay' },
    ],
  },
  '30 ngày': {
    type: 'line',
    title: 'Tổng quan doanh thu',
    subtitle: 'Bán trực tiếp & Đấu giá',
    totalRevenue: '0 đ',
    growthBadge: '0.0% so với 30 ngày trước',
    previousPeriodBenchmark: 'so với 0 đ kỳ trước',
    currentPeriodTotal: '0 đ',
    previousPeriodTotal: '0 đ',
    axisLabels: ['Ngày 1', 'Ngày 7', 'Ngày 14', 'Ngày 21', 'Ngày 28', 'Ngày 30'],
    yLabels: ['25tr', '20tr', '15tr', '10tr', '0'],
    defaultTooltip: {
      dayLabel: 'Chưa có giao dịch phát sinh',
      revenue: '0 đ',
      direct: '0 đ',
      auction: '0 đ',
    },
    highlightPoint: { x: 540, y: 200 },
    linePath: 'M 50 200 L 680 200',
    areaPath: 'M 50 200 L 680 200 L 680 200 L 50 200 Z',
    previousPath: 'M 50 200 L 680 200',
    points: [
      { x: 50, y: 200, dayLabel: 'Ngày 01', revenue: '0 đ', direct: '0 đ', auction: '0 đ' },
      { x: 175, y: 200, dayLabel: 'Ngày 07', revenue: '0 đ', direct: '0 đ', auction: '0 đ' },
      { x: 300, y: 200, dayLabel: 'Ngày 14', revenue: '0 đ', direct: '0 đ', auction: '0 đ' },
      { x: 425, y: 200, dayLabel: 'Ngày 21', revenue: '0 đ', direct: '0 đ', auction: '0 đ' },
      { x: 540, y: 200, dayLabel: 'Ngày 28', revenue: '0 đ', direct: '0 đ', auction: '0 đ', isHighlight: true },
      { x: 680, y: 200, dayLabel: 'Ngày 30', revenue: '0 đ', direct: '0 đ', auction: '0 đ' },
    ],
  },
  '3 tháng': {
    type: 'line',
    title: 'Tổng quan doanh thu',
    subtitle: 'Bán trực tiếp & Đấu giá',
    totalRevenue: '0 đ',
    growthBadge: '0.0% so với 3 tháng trước',
    previousPeriodBenchmark: 'so với 0 đ kỳ trước',
    currentPeriodTotal: '0 đ',
    previousPeriodTotal: '0 đ',
    axisLabels: ['Tháng 1', 'Tháng 2', 'Tháng 3'],
    yLabels: ['50tr', '35tr', '20tr', '10tr', '0'],
    defaultTooltip: {
      dayLabel: 'Chưa có giao dịch phát sinh',
      revenue: '0 đ',
      direct: '0 đ',
      auction: '0 đ',
    },
    highlightPoint: { x: 540, y: 200 },
    linePath: 'M 50 200 L 680 200',
    areaPath: 'M 50 200 L 680 200 L 680 200 L 50 200 Z',
    previousPath: 'M 50 200 L 680 200',
    points: [
      { x: 50, y: 200, dayLabel: 'Tháng 1', revenue: '0 đ', direct: '0 đ', auction: '0 đ' },
      { x: 365, y: 200, dayLabel: 'Tháng 2', revenue: '0 đ', direct: '0 đ', auction: '0 đ' },
      { x: 680, y: 200, dayLabel: 'Tháng 3', revenue: '0 đ', direct: '0 đ', auction: '0 đ', isHighlight: true },
    ],
  },
  '12 tháng': {
    type: 'bar',
    title: 'Tổng quan doanh thu',
    subtitle: 'Bán trực tiếp & Đấu giá',
    totalRevenue: '0 đ',
    growthBadge: '0.0% so với năm trước',
    previousPeriodBenchmark: 'so với 0 đ kỳ trước',
    currentPeriodTotal: '0 đ',
    previousPeriodTotal: '0 đ',
    axisLabels: ['Thg 1', 'Thg 3', 'Thg 5', 'Thg 7', 'Thg 9', 'Thg 11'],
    yLabels: ['100tr', '75tr', '50tr', '25tr', '0'],
    yMax: 100,
    highlightIndex: 11,
    defaultTooltip: {
      dayLabel: 'Chưa có giao dịch phát sinh',
      revenue: '0 đ',
      direct: '0 đ',
      auction: '0 đ',
    },
    items: [
      { label: 'Tháng 1', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Tháng 2', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Tháng 3', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Tháng 4', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Tháng 5', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Tháng 6', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Tháng 7', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Tháng 8', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Tháng 9', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Tháng 10', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Tháng 11', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Tháng 12', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ', isHighlight: true, dayLabel: 'Tháng hiện tại' },
    ],
  },
}

function RevenueAnalyticsCard() {
  const [selectedRange, setSelectedRange] = useState('30 ngày')
  const [hoveredIndex, setHoveredIndex] = useState(null)

  const currentData = REAL_TIMEFRAMES[selectedRange] || REAL_TIMEFRAMES['30 ngày']
  const isBarChart = currentData.type === 'bar'

  const activeTooltip = (() => {
    if (isBarChart) {
      if (hoveredIndex !== null && currentData.items[hoveredIndex]) {
        const item = currentData.items[hoveredIndex]
        return {
          dayLabel: item.dayLabel || item.label,
          revenue: item.total,
          direct: item.direct,
          auction: item.auction,
        }
      }
      return currentData.defaultTooltip
    } else {
      if (hoveredIndex !== null && currentData.points[hoveredIndex]) {
        const pt = currentData.points[hoveredIndex]
        return {
          dayLabel: pt.dayLabel || pt.label,
          revenue: pt.revenue,
          direct: pt.direct,
          auction: pt.auction,
        }
      }
      return currentData.defaultTooltip
    }
  })()

  const tooltipCoords = (() => {
    if (isBarChart) {
      const activeIdx = hoveredIndex !== null ? hoveredIndex : currentData.highlightIndex
      const totalSlots = currentData.items.length
      const slotWidth = (680 - 50) / totalSlots
      const x = 50 + activeIdx * slotWidth + slotWidth / 2
      const item = currentData.items[activeIdx] || currentData.items[0]
      const y = 200 - (item.current / currentData.yMax) * 180
      return {
        xPercent: (x / 700) * 100,
        yPercent: (Math.max(y, 40) / 240) * 100,
        x,
        y,
      }
    } else {
      const activeIdx = hoveredIndex !== null ? hoveredIndex : 4
      const pt = currentData.points[activeIdx] || currentData.highlightPoint
      return {
        xPercent: (pt.x / 700) * 100,
        yPercent: (pt.y / 240) * 100,
        x: pt.x,
        y: pt.y,
      }
    }
  })()

  return (
    <div className="lg:col-span-8 bg-white border border-[#E5E2DA] rounded-[16px] p-6 shadow-xs flex flex-col justify-between">
      {/* Header row & Time Range Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#FAF9F5]">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-[#1A1A1A]">{currentData.title}</h2>
            <span className="text-xs text-[#737373] font-normal">{currentData.subtitle}</span>
          </div>
          <div className="flex items-baseline gap-2.5 mt-1 flex-wrap">
            <span className="text-2xl sm:text-[28px] font-bold text-[#1A1A1A] tracking-tight">
              {currentData.totalRevenue}
            </span>
            <span className="inline-flex items-center text-xs font-semibold text-neutral-700 bg-neutral-100 px-2.5 py-0.5 rounded-full border border-neutral-200">
              {currentData.growthBadge}
            </span>
            <span className="text-xs text-[#737373] hidden md:inline">
              {currentData.previousPeriodBenchmark}
            </span>
          </div>
        </div>

        {/* Time range selector tabs */}
        <div className="flex items-center p-1 bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg text-xs self-start sm:self-center">
          {TIME_RANGES.map((range) => {
            const isSelected = selectedRange === range
            return (
              <button
                key={range}
                type="button"
                onClick={() => {
                  setSelectedRange(range)
                  setHoveredIndex(null)
                }}
                className={`px-3 py-1.5 rounded-md transition cursor-pointer font-medium ${
                  isSelected
                    ? 'font-semibold text-white bg-[#1A1A1A] shadow-xs'
                    : 'text-[#5A5A5A] hover:text-[#1A1A1A]'
                }`}
              >
                {range}
              </button>
            )
          })}
        </div>
      </div>

      {/* Interactive Chart Container */}
      <div
        className="relative w-full h-[280px] my-4 select-none"
        data-purpose="svg-chart-container"
        onMouseLeave={() => setHoveredIndex(null)}
      >
        {/* Dynamic Tooltip */}
        <div
          className="absolute pointer-events-none z-20 transition-all duration-200 ease-out hidden sm:block -translate-x-1/2 -translate-y-full mb-3"
          style={{
            left: `${tooltipCoords.xPercent}%`,
            top: `${tooltipCoords.yPercent}%`,
          }}
        >
          <div className="bg-[#1A1A1A] text-white text-[11px] rounded-lg px-3.5 py-2.5 shadow-xl whitespace-nowrap">
            <div className="font-medium text-gray-300">{activeTooltip.dayLabel}</div>
            <div className="font-bold text-sm text-white mt-0.5">Doanh thu: {activeTooltip.revenue}</div>
            <div className="flex items-center gap-2 text-[10px] text-gray-300 mt-1.5 border-t border-neutral-700 pt-1.5">
              <span>
                Trực tiếp: <span className="text-amber-400 font-semibold">{activeTooltip.direct}</span>
              </span>
              <span>•</span>
              <span>
                Đấu giá: <span className="text-orange-400 font-semibold">{activeTooltip.auction}</span>
              </span>
            </div>
          </div>
          {/* Arrow tip */}
          <div className="w-2.5 h-2.5 bg-[#1A1A1A] rotate-45 mx-auto -mt-1.5 shadow-xs"></div>
        </div>

        {/* SVG Chart Graphics */}
        <svg
          className="w-full h-full overflow-visible"
          preserveAspectRatio="none"
          viewBox="0 0 700 240"
        >
          <defs>
            <linearGradient id="nexusRevenueGradient" x1="0%" x2="0%" y1="0%" y2="100%">
              <stop offset="0%" stopColor="#E46E2E" stopOpacity="0.25" />
              <stop offset="85%" stopColor="#E46E2E" stopOpacity="0.02" />
              <stop offset="100%" stopColor="#E46E2E" stopOpacity="0.0" />
            </linearGradient>

            <linearGradient id="nexusBarGradient" x1="0%" x2="0%" y1="0%" y2="100%">
              <stop offset="0%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#EA580C" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid lines */}
          <g className="grid-lines" stroke="#E5E2DA" strokeDasharray="3 3" strokeWidth="1">
            <line x1="50" x2="680" y1="20" y2="20" />
            <line x1="50" x2="680" y1="65" y2="65" />
            <line x1="50" x2="680" y1="110" y2="110" />
            <line x1="50" x2="680" y1="155" y2="155" />
            <line strokeDasharray="none" strokeWidth="1.5" x1="50" x2="680" y1="200" y2="200" />
          </g>

          {/* Y-Axis Value Labels */}
          <g className="y-axis-labels" fill="#888888" fontSize="10" textAnchor="end">
            {currentData.yLabels.map((lbl, idx) => (
              <text key={lbl} x="42" y={24 + idx * 44}>
                {lbl}
              </text>
            ))}
          </g>

          {/* BAR CHART RENDERING */}
          {isBarChart && (
            <g className="chart-bars">
              {currentData.items.map((item, idx) => {
                const totalSlots = currentData.items.length
                const slotWidth = (680 - 50) / totalSlots
                const barWidth = selectedRange === '7 ngày' ? 14 : 7
                const slotCenter = 50 + idx * slotWidth + slotWidth / 2
                const isHovered = hoveredIndex === idx
                const isDefaultHighlight = hoveredIndex === null && item.isHighlight

                const prevHeight = Math.max((item.previous / currentData.yMax) * 180, 2)
                const currHeight = Math.max((item.current / currentData.yMax) * 180, 2)

                const prevX = slotCenter - barWidth - 1
                const currX = slotCenter + 1
                const prevY = 200 - prevHeight
                const currY = 200 - currHeight

                return (
                  <g
                    key={idx}
                    className="cursor-pointer transition-all duration-150"
                    onMouseEnter={() => setHoveredIndex(idx)}
                  >
                    <rect
                      x={50 + idx * slotWidth}
                      y={20}
                      width={slotWidth}
                      height={180}
                      fill="transparent"
                    />

                    <rect
                      x={prevX}
                      y={prevY}
                      width={barWidth}
                      height={prevHeight}
                      rx={2}
                      fill="#E5E7EB"
                      opacity={isHovered ? 0.9 : 0.7}
                    />

                    <rect
                      x={currX}
                      y={currY}
                      width={barWidth}
                      height={currHeight}
                      rx={2}
                      fill={isHovered || isDefaultHighlight ? 'url(#nexusBarGradient)' : '#E46E2E'}
                      opacity={isHovered || isDefaultHighlight ? 1 : 0.88}
                    />
                  </g>
                )
              })}
            </g>
          )}

          {/* LINE CHART RENDERING */}
          {!isBarChart && (
            <g className="chart-lines">
              <path
                d={currentData.previousPath}
                fill="none"
                stroke="#A8A29E"
                strokeDasharray="5 5"
                strokeWidth="2"
              />
              <path
                d={currentData.areaPath}
                fill="url(#nexusRevenueGradient)"
              />
              <path
                d={currentData.linePath}
                fill="none"
                stroke="#E46E2E"
                strokeLinecap="round"
                strokeWidth="2.75"
              />
            </g>
          )}
        </svg>

        {/* X-Axis Labels */}
        <div className="flex justify-between pl-10 pr-2 pt-1 text-[11px] text-[#737373] font-medium">
          {currentData.axisLabels.map((lbl) => (
            <span key={lbl}>{lbl}</span>
          ))}
        </div>
      </div>

      {/* Legend and summary footer */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-3.5 border-t border-[#FAF9F5] text-xs">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-[2px] bg-[#E46E2E]"></span>
            <span className="font-medium text-[#1A1A1A]">Kỳ hiện tại</span>
            <span className="text-[#737373] font-mono font-normal">(0 đ)</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-[2px] bg-[#E5E7EB]"></span>
            <span className="font-medium text-[#5A5A5A]">Kỳ trước</span>
            <span className="text-[#737373] font-mono font-normal">(0 đ)</span>
          </div>
        </div>

        <span className="text-[11px] text-[#737373]">Đồng bộ doanh thu trực tiếp</span>
      </div>
    </div>
  )
}

export default RevenueAnalyticsCard
