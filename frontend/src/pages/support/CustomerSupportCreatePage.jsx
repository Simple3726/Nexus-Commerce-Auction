import { useState, useId, useEffect, useCallback } from 'react'
import { CatalogHeader } from '../../components/layout/CatalogHeader'
import { CatalogFooter } from '../../components/layout/CatalogFooter'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import SellerHeader from '../../components/layout/SellerHeader'
import SellerFooter from '../../components/layout/SellerFooter'
import { getAuthUser, ROLES } from '../../utils/auth'
import {
  createCustomerTicket,
  fetchMyTickets,
  fetchCustomerTicketById,
  replyToCustomerTicket,
} from '../../api/adminTickets'
import { useNotifications } from '../../context/NotificationContext'

const SUPPORT_CATEGORIES = [
  {
    id: 'ACCOUNT_SECURITY',
    label: 'Bảo mật tài khoản',
    desc: 'Bị lộ mật khẩu, nghi vấn xâm nhập, yêu cầu khóa tài khoản khẩn cấp',
    icon: 'shield',
    urgentRecommended: true,
  },
  {
    id: 'DISPUTE_ESCROW',
    label: 'Khiếu nại & Ký quỹ',
    desc: 'Tranh chấp đơn hàng, tiền ký quỹ Escrow chưa giải ngân hoặc bị treo',
    icon: 'policy',
    urgentRecommended: false,
  },
  {
    id: 'AUCTION_ISSUE',
    label: 'Sự cố đấu giá',
    desc: 'Lỗi phòng live auction, bước giá bị nghẽn, thời gian trả giá bất thường',
    icon: 'gavel',
    urgentRecommended: false,
  },
  {
    id: 'PAYMENT_WALLET',
    label: 'Nạp / Rút ví',
    desc: 'Giao dịch ngân hàng đã trừ tiền nhưng số dư ví chưa được cộng',
    icon: 'account_balance_wallet',
    urgentRecommended: true,
  },
  {
    id: 'ORDER_DELIVERY',
    label: 'Giao hàng & Vận chuyển',
    desc: 'Hàng hóa chậm trễ, thất lạc, hàng không đúng cam kết giám định',
    icon: 'local_shipping',
    urgentRecommended: false,
  },
  {
    id: 'GENERAL',
    label: 'Hỗ trợ chung',
    desc: 'Thắc mắc quy chế sàn, hướng dẫn sử dụng, khiếu nại tài khoản',
    icon: 'help_outline',
    urgentRecommended: false,
  },
]

const QUICK_TEMPLATES = [
  {
    category: 'ACCOUNT_SECURITY',
    priority: 'URGENT',
    subject: 'Yêu cầu khóa tài khoản khẩn cấp do nghi ngờ bị xâm nhập',
    desc: 'Tôi vừa nhận được thông báo thay đổi mật khẩu hoặc cảnh báo đăng nhập lạ từ địa chỉ IP không xác định. Vui lòng tạm khóa các giao dịch thanh toán và phiên đấu giá của tài khoản này ngay lập tức.',
  },
  {
    category: 'DISPUTE_ESCROW',
    priority: 'HIGH',
    subject: 'Yêu cầu giữ tiền ký quỹ Escrow - Người bán không giao tài sản đúng cam kết',
    desc: 'Tôi đã thanh toán đủ tiền cọc ký quỹ cho đơn hàng nhưng đã quá thời hạn thỏa thuận mà người bán không liên hệ hoặc bàn giao tài sản đấu giá.',
  },
  {
    category: 'AUCTION_ISSUE',
    priority: 'HIGH',
    subject: 'Sự cố kết nối trong phòng đấu giá trực tiếp',
    desc: 'Trong 30 giây cuối của phiên đấu giá, hệ thống báo lỗi không gửi được bước giá khiến tôi mất cơ hội trả giá hợp lệ.',
  },
  {
    category: 'PAYMENT_WALLET',
    priority: 'URGENT',
    subject: 'Đã trừ tiền ngân hàng nhưng ví tài khoản chưa được nạp',
    desc: 'Tôi đã chuyển khoản qua cổng thanh toán với mã giao dịch đính kèm. Ngân hàng báo thành công nhưng ví Nexus vẫn chưa nhận được số dư.',
  },
]

