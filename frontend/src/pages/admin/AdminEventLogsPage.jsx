import { useState, useMemo } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import EventMetricsOverview from '../../components/admin/events/EventMetricsOverview'
import EventToolbar from '../../components/admin/events/EventToolbar'
import EventLogTable from '../../components/admin/events/EventLogTable'
import EventPayloadModal from '../../components/admin/events/EventPayloadModal'
import EventGovernanceNote from '../../components/admin/events/EventGovernanceNote'
import { MOCK_ADMIN_EVENT_LOGS } from '../../data/mockAdminEventLogs'

export default function AdminEventLogsPage() {
  const [logs] = useState(() => {
    try {
      const saved = localStorage.getItem('nexus_admin_event_logs')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
    } catch {
      // ignore
    }
    return MOCK_ADMIN_EVENT_LOGS
  })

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
        ingestionRate: `${Math.max(1, Math.round(count / 10))} events/min`,
        retention: '90 Days Hot',
        streamHealth: '100% Operational',
      },
      overview: {
        totalEvents: {
          count: count.toLocaleString(),
          badge: '+18.4%',
          note: 'Event stream synchronized with Supabase',
        },
        securityAuth: {
          count: logs
            .filter((l) => l.service?.includes('user') || l.action?.toLowerCase().includes('user') || l.action?.toLowerCase().includes('password'))
            .length.toLocaleString(),
          badge: 'Verified',
          note: 'Security & user auth events monitored',
        },
        commerceBidStream: {
          count: logs
            .filter((l) => l.service?.includes('catalog') || l.action?.toLowerCase().includes('product') || l.action?.toLowerCase().includes('category'))
            .length.toLocaleString(),
          badge: '100% Sync',
          note: 'Catalog, category & product events',
        },
        deadLetterFailures: {
          count: '0 Failures',
          badge: 'Clean DLQ',
          note: 'Zero unhandled event errors in queue',
        },
      },
    }
  }, [logs])

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('')
  const [actionFilter, setActionFilter] = useState('all')
  const [serviceFilter, setServiceFilter] = useState('all')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [dateRangeFilter, setDateRangeFilter] = useState('24h')

  // Live stream tail state
  const [isTailing, setIsTailing] = useState(true)

  // Selection state
  const [selectedIds, setSelectedIds] = useState([])

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  // Modal & Toast state
  const [selectedLogForPayload, setSelectedLogForPayload] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)

  const showToast = (msg) => {
    setToastMessage(msg)
    setTimeout(() => {
      setToastMessage(null)
    }, 3000)
  }

  // Filter Logic
  const filteredLogs = useMemo(() => {
    return logs.filter((item) => {
      // Search
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const matchAction = item.action.toLowerCase().includes(query)
        const matchMessage = item.message.toLowerCase().includes(query)
        const matchOperator = item.operator.name.toLowerCase().includes(query)
        const matchOpId = item.operator.id.toLowerCase().includes(query)
        const matchTraceId = item.id.toLowerCase().includes(query)
        if (!matchAction && !matchMessage && !matchOperator && !matchOpId && !matchTraceId) {
          return false
        }
      }

      // Action Filter
      if (actionFilter !== 'all') {
        if (item.action !== actionFilter) {
          return false
        }
      }

      // Service Filter
      if (serviceFilter !== 'all') {
        if (item.service !== serviceFilter) {
          return false
        }
      }

      // Severity Filter
      if (severityFilter !== 'all') {
        if (item.severity !== severityFilter) {
          return false
        }
      }

      return true
    })
  }, [logs, searchQuery, actionFilter, serviceFilter, severityFilter])

  // Pagination Logic
  const totalPages = Math.ceil(filteredLogs.length / rowsPerPage) || 1
  const paginatedLogs = useMemo(() => {
    const startIndex = (currentPage - 1) * rowsPerPage
    return filteredLogs.slice(startIndex, startIndex + rowsPerPage)
  }, [filteredLogs, currentPage, rowsPerPage])

  // Selection Handlers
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
    showToast('Filters reset to default')
  }

  const handleToggleTail = () => {
    setIsTailing((prev) => {
      const next = !prev
      showToast(next ? 'Live stream resumed (real-time ingestion active)' : 'Live tail stream paused')
      return next
    })
  }

  const handleRefresh = () => {
    showToast('Event stream synced with cluster')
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
    showToast('Exported event logs to JSON successfully')
  }

  const handleFilterEntity = (log) => {
    setSearchQuery(log.operator.id)
    showToast(`Filtering by entity: ${log.operator.id}`)
  }

  return (
    <div className="bg-[#FAF9F5] text-[#1b1c1a] min-h-screen flex flex-col font-sans antialiased">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#1b1c1a] text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-medium border border-gray-700 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <span className="material-symbols-outlined text-emerald-400 text-[18px]">
            check_circle
          </span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Admin Top Navigation Header */}
      <AdminHeader activeNav="event-logs" />

      {/* Main Content Area */}
      <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-20 flex-1 bg-[#FAF9F5]">
        {/* Section 1: Page Header, Indicators & Metric Cards */}
        <EventMetricsOverview metrics={metrics} />

        {/* Section 2: Toolbar & Comprehensive Search/Filter Controls */}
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

        {/* Section 3: Event Log Data Table */}
        <div className="mb-4">
          <EventLogTable
            logs={paginatedLogs}
            selectedIds={selectedIds}
            onToggleSelectAll={handleToggleSelectAll}
            onToggleSelectRow={handleToggleSelectRow}
            onViewPayload={(log) => setSelectedLogForPayload(log)}
            onCopyTraceId={(traceId) => showToast(`Trace ID ${traceId} copied!`)}
            onFilterEntity={handleFilterEntity}
          />

          {/* Section 4: Table Pagination Toolbar */}
          <div className="p-4 bg-white rounded-b-xl border-x border-b border-[#efeeea] shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#434343]">
              <span>
                Showing{' '}
                <strong className="text-[#222222]">
                  {filteredLogs.length === 0
                    ? 0
                    : (currentPage - 1) * rowsPerPage + 1}
                </strong>{' '}
                to{' '}
                <strong className="text-[#222222]">
                  {Math.min(currentPage * rowsPerPage, filteredLogs.length)}
                </strong>{' '}
                of <strong className="text-[#222222]">2,418,920</strong> events
              </span>
              <span className="inline-block w-1 h-1 rounded-full bg-gray-300"></span>
              <span className="text-gray-500">
                Selected: {selectedIds.length} events
              </span>
            </div>

            <div className="flex items-center gap-4">
              {/* Rows per page selector */}
              <div className="flex items-center gap-2 text-xs text-[#434343]">
                <span>Rows per page:</span>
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

              {/* Pagination Controls */}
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
                  Previous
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
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Section 5: Governance Note */}
        <EventGovernanceNote />
      </main>

      {/* Global Administrative Footer */}
      <AdminFooter />

      {/* JSON Payload Inspector Modal */}
      <EventPayloadModal
        isOpen={Boolean(selectedLogForPayload)}
        onClose={() => setSelectedLogForPayload(null)}
        log={selectedLogForPayload}
        onCopyPayload={() => showToast('Payload JSON copied to clipboard!')}
      />
    </div>
  )
}
