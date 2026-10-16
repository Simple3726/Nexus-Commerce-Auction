import { useState } from 'react'
import { REVENUE_ANALYTICS_DATA, REVENUE_TIMEFRAMES } from '../../../api/seller/dashboard.mock'

function RevenueAnalyticsCard() {
  const {
    title,
    subtitle,
    timeRanges = ['7 Days', '30 Days', '3 Months', '12 Months'],
    defaultTimeRange = '30 Days',
    syncedText = 'Data synced live 3 minutes ago',
  } = REVENUE_ANALYTICS_DATA

  const [selectedRange, setSelectedRange] = useState(defaultTimeRange)
  const [hoveredIndex, setHoveredIndex] = useState(null)

  const currentData = REVENUE_TIMEFRAMES[selectedRange] || REVENUE_TIMEFRAMES['30 Days']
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
            <h2 className="text-base font-bold text-[#1A1A1A]">{currentData.title || title}</h2>
            <span className="text-xs text-[#737373] font-normal">{currentData.subtitle || subtitle}</span>
          </div>
          <div className="flex items-baseline gap-2.5 mt-1 flex-wrap">
            <span className="text-2xl sm:text-[28px] font-bold text-[#1A1A1A] tracking-tight">
              {currentData.totalRevenue}
            </span>
            <span className="inline-flex items-center text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
              {currentData.growthBadge}
            </span>
            <span className="text-xs text-[#737373] hidden md:inline">
              {currentData.previousPeriodBenchmark}
            </span>
          </div>
        </div>

        {/* Time range selector tabs */}
        <div className="flex items-center p-1 bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg text-xs self-start sm:self-center">
          {timeRanges.map((range) => {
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
          <g className="stroke-[#F0EFEA] stroke-1">
            <line x1="40" x2="690" y1="20" y2="20" stroke="#F0EFEA" />
            <line x1="40" x2="690" y1="65" y2="65" stroke="#F0EFEA" />
            <line x1="40" x2="690" y1="110" y2="110" stroke="#F0EFEA" />
            <line x1="40" x2="690" y1="155" y2="155" stroke="#F0EFEA" />
            <line x1="40" x2="690" y1="200" y2="200" stroke="#E5E2DA" />
          </g>

          {/* Y-Axis Labels */}
          {currentData.yLabels.map((lbl, idx) => {
            const yPos = 24 + idx * 45
            return (
              <text key={idx} className="text-[10px] fill-[#737373]" textAnchor="end" x="32" y={yPos}>
                {lbl}
              </text>
            )
          })}

          {/* BAR CHART RENDERING (7 Days or 12 Months) */}
          {isBarChart && (
            <g className="chart-bars">
              {currentData.items.map((item, idx) => {
                const totalSlots = currentData.items.length
                const slotWidth = (680 - 50) / totalSlots
                const slotCenter = 50 + idx * slotWidth + slotWidth / 2
                const isHovered = hoveredIndex === idx
                const isDefaultHighlight = hoveredIndex === null && idx === currentData.highlightIndex

                const barWidth = selectedRange === '7 Days' ? 18 : 10
                const prevHeight = Math.max((item.previous / currentData.yMax) * 180, 4)
                const currHeight = Math.max((item.current / currentData.yMax) * 180, 4)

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
                    {/* Transparent touch/mouse zone covering whole column slot */}
                    <rect
                      x={50 + idx * slotWidth}
                      y={20}
                      width={slotWidth}
                      height={180}
                      fill="transparent"
                    />

                    {/* Previous period bar (gray) */}
                    <rect
                      x={prevX}
                      y={prevY}
                      width={barWidth}
                      height={prevHeight}
                      rx={selectedRange === '7 Days' ? 3 : 2}
                      fill="#E5E7EB"
                      opacity={isHovered ? 0.9 : 0.7}
                    />

                    {/* Current period bar (orange) */}
                    <rect
                      x={currX}
                      y={currY}
                      width={barWidth}
                      height={currHeight}
                      rx={selectedRange === '7 Days' ? 3 : 2}
                      fill={isHovered || isDefaultHighlight ? 'url(#nexusBarGradient)' : '#E46E2E'}
                      opacity={isHovered || isDefaultHighlight ? 1 : 0.88}
                    />

                    {/* Dotted pin line on highlighted or hovered bar */}
                    {(isHovered || isDefaultHighlight) && (
                      <g>
                        <line
                          x1={currX + barWidth / 2}
                          x2={currX + barWidth / 2}
                          y1={currY}
                          y2={200}
                          stroke="#E46E2E"
                          strokeDasharray="3 3"
                          strokeWidth="1.5"
                        />
                        <circle
                          cx={currX + barWidth / 2}
                          cy={currY}
                          r={4.5}
                          fill="#E46E2E"
                          stroke="#FFFFFF"
                          strokeWidth="2"
                        />
                      </g>
                    )}
                  </g>
                )
              })}
            </g>
          )}

          {/* LINE CHART RENDERING (30 Days or 3 Months) */}
          {!isBarChart && (
            <g className="chart-lines">
              {/* Benchmark Line: Previous Period (Dashed Gray) */}
              <path
                d={currentData.previousPath}
                fill="none"
                stroke="#A8A29E"
                strokeDasharray="5 5"
                strokeWidth="2"
              />

              {/* Area Fill for Current Period */}
              <path
                d={currentData.areaPath}
                fill="url(#nexusRevenueGradient)"
              />

              {/* Primary Solid Curved Line: Current Period */}
              <path
                d={currentData.linePath}
                fill="none"
                stroke="#E46E2E"
                strokeLinecap="round"
                strokeWidth="2.75"
              />

              {/* Dotted Indicator Pin on Active Point */}
              <line
                x1={tooltipCoords.x}
                x2={tooltipCoords.x}
                y1={tooltipCoords.y}
                y2={200}
                stroke="#E46E2E"
                strokeDasharray="3 3"
                strokeWidth="1.5"
              />
              <circle
                cx={tooltipCoords.x}
                cy={tooltipCoords.y}
                r={5}
                fill="#E46E2E"
                stroke="#FFFFFF"
                strokeWidth="2.5"
              />

              {/* Interactive Points along line for hover */}
              {currentData.points.map((pt, idx) => (
                <circle
                  key={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r={16}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIndex(idx)}
                />
              ))}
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
            {isBarChart ? (
              <span className="w-3 h-3 rounded-[2px] bg-[#E46E2E]"></span>
            ) : (
              <span className="w-3 h-3 rounded-full bg-[#E46E2E]"></span>
            )}
            <span className="font-medium text-[#1A1A1A]">Current Period</span>
            <span className="text-[#737373] font-mono font-normal">({currentData.currentPeriodTotal})</span>
          </div>

          <div className="flex items-center gap-2">
            {isBarChart ? (
              <span className="w-3 h-3 rounded-[2px] bg-[#E5E7EB]"></span>
            ) : (
              <span className="w-3 h-0.5 border-b-2 border-dashed border-gray-400"></span>
            )}
            <span className="font-medium text-[#5A5A5A]">Previous Period</span>
            <span className="text-[#737373] font-mono font-normal">({currentData.previousPeriodTotal})</span>
          </div>
        </div>

        <span className="text-[11px] text-[#737373]">{syncedText}</span>
      </div>
    </div>
  )
}

export default RevenueAnalyticsCard
