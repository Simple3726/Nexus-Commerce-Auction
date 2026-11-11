import { useEffect, useState } from 'react'
import { fetchSellerOrderAnalytics } from '../../../api/orders'
import { formatVND } from '../../../utils/currency'

const TIME_RANGES = ['7 ngày', '30 ngày', '3 tháng', '12 tháng']

const RANGE_CONFIGS = {
  '7 ngày': {
    apiRange: '7d',
    type: 'bar',
    comparisonSuffix: 'so với 7 ngày trước',
    defaultLabels: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
  },
  '30 ngày': {
    apiRange: '30d',
    type: 'line',
    comparisonSuffix: 'so với 30 ngày trước',
    defaultLabels: ['Ngày 1', 'Ngày 7', 'Ngày 14', 'Ngày 21', 'Ngày 28', 'Ngày 30'],
  },
  '3 tháng': {
    apiRange: '3m',
    type: 'line',
    comparisonSuffix: 'so với 3 tháng trước',
    defaultLabels: ['Tháng 1', 'Tháng 2', 'Tháng 3'],
  },
  '12 tháng': {
    apiRange: '12m',
    type: 'bar',
    comparisonSuffix: 'so với năm trước',
    defaultLabels: ['Thg 1', 'Thg 3', 'Thg 5', 'Thg 7', 'Thg 9', 'Thg 11'],
  },
}

function formatAxisCompact(value) {
  const num = Number(value) || 0
  if (num <= 0) return '0'
  if (num >= 1_000_000_000) {
    const scaled = num / 1_000_000_000
    return `${Number.isInteger(scaled) ? scaled : scaled.toFixed(1)}tỷ`
  }
  if (num >= 1_000_000) {
    const scaled = num / 1_000_000
    return `${Number.isInteger(scaled) ? scaled : scaled.toFixed(1)}tr`
  }
  if (num >= 1_000) {
    const scaled = num / 1_000
    return `${Math.round(scaled)}k`
  }
  return `${Math.round(num)}`
}

function formatGrowthBadge(growthRate, comparisonSuffix) {
  const rate = Number(growthRate) || 0
  const prefix = rate > 0 ? '+' : rate < 0 ? '-' : ''
  return `${prefix}${Math.abs(rate).toFixed(1)}% ${comparisonSuffix}`
}

function computeNiceYMax(series) {
  const maxVal = series.reduce(
    (max, pt) => Math.max(max, Number(pt.current) || 0, Number(pt.previous) || 0),
    0
  )
  if (maxVal <= 0) return 10_000_000
  const padded = maxVal * 1.15
  const magnitude = 10 ** Math.floor(Math.log10(padded))
  const normalized = padded / magnitude
  let step = 10
  if (normalized <= 1) step = 1
  else if (normalized <= 2) step = 2
  else if (normalized <= 2.5) step = 2.5
  else if (normalized <= 5) step = 5
  return step * magnitude
}

function buildAxisLabels(series, fallbackLabels) {
  if (!series.length) return fallbackLabels
  if (series.length <= 7) return series.map((pt) => pt.label)
  const indices = [0, 2, 4, 6, 8, 10].filter((i) => i < series.length)
  if (!indices.length) return fallbackLabels
  return indices.map((i) => series[i].label)
}

