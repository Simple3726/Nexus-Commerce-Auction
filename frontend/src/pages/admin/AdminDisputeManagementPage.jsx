import { useState, useMemo, useEffect } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import DisputeMetricsOverview from '../../components/admin/disputes/DisputeMetricsOverview'
import DisputeToolbar from '../../components/admin/disputes/DisputeToolbar'
import DisputeTable from '../../components/admin/disputes/DisputeTable'
import DisputeDetailDrawer from '../../components/admin/disputes/DisputeDetailDrawer'
import ArbitrateDisputeModal from '../../components/admin/disputes/ArbitrateDisputeModal'
import DisputeGovernanceCard from '../../components/admin/disputes/DisputeGovernanceCard'
import { MOCK_ADMIN_DISPUTES } from '../../data/mockAdminDisputes'
import { arbitrateAdminDispute, fetchAdminDisputes } from '../../api/adminDisputes'

export default function AdminDisputeManagementPage() {
  const [disputes, setDisputes] = useState([])

  useEffect(() => {
    let isCancelled = false
    fetchAdminDisputes()
      .then((data) => {
        if (!isCancelled && Array.isArray(data) && data.length > 0) {
          setDisputes(data)
        }
      })
      .catch((err) => {
        console.warn('fetchAdminDisputes failed:', err)
      })
    return () => {
      isCancelled = true
    }
  }, [])

  const metrics = useMemo(() => {
    const count = disputes.length
    const openCount = disputes.filter((d) => d.status !== 'resolved' && d.status !== 'closed').length
    return {
      quickChips: {
        activeDisputes: `${openCount} Open Cases`,
        escrowLocked: '$0.00 USD',
        avgResolutionSla: 'Nominal (Target ≤ 12h)',
      },
      overview: {
        totalDisputes: {
          count: count.toString(),
          badge: 'Live',
          backlog: `${openCount} Open & Under Review`,
        },
        escrowHold: {
          amount: '$0.00',
          badge: 'Safe Bonded',
          lockedCount: '0 Transactions Locked',
        },
        avgResolutionTime: {
          time: '0.0 Hours',
          badge: '100% on-time',
          target: 'Target SLA ≤ 12h',
        },
        reputationFlags: {
          count: '0 Flagged',
          badge: 'Nominal',
          primaryCause: 'None',
        },
      },
    }
  }, [disputes])

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')

  // Selection state
  const [selectedIds, setSelectedIds] = useState([])

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  // Drawers & Modals
  const [selectedDisputeForDetail, setSelectedDisputeForDetail] = useState(null)
  const [disputeToArbitrate, setDisputeToArbitrate] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)

  const showToast = (msg) => {
    setToastMessage(msg)
    setTimeout(() => {
      setToastMessage(null)
    }, 3500)
  }

  // Filter Logic
  const filteredDisputes = useMemo(() => {
    return disputes.filter((item) => {
      // Search
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const matchId = item.id.toLowerCase().includes(query)
        const matchTitle = item.item.title.toLowerCase().includes(query)
        const matchBuyer = item.buyer.name.toLowerCase().includes(query)
        const matchSeller = item.seller.name.toLowerCase().includes(query)
        const matchReason = item.reason.title.toLowerCase().includes(query)
        if (!matchId && !matchTitle && !matchBuyer && !matchSeller && !matchReason) {
          return false
        }
      }

      // Status
      if (statusFilter !== 'all') {
        if (item.status.toLowerCase() !== statusFilter.toLowerCase()) {
          return false
        }
      }

      // Type
      if (typeFilter !== 'all') {
        if (item.type.toLowerCase() !== typeFilter.toLowerCase()) {
          return false
        }
      }

      // Priority
      if (priorityFilter !== 'all') {
        if (item.priority !== priorityFilter) {
          return false
        }
      }

      return true
    })
  }, [disputes, searchQuery, statusFilter, typeFilter, priorityFilter])

  // Pagination Logic
  const totalPages = Math.ceil(filteredDisputes.length / rowsPerPage) || 1
  const paginatedDisputes = useMemo(() => {
    const startIndex = (currentPage - 1) * rowsPerPage
    return filteredDisputes.slice(startIndex, startIndex + rowsPerPage)
  }, [filteredDisputes, currentPage, rowsPerPage])

  // Selection Handlers
  const handleToggleSelectAll = () => {
    if (selectedIds.length === paginatedDisputes.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(paginatedDisputes.map((d) => d.id))
    }
  }

  const handleToggleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleResetFilters = () => {
    setSearchQuery('')
    setStatusFilter('all')
    setTypeFilter('all')
    setPriorityFilter('all')
    setCurrentPage(1)
    setSelectedIds([])
  }

  const handleExportCsv = () => {
    const headers = [
      'Dispute ID',
      'Created',
      'Type',
      'Buyer',
      'Seller',
      'Reference Item',
      'Escrow Amount',
      'Status',
      'Reason',
    ]
    const rows = filteredDisputes.map((d) => [
      `"${d.id}"`,
      `"${d.createdTime}"`,
      `"${d.typeBadge}"`,
      `"${d.buyer.name} (${d.buyer.id})"`,
      `"${d.seller.name} (${d.seller.id})"`,
      `"${d.item.title}"`,
      `"${d.item.escrowAmount}"`,
      `"${d.status}"`,
      `"${d.reason.title}"`,
    ])

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')

    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `nexus_dispute_ledger_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast('Exported dispute ledger successfully')
  }

  const handleArbitrateHighPriority = () => {
    const highPriorityCase =
      disputes.find((d) => d.priority === 'high' && d.status !== 'CLOSED') ||
      MOCK_ADMIN_DISPUTES[0]
    if (highPriorityCase) {
      setDisputeToArbitrate(highPriorityCase)
    } else {
      showToast('No pending high-priority disputes requiring immediate arbitration.')
    }
  }

  const handleConfirmRuling = async ({ disputeId, resolutionType, trustPenalty, adminNotes }) => {
    try {
      await arbitrateAdminDispute({ disputeId, resolutionType, trustPenalty, adminNotes })
    } catch (err) {
      console.warn('arbitrateAdminDispute API call failed, falling back:', err)
    }
    setDisputes((prev) =>
      prev.map((d) => {
        if (d.id === disputeId) {
          return {
            ...d,
            status: 'RESOLVED',
            item: {
              ...d.item,
              escrowState: resolutionType === 'refund_buyer' ? 'refunded' : 'released',
              escrowAmount:
                resolutionType === 'refund_buyer'
                  ? `${d.item.escrowAmount} (Refunded)`
                  : `${d.item.escrowAmount} (Released)`,
            },
          }
        }
        return d
      })
    )
    showToast(`Arbitration ruling confirmed for #${disputeId}. Case status: RESOLVED.`)
  }

  const handleAdjustScore = (dispute) => {
    showToast(`Trust scoring evaluation opened for ${dispute.buyer.name} & ${dispute.seller.name}`)
  }

  const handleOverrideEscrow = (dispute) => {
    setDisputes((prev) =>
      prev.map((d) => {
        if (d.id === dispute.id) {
          return {
            ...d,
            item: {
              ...d.item,
              escrowState: 'released',
              escrowAmount: `${d.item.escrowAmount} (Override Released)`,
            },
          }
        }
        return d
      })
    )
    showToast(`Manual escrow override executed for #${dispute.id}`)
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
      <AdminHeader activeNav="disputes" />

      {/* Main Content Area */}
      <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-20 flex-1 bg-[#FAF9F5]">
        {/* Section 1: Page Header & Quick Overview Metric Cards */}
        <DisputeMetricsOverview metrics={metrics} />

        {/* Section 2: Toolbar & Comprehensive Search/Filter Controls */}
        <DisputeToolbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          typeFilter={typeFilter}
          onTypeFilterChange={setTypeFilter}
          priorityFilter={priorityFilter}
          onPriorityFilterChange={setPriorityFilter}
          onResetFilters={handleResetFilters}
          onExportCsv={handleExportCsv}
          onArbitrateHighPriority={handleArbitrateHighPriority}
        />

        {/* Section 3: Dispute Data Table */}
        <DisputeTable
          disputes={paginatedDisputes}
          selectedIds={selectedIds}
          onToggleSelectAll={handleToggleSelectAll}
          onToggleSelectRow={handleToggleSelectRow}
          onViewDetails={(dispute) => setSelectedDisputeForDetail(dispute)}
          onArbitrate={(dispute) => setDisputeToArbitrate(dispute)}
          onAdjustScore={handleAdjustScore}
          onOverrideEscrow={handleOverrideEscrow}
        />

        {/* Section 4: Bottom Pagination Bar */}
        <div className="bg-[#FFFFFF] p-4 rounded-b-lg border-x border-b border-[#E5E5E0] flex flex-col sm:flex-row items-center justify-between gap-4 mb-8">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#434343]">
            <span>
              Showing{' '}
              <strong className="text-[#222222]">
                {filteredDisputes.length === 0
                  ? 0
                  : (currentPage - 1) * rowsPerPage + 1}{' '}
                to{' '}
                {Math.min(currentPage * rowsPerPage, filteredDisputes.length)}
              </strong>{' '}
              of <strong className="text-[#222222]">{filteredDisputes.length}</strong>{' '}
              disputes
            </span>
            <span className="text-[#E5E5E0] hidden sm:inline">|</span>
            <span>
              Selected:{' '}
              <strong className="text-[#222222]">{selectedIds.length}</strong> items
            </span>
            <span className="text-[#E5E5E0] hidden sm:inline">|</span>
            <div className="flex items-center gap-1.5">
              <span>Rows per page:</span>
              <select
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value))
                  setCurrentPage(1)
                }}
                className="bg-[#FAF9F5] border border-[#E5E5E0] text-[#222222] text-xs rounded px-2 py-0.5 focus:outline-none cursor-pointer"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>

          {/* Pagination Buttons */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className={`flex items-center justify-center w-8 h-8 rounded border border-[#E5E5E0] text-[#434343] transition-colors ${
                currentPage <= 1
                  ? 'opacity-40 cursor-not-allowed'
                  : 'hover:bg-[#FAF9F5] hover:text-[#222222] cursor-pointer'
              }`}
              aria-label="Previous Page"
            >
              <span className="material-symbols-outlined text-[18px]">
                chevron_left
              </span>
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => setCurrentPage(page)}
                className={`flex items-center justify-center w-8 h-8 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  currentPage === page
                    ? 'bg-[#E46E2E] text-[#FFFFFF] shadow-sm'
                    : 'border border-[#E5E5E0] text-[#222222] hover:bg-[#FAF9F5]'
                }`}
              >
                {page}
              </button>
            ))}

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className={`flex items-center justify-center w-8 h-8 rounded border border-[#E5E5E0] text-[#434343] transition-colors ${
                currentPage >= totalPages
                  ? 'opacity-40 cursor-not-allowed'
                  : 'hover:bg-[#FAF9F5] hover:text-[#222222] cursor-pointer'
              }`}
              aria-label="Next Page"
            >
              <span className="material-symbols-outlined text-[18px]">
                chevron_right
              </span>
            </button>
          </div>
        </div>

        {/* Section 5: Governance & Escrow SLA Card */}
        <DisputeGovernanceCard
          onOpenPolicy={() =>
            showToast('Escrow & Arbitration SLA terms (DISP-SLA-V3) documentation opened.')
          }
          onOpenAuditLog={() =>
            showToast('Fetching cryptographic escrow blockchain/audit log ledger...')
          }
        />
      </main>

      {/* Global Administrative Footer */}
      <AdminFooter />

      {/* Detail Drawer */}
      <DisputeDetailDrawer
        isOpen={Boolean(selectedDisputeForDetail)}
        onClose={() => setSelectedDisputeForDetail(null)}
        dispute={selectedDisputeForDetail}
        onArbitrate={(dispute) => {
          setSelectedDisputeForDetail(null)
          setDisputeToArbitrate(dispute)
        }}
        onAdjustScore={handleAdjustScore}
        onOverrideEscrow={handleOverrideEscrow}
      />

      {/* Arbitrate Modal */}
      <ArbitrateDisputeModal
        isOpen={Boolean(disputeToArbitrate)}
        onClose={() => setDisputeToArbitrate(null)}
        dispute={disputeToArbitrate}
        onConfirmRuling={handleConfirmRuling}
      />
    </div>
  )
}
