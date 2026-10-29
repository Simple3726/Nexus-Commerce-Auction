import { useState } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import TicketDetailHeader from '../../components/admin/tickets/detail/TicketDetailHeader'
import TicketConversationTimeline from '../../components/admin/tickets/detail/TicketConversationTimeline'
import TicketReplyComposer from '../../components/admin/tickets/detail/TicketReplyComposer'
import TicketPropertiesSidebar from '../../components/admin/tickets/detail/TicketPropertiesSidebar'
export default function AdminTicketDetailPage({ ticketId = '', initialTicket = null }) {
  const [ticket, setTicket] = useState(() => initialTicket || ({
    id: ticketId ? (ticketId.startsWith('#') ? ticketId : `#${ticketId}`) : 'N/A',
    rawId: ticketId || '',
    title: ticketId ? `Support Ticket ${ticketId}` : 'Support Ticket',
    status: 'OPEN',
    priority: 'Normal',
    category: 'General Support',
    breachCountdown: 'Compliant SLA',
    slaPercentage: 100,
    slaEscalationTier: 'Standard Tier SLA',
    slaWindowText: 'Normal Queue',
    submittedVia: 'Web Portal',
    submittedAt: new Date().toLocaleDateString('vi-VN'),
    refCode: 'N/A',
    engineStatus: 'Operational',
    assignedSpecialist: {
      name: 'Unassigned',
      role: 'Support Specialist',
      initials: 'UN',
    },
    queueRouting: 'General Support Queue',
    tags: [],
    timelineMessages: [],
  }))
  const [toastMessage, setToastMessage] = useState(null)

  const showToast = (message, type = 'info') => {
    setToastMessage({ message, type })
    setTimeout(() => {
      setToastMessage(null)
    }, 4000)
  }

  const handleBack = () => {
    if (window.nexusNavigate) {
      window.nexusNavigate('/admin/tickets')
    } else {
      window.history.back()
    }
  }

  const handleAssignToMe = () => {
    setTicket((prev) => ({
      ...prev,
      assignedSpecialist: {
        name: 'System Admin',
        role: 'Superuser Triage',
        initials: 'SA',
      },
    }))
    showToast(`Ticket ${ticket.id} assigned to your active queue.`, 'success')
  }

  const handleEscalate = () => {
    setTicket((prev) => ({
      ...prev,
      status: 'ESCALATED TIER 2',
      priority: 'Urgent',
    }))
    showToast(
      `Escalated ${ticket.id} to Tier-2 Escrow Arbitration Officer Marcus Kane.`,
      'warning'
    )
  }

  const handleResolve = () => {
    setTicket((prev) => ({
      ...prev,
      status: 'RESOLVED',
    }))
    showToast(
      `Ticket ${ticket.id} marked as Resolved. Escrow audit closure stamp emitted.`,
      'success'
    )
  }

  const handleActionSelect = (action) => {
    if (action === 'merge') {
      showToast('Select destination ticket to merge conversation history.', 'info')
    } else if (action === 'export') {
      showToast('Exported full cryptographically signed conversation transcript.', 'success')
    } else if (action === 'spam') {
      showToast(`Flagged ${ticket.id} as abusive/spam and silenced notification dispatch.`, 'error')
    }
  }

  const handleSendReply = ({ mode, text, attachments = [] }) => {
    const newMsg = {
      id: `msg-${Date.now()}`,
      type: mode === 'internal' ? 'internal_note' : 'agent',
      author: {
        name: 'System Admin',
        role: mode === 'internal' ? 'Admin Internal Staff' : 'Senior Support Officer',
        initials: 'SA',
        desk: 'NEXUS Central Operations',
      },
      badge: mode === 'internal' ? 'Staff Only Note' : null,
      statusText: mode === 'internal' ? null : 'Delivered',
      timeAgo: 'Just now',
      text: mode === 'internal' ? text : null,
      content: mode === 'internal' ? null : [text],
      attachments,
    }

    setTicket((prev) => ({
      ...prev,
      status: mode === 'internal' ? prev.status : 'IN PROGRESS',
      timelineMessages: [...prev.timelineMessages, newMsg],
    }))

    showToast(
      mode === 'internal'
        ? 'Internal staff note registered.'
        : 'Reply dispatched to Jonathan Vance and ticket status set to IN PROGRESS.',
      'success'
    )
  }

  const handleSaveDraft = () => {
    showToast('Reply draft saved locally.', 'info')
  }

  const handleDownloadAttachment = (att) => {
    showToast(`Downloading attachment ${att.name}...`, 'info')
  }

  const handleStatusChange = (newStatus) => {
    setTicket((prev) => ({ ...prev, status: newStatus }))
    showToast(`Status updated to ${newStatus}.`, 'info')
  }

  const handlePriorityChange = (newPriority) => {
    setTicket((prev) => ({ ...prev, priority: newPriority }))
    showToast(`Priority updated to ${newPriority}.`, 'info')
  }

  const handleInspectEscrow = () => {
    showToast('Loading Escrow Depository NYC vault ledger for Lot #409...', 'info')
  }

  const handleViewLot = () => {
    if (window.nexusNavigate) {
      window.nexusNavigate('/auctions')
    } else {
      showToast('Opening Live Auction Room for Lot #409...', 'info')
    }
  }

  const handleViewUserProfile = () => {
    if (window.nexusNavigate) {
      window.nexusNavigate('/admin/user-detail')
    } else {
      showToast('Opening customer #USR-84920 profile...', 'info')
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
                : toastMessage.type === 'warning'
                ? 'text-amber-400'
                : 'text-[#E46E2E]'
            }`}
          >
            {toastMessage.type === 'error'
              ? 'error'
              : toastMessage.type === 'success'
              ? 'check_circle'
              : toastMessage.type === 'warning'
              ? 'warning'
              : 'info'}
          </span>
          <span className="leading-snug">{toastMessage.message}</span>
        </div>
      )}

      {/* Admin Top Header */}
      <AdminHeader activeNav="tickets" />

      {/* Main Workspace Canvas */}
      <main className="w-full pt-20 pb-12 bg-[#FAF9F5] flex-1">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          {/* Top Bar: Navigation, Breadcrumb & Actions */}
          <TicketDetailHeader
            ticket={ticket}
            onBack={handleBack}
            onAssignToMe={handleAssignToMe}
            onEscalate={handleEscalate}
            onResolve={handleResolve}
            onActionSelect={handleActionSelect}
          />

          {/* Main Two-Column Workspace (70% Left, 30% Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-10 gap-6 items-start">
            {/* LEFT COLUMN: Conversation & Reply Composer */}
            <div className="lg:col-span-7 flex flex-col gap-5">
              <TicketConversationTimeline
                ticket={ticket}
                onDownloadAttachment={handleDownloadAttachment}
              />
              <TicketReplyComposer
                customerName={ticket.customer360.name}
                templates={ticket.quickTemplates}
                onSendReply={handleSendReply}
                onSaveDraft={handleSaveDraft}
              />
            </div>

            {/* RIGHT COLUMN: Context & Metadata Sidebar */}
            <div className="lg:col-span-3">
              <TicketPropertiesSidebar
                ticket={ticket}
                onStatusChange={handleStatusChange}
                onPriorityChange={handlePriorityChange}
                onReassignSpecialist={() =>
                  showToast('Reassign specialist modal dispatched.', 'info')
                }
                onInspectEscrow={handleInspectEscrow}
                onViewLot={handleViewLot}
                onViewUserProfile={handleViewUserProfile}
              />
            </div>
          </div>
        </div>
      </main>

      {/* Global Admin Footer */}
      <AdminFooter />
    </div>
  )
}
