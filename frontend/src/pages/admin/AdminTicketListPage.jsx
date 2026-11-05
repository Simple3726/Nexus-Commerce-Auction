import { useState, useMemo, useEffect } from 'react'
import { fetchAdminTickets, normalizeAdminTicket } from '../../api/adminTickets'
import { MOCK_SUPPORT_TICKETS } from '../../data/mockSupportTicketList'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import TicketListMetrics from '../../components/admin/tickets/TicketListMetrics'
import TicketListToolbar from '../../components/admin/tickets/TicketListToolbar'
import TicketListTable from '../../components/admin/tickets/TicketListTable'
import TicketListPagination from '../../components/admin/tickets/TicketListPagination'
import TicketSlaComplianceBanner from '../../components/admin/tickets/TicketSlaComplianceBanner'
import TicketDetailModal from '../../components/admin/tickets/TicketDetailModal'

export default function AdminTicketListPage({ initialTickets = [] }) {
  const [tickets, setTickets] = useState(() => {
    if (Array.isArray(initialTickets) && initialTickets.length > 0) {
      return initialTickets.map(normalizeAdminTicket)
    }
    return MOCK_SUPPORT_TICKETS
  })

  useEffect(() => {
    let isCancelled = false
    fetchAdminTickets()
      .then((data) => {
        if (!isCancelled && Array.isArray(data) && data.length > 0) {
          setTickets(data)
        }
      })
      .catch((err) => {
        console.warn('fetchAdminTickets failed, keeping default list:', err)
      })
    return () => {
      isCancelled = true
    }
  }, [])

  const queueSummary = useMemo(() => {
    const unassignedCount = tickets.filter(
      (t) =>
        !t.assignedAgent ||
        t.assignedAgent.isUnassigned ||
        t.assignedAgent.name === 'Unassigned' ||
        !t.assignedTo ||
        t.assignedTo === 'Unassigned'
    ).length
    return {
      activeQueue: `${tickets.length} Tickets`,
      slaResponse: '100% On-Time',
      unassigned: `${unassignedCount} Cases`,
    }
  }, [tickets])

  const metrics = useMemo(() => {
    const openCount = tickets.filter((t) => {
      const s = String(t.status || '').toLowerCase()
      return s === 'open' || s === 'in progress' || s === 'in_progress'
    }).length
    const resolvedCount = tickets.filter((t) => {
      const s = String(t.status || '').toLowerCase()
      return s === 'resolved' || s === 'closed'
    }).length
    return [
      {
        id: 'all',
        title: 'All Tickets',
        value: String(tickets.length),
        badge: 'Live',
        badgeType: 'positive',
        icon: 'inbox',
        subtext: 'Daily volume baseline',
        subvalue: 'Target Met',
        isUrgent: false,
      },
      {
        id: 'open',
        title: 'Open & In Progress',
        value: String(openCount),
        badge: openCount > 0 ? 'Action Req' : 'Clear',
        badgeType: openCount > 0 ? 'negative' : 'positive',
        icon: 'pending_actions',
        subtext: 'Priority critical cases',
        subvalue: `${openCount} Active`,
        isUrgent: openCount > 0,
      },
      {
        id: 'avg_response',
        title: 'Avg First Response',
        value: '0m',
        badge: 'Nominal',
        badgeType: 'positive',
        icon: 'timer',
        subtext: 'Target compliance',
        subvalue: '≤ 15m Guaranteed',
        isUrgent: false,
      },
      {
        id: 'resolved',
        title: 'Resolved Today',
        value: String(resolvedCount),
        badge: '100% FCR',
        badgeType: 'positive',
        icon: 'task_alt',
        subtext: 'Satisfaction score',
        subvalue: '5.0 / 5.0',
        isUrgent: false,
      },
    ]
  }, [tickets])

  // Filters & Search state
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All Statuses')
  const [priorityFilter, setPriorityFilter] = useState('All Priorities')
  const [categoryFilter, setCategoryFilter] = useState('All Categories')
  const [agentFilter, setAgentFilter] = useState('All Agents')
  const [timeframeFilter, setTimeframeFilter] = useState('Last 30 Days')

  // Selection & Pagination state
  const [selectedIds, setSelectedIds] = useState([])
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  // Modal & Toast state
  const [inspectTicket, setInspectTicket] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)

  const showToast = (message, type = 'info') => {
    setToastMessage({ message, type })
    setTimeout(() => {
      setToastMessage(null)
    }, 4000)
  }

  const handleNavClick = (e, path) => {
    if (window.nexusNavigate) {
      e.preventDefault()
      window.nexusNavigate(path)
    }
  }

  // Filter Logic
  const filteredTickets = useMemo(() => {
    return tickets.filter((ticket) => {
      // Search
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const matchId = String(ticket.id || '').toLowerCase().includes(query)
        const matchSubject = String(ticket.subject || '').toLowerCase().includes(query)
        const customerName = ticket.customer?.name || ticket.user?.name || ''
        const customerEmail = ticket.customer?.email || ticket.user?.email || ''
        const matchCustomer = customerName.toLowerCase().includes(query)
        const matchEmail = customerEmail.toLowerCase().includes(query)
        if (!matchId && !matchSubject && !matchCustomer && !matchEmail) {
          return false
        }
      }

      // Status
      if (statusFilter !== 'All Statuses') {
        const ticketStatus = String(ticket.status || '').toLowerCase()
        if (ticketStatus !== statusFilter.toLowerCase()) {
          return false
        }
      }

      // Priority
      if (priorityFilter !== 'All Priorities') {
        const cleanPriority = priorityFilter.replace(' Priority', '').toLowerCase()
        const ticketPriority = String(ticket.priority || '').toLowerCase()
        if (ticketPriority !== cleanPriority) {
          return false
        }
      }

      // Category
      if (categoryFilter !== 'All Categories') {
        const ticketCategory = String(ticket.category || '').toLowerCase()
        if (!ticketCategory.includes(categoryFilter.toLowerCase())) {
          return false
        }
      }

      // Agent
      if (agentFilter !== 'All Agents') {
        const isUnassigned =
          !ticket.assignedAgent ||
          ticket.assignedAgent.isUnassigned ||
          ticket.assignedAgent.name === 'Unassigned'
        const agentName = ticket.assignedAgent?.name || ticket.assignedTo || 'Unassigned'

        if (agentFilter === 'Unassigned') {
          if (!isUnassigned) return false
        } else {
          if (agentName !== agentFilter) return false
        }
      }

      return true
    })
  }, [tickets, searchQuery, statusFilter, priorityFilter, categoryFilter, agentFilter])

  // Dynamic Pagination
  const totalItems = filteredTickets.length
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage))
  const paginatedTickets = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage
    return filteredTickets.slice(start, start + rowsPerPage)
  }, [filteredTickets, currentPage, rowsPerPage])

  // Select all / Toggle selection
  const handleToggleSelectAll = () => {
    if (selectedIds.length === filteredTickets.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(filteredTickets.map((t) => t.id))
    }
  }

  const handleToggleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  // Export CSV
  const handleExportCsv = () => {
    const headers = [
      'Ticket ID',
      'Date',
      'Category',
      'Subject',
      'Customer Name',
      'Customer Email',
      'Priority',
      'Status',
      'Assigned Agent',
    ]
    const rows = filteredTickets.map((t) => [
      `"${t.id || ''}"`,
      `"${t.date || ''}"`,
      `"${t.category || ''}"`,
      `"${String(t.subject || '').replace(/"/g, '""')}"`,
      `"${t.customer?.name || t.user?.name || 'Customer'}"`,
      `"${t.customer?.email || t.user?.email || ''}"`,
      `"${t.priority || ''}"`,
      `"${t.status || ''}"`,
      `"${t.assignedAgent?.name || t.assignedTo || 'Unassigned'}"`,
    ])

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `nexus_support_tickets_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast('Exported support tickets ledger to CSV.', 'success')
  }

  const handleCreateTicketClick = () => {
    if (window.nexusNavigate) {
      window.nexusNavigate('/admin/tickets/create')
    }
  }

  const handleQuickReply = (ticket) => {
    showToast(`Quick reply drawer opened for ticket ${ticket.id}.`, 'info')
    setInspectTicket(null)
  }

  const handleReassign = (ticket) => {
    showToast(
      `Ticket ${ticket.id} dispatched to duty operations manager queue.`,
      'success'
    )
    setInspectTicket(null)
  }

  return (
    <div className="bg-[#FAF9F5] text-[#1b1c1a] min-h-screen flex flex-col font-sans antialiased">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#1b1c1a] text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-3 text-xs font-medium border border-gray-700 animate-in fade-in slide-in-from-bottom-2 duration-150 max-w-md">
          <span
            className={`material-symbols-outlined text-[20px] shrink-0 ${
              toastMessage.type === 'error'
                ? 'text-rose-400'
                : toastMessage.type === 'success'
                ? 'text-emerald-400'
                : 'text-[#E46E2E]'
            }`}
          >
            {toastMessage.type === 'error'
              ? 'error'
              : toastMessage.type === 'success'
              ? 'check_circle'
              : 'info'}
          </span>
          <span className="leading-snug">{toastMessage.message}</span>
        </div>
      )}

      {/* Admin Top Header */}
      <AdminHeader activeNav="tickets" />

      {/* Main Support Workspace */}
      <main className="w-full pt-20 pb-12 bg-[#FAF9F5] flex-1">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-6">
          {/* Section 1: Breadcrumb & Header Section */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex flex-col gap-1.5">
              <nav
                aria-label="Breadcrumb"
                className="flex items-center gap-1.5 text-xs text-[#434343] font-medium flex-wrap"
              >
                <a
                  href="/admin"
                  onClick={(e) => handleNavClick(e, '/admin')}
                  className="hover:text-[#222222] transition-colors"
                >
                  Support Portal
                </a>
                <span className="material-symbols-outlined text-[14px]">
                  chevron_right
                </span>
                <span className="hover:text-[#222222] transition-colors cursor-pointer">
                  Operations &amp; Queues
                </span>
                <span className="material-symbols-outlined text-[14px]">
                  chevron_right
                </span>
                <span className="font-semibold text-[#222222]">
                  Support Tickets
                </span>
              </nav>

              <h1 className="text-[26px] leading-[32px] font-semibold text-[#222222] tracking-tight">
                Support Tickets
              </h1>
              <p className="text-xs text-[#434343]">
                Comprehensive queue of all customer inquiries, buyer-seller complaints,
                and active support issues
              </p>
            </div>

            {/* Quick Header Stats */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white shadow-2xs border border-[#E5E5E0]">
                <span className="w-2 h-2 rounded-full bg-[#E46E2E]"></span>
                <span className="text-xs font-semibold text-[#222222]">
                  Active Queue:{' '}
                  <span className="font-normal text-[#434343]">
                    {queueSummary.activeQueue}
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white shadow-2xs border border-[#E5E5E0]">
                <span className="w-2 h-2 rounded-full bg-[#16A34A]"></span>
                <span className="text-xs font-semibold text-[#222222]">
                  SLA Response:{' '}
                  <span className="font-normal text-[#434343]">
                    {queueSummary.slaResponse}
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white shadow-2xs border border-[#E5E5E0]">
                <span className="w-2 h-2 rounded-full bg-[#DC2626]"></span>
                <span className="text-xs font-semibold text-[#222222]">
                  Unassigned:{' '}
                  <span className="font-normal text-[#434343]">
                    {queueSummary.unassigned}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Section 2: Quick Metrics Row */}
          <TicketListMetrics metrics={metrics} />

          {/* Section 3: Main Toolbar */}
          <TicketListToolbar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            priorityFilter={priorityFilter}
            onPriorityFilterChange={setPriorityFilter}
            categoryFilter={categoryFilter}
            onCategoryFilterChange={setCategoryFilter}
            agentFilter={agentFilter}
            onAgentFilterChange={setAgentFilter}
            timeframeFilter={timeframeFilter}
            onTimeframeFilterChange={setTimeframeFilter}
            onExportCsv={handleExportCsv}
            onCreateTicket={handleCreateTicketClick}
          />

          {/* Section 4: Support Tickets Data Table */}
          <TicketListTable
            tickets={paginatedTickets}
            selectedIds={selectedIds}
            onToggleSelectAll={handleToggleSelectAll}
            onToggleSelectRow={handleToggleSelectRow}
            onViewTicket={(ticket) => setInspectTicket(ticket)}
            onQuickReply={(ticket) => handleQuickReply(ticket)}
            onReassign={(ticket) => handleReassign(ticket)}
          />

          {/* Section 5: Pagination & Footer Summary */}
          <TicketListPagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={totalItems}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={setRowsPerPage}
            onPageChange={setCurrentPage}
            selectedCount={selectedIds.length}
            currentCount={paginatedTickets.length}
          />

          {/* Section 6: Support SLA Compliance Box */}
          <TicketSlaComplianceBanner
            onProtocolSpecsClick={() =>
              showToast(
                'RFC-SLA-892 High Priority VIP Arbitration Protocol: Active',
                'info'
              )
            }
          />
        </div>
      </main>

      {/* Ticket Quick View Modal */}
      {inspectTicket && (
        <TicketDetailModal
          ticket={inspectTicket}
          onClose={() => setInspectTicket(null)}
          onQuickReply={handleQuickReply}
          onReassign={handleReassign}
        />
      )}

      {/* Global Admin Footer */}
      <AdminFooter />
    </div>
  )
}