function buildChartViewModel(selectedRange, analytics) {
  const config = RANGE_CONFIGS[selectedRange] || RANGE_CONFIGS['30 ngày']
  const data = analytics || {
    totalRevenue: 0,
    directRevenue: 0,
    auctionRevenue: 0,
    previousPeriodTotal: 0,
    growthRate: 0,
    series: [],
  }

  const rawSeries = Array.isArray(data.series) && data.series.length > 0
    ? data.series
    : config.defaultLabels.map((lbl) => ({
        label: lbl,
        dayLabel: lbl,
        current: 0,
        previous: 0,
        direct: 0,
        auction: 0,
      }))

  const yMax = computeNiceYMax(rawSeries)
  const yLabels = [
    formatAxisCompact(yMax),
    formatAxisCompact(yMax * 0.75),
    formatAxisCompact(yMax * 0.5),
    formatAxisCompact(yMax * 0.25),
    '0',
  ]

  const totalRevenueFmt = formatVND(data.totalRevenue)
  const previousTotalFmt = formatVND(data.previousPeriodTotal)
  const growthRate = Number(data.growthRate) || 0
  const highlightIndex = rawSeries.length - 1

  const emptyTooltip = {
    dayLabel: 'Chưa có giao dịch phát sinh',
    revenue: formatVND(data.totalRevenue),
    direct: formatVND(data.directRevenue),
    auction: formatVND(data.auctionRevenue),
  }

  if (config.type === 'bar') {
    const items = rawSeries.map((pt, idx) => ({
      label: pt.label,
      dayLabel: pt.dayLabel || pt.label,
      current: Number(pt.current) || 0,
      previous: Number(pt.previous) || 0,
      direct: formatVND(pt.direct),
      auction: formatVND(pt.auction),
      total: formatVND(pt.current),
      isHighlight: idx === highlightIndex,
    }))

    const defaultItem = items[highlightIndex]
    const defaultTooltip = defaultItem && (data.totalRevenue > 0 || defaultItem.current > 0)
      ? {
          dayLabel: defaultItem.dayLabel,
          revenue: defaultItem.total,
          direct: defaultItem.direct,
          auction: defaultItem.auction,
        }
      : emptyTooltip

    return {
      type: 'bar',
      title: 'Tổng quan doanh thu',
      subtitle: 'Bán trực tiếp & Đấu giá',
      totalRevenue: totalRevenueFmt,
      growthRate,
      growthBadge: formatGrowthBadge(growthRate, config.comparisonSuffix),
      previousPeriodBenchmark: `so với ${previousTotalFmt} kỳ trước`,
      currentPeriodTotal: totalRevenueFmt,
      previousPeriodTotal: previousTotalFmt,
      axisLabels: buildAxisLabels(items, config.defaultLabels),
      yLabels,
      yMax,
      highlightIndex,
      defaultTooltip,
      items,
      points: [],
      linePath: '',
      areaPath: '',
      previousPath: '',
    }
  }

  const xStart = 50
  const xEnd = 680
  const yBottom = 200
  const chartHeight = 180

  const points = rawSeries.map((pt, idx) => {
    const ratio = rawSeries.length > 1 ? idx / (rawSeries.length - 1) : 0.5
    const x = Math.round(xStart + ratio * (xEnd - xStart))
    const currVal = Math.max(0, Number(pt.current) || 0)
    const prevVal = Math.max(0, Number(pt.previous) || 0)
    const y = Math.round(yBottom - Math.min(currVal / yMax, 1) * chartHeight)
    const prevY = Math.round(yBottom - Math.min(prevVal / yMax, 1) * chartHeight)

    return {
      x,
      y,
      prevY,
      dayLabel: pt.dayLabel || pt.label,
      label: pt.label,
      revenue: formatVND(currVal),
      direct: formatVND(pt.direct),
      auction: formatVND(pt.auction),
      isHighlight: idx === highlightIndex,
    }
  })

  const buildPolyline = (coords) =>
    coords.length === 1
      ? `M ${xStart} ${coords[0].y} L ${xEnd} ${coords[0].y}`
      : coords.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')

  const linePath = buildPolyline(points)
  const previousPath = buildPolyline(points.map((p) => ({ x: p.x, y: p.prevY })))
  const areaPath =
    points.length === 1
      ? `M ${xStart} ${points[0].y} L ${xEnd} ${points[0].y} L ${xEnd} ${yBottom} L ${xStart} ${yBottom} Z`
      : `${linePath} L ${points[points.length - 1].x} ${yBottom} L ${points[0].x} ${yBottom} Z`

  const defaultPoint = points[highlightIndex]
  const defaultTooltip = defaultPoint && data.totalRevenue > 0
    ? {
        dayLabel: defaultPoint.dayLabel,
        revenue: defaultPoint.revenue,
        direct: defaultPoint.direct,
        auction: defaultPoint.auction,
      }
    : emptyTooltip

  return {
    type: 'line',
    title: 'Tổng quan doanh thu',
    subtitle: 'Bán trực tiếp & Đấu giá',
    totalRevenue: totalRevenueFmt,
    growthRate,
    growthBadge: formatGrowthBadge(growthRate, config.comparisonSuffix),
    previousPeriodBenchmark: `so với ${previousTotalFmt} kỳ trước`,
    currentPeriodTotal: totalRevenueFmt,
    previousPeriodTotal: previousTotalFmt,
    axisLabels: buildAxisLabels(rawSeries, config.defaultLabels),
    yLabels,
    yMax,
    highlightIndex,
    defaultTooltip,
    items: [],
    points,
    linePath,
    areaPath,
    previousPath,
  }
}

