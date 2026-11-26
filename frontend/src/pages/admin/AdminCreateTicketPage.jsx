import { useState, useEffect, useCallback } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import ClassificationSection from '../../components/admin/tickets/ClassificationSection'
import EntityAssociationSection from '../../components/admin/tickets/EntityAssociationSection'
import DescriptionSection from '../../components/admin/tickets/DescriptionSection'
import AuditComplianceNotice from '../../components/admin/tickets/AuditComplianceNotice'
import TicketSidebar from '../../components/admin/tickets/TicketSidebar'
import { Button } from '../../components/ui'
import { INITIAL_TICKET_STATE } from '../../constants/supportTickets'
import { createAdminTicket, fetchAdminTickets } from '../../api/adminTickets'

export default function AdminCreateTicketPage({
  initialData = null,
  routingInfo,
  policies,
  tickets: initialTicketsProp,
}) {
  const [formData, setFormData] = useState(() => initialData || INITIAL_TICKET_STATE)
  const [recentTickets, setRecentTickets] = useState(() =>
    Array.isArray(initialTicketsProp) ? initialTicketsProp : []
  )
  const [toastMessage, setToastMessage] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const showToast = useCallback((message, type = 'info') => {
    setToastMessage({ message, type })
    setTimeout(() => {
      setToastMessage(null)
    }, 4000)
  }, [])

  useEffect(() => {
    if (Array.isArray(initialTicketsProp)) return
    let isCancelled = false
    fetchAdminTickets()
      .then((list) => {
        if (!isCancelled && Array.isArray(list)) {
          const mapped = list.slice(0, 5).map((t) => ({
            id: t.ticketNumber || t.id,
            status: t.status,
            title: t.subject,
            meta: `${t.date} • ${t.assignedTo || 'Chưa phân công'}`,
          }))
          setRecentTickets(mapped)
        }
      })
      .catch(() => {
        // Keep empty list when unreachable
      })
    return () => {
      isCancelled = true
    }
  }, [initialTicketsProp])

  const handleAddAttachment = (attachment) => {
    setFormData((prev) => ({
      ...prev,
      attachments: [...(prev.attachments || []), attachment],
    }))
    showToast(`Đã tải lên tệp "${attachment.name}" và xác thực chữ ký.`, 'success')
  }

  const handleRemoveAttachment = (id) => {
    setFormData((prev) => ({
      ...prev,
      attachments: (prev.attachments || []).filter((a) => a.id !== id),
    }))
    showToast('Đã gỡ tệp đính kèm khỏi bản nháp phiếu.', 'info')
  }

  const handleSaveDraft = () => {
    showToast('Đã lưu bản nháp phiếu hỗ trợ cục bộ.', 'success')
  }

  const handleCancel = () => {
    if (window.confirm('Bạn có chắc chắn muốn hủy bỏ các thay đổi hiện tại không?')) {
      setFormData(INITIAL_TICKET_STATE)
      showToast('Đã đặt lại biểu mẫu phiếu hỗ trợ về mặc định.', 'info')
      if (window.nexusNavigate) {
        window.nexusNavigate('/admin/tickets')
      }
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!formData.subject.trim()) {
      showToast('Vui lòng nhập tiêu đề cho phiếu hỗ trợ.', 'error')
      return
    }

    setIsSubmitting(true)
    createAdminTicket(formData)
      .then((created) => {
        const createdCode = created?.ticketNumber || created?.id || 'NEW'
        showToast(
          `Đã tạo phiếu hỗ trợ ${createdCode} thành công và đồng bộ lên hệ thống.`,
          'success'
        )
        setRecentTickets((prev) => [
          {
            id: createdCode,
            status: created?.status || 'OPEN',
            title: created?.subject || formData.subject.trim(),
            meta: `Vừa tạo • ${created?.assignedTo || 'Chưa phân công'}`,
          },
          ...prev.slice(0, 4),
        ])
        setFormData(INITIAL_TICKET_STATE)
      })
      .catch((err) => {
        console.warn('createAdminTicket API call failed:', err)
        showToast(
          err?.message || 'Không thể tạo phiếu hỗ trợ trên máy chủ. Vui lòng thử lại.',
          'error'
        )
      })
      .finally(() => {
        setIsSubmitting(false)
      })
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

      {/* Top Admin Header */}
      <AdminHeader activeNav="tickets" />

      {/* Main Support Ticket Creation Workspace */}
      <main className="w-full pt-6 pb-12 bg-[#FAF9F5] flex-1">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-6">
          {/* Top Context Header */}
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#222222]">
                  Tạo phiếu hỗ trợ mới
                </h1>
                <p className="text-sm text-[#434343] mt-1 max-w-3xl leading-relaxed">
                  Ghi nhận thủ công các yêu cầu hỗ trợ khách hàng, tranh chấp đấu giá giữa người mua - người bán hoặc sự cố ký quỹ với nhật ký kiểm toán tự động.
                </p>
              </div>

              {/* Status Badges */}
              <div className="flex items-center flex-wrap gap-2.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#f4f4f0] border border-[#E5E5E0] shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span className="text-xs text-[#434343] font-medium">
                    Nhật ký kiểm toán: Đang bật (RFC-842)
                  </span>
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#f4f4f0] border border-[#E5E5E0] shadow-2xs">
                  <span className="material-symbols-outlined text-[#E46E2E] text-[16px]">
                    verified_user
                  </span>
                  <span className="text-xs text-[#434343] font-medium">
                    Giao thức khóa ký quỹ sẵn sàng
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Main Workspace: Form & Contextual Sidebar Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Primary Form Container (Col 8) */}
            <form
              id="ticketCreateForm"
              onSubmit={handleSubmit}
              className="lg:col-span-8 bg-[#FFFFFF] border border-[#E5E5E0] rounded-xl shadow-xs p-6 sm:p-8 flex flex-col gap-6"
            >
              {/* SECTION 1: Classification */}
              <ClassificationSection
                category={formData.category}
                onCategoryChange={(val) =>
                  setFormData((prev) => ({ ...prev, category: val }))
                }
                priority={formData.priority}
                onPriorityChange={(val) =>
                  setFormData((prev) => ({ ...prev, priority: val }))
                }
                channel={formData.channel}
                onChannelChange={(val) =>
                  setFormData((prev) => ({ ...prev, channel: val }))
                }
              />

              {/* SECTION 2: User & Asset Association */}
              <EntityAssociationSection
                userSearch={formData.userSearch}
                onUserSearchChange={(val) =>
                  setFormData((prev) => ({ ...prev, userSearch: val }))
                }
                associatedUser={formData.associatedUser}
                entitySku={formData.entitySku}
                onEntitySkuChange={(val) =>
                  setFormData((prev) => ({ ...prev, entitySku: val }))
                }
                associatedEntity={formData.associatedEntity}
                escrowHoldToggle={formData.escrowHoldToggle}
                onEscrowHoldToggleChange={(val) =>
                  setFormData((prev) => ({ ...prev, escrowHoldToggle: val }))
                }
              />

              {/* SECTION 3: Subject & Detailed Description */}
              <DescriptionSection
                subject={formData.subject}
                onSubjectChange={(val) =>
                  setFormData((prev) => ({ ...prev, subject: val }))
                }
                description={formData.description}
                onDescriptionChange={(val) =>
                  setFormData((prev) => ({ ...prev, description: val }))
                }
                attachments={formData.attachments}
                onRemoveAttachment={handleRemoveAttachment}
                onAddAttachment={handleAddAttachment}
              />

              {/* SECTION 4: Immutable Audit Compliance Notice */}
              <AuditComplianceNotice />

              {/* SECTION 5: Action Footer / Toolbar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-[#E5E5E0]">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCancel}
                  className="w-full sm:w-auto px-5 h-11 rounded-lg bg-[#FFFFFF] border-[#E5E5E0] text-[#434343] hover:text-[#222222] hover:bg-[#efeeea] text-xs font-semibold cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                  Hủy &amp; Quay lại
                </Button>

                <div className="w-full sm:w-auto flex items-center gap-3 flex-wrap sm:flex-nowrap">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleSaveDraft}
                    className="w-full sm:w-auto px-5 h-11 rounded-lg bg-[#FFFFFF] border-[#E5E5E0] text-[#222222] hover:bg-[#efeeea] text-xs font-semibold cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      draft
                    </span>
                    Lưu bản nháp
                  </Button>

                  <Button
                    type="submit"
                    variant="brand"
                    disabled={isSubmitting}
                    className="w-full sm:w-auto px-6 h-11 rounded-lg bg-[#E46E2E] hover:bg-[#D25E1F] text-[#FFFFFF] text-xs font-semibold shadow-xs cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {isSubmitting ? 'sync' : 'add_task'}
                    </span>
                    {isSubmitting ? 'Đang tạo...' : 'Tạo & Giao phiếu hỗ trợ'}
                  </Button>
                </div>
              </div>
            </form>

            {/* Contextual Sidebar (Col 4) */}
            <TicketSidebar
              userName={formData.associatedUser?.name || formData.userSearch || 'Chưa chọn'}
              routingInfo={routingInfo}
              policies={policies}
              tickets={recentTickets}
              onTicketClick={(t) => {
                const code = String(t.id || '').replace(/^#/, '')
                if (code && window.nexusNavigate) {
                  window.nexusNavigate(`/admin/tickets/${code}`)
                } else {
                  showToast(`Đang xem phiếu ${t.id}`, 'info')
                }
              }}
            />
          </div>
        </div>
      </main>

      {/* Global Admin Footer */}
      <AdminFooter />
    </div>
  )
}
