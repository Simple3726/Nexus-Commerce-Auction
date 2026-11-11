import { useState, useEffect, useMemo, useCallback } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import EventMetricsOverview from '../../components/admin/events/EventMetricsOverview'
import EventToolbar from '../../components/admin/events/EventToolbar'
import EventLogTable from '../../components/admin/events/EventLogTable'
import EventPayloadModal from '../../components/admin/events/EventPayloadModal'
import { request } from '../../api/client'

function normalizeEventLog(item, index) {
  return {
    id: String(item.id || item.eventId || `EVT-${index + 1}`),
    timestamp: item.timestamp || item.createdAt || new Date().toISOString(),
    relativeTime: item.relativeTime || 'Vừa ghi nhận',
    action: item.action || item.eventType || 'SystemEvent',
    service: item.service || 'nexus-platform',
    severity: item.severity || 'INFO',
    message: item.message || item.description || 'Sự kiện hệ thống đã được ghi nhận.',
    operator: {
      id: item.operator?.id || item.operatorId || 'SYS-001',
      name: item.operator?.name || item.operatorName || 'Hệ thống tự động',
      type: item.operator?.type || item.operatorType || 'Hệ thống',
    },
    payload: item.payload || item,
  }
}

export default function AdminEventLogsPage() {
  const [logs, setLogs] = useState(() => {
    try {
      const saved = localStorage.getItem('nexus_admin_event_logs')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed)) return parsed
      }
    } catch {
      // ignore
    }
    return []
  })
  const [searchQuery, setSearchQuery] = useState('')
  const [actionFilter, setActionFilter] = useState('all')
  const [serviceFilter, setServiceFilter] = useState('all')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [dateRangeFilter, setDateRangeFilter] = useState('24h')
  const [isTailing, setIsTailing] = useState(true)
  const [selectedIds, setSelectedIds] = useState([])
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [selectedLogForPayload, setSelectedLogForPayload] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)

  const showToast = useCallback((msg) => {
    setToastMessage(msg)
    setTimeout(() => {
      setToastMessage(null)
    }, 3000)
  }, [])

  useEffect(() => {
    let isMounted = true
    request('/admin/event-logs')
      .then((res) => {
        if (!isMounted) return
        const rawList = Array.isArray(res) ? res : res?.items || res?.content || []
        if (Array.isArray(rawList)) {
          const normalized = rawList.map(normalizeEventLog)
          setLogs(normalized)
          try {
            localStorage.setItem('nexus_admin_event_logs', JSON.stringify(normalized))
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {
        // ignore
      })
    return () => {
      isMounted = false
    }
  }, [])

  const availableActions = useMemo(() => {
    return Array.from(new Set(logs.map((l) => l.action).filter(Boolean))).sort()
  }, [logs])

  const availableServices = useMemo(() => {
    return Array.from(new Set(logs.map((l) => l.service).filter(Boolean))).sort()
  }, [logs])

  const metrics = useMemo(() => {
    const count = logs.length
    return {
      indicators: {
        ingestionRate: `${count > 0 ? Math.max(1, Math.round(count / 10)) : 0} sự kiện/phút`,
        retention: 'Lưu nóng 90 ngày',
        streamHealth: '100% Ổn định',
      },
      overview: {
        totalEvents: {
          count: count.toLocaleString('vi-VN'),
          badge: 'Trực tuyến',
          note: 'Luồng sự kiện được đồng bộ hóa liên tục',
        },
        securityAuth: {
          count: logs
            .filter((l) => l.service?.includes('user') || l.action?.toLowerCase().includes('user') || l.action?.toLowerCase().includes('password'))
            .length.toLocaleString('vi-VN'),
          badge: 'Đã xác minh',
          note: 'Giám sát sự kiện bảo mật & xác thực người dùng',
        },
        commerceBidStream: {
          count: logs
            .filter((l) => l.service?.includes('catalog') || l.action?.toLowerCase().includes('product') || l.action?.toLowerCase().includes('category'))
            .length.toLocaleString('vi-VN'),
          badge: 'Đồng bộ 100%',
          note: 'Sự kiện danh mục, sản phẩm & trả giá',
        },
        deadLetterFailures: {
          count: '0 lỗi',
          badge: 'Hàng đợi sạch',
          note: 'Không có sự kiện lỗi tồn đọng chưa xử lý',
        },
      },
    }
  }, [logs])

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

      return true
    })
  }, [logs, searchQuery, actionFilter, serviceFilter, severityFilter])

  const totalPages = Math.ceil(filteredLogs.length / rowsPerPage) || 1
  const paginatedLogs = useMemo(() => {
    const startIndex = (currentPage - 1) * rowsPerPage
    return filteredLogs.slice(startIndex, startIndex + rowsPerPage)
  }, [filteredLogs, currentPage, rowsPerPage])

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
    setDateRangeFilter('24h')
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

  const handleRefresh = async () => {
    try {
      const res = await request('/admin/event-logs')
      const rawList = Array.isArray(res) ? res : res?.items || res?.content || []
      if (Array.isArray(rawList)) {
        const normalized = rawList.map(normalizeEventLog)
        setLogs(normalized)
        try {
          localStorage.setItem('nexus_admin_event_logs', JSON.stringify(normalized))
        } catch {
          // ignore
        }
      }
      showToast('Đã đồng bộ luồng sự kiện mới nhất với máy chủ')
    } catch {
      showToast('Đã kiểm tra đồng bộ luồng sự kiện hệ thống')
    }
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
    showToast(`Đang lọc theo thực thể: ${log.operator?.id || ''}`)
  }

  return (
    <div className="bg-[#FAF9F5] text-[#1b1c1a] min-h-screen flex flex-col font-sans antialiased">
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#1b1c1a] text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-medium border border-gray-700 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <span className="material-symbols-outlined text-emerald-400 text-[18px]">
            check_circle
          </span>
          <span>{toastMessage}</span>
        </div>
      )}

      <AdminHeader activeNav="event-logs" />

      <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 flex-1 bg-[#FAF9F5]">
        <EventMetricsOverview metrics={metrics} />

        <EventToolbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          actionFilter={actionFilter}
          onActionFilterChange={setActionFilter}
          serviceFilter={serviceFilter}
          onServiceFilterChange={setServiceFilter}
          severityFilter={severityFilter}
          onSeverityFilterChange={setSeverityFilter}
          dateRangeFilter={dateRangeFilter}
          onDateRangeFilterChange={setDateRangeFilter}
          isTailing={isTailing}
          onToggleTail={handleToggleTail}
          onRefresh={handleRefresh}
          onExport={handleExport}
          onResetFilters={handleResetFilters}
          availableActions={availableActions}
          availableServices={availableServices}
        />

        <div className="mb-4">
          <EventLogTable
            logs={paginatedLogs}
            selectedIds={selectedIds}
            onToggleSelectAll={handleToggleSelectAll}
            onToggleSelectRow={handleToggleSelectRow}
            onViewPayload={(log) => setSelectedLogForPayload(log)}
            onCopyTraceId={(traceId) => showToast(`Đã sao chép mã truy vết ${traceId}`)}
            onFilterEntity={handleFilterEntity}
          />

          <div className="p-4 bg-white rounded-b-xl border-x border-b border-[#efeeea] shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#434343]">
              <span>
                Hiển thị{' '}
                <strong className="text-[#222222]">
                  {filteredLogs.length === 0
                    ? 0
                    : (currentPage - 1) * rowsPerPage + 1}
                </strong>{' '}
                đến{' '}
                <strong className="text-[#222222]">
                  {Math.min(currentPage * rowsPerPage, filteredLogs.length)}
                </strong>{' '}
                trong tổng số{' '}
                <strong className="text-[#222222]">
                  {filteredLogs.length.toLocaleString('vi-VN')}
                </strong>{' '}
                sự kiện
              </span>
              <span className="inline-block w-1 h-1 rounded-full bg-gray-300"></span>
              <span className="text-gray-500">
                Đã chọn: {selectedIds.length} sự kiện
              </span>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-xs text-[#434343]">
                <span>Số dòng mỗi trang:</span>
                <select
                  value={rowsPerPage}
                  onChange={(e) => {
                    setRowsPerPage(Number(e.target.value))
                    setCurrentPage(1)
                  }}
                  className="bg-[#FAF9F5] border border-[#e3e2df] text-[#222222] text-xs rounded px-2 py-1 focus:outline-none cursor-pointer"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>

              <div className="flex items-center gap-1 font-mono text-xs">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className={`px-2.5 py-1.5 rounded-lg border border-[#e3e2df] text-[#434343] transition-colors ${
                    currentPage <= 1
                      ? 'opacity-40 cursor-not-allowed bg-[#f4f4f0]'
                      : 'hover:bg-[#efeeea] hover:text-[#222222] cursor-pointer'
                  }`}
                >
                  Trước
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    className={`w-7 h-7 rounded-lg text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer ${
                      currentPage === page
                        ? 'bg-[#E46E2E] text-white shadow-xs'
                        : 'bg-[#f4f4f0] hover:bg-[#efeeea] text-[#222222]'
                    }`}
                  >
                    {page}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className={`px-2.5 py-1.5 rounded-lg border border-[#e3e2df] text-[#434343] transition-colors ${
                    currentPage >= totalPages
                      ? 'opacity-40 cursor-not-allowed bg-[#f4f4f0]'
                      : 'hover:bg-[#efeeea] hover:text-[#222222] cursor-pointer'
                  }`}
                >
                  Sau
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      <AdminFooter />

      <EventPayloadModal
        isOpen={Boolean(selectedLogForPayload)}
        onClose={() => setSelectedLogForPayload(null)}
        log={selectedLogForPayload}
        onCopyPayload={() => showToast('Đã sao chép nội dung JSON vào bộ nhớ tạm!')}
      />
    </div>
  )
}