function RevenueAnalyticsCard() {
  const [selectedRange, setSelectedRange] = useState('30 ngày')
  const [hoveredIndex, setHoveredIndex] = useState(null)
  const [analyticsCache, setAnalyticsCache] = useState({})

  const activeConfig = RANGE_CONFIGS[selectedRange] || RANGE_CONFIGS['30 ngày']
  const cachedEntry = analyticsCache[selectedRange]
  const isLoading = !cachedEntry
  const hasError = cachedEntry?.status === 'error'

  useEffect(() => {
    if (analyticsCache[selectedRange]) return undefined
    let isMounted = true

    fetchSellerOrderAnalytics({ range: activeConfig.apiRange })
      .then((res) => {
        if (!isMounted) return
        setAnalyticsCache((prev) => ({
          ...prev,
          [selectedRange]: { status: 'ready', data: res, error: null },
        }))
      })
      .catch((err) => {
        if (!isMounted) return
        setAnalyticsCache((prev) => ({
          ...prev,
          [selectedRange]: {
            status: 'error',
            data: null,
            error: err?.message || 'Không thể tải dữ liệu phân tích doanh thu',
          },
        }))
      })

    return () => {
      isMounted = false
    }
  }, [selectedRange, activeConfig.apiRange, analyticsCache])

  const handleRetry = () => {
    setAnalyticsCache((prev) => {
      const next = { ...prev }
      delete next[selectedRange]
      return next
    })
  }

  const currentData = buildChartViewModel(selectedRange, cachedEntry?.data)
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
    }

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
  })()

  const tooltipCoords = (() => {
    if (isBarChart) {
      const activeIdx = hoveredIndex !== null ? hoveredIndex : currentData.highlightIndex
      const totalSlots = Math.max(currentData.items.length, 1)
      const slotWidth = (680 - 50) / totalSlots
      const x = 50 + activeIdx * slotWidth + slotWidth / 2
      const item = currentData.items[activeIdx] || { current: 0 }
      const y = 200 - Math.min(item.current / currentData.yMax, 1) * 180
      return {
        xPercent: (x / 700) * 100,
        yPercent: (Math.max(y, 40) / 240) * 100,
        x,
        y,
      }
    }

    const activeIdx =
      hoveredIndex !== null ? hoveredIndex : Math.max(currentData.points.length - 1, 0)
    const pt = currentData.points[activeIdx] || { x: 680, y: 200 }
    return {
      xPercent: (pt.x / 700) * 100,
      yPercent: (Math.max(pt.y, 40) / 240) * 100,
      x: pt.x,
      y: pt.y,
    }
  })()

  const growthBadgeClass =
    currentData.growthRate > 0
      ? 'text-[#065F46] bg-[#D1FAE5]/70 border-[#A7F3D0]'
      : currentData.growthRate < 0
        ? 'text-rose-700 bg-rose-50 border-rose-200'
        : 'text-neutral-700 bg-neutral-100 border-neutral-200'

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
            <span
              className="text-2xl sm:text-[28px] font-bold text-[#1A1A1A] tracking-tight"
              data-testid="revenue-analytics-total"
            >
              {isLoading ? '...' : currentData.totalRevenue}
            </span>
            <span
              className={`inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-full border ${growthBadgeClass}`}
              data-testid="revenue-analytics-growth"
            >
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

      {hasError && (
        <div className="mt-3 px-3.5 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center justify-between gap-3">
          <span>Không thể đồng bộ thống kê đơn hàng từ máy chủ. Đang hiển thị dữ liệu trống.</span>
          <button
            type="button"
            onClick={handleRetry}
            className="font-semibold underline hover:text-amber-950 cursor-pointer shrink-0"
          >
            Thử lại
          </button>
        </div>
      )}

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
              <text key={`${idx}-${lbl}`} x="42" y={24 + idx * 44}>
                {lbl}
              </text>
            ))}
          </g>

          {/* BAR CHART RENDERING */}
          {isBarChart && (
            <g className="chart-bars">
              {currentData.items.map((item, idx) => {
                const totalSlots = Math.max(currentData.items.length, 1)
                const slotWidth = (680 - 50) / totalSlots
                const barWidth = selectedRange === '7 ngày' ? 14 : 7
                const slotCenter = 50 + idx * slotWidth + slotWidth / 2
                const isHovered = hoveredIndex === idx
                const isDefaultHighlight = hoveredIndex === null && item.isHighlight

                const prevHeight = Math.max(Math.min(item.previous / currentData.yMax, 1) * 180, 2)
                const currHeight = Math.max(Math.min(item.current / currentData.yMax, 1) * 180, 2)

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
              {currentData.points.map((pt, idx) => {
                const slotWidth = (680 - 50) / Math.max(currentData.points.length, 1)
                const isActive = hoveredIndex === idx || (hoveredIndex === null && pt.isHighlight)
                return (
                  <g
                    key={`${pt.x}-${idx}`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIndex(idx)}
                  >
                    <rect
                      x={Math.max(50, pt.x - slotWidth / 2)}
                      y={20}
                      width={slotWidth}
                      height={180}
                      fill="transparent"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isActive ? 5 : 3}
                      fill={isActive ? '#E46E2E' : '#FFFFFF'}
                      stroke="#E46E2E"
                      strokeWidth="2"
                    />
                  </g>
                )
              })}
            </g>
          )}
        </svg>

        {/* X-Axis Labels */}
        <div className="flex justify-between pl-10 pr-2 pt-1 text-[11px] text-[#737373] font-medium">
          {currentData.axisLabels.map((lbl, idx) => (
            <span key={`${idx}-${lbl}`}>{lbl}</span>
          ))}
        </div>
      </div>

      {/* Legend and summary footer */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-3.5 border-t border-[#FAF9F5] text-xs">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-[2px] bg-[#E46E2E]"></span>
            <span className="font-medium text-[#1A1A1A]">Kỳ hiện tại</span>
            <span className="text-[#737373] font-mono font-normal">
              ({currentData.currentPeriodTotal})
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-[2px] bg-[#E5E7EB]"></span>
            <span className="font-medium text-[#5A5A5A]">Kỳ trước</span>
            <span className="text-[#737373] font-mono font-normal">
              ({currentData.previousPeriodTotal})
            </span>
          </div>
        </div>

        <span className="text-[11px] text-[#737373]">
          {isLoading ? 'Đang đồng bộ thống kê...' : 'Đồng bộ doanh thu trực tiếp'}
        </span>
      </div>
    </div>
  )
}

export default RevenueAnalyticsCard
