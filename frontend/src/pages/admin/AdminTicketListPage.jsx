import { useState, useMemo, useEffect } from 'react'
import {
  fetchAdminTickets,
  assignAdminTicket,
  normalizeAdminTicket,
} from '../../api/adminTickets'
import { getAuthUser } from '../../utils/auth'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import TicketListMetrics from '../../components/admin/tickets/TicketListMetrics'
import TicketListToolbar from '../../components/admin/tickets/TicketListToolbar'
import TicketListTable from '../../components/admin/tickets/TicketListTable'
import TicketListPagination from '../../components/admin/tickets/TicketListPagination'
import TicketDetailModal from '../../components/admin/tickets/TicketDetailModal'

export default function AdminTicketListPage({ initialTickets = [] }) {
  const [tickets, setTickets] = useState(() => {
    if (Array.isArray(initialTickets) && initialTickets.length > 0) {
      return initialTickets.map(normalizeAdminTicket)
    }
    return []
  })
  const [isLoading, setIsLoading] = useState(
    !(Array.isArray(initialTickets) && initialTickets.length > 0)
  )

  useEffect(() => {
    if (Array.isArray(initialTickets) && initialTickets.length > 0) return
    let isCancelled = false
    fetchAdminTickets()
      .then((data) => {
        if (!isCancelled && Array.isArray(data)) {
          setTickets(data)
        }
      })
      .catch((err) => {
        console.warn('Không thể tải danh sách phiếu hỗ trợ:', err)
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false)
      })
    return () => {
      isCancelled = true
    }
  }, [initialTickets])

  const queueSummary = useMemo(() => {
    const unassignedCount = tickets.filter(
      (t) =>
        !t.assignedAgent ||
        t.assignedAgent.isUnassigned ||
        t.assignedAgent.name === 'Unassigned' ||
        t.assignedAgent.name === 'Chưa phân công' ||
        !t.assignedTo ||
        t.assignedTo === 'Unassigned'
    ).length
    return {
      activeQueue: `${tickets.length} phiếu`,
      slaResponse: '100% đúng hạn',
      unassigned: `${unassignedCount} chưa gán`,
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
        title: 'Tổng số phiếu',
        value: String(tickets.length),
        badge: 'Trực tiếp',
        badgeType: 'positive',
        icon: 'inbox',
        subtext: 'Lưu lượng hệ thống',
        subvalue: 'Đạt mục tiêu',
        isUrgent: false,
      },
      {
        id: 'open',
        title: 'Đang mở & Đang xử lý',
        value: String(openCount),
        badge: openCount > 0 ? 'Cần xử lý' : 'Hoàn tất',
        badgeType: openCount > 0 ? 'negative' : 'positive',
        icon: 'pending_actions',
        subtext: 'Phiếu cần phản hồi',
        subvalue: `${openCount} đang mở`,
        isUrgent: openCount > 0,
      },
      {
        id: 'avg_response',
        title: 'Phản hồi đầu tiên TB',
        value: '0 phút',
        badge: 'Ổn định',
        badgeType: 'positive',
        icon: 'timer',
        subtext: 'Cam kết SLA',
        subvalue: 'Cam kết ≤ 15 phút',
        isUrgent: false,
      },
      {
        id: 'resolved',
        title: 'Đã giải quyết',
        value: String(resolvedCount),
        badge: '100% hoàn tất',
        badgeType: 'positive',
        icon: 'task_alt',
        subtext: 'Điểm hài lòng',
        subvalue: '5.0 / 5.0',
        isUrgent: false,
      },
    ]
  }, [tickets])

  // Filters & Search state
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('Tất cả trạng thái')
  const [priorityFilter, setPriorityFilter] = useState('Tất cả mức ưu tiên')
  const [categoryFilter, setCategoryFilter] = useState('Tất cả danh mục')
  const [agentFilter, setAgentFilter] = useState('Tất cả chuyên viên')
  const [timeframeFilter, setTimeframeFilter] = useState('30 ngày qua')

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

  // Filter Logic
  const filteredTickets = useMemo(() => {
    return tickets.filter((ticket) => {
      // Search
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const matchId =
          String(ticket.id || '').toLowerCase().includes(query) ||
          String(ticket.ticketNumber || '').toLowerCase().includes(query)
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
      if (statusFilter !== 'All Statuses' && statusFilter !== 'Tất cả trạng thái') {
        const ticketStatus = String(ticket.status || '').toUpperCase().replace(/\s+/g, '_')
        const statusMap = {
          'MỞ': 'OPEN',
          'ĐANG MỞ': 'OPEN',
          'ĐANG XỬ LÝ': 'IN_PROGRESS',
          'CHỜ KHÁCH HÀNG': 'PENDING_CUSTOMER',
          'ĐÃ GIẢI QUYẾT': 'RESOLVED',
          'ĐÃ ĐÓNG': 'CLOSED',
        }
        const targetStatus = statusMap[statusFilter.toUpperCase()] || statusFilter.toUpperCase().replace(/\s+/g, '_')
        if (ticketStatus !== targetStatus) {
          return false
        }
      }

      // Priority
      if (priorityFilter !== 'All Priorities' && priorityFilter !== 'Tất cả mức ưu tiên') {
        const priorityMap = {
          'KHẨN CẤP': 'URGENT',
          'ƯU TIÊN CAO': 'HIGH',
          'TRUNG BÌNH': 'MEDIUM',
          'ƯU TIÊN TRUNG BÌNH': 'MEDIUM',
          'THẤP': 'LOW',
          'ƯU TIÊN THẤP': 'LOW',
        }
        const targetPriority = priorityMap[priorityFilter.toUpperCase()] || priorityFilter.replace(' Priority', '').toUpperCase()
        const ticketPriority = String(ticket.priority || '').toUpperCase()
        if (ticketPriority !== targetPriority) {
          return false
        }
      }

      // Category
      if (categoryFilter !== 'All Categories' && categoryFilter !== 'Tất cả danh mục') {
        const ticketCategory = String(ticket.category || '').toLowerCase()
        const ticketCategoryLabel = String(ticket.categoryLabel || '').toLowerCase()
        const filterLow = categoryFilter.toLowerCase()
        if (!ticketCategory.includes(filterLow) && !ticketCategoryLabel.includes(filterLow)) {
          return false
        }
      }

      // Agent
      if (agentFilter !== 'All Agents' && agentFilter !== 'Tất cả chuyên viên') {
        const isUnassigned =
          !ticket.assignedAgent ||
          ticket.assignedAgent.isUnassigned ||
          ticket.assignedAgent.name === 'Unassigned'
        const agentName = ticket.assignedAgent?.name || ticket.assignedTo || 'Unassigned'

        if (agentFilter === 'Unassigned' || agentFilter === 'Chưa phân công') {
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
    showToast('Đã xuất danh sách phiếu hỗ trợ ra tệp CSV.', 'success')
  }

  const handleCreateTicketClick = () => {
    if (window.nexusNavigate) {
      window.nexusNavigate('/admin/tickets/create')
    }
  }

  const handleQuickReply = (ticket) => {
    setInspectTicket(null)
    const cleanCode = String(ticket?.ticketNumber || ticket?.id || '').replace(/^#/, '')
    if (cleanCode && window.nexusNavigate) {
      window.nexusNavigate(`/admin/tickets/${cleanCode}`)
    } else {
      showToast(`Đang mở phiếu ${ticket?.id || ''} để phản hồi.`, 'info')
    }
  }

  const handleReassign = async (ticket) => {
    const authUser = getAuthUser()
    const targetAdmin = authUser?.name || 'System Admin'
    const cleanCode = String(ticket?.ticketNumber || ticket?.id || '').replace(/^#/, '')
    try {
      const updated = await assignAdminTicket(cleanCode, {
        assigneeId: authUser?.id,
        assignedTo: targetAdmin,
      })
      const normalized = normalizeAdminTicket(updated)
      setTickets((prev) =>
        prev.map((item) =>
          String(item.id).replace(/^#/, '') === cleanCode ||
          String(item.ticketNumber).replace(/^#/, '') === cleanCode
            ? { ...item, ...normalized, assignedTo: normalized.assignedTo, assignedAgent: normalized.assignedAgent, status: normalized.status, statusClass: normalized.statusClass }
            : item
        )
      )
      showToast(
        `Đã phân công phiếu ${ticket.ticketNumber || ticket.id} cho ${targetAdmin}.`,
        'success'
      )
    } catch (err) {
      showToast(err?.message || 'Không thể phân công phiếu hỗ trợ.', 'error')
    } finally {
      setInspectTicket(null)
    }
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
      <main className="w-full pt-6 pb-12 bg-[#FAF9F5] flex-1">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-6">
          {/* Section 1: Header Section */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex flex-col gap-1.5">
              <h1 className="text-[26px] leading-[32px] font-semibold text-[#222222] tracking-tight">
                Quản lý phiếu hỗ trợ
              </h1>
              <p className="text-xs text-[#434343]">
                Danh sách tập trung toàn bộ yêu cầu hỗ trợ khách hàng, khiếu nại giao dịch mua bán và các sự cố đang xử lý
              </p>
            </div>

            {/* Quick Header Stats */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white shadow-2xs border border-[#E5E5E0]">
                <span className="w-2 h-2 rounded-full bg-[#E46E2E]"></span>
                <span className="text-xs font-semibold text-[#222222]">
                  Hàng đợi hoạt động:{' '}
                  <span className="font-normal text-[#434343]">
                    {queueSummary.activeQueue}
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white shadow-2xs border border-[#E5E5E0]">
                <span className="w-2 h-2 rounded-full bg-[#16A34A]"></span>
                <span className="text-xs font-semibold text-[#222222]">
                  Phản hồi SLA:{' '}
                  <span className="font-normal text-[#434343]">
                    {queueSummary.slaResponse}
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white shadow-2xs border border-[#E5E5E0]">
                <span className="w-2 h-2 rounded-full bg-[#DC2626]"></span>
                <span className="text-xs font-semibold text-[#222222]">
                  Chưa phân công:{' '}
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
            isLoading={isLoading}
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
