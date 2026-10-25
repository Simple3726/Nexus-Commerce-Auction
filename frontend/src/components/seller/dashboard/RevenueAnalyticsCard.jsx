import { useState } from 'react'

const TIME_RANGES = ['7 Days', '30 Days', '3 Months', '12 Months']

const REAL_TIMEFRAMES = {
  '7 Days': {
    type: 'bar',
    title: 'Revenue Overview',
    subtitle: 'Direct vs. Auctions',
    totalRevenue: '0 đ',
    growthBadge: '0.0% vs. previous 7 days',
    previousPeriodBenchmark: 'vs. 0 đ previous period',
    currentPeriodTotal: '0 đ',
    previousPeriodTotal: '0 đ',
    axisLabels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    yLabels: ['10M', '7.5M', '5M', '2.5M', '0'],
    yMax: 10,
    highlightIndex: 6,
    defaultTooltip: {
      dayLabel: 'No transactions recorded',
      revenue: '0 đ',
      direct: '0 đ',
      auction: '0 đ',
    },
    items: [
      { label: 'Mon', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Tue', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Wed', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Thu', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Fri', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Sat', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Sun', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ', isHighlight: true, dayLabel: 'Today' },
    ],
  },
  '30 Days': {
    type: 'line',
    title: 'Revenue Overview',
    subtitle: 'Direct vs. Auctions',
    totalRevenue: '0 đ',
    growthBadge: '0.0% vs. previous 30 days',
    previousPeriodBenchmark: 'vs. 0 đ previous period',
    currentPeriodTotal: '0 đ',
    previousPeriodTotal: '0 đ',
    axisLabels: ['Day 1', 'Day 7', 'Day 14', 'Day 21', 'Day 28', 'Day 30'],
    yLabels: ['25M', '20M', '15M', '10M', '0'],
    defaultTooltip: {
      dayLabel: 'No transactions recorded',
      revenue: '0 đ',
      direct: '0 đ',
      auction: '0 đ',
    },
    highlightPoint: { x: 540, y: 200 },
    linePath: 'M 50 200 L 680 200',
    areaPath: 'M 50 200 L 680 200 L 680 200 L 50 200 Z',
    previousPath: 'M 50 200 L 680 200',
    points: [
      { x: 50, y: 200, dayLabel: 'Day 01', revenue: '0 đ', direct: '0 đ', auction: '0 đ' },
      { x: 175, y: 200, dayLabel: 'Day 07', revenue: '0 đ', direct: '0 đ', auction: '0 đ' },
      { x: 300, y: 200, dayLabel: 'Day 14', revenue: '0 đ', direct: '0 đ', auction: '0 đ' },
      { x: 425, y: 200, dayLabel: 'Day 21', revenue: '0 đ', direct: '0 đ', auction: '0 đ' },
      { x: 540, y: 200, dayLabel: 'Day 28', revenue: '0 đ', direct: '0 đ', auction: '0 đ', isHighlight: true },
      { x: 680, y: 200, dayLabel: 'Day 30', revenue: '0 đ', direct: '0 đ', auction: '0 đ' },
    ],
  },
  '3 Months': {
    type: 'line',
    title: 'Revenue Overview',
    subtitle: 'Direct vs. Auctions',
    totalRevenue: '0 đ',
    growthBadge: '0.0% vs. previous 3 months',
    previousPeriodBenchmark: 'vs. 0 đ previous period',
    currentPeriodTotal: '0 đ',
    previousPeriodTotal: '0 đ',
    axisLabels: ['Month 1', 'Month 2', 'Month 3'],
    yLabels: ['50M', '35M', '20M', '10M', '0'],
    defaultTooltip: {
      dayLabel: 'No transactions recorded',
      revenue: '0 đ',
      direct: '0 đ',
      auction: '0 đ',
    },
    highlightPoint: { x: 540, y: 200 },
    linePath: 'M 50 200 L 680 200',
    areaPath: 'M 50 200 L 680 200 L 680 200 L 50 200 Z',
    previousPath: 'M 50 200 L 680 200',
    points: [
      { x: 50, y: 200, dayLabel: 'Month 1', revenue: '0 đ', direct: '0 đ', auction: '0 đ' },
      { x: 365, y: 200, dayLabel: 'Month 2', revenue: '0 đ', direct: '0 đ', auction: '0 đ' },
      { x: 680, y: 200, dayLabel: 'Month 3', revenue: '0 đ', direct: '0 đ', auction: '0 đ', isHighlight: true },
    ],
  },
  '12 Months': {
    type: 'bar',
    title: 'Revenue Overview',
    subtitle: 'Direct vs. Auctions',
    totalRevenue: '0 đ',
    growthBadge: '0.0% vs. previous year',
    previousPeriodBenchmark: 'vs. 0 đ previous period',
    currentPeriodTotal: '0 đ',
    previousPeriodTotal: '0 đ',
    axisLabels: ['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Nov'],
    yLabels: ['100M', '75M', '50M', '25M', '0'],
    yMax: 100,
    highlightIndex: 11,
    defaultTooltip: {
      dayLabel: 'No transactions recorded',
      revenue: '0 đ',
      direct: '0 đ',
      auction: '0 đ',
    },
    items: [
      { label: 'Jan', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Feb', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Mar', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Apr', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'May', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Jun', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Jul', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Aug', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Sep', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Oct', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Nov', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ' },
      { label: 'Dec', current: 0, previous: 0, direct: '0 đ', auction: '0 đ', total: '0 đ', isHighlight: true, dayLabel: 'Current Month' },
    ],
  },
}

function RevenueAnalyticsCard() {
  const [selectedRange, setSelectedRange] = useState('30 Days')
  const [hoveredIndex, setHoveredIndex] = useState(null)

  const currentData = REAL_TIMEFRAMES[selectedRange] || REAL_TIMEFRAMES['30 Days']
  const isBarChart = currentData.type === 'bar'

  // Tooltip details: use hovered item or fallback to highlight default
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

  // Tooltip X/Y position calculation in percentages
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
            <div className="font-bold text-sm text-white mt-0.5">Revenue: {activeTooltip.revenue}</div>
            <div className="flex items-center gap-2 text-[10px] text-gray-300 mt-1.5 border-t border-neutral-700 pt-1.5">
              <span>
                Direct: <span className="text-amber-400 font-semibold">{activeTooltip.direct}</span>
              </span>
              <span>•</span>
              <span>
                Auction: <span className="text-orange-400 font-semibold">{activeTooltip.auction}</span>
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
                const barWidth = selectedRange === '7 Days' ? 14 : 7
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
            <span className="font-medium text-[#1A1A1A]">Current Period</span>
            <span className="text-[#737373] font-mono font-normal">(0 đ)</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-[2px] bg-[#E5E7EB]"></span>
            <span className="font-medium text-[#5A5A5A]">Previous Period</span>
            <span className="text-[#737373] font-mono font-normal">(0 đ)</span>
          </div>
        </div>

        <span className="text-[11px] text-[#737373]">Live revenue sync active</span>
      </div>
    </div>
  )
}

export default RevenueAnalyticsCard