const STATUS_BADGE_MAP = {
  OPEN: { label: 'Đang mở', className: 'bg-rose-50 text-rose-700 border-rose-200' },
  IN_PROGRESS: { label: 'Đang xử lý', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  'IN PROGRESS': { label: 'Đang xử lý', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  PENDING_CUSTOMER: { label: 'Chờ phản hồi của bạn', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  'PENDING CUSTOMER': { label: 'Chờ phản hồi của bạn', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  RESOLVED: { label: 'Đã giải quyết', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CLOSED: { label: 'Đã đóng', className: 'bg-neutral-100 text-neutral-600 border-neutral-200' },
  ESCALATED: { label: 'Chuyển cấp xử lý', className: 'bg-purple-50 text-purple-700 border-purple-200' },
}

const PRIORITY_BADGE_MAP = {
  URGENT: { label: 'Khẩn cấp', className: 'bg-rose-100 text-rose-800' },
  CRITICAL: { label: 'Khẩn cấp', className: 'bg-rose-100 text-rose-800' },
  HIGH: { label: 'Ưu tiên cao', className: 'bg-amber-100 text-amber-800' },
  MEDIUM: { label: 'Trung bình', className: 'bg-blue-50 text-blue-700' },
  NORMAL: { label: 'Tiêu chuẩn', className: 'bg-neutral-100 text-neutral-700' },
  LOW: { label: 'Thấp', className: 'bg-emerald-50 text-emerald-700' },
}

export default function CustomerSupportCreatePage({ initialTicketId = '' }) {
  const fileInputId = useId()
  const { addNotification } = useNotifications()
  const currentUser = getAuthUser()

  const [category, setCategory] = useState('ACCOUNT_SECURITY')
  const [priority, setPriority] = useState('URGENT')
  const [name, setName] = useState(() => currentUser?.name || '')
  const [email, setEmail] = useState(() => currentUser?.email || '')
  const [phone, setPhone] = useState('')
  const [referenceId, setReferenceId] = useState('')
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [files, setFiles] = useState([])
  const [agreeTerms, setAgreeTerms] = useState(false)

  const [validationErrors, setValidationErrors] = useState({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [toastMessage, setToastMessage] = useState(null)
  const [submittedTicket, setSubmittedTicket] = useState(null)

  // Customer Ticket History & 2-Way Detail Thread State
  const [myTickets, setMyTickets] = useState([])
  const [isLoadingHistory, setIsLoadingHistory] = useState(true)
  const [historyError, setHistoryError] = useState(null)

  const [selectedTicket, setSelectedTicket] = useState(null)
  const [isLoadingDetail, setIsLoadingDetail] = useState(Boolean(initialTicketId))
  const [replyText, setReplyText] = useState('')
  const [isSendingReply, setIsSendingReply] = useState(false)

  const showToast = useCallback((message, type = 'info') => {
    setToastMessage({ message, type })
    setTimeout(() => {
      setToastMessage(null)
    }, 4500)
  }, [])

  const loadMyTickets = useCallback(async () => {
    setIsLoadingHistory(true)
    setHistoryError(null)
    try {
      const list = await fetchMyTickets(currentUser?.email || '')
      setMyTickets(Array.isArray(list) ? list : [])
    } catch (err) {
      setHistoryError(err?.message || 'Không thể tải danh sách phiếu hỗ trợ')
    } finally {
      setIsLoadingHistory(false)
    }
  }, [currentUser?.email])

  useEffect(() => {
    let isCancelled = false
    fetchMyTickets(currentUser?.email || '')
      .then((list) => {
        if (!isCancelled) {
          setMyTickets(Array.isArray(list) ? list : [])
          setHistoryError(null)
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          setHistoryError(err?.message || 'Không thể tải danh sách phiếu hỗ trợ')
        }
      })
      .finally(() => {
        if (!isCancelled) setIsLoadingHistory(false)
      })
    return () => {
      isCancelled = true
    }
  }, [currentUser?.email])

  const openTicketDetail = useCallback(
    async (ticketIdOrNumber) => {
      if (!ticketIdOrNumber) return
      setIsLoadingDetail(true)
      try {
        const detail = await fetchCustomerTicketById(ticketIdOrNumber)
        setSelectedTicket(detail)
        setSubmittedTicket(null)
      } catch (err) {
        showToast(err?.message || 'Không thể tải chi tiết phiếu hỗ trợ', 'error')
      } finally {
        setIsLoadingDetail(false)
      }
    },
    [showToast]
  )

  useEffect(() => {
    if (!initialTicketId) return
    let isCancelled = false
    fetchCustomerTicketById(initialTicketId)
      .then((detail) => {
        if (!isCancelled) {
          setSelectedTicket(detail)
          setSubmittedTicket(null)
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          showToast(err?.message || 'Không thể tải chi tiết phiếu hỗ trợ', 'error')
        }
      })
      .finally(() => {
        if (!isCancelled) setIsLoadingDetail(false)
      })
    return () => {
      isCancelled = true
    }
  }, [initialTicketId, showToast])

  const handleNavClick = (e, path) => {
    e.preventDefault()
    if (window.nexusNavigate) {
      window.nexusNavigate(path)
    } else {
      window.location.href = path
    }
  }

  const handleApplyTemplate = (tmpl) => {
    setCategory(tmpl.category)
    setPriority(tmpl.priority)
    setSubject(tmpl.subject)
    setDescription(tmpl.desc)
    setValidationErrors({})
    showToast('Đã áp dụng mẫu yêu cầu nhanh', 'info')
  }

  const handleFileUpload = (e) => {
    const selectedFiles = Array.from(e.target.files || [])
    if (!selectedFiles.length) return

    const newAttachments = selectedFiles.map((f, idx) => ({
      id: `att-${Date.now()}-${idx}`,
      name: f.name,
      size: `${(f.size / 1024).toFixed(1)} KB`,
      rawFile: f,
    }))

    setFiles((prev) => [...prev, ...newAttachments])
    showToast(`Đã đính kèm ${selectedFiles.length} tệp tin`, 'success')
  }

  const handleRemoveFile = (fileId) => {
    setFiles((prev) => prev.filter((f) => f.id !== fileId))
  }

  const validate = () => {
    const errors = {}
    if (!name.trim()) errors.name = 'Vui lòng nhập họ và tên của bạn'
    if (!email.trim()) errors.email = 'Vui lòng cung cấp email liên hệ'
    else if (!/^\S+@\S+\.\S+$/.test(email)) errors.email = 'Email không đúng định dạng'

    if (!subject.trim()) {
      errors.subject = 'Vui lòng nhập tiêu đề ngắn gọn cho sự cố'
    } else if (subject.trim().length < 5) {
      errors.subject = 'Tiêu đề cần tối thiểu 5 ký tự'
    }

    if (!description.trim()) {
      errors.description = 'Vui lòng mô tả chi tiết sự cố bạn đang gặp phải'
    } else if (description.trim().length < 15) {
      errors.description = 'Nội dung mô tả cần chi tiết hơn (tối thiểu 15 ký tự)'
    }

    if (!agreeTerms) {
      errors.agreeTerms = 'Bạn cần đồng ý với điều khoản hỗ trợ để gửi phiếu'
    }

    setValidationErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!validate()) {
      showToast('Vui lòng kiểm tra lại các trường thông tin bắt buộc', 'error')
      return
    }

    setIsSubmitting(true)

    const slaText =
      priority === 'URGENT'
        ? '≤ 15 phút (Ưu tiên phản ứng khẩn cấp)'
        : priority === 'HIGH'
        ? '≤ 1 giờ (Hỗ trợ giải quyết tranh chấp)'
        : '≤ 24 giờ (Hỗ trợ tiêu chuẩn)'

    const payload = {
      subject: subject.trim(),
      category,
      priority,
      referenceCode: referenceId.trim() || undefined,
      description: description.trim(),
      user: {
        id: currentUser?.id,
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        role: currentUser?.role || 'BUYER',
      },
      attachments: files.map((f) => f.name),
    }

    try {
      const created = await createCustomerTicket(payload)
      const createdCode = created?.ticketNumber || created?.id || 'TCK-NEW'
      const cleanCode = String(createdCode).replace(/^#/, '')

      setMyTickets((prev) => [created, ...prev.filter((item) => item.ticketNumber !== created.ticketNumber)])

      if (typeof addNotification === 'function') {
        addNotification({
          id: `notif-support-${Date.now()}`,
          type: 'SYSTEM',
          category: 'SYSTEM',
          title: `Đã tiếp nhận yêu cầu hỗ trợ ${createdCode}`,
          content: `Yêu cầu "${subject.trim()}" đã được ghi nhận vào hệ thống. Đội ngũ Nexus cam kết phản hồi trong thời gian ${slaText}.`,
          isRead: false,
          createdAt: new Date().toISOString(),
          targetUrl: `/support/tickets/${cleanCode}`,
          targetLabel: 'Xem chi tiết & theo dõi phiếu →',
          meta: { ticketCode: createdCode, priority },
        })
      }

      setSubmittedTicket({
        ticketCode: createdCode,
        rawId: cleanCode,
        subject: created?.subject || subject.trim(),
        category,
        priority,
        slaText,
        createdAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      })

      showToast(`Tạo phiếu hỗ trợ ${createdCode} thành công!`, 'success')
    } catch (err) {
      showToast(err?.message || 'Có lỗi xảy ra khi gửi phiếu hỗ trợ, vui lòng thử lại', 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSendCustomerReply = async (e) => {
    e.preventDefault()
    if (!selectedTicket || !replyText.trim()) return

    setIsSendingReply(true)
    try {
      const updated = await replyToCustomerTicket(selectedTicket.rawId || selectedTicket.ticketNumber, {
        message: replyText.trim(),
        senderName: currentUser?.name || name || selectedTicket.customer360?.name,
        senderRole: currentUser?.role || 'BUYER',
      })
      setSelectedTicket(updated)
      setReplyText('')
      setMyTickets((prev) =>
        prev.map((item) =>
          String(item.ticketNumber).replace(/^#/, '') === String(updated.rawId).replace(/^#/, '')
            ? { ...item, status: updated.status }
            : item
        )
      )
      showToast('Đã gửi phản hồi tới chuyên viên hỗ trợ', 'success')
    } catch (err) {
      showToast(err?.message || 'Không thể gửi phản hồi, vui lòng thử lại', 'error')
    } finally {
      setIsSendingReply(false)
    }
  }

  const renderHeader = () => {
    if (currentUser?.role === ROLES.ADMIN) {
      return <AdminHeader activeNav="tickets" />
    }
    if (currentUser?.role === ROLES.SELLER) {
      return <SellerHeader />
    }
    return <CatalogHeader cartCount={0} />
  }

  const renderFooter = () => {
    if (currentUser?.role === ROLES.ADMIN) {
      return <AdminFooter />
    }
    if (currentUser?.role === ROLES.SELLER) {
      return <SellerFooter />
    }
    return <CatalogFooter />
  }

  const visibleMessages = (selectedTicket?.timelineMessages || []).filter(
    (m) => String(m.mode || '').toUpperCase() !== 'INTERNAL' && m.type !== 'internal_note'
  )

  return (
    <div className="min-h-screen bg-[#FDFBF7] text-neutral-800 flex flex-col font-sans selection:bg-[#E46E2E]/20">
      {renderHeader()}

      {/* Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 text-sm font-medium border transition-all animate-bounce ${
            toastMessage.type === 'error'
              ? 'bg-rose-900 text-white border-rose-700'
              : toastMessage.type === 'success'
              ? 'bg-neutral-900 text-white border-neutral-700'
              : 'bg-white text-neutral-800 border-neutral-300'
          }`}
        >
          <span className="material-symbols-outlined text-lg">
            {toastMessage.type === 'error'
              ? 'error'
              : toastMessage.type === 'success'
              ? 'check_circle'
              : 'info'}
          </span>
          <span>{toastMessage.message}</span>
        </div>
      )}

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {/* Breadcrumb Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <nav className="flex items-center gap-2 text-xs text-neutral-500 font-medium">
            <a
              href="/"
              onClick={(e) => handleNavClick(e, '/')}
              className="hover:text-neutral-900 transition-colors"
            >
              Trang chủ
            </a>
            <span>/</span>
            <a
              href="/notifications"
              onClick={(e) => handleNavClick(e, '/notifications')}
              className="hover:text-neutral-900 transition-colors"
            >
              Trung tâm thông báo
            </a>
            <span>/</span>
            <span className="text-neutral-900 font-semibold">
              {selectedTicket ? `Chi tiết phiếu ${selectedTicket.id}` : 'Trung tâm hỗ trợ'}
            </span>
          </nav>

          <div className="flex items-center gap-2">
            {selectedTicket ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedTicket(null)
                  loadMyTickets()
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-700 hover:text-neutral-900 bg-white border border-[#EAE6DF] px-3 py-1.5 rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-base">arrow_back</span>
                <span>Quay lại danh sách phiếu</span>
              </button>
            ) : (
              <a
                href="/notifications"
                onClick={(e) => handleNavClick(e, '/notifications')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-900 bg-white border border-[#EAE6DF] px-3 py-1.5 rounded-xl shadow-xs transition-colors"
              >
                <span className="material-symbols-outlined text-base">arrow_back</span>
                <span>Quay lại thông báo</span>
              </a>
            )}
          </div>
        </div>

        {/* Loading Detail View */}
        {isLoadingDetail ? (
          <div className="bg-white border border-[#DDD8CE] rounded-2xl p-10 text-center shadow-xs">
            <span className="w-8 h-8 border-2 border-[#E46E2E] border-t-transparent rounded-full animate-spin inline-block mb-3" />
            <p className="text-sm font-medium text-neutral-600">Đang tải hội thoại phiếu hỗ trợ...</p>
          </div>
        ) : selectedTicket ? (
          /* Two-Way Conversation Detail View for Buyer / Seller */
          <div className="space-y-6">
            <div className="bg-white border border-[#DDD8CE] rounded-2xl p-6 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#efeeea] pb-4 mb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-md bg-neutral-900 text-white">
                      {selectedTicket.id}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                        (STATUS_BADGE_MAP[selectedTicket.status] || STATUS_BADGE_MAP.OPEN).className
                      }`}
                    >
                      {(STATUS_BADGE_MAP[selectedTicket.status] || { label: selectedTicket.status }).label}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        (PRIORITY_BADGE_MAP[String(selectedTicket.priority).toUpperCase()] || PRIORITY_BADGE_MAP.MEDIUM).className
                      }`}
                    >
                      {(PRIORITY_BADGE_MAP[String(selectedTicket.priority).toUpperCase()] || { label: selectedTicket.priority }).label}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs bg-[#efeeea] text-neutral-700 font-medium">
                      {selectedTicket.categoryLabel || selectedTicket.category}
                    </span>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-bold text-neutral-900">
                    {selectedTicket.subject}
                  </h1>
                </div>

                <div className="text-xs text-neutral-600 bg-[#FAF9F5] border border-[#EAE6DF] rounded-xl px-4 py-2.5 space-y-1">
                  <div>
                    <span className="text-neutral-400">Chuyên viên xử lý: </span>
                    <span className="font-semibold text-neutral-900">
                      {selectedTicket.assignedSpecialist?.name || 'Chờ phân công'}
                    </span>
                  </div>
                  <div>
                    <span className="text-neutral-400">Ngày gửi: </span>
                    <span>{selectedTicket.submittedAt}</span>
                  </div>
                  {selectedTicket.referenceCode && (
                    <div>
                      <span className="text-neutral-400">Mã tham chiếu: </span>
                      <span className="font-mono font-semibold text-neutral-900">
                        {selectedTicket.referenceCode}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Messages Timeline */}
              <div className="space-y-4">
                {visibleMessages.length === 0 ? (
                  <p className="text-xs text-neutral-500 text-center py-6">
                    Chưa có tin nhắn trao đổi nào trên phiếu này.
                  </p>
                ) : (
                  visibleMessages.map((msg) => {
                    const isAgent = msg.type === 'agent'
                    return (
                      <div
                        key={msg.id}
                        className={`rounded-xl p-4 border ${
                          isAgent
                            ? 'bg-orange-50/40 border-orange-200'
                            : 'bg-[#FDFBF7] border-[#EAE6DF]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-black/5">
                          <div className="flex items-center gap-2">
                            <span className="w-7 h-7 rounded-full bg-neutral-900 text-white text-[11px] font-bold flex items-center justify-center">
                              {msg.author?.initials || (isAgent ? 'AD' : 'KH')}
                            </span>
                            <div>
                              <span className="text-xs font-bold text-neutral-900">
                                {msg.author?.name || msg.senderName}
                              </span>
                              <span className="ml-2 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-neutral-200 text-neutral-600">
                                {isAgent ? 'Chuyên viên Nexus' : 'Bạn'}
                              </span>
                            </div>
                          </div>
                          <span className="text-[11px] text-neutral-500">{msg.timeAgo}</span>
                        </div>
                        <div className="text-xs sm:text-sm text-neutral-800 space-y-1.5 leading-relaxed">
                          {(msg.content && msg.content.length > 0 ? msg.content : [msg.text]).map((line, i) => (
                            <p key={i}>{line}</p>
                          ))}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              {/* Customer Reply Box */}
              {selectedTicket.status !== 'CLOSED' && (
                <form onSubmit={handleSendCustomerReply} className="mt-6 pt-5 border-t border-[#efeeea] space-y-3">
                  <label htmlFor="customer-reply-input" className="block text-xs font-bold text-neutral-800">
                    Gửi phản hồi cho chuyên viên hỗ trợ
                  </label>
                  <textarea
                    id="customer-reply-input"
                    rows={3}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Nhập nội dung phản hồi hoặc bổ sung thông tin giao dịch..."
                    className="w-full p-3 text-xs sm:text-sm rounded-xl border border-neutral-300 focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isSendingReply || !replyText.trim()}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#E46E2E] hover:bg-[#d05d1f] text-white font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-sm">send</span>
                      <span>{isSendingReply ? 'Đang gửi...' : 'Gửi phản hồi'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        ) : submittedTicket ? (
          /* Success Confirmation Screen */
          <div className="bg-white border border-[#DDD8CE] rounded-2xl p-8 sm:p-12 shadow-sm text-center max-w-2xl mx-auto animate-fade-in">
            <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-5 border border-emerald-200">
              <span className="material-symbols-outlined text-3xl">check_circle</span>
            </div>
            <span className="inline-block px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 mb-2">
              Tiếp nhận thành công
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900 mb-2">
              Phiếu yêu cầu: {submittedTicket.ticketCode}
            </h1>
            <p className="text-sm text-neutral-600 max-w-lg mx-auto mb-6">
              Yêu cầu hỗ trợ của bạn đã được chuyển tới bộ phận chuyên trách. Đội ngũ Nexus cam kết phản hồi trong khung thời gian:
            </p>

            <div className="bg-[#FDFBF7] border border-[#EAE6DF] rounded-xl p-4 max-w-md mx-auto mb-8 text-left space-y-2 text-xs text-neutral-700">
              <div className="flex justify-between">
                <span className="text-neutral-500">Mã yêu cầu:</span>
                <span className="font-mono font-bold text-neutral-900">{submittedTicket.ticketCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Thời gian tạo:</span>
                <span>{submittedTicket.createdAt} hôm nay</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Cam kết SLA:</span>
                <span className="font-semibold text-[#E46E2E]">{submittedTicket.slaText}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Kênh nhận thông báo:</span>
                <span>Email & Trung tâm thông báo Nexus</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => openTicketDetail(submittedTicket.rawId || submittedTicket.ticketCode)}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#E46E2E] text-white font-semibold text-xs hover:bg-[#d05d1f] transition-colors cursor-pointer shadow-sm"
              >
                Xem chi tiết & theo dõi phiếu
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubmittedTicket(null)
                  setSubject('')
                  setDescription('')
                  setFiles([])
                  setAgreeTerms(false)
                }}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl border border-neutral-300 font-semibold text-xs hover:bg-neutral-50 text-neutral-700 transition-colors cursor-pointer"
              >
                Gửi thêm yêu cầu khác
              </button>
              <button
                type="button"
                onClick={(e) => handleNavClick(e, '/')}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl text-neutral-500 font-medium text-xs hover:text-neutral-900 transition-colors cursor-pointer"
              >
                Về trang chủ
              </button>
            </div>
          </div>
        ) : (
          /* Form & Customer Ticket History View */
          <div className="space-y-6">
            {/* Header Title Section */}
            <div className="bg-white border border-[#DDD8CE] rounded-2xl p-6 sm:p-8 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider bg-orange-100 text-[#E46E2E]">
                      Cổng hỗ trợ khách hàng
                    </span>
                    <span className="text-xs text-neutral-400">• Hỗ trợ khách hàng 24/7</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900 tracking-tight">
                    Gửi yêu cầu hỗ trợ & Báo cáo sự cố
                  </h1>
                  <p className="text-xs sm:text-sm text-neutral-600 mt-1 max-w-2xl">
                    Đội ngũ chăm sóc khách hàng và chuyên viên an ninh Nexus sẵn sàng hỗ trợ bảo vệ tài khoản, xử lý tranh chấp giao dịch và giải quyết các khiếu nại phòng đấu giá.
                  </p>
                </div>

                <div className="hidden md:flex flex-col items-end shrink-0 text-right">
                  <span className="text-[11px] font-bold uppercase text-neutral-400">Đường dây nóng bảo mật</span>
                  <span className="text-base font-extrabold text-[#E46E2E] tracking-tight">1900-888-NEXUS</span>
                  <span className="text-[11px] text-neutral-500">Phím 1: Khóa tài khoản khẩn</span>
                </div>
              </div>
            </div>

            {/* Emergency Alert Banner (Highlighted if Account Security or Urgent) */}
            {(category === 'ACCOUNT_SECURITY' || priority === 'URGENT') && (
              <div className="bg-gradient-to-r from-rose-50 to-amber-50 border border-rose-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3.5 shadow-xs animate-fade-in">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 border border-rose-200">
                  <span className="material-symbols-outlined text-xl">gpp_maybe</span>
                </div>
                <div className="flex-1">
                  <h2 className="text-sm font-bold text-rose-900 mb-1 flex items-center gap-2">
                    <span>Phản ứng khẩn cấp - Bảo mật tài khoản & Đóng băng tài sản</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-rose-600 text-white animate-pulse">
                      SLA 15 phút
                    </span>
                  </h2>
                  <p className="text-xs text-rose-800 leading-relaxed">
                    Nếu bạn phát hiện thông báo thay đổi mật khẩu hoặc hoạt động bất thường mà không phải do bạn thực hiện, các yêu cầu mức độ Khẩn cấp sẽ được đội ngũ Điều tra & An ninh Nexus tiếp nhận xử lý ưu tiên. Tiền trong ví và các lệnh trả giá nhạy cảm có thể được tạm đóng băng để phòng ngừa thiệt hại.
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-semibold text-rose-900">Hotline 24/7: 1900-888-NEXUS</span>
                    <span className="text-rose-400">•</span>
                    <a
                      href="/profile"
                      onClick={(e) => handleNavClick(e, '/profile')}
                      className="font-semibold text-rose-700 underline hover:text-rose-900"
                    >
                      Kiểm tra cài đặt bảo mật mật khẩu →
                    </a>
                  </div>
                </div>
              </div>
            )}

            {/* Quick Templates Strip */}
            <div className="bg-white border border-[#DDD8CE] rounded-2xl p-5 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-neutral-700 uppercase tracking-wider flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base text-[#E46E2E]">bolt</span>
                  Mẫu sự cố phổ biến (Chọn để điền nhanh)
                </span>
                <span className="text-[11px] text-neutral-400">Tiết kiệm thời gian nhập liệu</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {QUICK_TEMPLATES.map((tmpl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleApplyTemplate(tmpl)}
                    className="p-3 text-left rounded-xl border border-neutral-200 hover:border-[#E46E2E] hover:bg-orange-50/40 transition-all text-xs cursor-pointer group flex flex-col justify-between"
                  >
                    <span className="font-semibold text-neutral-800 group-hover:text-[#E46E2E] line-clamp-1 mb-1">
                      {tmpl.subject}
                    </span>
                    <span className="text-[11px] text-neutral-500 line-clamp-2 leading-relaxed">
                      {tmpl.desc}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Main Ticket Form */}
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Step 1: Category Selection */}
              <div className="bg-white border border-[#DDD8CE] rounded-2xl p-6 shadow-xs">
                <label className="block text-sm font-bold text-neutral-900 mb-1">
                  1. Phân loại vấn đề bạn cần hỗ trợ <span className="text-rose-500">*</span>
                </label>
                <p className="text-xs text-neutral-500 mb-4">
                  Chọn đúng nhóm vấn đề giúp hệ thống điều phối tới đúng chuyên viên có thẩm quyền.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {SUPPORT_CATEGORIES.map((cat) => {
                    const isSelected = category === cat.id
                    return (
                      <div
                        key={cat.id}
                        onClick={() => {
                          setCategory(cat.id)
                          if (cat.urgentRecommended && priority === 'NORMAL') {
                            setPriority('URGENT')
                          }
                        }}
                        className={`p-4 rounded-xl border text-left cursor-pointer transition-all flex items-start gap-3 relative ${
                          isSelected
                            ? 'border-[#E46E2E] bg-orange-50/30 ring-2 ring-[#E46E2E]/20 shadow-xs'
                            : 'border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50/60'
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-[#E46E2E] text-white'
                              : 'bg-neutral-100 text-neutral-600'
                          }`}
                        >
                          <span className="material-symbols-outlined text-lg">{cat.icon}</span>
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-neutral-900">{cat.label}</span>
                            {cat.urgentRecommended && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-100 text-rose-700">
                                Khẩn cấp
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-neutral-500 mt-0.5 leading-snug">{cat.desc}</p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Step 2: Priority and Reference */}
              <div className="bg-white border border-[#DDD8CE] rounded-2xl p-6 shadow-xs space-y-4">
                <label className="block text-sm font-bold text-neutral-900">
                  2. Mức độ ưu tiên & Mã đối tượng liên quan
                </label>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Priority */}
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-2">
                      Mức độ ưu tiên yêu cầu <span className="text-rose-500">*</span>
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        {
                          val: 'URGENT',
                          label: 'Khẩn cấp',
                          sla: '≤ 15 phút',
                          color: 'border-rose-400 text-rose-700 bg-rose-50/50',
                          activeColor: 'border-rose-600 bg-rose-100/70 text-rose-900 ring-2 ring-rose-500/30 font-bold',
                        },
                        {
                          val: 'HIGH',
                          label: 'Ưu tiên cao',
                          sla: '≤ 1 giờ',
                          color: 'border-amber-300 text-amber-800 bg-amber-50/50',
                          activeColor: 'border-amber-500 bg-amber-100/70 text-amber-900 ring-2 ring-amber-500/30 font-bold',
                        },
                        {
                          val: 'NORMAL',
                          label: 'Tiêu chuẩn',
                          sla: '≤ 24 giờ',
                          color: 'border-neutral-200 text-neutral-700 bg-white',
                          activeColor: 'border-neutral-800 bg-neutral-100 text-neutral-900 ring-2 ring-neutral-400 font-bold',
                        },
                      ].map((item) => (
                        <button
                          key={item.val}
                          type="button"
                          onClick={() => setPriority(item.val)}
                          className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                            priority === item.val ? item.activeColor : `${item.color} hover:border-neutral-400`
                          }`}
                        >
                          <div className="text-xs">{item.label}</div>
                          <div className="text-[10px] text-neutral-500 mt-0.5">{item.sla}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Reference ID */}
                  <div>
                    <label htmlFor="ref-id-input" className="block text-xs font-semibold text-neutral-700 mb-1">
                      Mã tham chiếu liên quan (Nếu có)
                    </label>
                    <input
                      id="ref-id-input"
                      type="text"
                      value={referenceId}
                      onChange={(e) => setReferenceId(e.target.value)}
                      placeholder="VD: #ORD-9921, #AUC-409, hoặc mã nạp tiền"
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-neutral-300 focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-all bg-white"
                    />
                    <p className="text-[11px] text-neutral-400 mt-1">
                      Điền mã đơn hàng hoặc phiên đấu giá giúp đối soát nhanh hơn 60%.
                    </p>
                  </div>
                </div>
              </div>

              {/* Step 3: Contact Details */}
              <div className="bg-white border border-[#DDD8CE] rounded-2xl p-6 shadow-xs space-y-4">
                <label className="block text-sm font-bold text-neutral-900">
                  3. Thông tin người gửi yêu cầu
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="name-input" className="block text-xs font-semibold text-neutral-700 mb-1">
                      Họ và tên <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="name-input"
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value)
                        if (validationErrors.name) {
                          setValidationErrors((prev) => ({ ...prev, name: null }))
                        }
                      }}
                      placeholder="Nguyễn Văn A"
                      className={`w-full px-3.5 py-2.5 text-xs rounded-xl border transition-all ${
                        validationErrors.name
                          ? 'border-rose-400 focus:border-rose-500 ring-1 ring-rose-200'
                          : 'border-neutral-300 focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]'
                      }`}
                    />
                    {validationErrors.name && (
                      <p className="text-[11px] text-rose-600 mt-1">{validationErrors.name}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="email-input" className="block text-xs font-semibold text-neutral-700 mb-1">
                      Email liên hệ <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="email-input"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value)
                        if (validationErrors.email) {
                          setValidationErrors((prev) => ({ ...prev, email: null }))
                        }
                      }}
                      placeholder="name@example.com"
                      className={`w-full px-3.5 py-2.5 text-xs rounded-xl border transition-all ${
                        validationErrors.email
                          ? 'border-rose-400 focus:border-rose-500 ring-1 ring-rose-200'
                          : 'border-neutral-300 focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]'
                      }`}
                    />
                    {validationErrors.email && (
                      <p className="text-[11px] text-rose-600 mt-1">{validationErrors.email}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="phone-input" className="block text-xs font-semibold text-neutral-700 mb-1">
                      Số điện thoại nhận tin
                    </label>
                    <input
                      id="phone-input"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0912 345 678"
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-neutral-300 focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-all bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Step 4: Subject and Detailed Description */}
              <div className="bg-white border border-[#DDD8CE] rounded-2xl p-6 shadow-xs space-y-4">
                <label className="block text-sm font-bold text-neutral-900">
                  4. Nội dung sự cố chi tiết
                </label>

                <div>
                  <label htmlFor="subject-input" className="block text-xs font-semibold text-neutral-700 mb-1">
                    Tiêu đề yêu cầu <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="subject-input"
                    type="text"
                    value={subject}
                    onChange={(e) => {
                      setSubject(e.target.value)
                      if (validationErrors.subject) {
                        setValidationErrors((prev) => ({ ...prev, subject: null }))
                      }
                    }}
                    placeholder="Mô tả tóm tắt sự cố (VD: Không nhận được mã OTP đăng nhập từ IP lạ)"
                    className={`w-full px-3.5 py-2.5 text-xs rounded-xl border transition-all ${
                      validationErrors.subject
                        ? 'border-rose-400 focus:border-rose-500 ring-1 ring-rose-200'
                        : 'border-neutral-300 focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]'
                    }`}
                  />
                  {validationErrors.subject && (
                    <p className="text-[11px] text-rose-600 mt-1">{validationErrors.subject}</p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="description-input" className="block text-xs font-semibold text-neutral-700">
                      Mô tả chi tiết <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[11px] text-neutral-400">
                      {description.length} ký tự
                    </span>
                  </div>
                  <textarea
                    id="description-input"
                    rows={5}
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value)
                      if (validationErrors.description) {
                        setValidationErrors((prev) => ({ ...prev, description: null }))
                      }
                    }}
                    placeholder="Vui lòng cung cấp chi tiết:&#10;- Thời gian bạn phát hiện sự cố&#10;- Các bước bạn đã thực hiện trước khi gặp lỗi&#10;- Thông tin bổ sung (thiết bị, trình duyệt, nội dung thông báo lỗi)..."
                    className={`w-full p-3.5 text-xs rounded-xl border leading-relaxed transition-all ${
                      validationErrors.description
                        ? 'border-rose-400 focus:border-rose-500 ring-1 ring-rose-200'
                        : 'border-neutral-300 focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]'
                    }`}
                  />
                  {validationErrors.description && (
                    <p className="text-[11px] text-rose-600 mt-1">{validationErrors.description}</p>
                  )}
                </div>

                {/* Attachments Section */}
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Hình ảnh hoặc tài liệu chứng cứ (Đính kèm tối đa 5 tệp)
                  </label>
                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    <input
                      id={fileInputId}
                      type="file"
                      multiple
                      accept="image/*,.pdf,.doc,.docx"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <label
                      htmlFor={fileInputId}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-neutral-300 hover:border-[#E46E2E] hover:bg-orange-50/40 text-xs font-medium text-neutral-700 transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-base text-[#E46E2E]">attach_file</span>
                      <span>Chọn tệp đính kèm</span>
                    </label>
                    <span className="text-[11px] text-neutral-400">
                      Hỗ trợ PNG, JPG, PDF (tối đa 10MB mỗi tệp)
                    </span>
                  </div>

                  {files.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {files.map((file) => (
                        <div
                          key={file.id}
                          className="flex items-center gap-2 bg-neutral-100 border border-neutral-200 px-3 py-1.5 rounded-xl text-xs"
                        >
                          <span className="material-symbols-outlined text-sm text-neutral-500">draft</span>
                          <span className="font-medium text-neutral-800 max-w-[150px] truncate">
                            {file.name}
                          </span>
                          <span className="text-[10px] text-neutral-400">({file.size})</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFile(file.id)}
                            className="p-0.5 text-neutral-400 hover:text-rose-600 cursor-pointer"
                            title="Xóa tệp này"
                          >
                            <span className="material-symbols-outlined text-sm">close</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Agreement and Submission */}
              <div className="bg-white border border-[#DDD8CE] rounded-2xl p-6 shadow-xs space-y-5">
                <div>
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={agreeTerms}
                      onChange={(e) => {
                        setAgreeTerms(e.target.checked)
                        if (validationErrors.agreeTerms) {
                          setValidationErrors((prev) => ({ ...prev, agreeTerms: null }))
                        }
                      }}
                      className="mt-0.5 rounded text-[#E46E2E] focus:ring-[#E46E2E] border-neutral-300"
                    />
                    <span className="text-xs text-neutral-600 leading-snug">
                      Tôi cam kết các thông tin phản ánh ở trên là đúng sự thật và cho phép đội ngũ hỗ trợ Nexus liên hệ qua Email / Số điện thoại để xác minh và khắc phục sự cố.
                    </span>
                  </label>
                  {validationErrors.agreeTerms && (
                    <p className="text-[11px] text-rose-600 mt-1 ml-6">{validationErrors.agreeTerms}</p>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-3 border-t border-neutral-100">
                  <div className="text-xs text-neutral-500 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-sm text-emerald-600">verified_user</span>
                    <span>Bảo mật dữ liệu tuân thủ chuẩn ISO-27001 & Quy chế sàn Nexus</span>
                  </div>

                  <div className="flex items-center gap-3 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={(e) => handleNavClick(e, '/notifications')}
                      className="w-1/2 sm:w-auto px-5 py-2.5 rounded-xl border border-neutral-300 font-semibold text-xs text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
                    >
                      Hủy bỏ
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-1/2 sm:w-auto px-6 py-2.5 rounded-xl bg-[#E46E2E] hover:bg-[#d05d1f] text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
                    >
                      {isSubmitting ? (
                        <>
                          <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>Đang gửi yêu cầu...</span>
                        </>
                      ) : (
                        <>
                          <span className="material-symbols-outlined text-sm">send</span>
                          <span>Gửi phiếu hỗ trợ</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </form>

            {/* Customer Support Ticket History Section (GET /api/v1/tickets) */}
            <section className="bg-white border border-[#DDD8CE] rounded-2xl p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#efeeea] pb-3">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-neutral-900 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#E46E2E]">history</span>
                    <span>Lịch sử phiếu hỗ trợ của bạn</span>
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Theo dõi tiến độ xử lý và trao đổi trực tiếp 2 chiều với chuyên viên Nexus.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={loadMyTickets}
                  disabled={isLoadingHistory}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#EAE6DF] bg-[#FDFBF7] hover:bg-[#efeeea] text-xs font-semibold text-neutral-700 transition-colors cursor-pointer"
                >
                  <span className={`material-symbols-outlined text-sm ${isLoadingHistory ? 'animate-spin' : ''}`}>
                    sync
                  </span>
                  <span>Làm mới</span>
                </button>
              </div>

              {isLoadingHistory ? (
                <div className="py-8 text-center text-xs text-neutral-500">
                  Đang đồng bộ danh sách phiếu hỗ trợ...
                </div>
              ) : historyError ? (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center justify-between gap-3">
                  <span>{historyError}</span>
                  <button
                    type="button"
                    onClick={loadMyTickets}
                    className="font-semibold underline cursor-pointer shrink-0"
                  >
                    Thử lại
                  </button>
                </div>
              ) : myTickets.length === 0 ? (
                <div className="py-8 text-center text-xs text-neutral-500">
                  Bạn chưa có phiếu yêu cầu hỗ trợ nào được ghi nhận trên hệ thống.
                </div>
              ) : (
                <div className="divide-y divide-[#efeeea]">
                  {myTickets.map((tck) => {
                    const statusCfg = STATUS_BADGE_MAP[String(tck.status || '').toUpperCase()] || STATUS_BADGE_MAP.OPEN
                    const priorityCfg = PRIORITY_BADGE_MAP[String(tck.priority || '').toUpperCase()] || PRIORITY_BADGE_MAP.MEDIUM
                    return (
                      <div
                        key={tck.ticketNumber || tck.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF9F5] px-2 rounded-xl transition-colors"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-neutral-900">
                              {tck.ticketNumber}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusCfg.className}`}>
                              {statusCfg.label}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${priorityCfg.className}`}>
                              {priorityCfg.label}
                            </span>
                          </div>
                          <div className="text-sm font-semibold text-neutral-900 truncate">
                            {tck.subject}
                          </div>
                          <div className="text-[11px] text-neutral-500 flex flex-wrap items-center gap-2">
                            <span>Danh mục: {tck.categoryLabel || tck.category}</span>
                            <span>•</span>
                            <span>Phụ trách: {tck.assignedTo === 'Unassigned' ? 'Chờ phân công' : tck.assignedTo}</span>
                            <span>•</span>
                            <span>{tck.date}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openTicketDetail(tck.ticketNumber || tck.id)}
                          className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold transition-colors cursor-pointer self-start sm:self-center"
                        >
                          <span className="material-symbols-outlined text-sm">forum</span>
                          <span>Xem &amp; Phản hồi</span>
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {renderFooter()}
    </div>
  )
}
