import { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import EventMetricsOverview from '../../components/admin/events/EventMetricsOverview'
import EventToolbar from '../../components/admin/events/EventToolbar'
import EventLogTable from '../../components/admin/events/EventLogTable'
import { Button, Select } from '../../components/ui'
import { fetchAdminEventLogs } from '../../api/adminLogs'
import { isWithinDateRange } from '../../utils/cryptoAudit'

const EventPayloadModal = lazy(() =>
  import('../../components/admin/events/EventPayloadModal')
)

const ROWS_PER_PAGE_OPTIONS = [
  { value: '5', label: '5' },
  { value: '10', label: '10' },
  { value: '20', label: '20' },
  { value: '50', label: '50' },
]

function readEventSeverityFromUrl() {
  if (typeof window === 'undefined') return 'all'
  const params = new URLSearchParams(window.location.search)
  const raw = (params.get('severity') || '').toUpperCase()
  const allowed = ['CRITICAL', 'WARN', 'INFO', 'SUCCESS', 'AUDIT']
  return allowed.includes(raw) ? raw : 'all'
}

export default function AdminEventLogsPage() {
  const [logs, setLogs] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [actionFilter, setActionFilter] = useState('all')
  const [serviceFilter, setServiceFilter] = useState('all')
  const [severityFilter, setSeverityFilter] = useState(() => readEventSeverityFromUrl())
  const [dateRangeFilter, setDateRangeFilter] = useState('all')
  const [knownActions, setKnownActions] = useState([])
  const [knownServices, setKnownServices] = useState([])
  const [isTailing, setIsTailing] = useState(true)
  const [selectedIds, setSelectedIds] = useState([])
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [selectedLogForPayload, setSelectedLogForPayload] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)
  const [lastSyncedAt, setLastSyncedAt] = useState(() => Date.now())

  const isMountedRef = useRef(true)

  useEffect(() => {
    const handlePopState = () => {
      setSeverityFilter(readEventSeverityFromUrl())
      setCurrentPage(1)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const showToast = useCallback((msg) => {
    setToastMessage(msg)
    setTimeout(() => {
      setToastMessage(null)
    }, 3000)
  }, [])

  const loadEventLogs = useCallback(
    async (mode = 'refresh') => {
      if (mode === 'retry') {
        setIsLoading(true)
        setErrorMessage(null)
      } else if (mode === 'refresh') {
        setIsRefreshing(true)
      }

      try {
        const data = await fetchAdminEventLogs({
          limit: 200,
        })
        if (isMountedRef.current && Array.isArray(data)) {
          setLogs(data)
          setLastSyncedAt(Date.now())
          const acts = Array.from(new Set(data.map((l) => l.action).filter(Boolean)))
          if (acts.length > 0) {
            setKnownActions((prev) => Array.from(new Set([...prev, ...acts])).sort())
          }
          const svcs = Array.from(new Set(data.map((l) => l.service).filter(Boolean)))
          if (svcs.length > 0) {
            setKnownServices((prev) => Array.from(new Set([...prev, ...svcs])).sort())
          }
          if (mode === 'refresh') {
            showToast('Đã đồng bộ luồng sự kiện mới nhất với máy chủ')
          }
        }
      } catch (err) {
        if (isMountedRef.current) {
          const msg =
            err?.message ||
            'Không thể kết nối tới máy chủ nhật ký sự kiện. Vui lòng kiểm tra lại dịch vụ.'
          if (mode === 'retry') {
            setErrorMessage(msg)
          } else if (mode === 'refresh') {
            showToast('Không thể đồng bộ luồng sự kiện')
          }
        }
      } finally {
        if (isMountedRef.current) {
          setIsLoading(false)
          setIsRefreshing(false)
        }
      }
    },
    [showToast]
  )

  useEffect(() => {
    isMountedRef.current = true
    fetchAdminEventLogs({ limit: 200 })
      .then((data) => {
        if (isMountedRef.current && Array.isArray(data)) {
          setLogs(data)
          setLastSyncedAt(Date.now())
          const acts = Array.from(new Set(data.map((l) => l.action).filter(Boolean)))
          if (acts.length > 0) {
            setKnownActions((prev) => Array.from(new Set([...prev, ...acts])).sort())
          }
          const svcs = Array.from(new Set(data.map((l) => l.service).filter(Boolean)))
          if (svcs.length > 0) {
            setKnownServices((prev) => Array.from(new Set([...prev, ...svcs])).sort())
          }
        }
      })
      .catch((err) => {
        if (isMountedRef.current) {
          setErrorMessage(
            err?.message ||
              'Không thể kết nối tới máy chủ nhật ký sự kiện. Vui lòng kiểm tra lại dịch vụ.'
          )
        }
      })
      .finally(() => {
        if (isMountedRef.current) {
          setIsLoading(false)
        }
      })

    return () => {
      isMountedRef.current = false
    }
  }, [])

  // Live tailing periodic polling every 10 seconds
  useEffect(() => {
    if (!isTailing) return

    const intervalId = setInterval(() => {
      loadEventLogs('silent')
    }, 10000)

    return () => clearInterval(intervalId)
  }, [isTailing, loadEventLogs])

  const availableActions = useMemo(() => {
    const current = logs.map((l) => l.action).filter(Boolean)
    return Array.from(new Set([...knownActions, ...current])).sort()
  }, [knownActions, logs])

  const availableServices = useMemo(() => {
    const current = logs.map((l) => l.service).filter(Boolean)
    return Array.from(new Set([...knownServices, ...current])).sort()
  }, [knownServices, logs])

  const metrics = useMemo(() => {
    const count = logs.length
    const criticalFailures = logs.filter(
      (l) => l.severity === 'CRITICAL'
    ).length
    const warnCount = logs.filter((l) => l.severity === 'WARN').length

    // Tính tốc độ ghi thực tế: đếm sự kiện trong 60 phút gần nhất
    const oneHourAgo = lastSyncedAt - 60 * 60 * 1000
    const recentCount = logs.filter((l) => {
      if (!l.timestamp) return false
      const t = new Date(l.timestamp).getTime()
      return !isNaN(t) && t >= oneHourAgo
    }).length
    const ratePerMin = recentCount > 0 ? (recentCount / 60).toFixed(1) : '0'

    return {
      indicators: {
        ingestionRate: `${ratePerMin} sự kiện/phút`,
        retention: 'Lưu nóng 90 ngày',
        streamHealth:
          criticalFailures > 0
            ? `Có ${criticalFailures} lỗi nghiêm trọng`
            : warnCount > 0
              ? `${warnCount} cảnh báo cần xem xét`
              : '100% Ổn định',
      },
      overview: {
        totalEvents: {
          title: dateRangeFilter === 'all' ? 'Tổng Sự Kiện Hệ Thống' : 'Tổng Sự Kiện Đã Đồng Bộ',
          count: count.toLocaleString('vi-VN'),
          badge: 'Trực tuyến',
          note: 'Luồng sự kiện được đồng bộ hóa liên tục',
        },
        securityAuth: {
          count: logs
            .filter(
              (l) =>
                l.service?.includes('user') ||
                l.action?.toLowerCase().includes('user') ||
                l.action?.toLowerCase().includes('password')
            )
            .length.toLocaleString('vi-VN'),
          badge: 'Đã xác minh',
          note: 'Giám sát sự kiện bảo mật & xác thực người dùng',
        },
        commerceBidStream: {
          count: logs
            .filter(
              (l) =>
                l.service?.includes('catalog') ||
                l.service?.includes('commerce') ||
                l.service?.includes('auction') ||
                l.action?.toLowerCase().includes('product') ||
                l.action?.toLowerCase().includes('order') ||
                l.action?.toLowerCase().includes('bid')
            )
            .length.toLocaleString('vi-VN'),
          badge: 'Đồng bộ 100%',
          note: 'Sự kiện danh mục, sản phẩm, đấu giá & đơn hàng',
        },
        deadLetterFailures: {
          hasError: criticalFailures > 0,
          count:
            criticalFailures > 0
              ? `${criticalFailures} sự kiện lỗi`
              : warnCount > 0
                ? `${warnCount} cảnh báo`
                : '0 lỗi',
          badge: criticalFailures > 0 ? 'Cần can thiệp' : warnCount > 0 ? 'Theo dõi' : 'Hàng đợi sạch',
          note:
            criticalFailures > 0
              ? 'Phát hiện sự kiện Outbox/Relay chuyển tiếp thất bại'
              : warnCount > 0
                ? 'Có cảnh báo nghiệp vụ trong luồng sự kiện'
                : 'Không có sự kiện lỗi tồn đọng chưa xử lý',
        },
      },
    }
  }, [logs, dateRangeFilter, lastSyncedAt])

  const filteredLogs = useMemo(() => {
    return logs.filter((item) => {
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const matchAction = (item.action || '').toLowerCase().includes(query)
        const matchMessage = (item.message || '').toLowerCase().includes(query)
        const matchOperator = (item.operator?.name || '').toLowerCase().includes(query)
        const matchOpId = (item.operator?.id || '').toLowerCase().includes(query)
        const matchTraceId = (item.id || '').toLowerCase().includes(query)
        if (!matchAction && !matchMessage && !matchOperator && !matchOpId && !matchTraceId) {
          return false
        }
      }

      if (actionFilter !== 'all' && item.action !== actionFilter) {
        return false
      }

      if (serviceFilter !== 'all' && item.service !== serviceFilter) {
        return false
      }

      if (severityFilter !== 'all' && item.severity !== severityFilter) {
        return false
      }

      if (!isWithinDateRange(item.timestamp, dateRangeFilter)) {
        return false
      }

      return true
    })
  }, [logs, searchQuery, actionFilter, serviceFilter, severityFilter, dateRangeFilter])

  const totalItems = filteredLogs.length
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage))
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages)

  const paginatedLogs = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * rowsPerPage
    return filteredLogs.slice(startIndex, startIndex + rowsPerPage)
  }, [filteredLogs, safeCurrentPage, rowsPerPage])

  const handleToggleSelectAll = () => {
    if (selectedIds.length === paginatedLogs.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(paginatedLogs.map((l) => l.id))
    }
  }

  const handleToggleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleResetFilters = () => {
    setSearchQuery('')
    setActionFilter('all')
    setServiceFilter('all')
    setSeverityFilter('all')
    setDateRangeFilter('all')
    setCurrentPage(1)
    setSelectedIds([])
    showToast('Đã đặt lại tất cả bộ lọc về mặc định')
  }

  const handleToggleTail = () => {
    setIsTailing((prev) => {
      const next = !prev
      showToast(next ? 'Đã tiếp tục theo dõi luồng trực tiếp' : 'Đã tạm dừng theo dõi luồng trực tiếp')
      return next
    })
  }

  const handleRefresh = () => {
    loadEventLogs('refresh')
  }

  const handleExport = () => {
    const exportData = filteredLogs.map((l) => ({
      eventId: l.id,
      timestamp: l.timestamp,
      action: l.action,
      service: l.service,
      severity: l.severity,
      message: l.message,
      operator: l.operator,
      payload: l.payload,
    }))

    const jsonContent =
      'data:application/json;charset=utf-8,' +
      encodeURIComponent(JSON.stringify(exportData, null, 2))

    const link = document.createElement('a')
    link.setAttribute('href', jsonContent)
    link.setAttribute('download', `nexus_events_export_${Date.now()}.json`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast('Đã xuất nhật ký sự kiện ra tệp JSON thành công')
  }

  const handleFilterEntity = (log) => {
    setSearchQuery(log.operator?.id || '')
    setCurrentPage(1)
    showToast(`Đang lọc theo thực thể: ${log.operator?.id || ''}`)
  }

  const startItem = totalItems === 0 ? 0 : (safeCurrentPage - 1) * rowsPerPage + 1
  const endItem = Math.min(safeCurrentPage * rowsPerPage, totalItems)

  return (
    <div
      className="bg-[#FAF9F5] text-[#1b1c1a] min-h-screen flex flex-col font-nimbus admin-system-nimbus antialiased"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 bg-[#1b1c1a] text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-medium border border-gray-700 animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-emerald-400 text-[18px]">
            check_circle
          </span>
          <span>{toastMessage}</span>
        </div>
      )}

      <AdminHeader activeNav="event-logs" />

      <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 flex-1 bg-[#FAF9F5] space-y-4">
        <EventMetricsOverview metrics={metrics} />

        {errorMessage && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between gap-3 shadow-xs"
          >
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className="material-symbols-outlined text-red-600 text-[20px]">
                error
              </span>
              <span>{errorMessage}</span>
            </div>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => loadEventLogs('retry')}
              className="bg-red-600 text-white hover:bg-red-700 border-red-600"
            >
              Thử lại
            </Button>
          </div>
        )}

        <EventToolbar
          searchQuery={searchQuery}
          onSearchChange={(val) => {
            setSearchQuery(val)
            setCurrentPage(1)
          }}
          actionFilter={actionFilter}
          onActionFilterChange={(v) => {
            setActionFilter(v)
            setCurrentPage(1)
          }}
          serviceFilter={serviceFilter}
          onServiceFilterChange={(v) => {
            setServiceFilter(v)
            setCurrentPage(1)
          }}
          severityFilter={severityFilter}
          onSeverityFilterChange={(v) => {
            setSeverityFilter(v)
            setCurrentPage(1)
          }}
          dateRangeFilter={dateRangeFilter}
          onDateRangeFilterChange={(v) => {
            setDateRangeFilter(v)
            setCurrentPage(1)
          }}
          isTailing={isTailing}
          onToggleTail={handleToggleTail}
          onRefresh={handleRefresh}
          onExport={handleExport}
          onResetFilters={handleResetFilters}
          availableActions={availableActions}
          availableServices={availableServices}
          isRefreshing={isRefreshing}
        />

        <EventLogTable
          logs={paginatedLogs}
          selectedIds={selectedIds}
          isLoading={isLoading}
          onToggleSelectAll={handleToggleSelectAll}
          onToggleSelectRow={handleToggleSelectRow}
          onViewPayload={(log) => setSelectedLogForPayload(log)}
          onCopyTraceId={() => showToast('Đã sao chép mã sự kiện vào bộ nhớ tạm')}
          onFilterEntity={handleFilterEntity}
        />

        <nav
          aria-label="Điều hướng phân trang nhật ký sự kiện"
          className="bg-white p-4 rounded-2xl border border-[#E5E5E0] shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4"
        >
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#434343]">
            <span>
              Hiển thị{' '}
              <strong className="text-[#1b1c1a] tabular-nums">
                {startItem} đến {endItem}
              </strong>{' '}
              trong tổng số{' '}
              <strong className="text-[#1b1c1a] tabular-nums">
                {totalItems.toLocaleString('vi-VN')}
              </strong>{' '}
              sự kiện
            </span>
            <span className="text-[#E5E5E0] hidden sm:inline" aria-hidden="true">
              |
            </span>
            <div className="flex items-center gap-2">
              <label htmlFor="event-rows-per-page" className="text-[#434343]">
                Số dòng mỗi trang:
              </label>
              <Select
                id="event-rows-per-page"
                ariaLabel="Số dòng nhật ký sự kiện mỗi trang"
                value={String(rowsPerPage)}
                onValueChange={(val) => {
                  setRowsPerPage(Number(val))
                  setCurrentPage(1)
                }}
                options={ROWS_PER_PAGE_OPTIONS}
                searchable={false}
                size="sm"
                className="w-20"
                triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={safeCurrentPage <= 1 || isLoading}
              aria-label="Trang trước"
              className="h-8 px-3 text-xs"
            >
              Trang trước
            </Button>
            <span className="text-xs text-[#434343] px-2 tabular-nums">
              Trang <strong className="text-[#1b1c1a]">{safeCurrentPage}</strong> / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              disabled={safeCurrentPage >= totalPages || isLoading}
              aria-label="Trang sau"
              className="h-8 px-3 text-xs"
            >
              Trang sau
            </Button>
          </div>
        </nav>
      </main>

      <AdminFooter />

      <Suspense fallback={null}>
        {selectedLogForPayload && (
          <EventPayloadModal
            isOpen={Boolean(selectedLogForPayload)}
            log={selectedLogForPayload}
            onClose={() => setSelectedLogForPayload(null)}
            onCopyPayload={() => showToast('Đã sao chép gói dữ liệu sự kiện')}
          />
        )}
      </Suspense>
    </div>
  )
}
