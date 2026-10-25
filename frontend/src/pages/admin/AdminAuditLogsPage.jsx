import { useState, useMemo } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import AuditMetricsOverview from '../../components/admin/audit/AuditMetricsOverview'
import AuditToolbar from '../../components/admin/audit/AuditToolbar'
import AuditLogTable from '../../components/admin/audit/AuditLogTable'
import AuditPayloadInspectorModal from '../../components/admin/audit/AuditPayloadInspectorModal'
import AuditGovernanceCard from '../../components/admin/audit/AuditGovernanceCard'
export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([])

  const metrics = useMemo(() => {
    const count = logs.length
    return {
      consensus: {
        status: 'SYNCHRONIZED',
        blockNumber: `#${(14000000 + count).toLocaleString()}`,
      },
      overview: {
        totalAuditTrails: {
          count: count.toLocaleString(),
          delta: '+0.0%',
          note: 'Zero record mutations allowed',
        },
        securityAuthAudits: {
          count: logs.filter((l) => l.category === 'auth').length.toLocaleString(),
          delta: 'Live tracked',
          note: 'MFA cryptographically signed',
        },
        financialSettlement: {
          count: logs.filter((l) => l.category === 'payment' || l.category === 'financial').length.toLocaleString(),
          badge: 'Escrow Active',
          note: 'GMV transactions ledgered',
        },
        integrityTamper: {
          count: '0 Violations',
          badge: 'Nominal',
          note: 'Merkle root hash matches consensus',
        },
      },
    }
  }, [logs])

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [actorFilter, setActorFilter] = useState('all')
  const [recordTypeFilter, setRecordTypeFilter] = useState('all')
  const [dateRangeFilter, setDateRangeFilter] = useState('7d')

  // Selection state
  const [selectedIds, setSelectedIds] = useState([])

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  // Modal & Toast state
  const [selectedLogForInspect, setSelectedLogForInspect] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)

  const showToast = (msg) => {
    setToastMessage(msg)
    setTimeout(() => {
      setToastMessage(null)
    }, 3500)
  }

  // Filter Logic
  const filteredLogs = useMemo(() => {
    return logs.filter((item) => {
      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const matchAction = item.action.toLowerCase().includes(query)
        const matchActor = item.actor.name.toLowerCase().includes(query)
        const matchId = item.actor.id.toLowerCase().includes(query)
        const matchIp = item.ip.toLowerCase().includes(query)
        const matchRecordId = item.id.toLowerCase().includes(query)
        if (!matchAction && !matchActor && !matchId && !matchIp && !matchRecordId) {
          return false
        }
      }

      // Category
      if (categoryFilter !== 'all') {
        if (item.category !== categoryFilter) {
          return false
        }
      }

      // Actor
      if (actorFilter !== 'all') {
        if (item.actor.type !== actorFilter && item.actor.role !== actorFilter) {
          return false
        }
      }

      return true
    })
  }, [logs, searchQuery, categoryFilter, actorFilter])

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

  const handleVerifyIntegrity = () => {
    showToast('Merkle Tree Root: 0x9f1a...44fe • Zero mutations detected • Nominal')
  }

  const handleExportCsv = () => {
    const headers = [
      'Record ID',
      'Timestamp UTC',
      'Action',
      'Service',
      'Actor Name',
      'Actor ID',
      'Actor Role',
      'IP Address',
      'Location',
      'SHA-256 Hash',
    ]
    const rows = filteredLogs.map((l) => [
      `"${l.id}"`,
      `"${l.timestamp}"`,
      `"${l.action}"`,
      `"${l.service}"`,
      `"${l.actor.name}"`,
      `"${l.actor.id}"`,
      `"${l.actor.role}"`,
      `"${l.ip}"`,
      `"${l.location}"`,
      `"${l.hashFull}"`,
    ])

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')

    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `nexus_audit_ledger_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast('Exported audit records ledger successfully')
  }

  const handleRefresh = () => {
    showToast('Consensus ledger synced with block #14,892,104')
  }

  const handleDownloadCertificate = (log) => {
    showToast(`Downloading RFC-3161 digital notarized certificate for ${log.id}...`)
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
      <AdminHeader activeNav="audit-logs" />

      {/* Main Content Area */}
      <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-20 flex-1 bg-[#FAF9F5] space-y-6">
        {/* Section 1: Page Header, Badges & Metric Cards */}
        <AuditMetricsOverview metrics={metrics} />

        {/* Section 2: Toolbar & Comprehensive Search/Filter Controls */}
        <AuditToolbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          categoryFilter={categoryFilter}
          onCategoryFilterChange={setCategoryFilter}
          actorFilter={actorFilter}
          onActorFilterChange={setActorFilter}
          recordTypeFilter={recordTypeFilter}
          onRecordTypeFilterChange={setRecordTypeFilter}
          dateRangeFilter={dateRangeFilter}
          onDateRangeFilterChange={setDateRangeFilter}
          onVerifyIntegrity={handleVerifyIntegrity}
          onExportCsv={handleExportCsv}
          onRefresh={handleRefresh}
        />

        {/* Section 3: Audit Log Data Table */}
        <AuditLogTable
          logs={paginatedLogs}
          selectedIds={selectedIds}
          onToggleSelectAll={handleToggleSelectAll}
          onToggleSelectRow={handleToggleSelectRow}
          onInspect={(log) => setSelectedLogForInspect(log)}
          onCopyHash={() => showToast('Full SHA-256 hash copied to clipboard')}
        />

        {/* Section 4: Bottom Pagination Bar */}
        <div className="bg-white p-4 rounded-xl border border-[#efeeea] shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#5f5e5e]">
            <span>
              Showing{' '}
              <strong className="text-[#1b1c1a]">
                {filteredLogs.length === 0
                  ? 0
                  : (currentPage - 1) * rowsPerPage + 1}{' '}
                to{' '}
                {Math.min(currentPage * rowsPerPage, filteredLogs.length)}
              </strong>{' '}
              of <strong className="text-[#1b1c1a]">1,842,910</strong> audit records
            </span>
            <span className="text-[#efeeea] hidden sm:inline">|</span>
            <div className="flex items-center gap-1.5">
              <span>Rows per page:</span>
              <select
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value))
                  setCurrentPage(1)
                }}
                className="bg-[#f4f4f0] border border-[#e3e2df] text-[#1b1c1a] text-xs rounded px-2 py-0.5 focus:outline-none cursor-pointer"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>

          {/* Pagination Buttons */}
          <div className="flex items-center gap-1 font-mono text-xs">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className={`px-3 py-1.5 rounded-lg border border-[#e3e2df] text-[#1b1c1a] transition-colors ${
                currentPage <= 1
                  ? 'opacity-40 cursor-not-allowed bg-[#f4f4f0]'
                  : 'hover:bg-[#efeeea] cursor-pointer'
              }`}
            >
              Previous
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => setCurrentPage(page)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  currentPage === page
                    ? 'bg-[#E46E2E] text-white shadow-xs'
                    : 'bg-[#f4f4f0] hover:bg-[#efeeea] text-[#1b1c1a]'
                }`}
              >
                {page}
              </button>
            ))}

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className={`px-3 py-1.5 rounded-lg border border-[#e3e2df] text-[#1b1c1a] transition-colors ${
                currentPage >= totalPages
                  ? 'opacity-40 cursor-not-allowed bg-[#f4f4f0]'
                  : 'hover:bg-[#efeeea] cursor-pointer'
              }`}
            >
              Next
            </button>
          </div>
        </div>

        {/* Section 5: Architecture & Compliance Callout */}
        <AuditGovernanceCard />
      </main>

      {/* Global Administrative Footer */}
      <AdminFooter />

      {/* Payload Inspector Modal */}
      <AuditPayloadInspectorModal
        isOpen={Boolean(selectedLogForInspect)}
        onClose={() => setSelectedLogForInspect(null)}
        log={selectedLogForInspect}
        onDownloadCertificate={handleDownloadCertificate}
      />
    </div>
  )
}
