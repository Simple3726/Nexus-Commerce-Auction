import { useState, useEffect, useCallback } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import TicketDetailHeader from '../../components/admin/tickets/detail/TicketDetailHeader'
import TicketConversationTimeline from '../../components/admin/tickets/detail/TicketConversationTimeline'
import TicketReplyComposer from '../../components/admin/tickets/detail/TicketReplyComposer'
import TicketPropertiesSidebar from '../../components/admin/tickets/detail/TicketPropertiesSidebar'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  Button,
  Input,
  Label,
} from '../../components/ui'
import {
  fetchAdminTicketById,
  replyToAdminTicket,
  assignAdminTicket,
  updateAdminTicketStatus,
  normalizeTicketDetail,
  formatTicketStatusLabel,
  formatTicketPriorityLabel,
} from '../../api/adminTickets'
import { getAuthUser } from '../../utils/auth'

export default function AdminTicketDetailPage({ ticketId = '', initialTicket = null }) {
  const [ticket, setTicket] = useState(() =>
    initialTicket
      ? normalizeTicketDetail(initialTicket)
      : normalizeTicketDetail({ id: ticketId, ticketNumber: ticketId })
  )
  const [isLoading, setIsLoading] = useState(Boolean(ticketId && !initialTicket))
  const [loadError, setLoadError] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)

  // Reassign modal state
  const [isReassignOpen, setIsReassignOpen] = useState(false)
  const [reassignName, setReassignName] = useState('')
  const [isMutating, setIsMutating] = useState(false)

  const showToast = useCallback((message, type = 'info') => {
    setToastMessage({ message, type })
    setTimeout(() => {
      setToastMessage(null)
    }, 4000)
  }, [])

  const loadTicket = useCallback(async () => {
    if (!ticketId) return
    setIsLoading(true)
    setLoadError(null)
    try {
      const detail = await fetchAdminTicketById(ticketId)
      if (detail) {
        setTicket(detail)
      }
    } catch (err) {
      const msg = err?.message || 'Không thể tải thông tin phiếu hỗ trợ từ máy chủ'
      setLoadError(msg)
      showToast(msg, 'error')
    } finally {
      setIsLoading(false)
    }
  }, [ticketId, showToast])

  useEffect(() => {
    if (!ticketId || initialTicket) return
    let isCancelled = false
    fetchAdminTicketById(ticketId)
      .then((detail) => {
        if (!isCancelled && detail) {
          setTicket(detail)
          setLoadError(null)
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          const msg = err?.message || 'Không thể tải thông tin phiếu hỗ trợ từ máy chủ'
          setLoadError(msg)
          showToast(msg, 'error')
        }
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false)
      })
    return () => {
      isCancelled = true
    }
  }, [ticketId, initialTicket, showToast])

  const targetTicketId = ticket?.rawId || ticketId || ticket?.id

  const handleBack = () => {
    if (window.nexusNavigate) {
      window.nexusNavigate('/admin/tickets')
    } else {
      window.history.back()
    }
  }

  const handleAssignToMe = async () => {
    const authUser = getAuthUser()
    const adminName = authUser?.name || 'System Admin'
    setIsMutating(true)
    try {
      const updated = await assignAdminTicket(targetTicketId, {
        assigneeId: authUser?.id,
        assignedTo: adminName,
      })
      if (updated) {
        setTicket(updated)
      }
      showToast(`Đã tiếp nhận và phân công phiếu ${ticket.id} cho ${adminName}.`, 'success')
    } catch (err) {
      showToast(err?.message || 'Không thể phân công phiếu hỗ trợ', 'error')
    } finally {
      setIsMutating(false)
    }
  }

  const handleConfirmReassign = async (e) => {
    e.preventDefault()
    if (!reassignName.trim()) return
    setIsMutating(true)
    try {
      const updated = await assignAdminTicket(targetTicketId, {
        assignedTo: reassignName.trim(),
      })
      if (updated) {
        setTicket(updated)
      }
      showToast(`Đã chuyển giao phiếu ${ticket.id} cho ${reassignName.trim()}.`, 'success')
      setIsReassignOpen(false)
      setReassignName('')
    } catch (err) {
      showToast(err?.message || 'Không thể chuyển giao phiếu hỗ trợ', 'error')
    } finally {
      setIsMutating(false)
    }
  }

  const handleEscalate = async () => {
    setIsMutating(true)
    try {
      const updated = await updateAdminTicketStatus(targetTicketId, 'ESCALATED')
      if (updated) {
        setTicket(updated)
      }
      showToast(`Đã chuyển cấp xử lý phiếu ${ticket.id}.`, 'warning')
    } catch (err) {
      showToast(err?.message || 'Không thể chuyển cấp phiếu hỗ trợ', 'error')
    } finally {
      setIsMutating(false)
    }
  }

  const handleResolve = async () => {
    setIsMutating(true)
    try {
      const updated = await updateAdminTicketStatus(targetTicketId, 'RESOLVED')
      if (updated) {
        setTicket(updated)
      }
      showToast(`Phiếu ${ticket.id} đã được đánh dấu hoàn tất.`, 'success')
    } catch (err) {
      showToast(err?.message || 'Không thể cập nhật trạng thái phiếu hỗ trợ', 'error')
    } finally {
      setIsMutating(false)
    }
  }

  const handleActionSelect = (action) => {
    if (action === 'merge') {
      showToast('Chọn phiếu đích để gộp lịch sử hội thoại.', 'info')
    } else if (action === 'export') {
      const content = (ticket?.timelineMessages || [])
        .map(
          (m) =>
            `[${m.timeAgo || ''}] ${m.author?.name || ''}: ${(m.content || [m.text]).join(' ')}`
        )
        .join('\n')
      const blob = new Blob([content || ticket.title], { type: 'text/plain;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `transcript_${ticket.rawId || 'ticket'}.txt`
      a.click()
      URL.revokeObjectURL(url)
      showToast('Đã xuất lịch sử hội thoại phiếu hỗ trợ.', 'success')
    } else if (action === 'spam') {
      handleStatusChange('CLOSED')
    }
  }

  const handleSendReply = async ({ mode, text, attachments = [] }) => {
    const authUser = getAuthUser()
    setIsMutating(true)
    try {
      const updated = await replyToAdminTicket(targetTicketId, {
        message: text,
        text,
        mode,
        senderName: authUser?.name || 'System Admin',
        senderRole: 'ADMIN',
        attachments: attachments
          .map((a) => (typeof a === 'string' ? a : a?.name || ''))
          .filter(Boolean),
      })
      if (updated) {
        setTicket(updated)
      }
      showToast(
        mode === 'internal'
          ? 'Đã lưu ghi chú nội bộ thành công.'
          : `Đã gửi phản hồi tới ${ticket.customer360?.name || 'khách hàng'}.`,
        'success'
      )
    } catch (err) {
      showToast(err?.message || 'Không thể gửi phản hồi, vui lòng thử lại', 'error')
      throw err
    } finally {
      setIsMutating(false)
    }
  }

  const handleSaveDraft = () => {
    showToast('Đã lưu bản nháp phản hồi.', 'info')
  }

  const handleDownloadAttachment = (att) => {
    showToast(`Đang tải tệp đính kèm ${att?.name || ''}...`, 'info')
  }

  const handleStatusChange = async (newStatus) => {
    setIsMutating(true)
    try {
      const updated = await updateAdminTicketStatus(targetTicketId, newStatus)
      if (updated) {
        setTicket(updated)
      }
      showToast(
        `Đã cập nhật trạng thái phiếu thành ${formatTicketStatusLabel(newStatus)}.`,
        'info'
      )
    } catch (err) {
      showToast(err?.message || 'Không thể cập nhật trạng thái phiếu', 'error')
    } finally {
      setIsMutating(false)
    }
  }

  const handlePriorityChange = (newPriority) => {
    setTicket((prev) => ({
      ...prev,
      priority: newPriority,
      priorityLabel: formatTicketPriorityLabel(newPriority),
    }))
    showToast(
      `Đã cập nhật mức độ ưu tiên hiển thị: ${formatTicketPriorityLabel(newPriority)}.`,
      'info'
    )
  }

  const handleInspectEscrow = () => {
    if (window.nexusNavigate) {
      window.nexusNavigate('/admin/transactions')
    } else {
      showToast(`Đang mở đối soát cho mã tham chiếu ${ticket.refCode || ticket.id}...`, 'info')
    }
  }

  const handleViewLot = () => {
    if (window.nexusNavigate) {
      const path = ticket.auctionId ? `/admin/auctions/${encodeURIComponent(ticket.auctionId)}?tab=incidents` : '/admin/auctions'
      window.nexusNavigate(path)
    } else {
      showToast(`Đang mở phiên đấu giá liên quan (${ticket.refCode || ticket.id})...`, 'info')
    }
  }

  const handleViewUserProfile = () => {
    const uid = ticket.customer360?.id
    const targetPath = uid ? `/admin/users/${uid}` : '/admin/users'
    if (window.nexusNavigate) {
      window.nexusNavigate(targetPath)
    } else {
      showToast('Đang mở hồ sơ người dùng...', 'info')
    }
  }

  return (
    <div
      className="bg-[#FAF9F5] text-[#1b1c1a] min-h-screen flex flex-col font-nimbus admin-system-nimbus antialiased"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 bg-[#1b1c1a] text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-3 text-xs font-medium border border-gray-700 animate-in fade-in slide-in-from-bottom-2 duration-150 max-w-md"
        >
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

      {/* Reassign Specialist Modal */}
      <Dialog open={isReassignOpen} onOpenChange={setIsReassignOpen}>
        <DialogContent
          hideCloseButton={true}
          className="max-w-md p-6 bg-white rounded-2xl border border-[#E5E5E0] shadow-2xl"
        >
          <DialogTitle className="sr-only">
            Phân công chuyên viên xử lý ({ticket.id})
          </DialogTitle>
          <DialogDescription className="sr-only">
            Nhập tên chuyên viên hoặc bộ phận phụ trách để điều phối phiếu hỗ trợ
          </DialogDescription>
          <form onSubmit={handleConfirmReassign} className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#222222]">
                Phân công chuyên viên xử lý ({ticket.id})
              </h3>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => setIsReassignOpen(false)}
                aria-label="Đóng hộp thoại phân công"
                className="text-[#574239] hover:text-[#1b1c1a] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </Button>
            </div>
            <div>
              <Label
                htmlFor="reassign-specialist-input"
                className="block text-xs font-medium text-[#574239] mb-1.5"
              >
                Tên chuyên viên / Bộ phận phụ trách
              </Label>
              <Input
                id="reassign-specialist-input"
                type="text"
                required
                value={reassignName}
                onChange={(e) => setReassignName(e.target.value)}
                placeholder="VD: Nguyễn Minh Anh (Support Lead)"
                className="w-full h-10 text-sm rounded-lg border-[#E5E5E0]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsReassignOpen(false)}
                className="px-4 h-9 rounded-lg border-[#E5E5E0] text-xs font-semibold text-[#574239] hover:bg-[#f4f4f0] cursor-pointer"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                variant="brand"
                size="sm"
                disabled={isMutating || !reassignName.trim()}
                className="px-4 h-9 rounded-lg bg-[#E46E2E] hover:bg-[#D25E1F] text-white text-xs font-semibold cursor-pointer"
              >
                {isMutating ? 'Đang lưu...' : 'Xác nhận phân công'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Admin Top Header */}
      <AdminHeader activeNav="tickets" />

      {/* Main Workspace Canvas */}
      <main className="w-full pt-6 pb-12 bg-[#FAF9F5] flex-1">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          {isLoading ? (
            <div className="bg-white rounded-xl p-12 text-center border border-[#E5E5E0] shadow-xs">
              <span className="material-symbols-outlined text-3xl text-[#E46E2E] animate-spin inline-block mb-2">
                sync
              </span>
              <p className="text-sm font-medium text-[#574239]">
                Đang tải chi tiết phiếu hỗ trợ từ hệ thống...
              </p>
            </div>
          ) : loadError && !ticket?.subject ? (
            <div className="bg-white rounded-xl p-10 text-center border border-rose-200 shadow-xs space-y-3">
              <span className="material-symbols-outlined text-3xl text-rose-500">error</span>
              <p className="text-sm font-semibold text-rose-700">{loadError}</p>
              <Button
                type="button"
                variant="brand"
                size="sm"
                onClick={loadTicket}
                className="px-4 h-9 rounded-lg bg-[#E46E2E] text-white text-xs font-semibold cursor-pointer"
              >
                Thử tải lại
              </Button>
            </div>
          ) : (
            <>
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
                    customerName={ticket.customer360?.name || 'Khách hàng'}
                    templates={ticket.quickTemplates || []}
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
                    onReassignSpecialist={() => {
                      setReassignName(
                        ticket.assignedTo && ticket.assignedTo !== 'Unassigned'
                          ? ticket.assignedTo
                          : ''
                      )
                      setIsReassignOpen(true)
                    }}
                    onInspectEscrow={handleInspectEscrow}
                    onViewLot={handleViewLot}
                    onViewUserProfile={handleViewUserProfile}
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </main>

      {/* Global Admin Footer */}
      <AdminFooter />
    </div>
  )
}
