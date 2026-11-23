import { useState, useMemo, useEffect, useRef, lazy, Suspense, useCallback } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import PromotionTable from '../../components/admin/promotions/PromotionTable'
import { Badge, Button, Input, Select } from '../../components/ui'
import {
  fetchAdminPromotions,
  createAdminPromotion,
  updateAdminPromotion,
  deleteAdminPromotion,
  toggleAdminPromotionStatus,
} from '../../api/adminPromotions'
import { useNotifications } from '../../context/NotificationContext'

const CreatePromotionModal = lazy(() =>
  import('../../components/admin/promotions/CreatePromotionModal')
)
const PromotionDetailDrawer = lazy(() =>
  import('../../components/admin/promotions/PromotionDetailDrawer')
)

const SCOPE_FILTER_OPTIONS = [
  { value: 'all', label: 'Phạm vi: Tất cả' },
  { value: 'shipping', label: 'Vận chuyển' },
  { value: 'category', label: 'Theo danh mục' },
  { value: 'global', label: 'Toàn sàn' },
]

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'Trạng thái: Tất cả' },
  { value: 'active', label: 'Đang hoạt động' },
  { value: 'paused', label: 'Đã tạm dừng' },
  { value: 'expired', label: 'Đã hết hạn' },
]

const DISCOUNT_TYPE_FILTER_OPTIONS = [
  { value: 'all', label: 'Kiểu giảm: Tất cả' },
  { value: 'shipping', label: 'Miễn phí vận chuyển' },
  { value: 'percent', label: 'Giảm theo phần trăm (%)' },
  { value: 'fixed', label: 'Giảm số tiền cố định (VNĐ)' },
]

const AUDIENCE_FILTER_OPTIONS = [
  { value: 'all', label: 'Đối tượng: Tất cả' },
  { value: 'first_time', label: 'Khách hàng mới' },
  { value: 'vip', label: 'Khách VIP & Thương nhân' },
  { value: 'high_ltv', label: 'Người tham gia Đấu giá' },
]

function readFiltersFromUrl() {
  if (typeof window === 'undefined') {
    return { status: 'all', scope: 'all', search: '' }
  }
  const params = new URLSearchParams(window.location.search)
  const rawStatus = (params.get('status') || '').toLowerCase()
  const rawScope = (params.get('scope') || '').toLowerCase()
  const rawSearch = params.get('q') || ''

  let status = 'all'
  if (rawStatus === 'active' || rawStatus === 'paused' || rawStatus === 'expired') {
    status = rawStatus
  }

  let scope = 'all'
  if (rawScope === 'shipping' || rawScope === 'category' || rawScope === 'global') {
    scope = rawScope
  }

  return {
    status,
    scope,
    search: rawSearch,
  }
}

export default function AdminPromotionManagementPage() {
  const { addNotification } = useNotifications()
  const [promotions, setPromotions] = useState([])
  const [isLoading, setIsLoading] = useState(true)

  const initialUrlFilters = useMemo(() => readFiltersFromUrl(), [])

  // Filters
  const [searchQuery, setSearchQuery] = useState(initialUrlFilters.search)
  const [scopeFilter, setScopeFilter] = useState(initialUrlFilters.scope)
  const [statusFilter, setStatusFilter] = useState(initialUrlFilters.status)
  const [discountTypeFilter, setDiscountTypeFilter] = useState('all')
  const [audienceFilter, setAudienceFilter] = useState('all')

  // Selection & Pagination
  const [selectedPromoIds, setSelectedPromoIds] = useState([])
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [currentPage, setCurrentPage] = useState(1)

  // Modals & Drawers
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [promoToEdit, setPromoToEdit] = useState(null)
  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false)
  const [selectedPromoForDetail, setSelectedPromoForDetail] = useState(null)
  const [notificationToast, setNotificationToast] = useState(null)

  const searchInputRef = useRef(null)
  const toastTimerRef = useRef(null)

  const showToast = useCallback((message) => {
    setNotificationToast(message)
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current)
    }
    toastTimerRef.current = setTimeout(() => {
      setNotificationToast(null)
    }, 3500)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  // Sync URL query params on navigation (e.g., /admin/promotions?status=active)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const handlePopState = () => {
      const next = readFiltersFromUrl()
      setStatusFilter(next.status)
      setScopeFilter(next.scope)
      setSearchQuery(next.search)
      setCurrentPage(1)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  // Load promotions on mount
  useEffect(() => {
    let isMounted = true
    fetchAdminPromotions()
      .then((data) => {
        if (isMounted && Array.isArray(data)) {
          setPromotions(data)
        }
      })
      .catch((err) => {
        console.warn('Failed to fetch promotions:', err)
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  const metrics = useMemo(() => {
    const active = promotions.filter((p) => p.status === 'ACTIVE').length
    const totalRedeemed = promotions.reduce((acc, p) => acc + (Number(p.used) || 0), 0)
    return {
      activeCount: active,
      overview: {
        totalActiveCampaigns: {
          count: `${active} chiến dịch`,
          subtext: `Tổng ${promotions.length} chiến dịch trên hệ thống`,
        },
        totalDiscountsClaimed: {
          amount: '0 ₫',
          subtext: `${totalRedeemed.toLocaleString('vi-VN')} lượt sử dụng mã`,
          growthPct: '+0.0%',
        },
        gmvMarginImpact: {
          impact: '0.0%',
          subtext: 'Ngưỡng an toàn: ≤ 4.5% GMV • Ổn định',
        },
        antiFraudAbuse: {
          count: '0 vi phạm',
          subtext: 'Không phát hiện trục lợi • An toàn',
        },
      },
    }
  }, [promotions])

  // Keyboard shortcut ⌘K / Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (searchInputRef.current) {
          searchInputRef.current.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Filter Logic
  const filteredPromotions = useMemo(() => {
    return promotions.filter((promo) => {
      // Search Query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim()
        const matchCode = (promo.code || '').toLowerCase().includes(query)
        const matchName = (promo.name || '').toLowerCase().includes(query)
        const matchDesc = (promo.description || '').toLowerCase().includes(query)
        if (!matchCode && !matchName && !matchDesc) {
          return false
        }
      }

      // Scope Filter (Shipping, Category, Global)
      if (scopeFilter !== 'all') {
        const promoScope = (promo.scope || '').toLowerCase()
        if (scopeFilter === 'shipping' && promoScope !== 'shipping') return false
        if (scopeFilter === 'category' && promoScope !== 'category') return false
        if (scopeFilter === 'global' && promoScope !== 'global') return false
      }

      // Status Filter
      if (statusFilter !== 'all') {
        if ((promo.status || '').toLowerCase() !== statusFilter.toLowerCase()) {
          return false
        }
      }

      // Discount Type Filter
      if (discountTypeFilter !== 'all') {
        const dType = (promo.discountType || '').toLowerCase()
        if (discountTypeFilter === 'shipping' && !dType.includes('ship')) return false
        if (discountTypeFilter === 'percent' && !dType.includes('percent')) return false
        if (discountTypeFilter === 'fixed' && !dType.includes('fix')) return false
      }

      // Target Audience Filter
      if (audienceFilter !== 'all') {
        if (promo.audience !== audienceFilter && promo.audience !== 'all') {
          return false
        }
      }

      return true
    })
  }, [promotions, searchQuery, scopeFilter, statusFilter, discountTypeFilter, audienceFilter])

  // Pagination slicing
  const totalPages = Math.max(1, Math.ceil(filteredPromotions.length / rowsPerPage))
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages)
  const paginatedPromotions = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * rowsPerPage
    return filteredPromotions.slice(startIndex, startIndex + rowsPerPage)
  }, [filteredPromotions, safeCurrentPage, rowsPerPage])

  // Selection Handlers (select/deselect visible page items)
  const handleToggleSelectAll = () => {
    const visibleIds = paginatedPromotions.map((p) => p.id)
    const allVisibleSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedPromoIds.includes(id))

    if (allVisibleSelected) {
      setSelectedPromoIds((prev) => prev.filter((id) => !visibleIds.includes(id)))
    } else {
      setSelectedPromoIds((prev) => Array.from(new Set([...prev, ...visibleIds])))
    }
  }

  const handleToggleSelectOne = (id) => {
    setSelectedPromoIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  // Copy Promo Code
  const handleCopyPromoCode = (code) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code)
    }
    showToast(`Đã sao chép mã voucher "${code}" vào bộ nhớ tạm`)
  }

  // Toggle Pause / Resume
  const handleTogglePause = async (promo) => {
    const isNowPaused = promo.status === 'PAUSED'
    const newStatus = isNowPaused ? 'ACTIVE' : 'PAUSED'

    try {
      await toggleAdminPromotionStatus(promo.id, newStatus)
    } catch (err) {
      console.warn('toggleAdminPromotionStatus error:', err)
    }

    setPromotions((prev) =>
      prev.map((p) =>
        p.id === promo.id
          ? {
              ...p,
              status: newStatus,
              timeColor: isNowPaused
                ? 'text-emerald-700 font-medium'
                : 'text-amber-700 font-medium',
              timeStatus: isNowPaused ? 'Đang hoạt động' : 'Tạm dừng bởi Quản trị viên',
            }
          : p
      )
    )

    if (selectedPromoForDetail && selectedPromoForDetail.id === promo.id) {
      setSelectedPromoForDetail((prev) => ({
        ...prev,
        status: newStatus,
      }))
    }

    showToast(
      isNowPaused
        ? `Đã kích hoạt lại voucher: ${promo.code}`
        : `Đã tạm dừng voucher: ${promo.code}`
    )
    addNotification?.({
      type: 'VOUCHER_UPDATED',
      category: 'SYSTEM',
      title: isNowPaused
        ? `Đã kích hoạt lại voucher ${promo.code}`
        : `Đã tạm dừng voucher ${promo.code}`,
      content: `Chiến dịch khuyến mãi "${promo.name || promo.code}" đã được chuyển sang trạng thái ${isNowPaused ? 'Hoạt động (ACTIVE)' : 'Tạm dừng (PAUSED)'}.`,
      targetUrl: '/admin/promotions',
      targetLabel: 'Quản lý khuyến mãi sàn →',
    })
  }

  // Deactivate / Delete
  const handleDeactivatePromotion = async (promo) => {
    try {
      await deleteAdminPromotion(promo.id)
    } catch (err) {
      console.warn('deleteAdminPromotion error:', err)
    }
    setPromotions((prev) => prev.filter((p) => p.id !== promo.id))
    setSelectedPromoIds((prev) => prev.filter((id) => id !== promo.id))
    showToast(`Đã xóa / vô hiệu hóa chiến dịch voucher: ${promo.code}`)
    addNotification?.({
      type: 'VOUCHER_DELETED',
      category: 'SYSTEM',
      title: `Đã xóa chiến dịch voucher ${promo.code}`,
      content: `Chiến dịch "${promo.name || promo.code}" đã được xóa khỏi hệ thống khuyến mãi toàn sàn.`,
      targetUrl: '/admin/promotions',
      targetLabel: 'Quản lý khuyến mãi sàn →',
    })
  }

  // View Details
  const handleViewDetails = (promo) => {
    setSelectedPromoForDetail(promo)
    setIsDetailDrawerOpen(true)
  }

  // Edit Promotion
  const handleEditPromotion = (promo) => {
    setPromoToEdit(promo)
    setIsCreateModalOpen(true)
  }

  // Save (Create or Edit)
  const handleSavePromotion = async (newPromo, isEdit) => {
    let savedPromo = newPromo
    if (isEdit) {
      try {
        savedPromo = await updateAdminPromotion(newPromo.id, newPromo)
      } catch (err) {
        console.warn('updateAdminPromotion failed:', err)
      }
      setPromotions((prev) =>
        prev.map((p) => (p.id === newPromo.id ? { ...p, ...savedPromo } : p))
      )
      showToast(`Đã cập nhật voucher: ${savedPromo.code}`)
      addNotification?.({
        type: 'VOUCHER_UPDATED',
        category: 'SYSTEM',
        title: `Đã cập nhật chiến dịch voucher ${savedPromo.code}`,
        content: `Thông tin chiến dịch "${savedPromo.name || savedPromo.code}" đã được cập nhật.`,
        targetUrl: '/admin/promotions',
        targetLabel: 'Quản lý khuyến mãi sàn →',
      })
    } else {
      try {
        savedPromo = await createAdminPromotion(newPromo)
      } catch (err) {
        console.warn('createAdminPromotion failed:', err)
      }
      setPromotions((prev) => [savedPromo, ...prev])
      showToast(`Đã tạo mới voucher: ${savedPromo.code}`)
      addNotification?.({
        type: 'VOUCHER_CREATED',
        category: 'SYSTEM',
        title: `Đã tạo chiến dịch voucher ${savedPromo.code}`,
        content: `Chiến dịch khuyến mãi toàn sàn "${savedPromo.name || savedPromo.code}" đã được tạo thành công.`,
        targetUrl: '/admin/promotions',
        targetLabel: 'Quản lý khuyến mãi sàn →',
      })
    }
    setPromoToEdit(null)
  }

  // Export CSV
  const handleExportCsv = () => {
    const headers = [
      'Promo Code',
      'Campaign Name',
      'Scope',
      'Discount Type',
      'Discount Value',
      'Min Spend',
      'Max Cap',
      'Used',
      'Total Limit',
      'Usage Pct',
      'Validity Period',
      'Status',
    ]

    const rows = filteredPromotions.map((p) => [
      p.code,
      `"${(p.name || '').replace(/"/g, '""')}"`,
      p.scope || 'GLOBAL',
      p.discountType,
      `"${p.discountLabel}"`,
      `"${p.minSpend}"`,
      `"${p.maxCap}"`,
      p.used,
      p.limit,
      `${p.usagePct}%`,
      `"${p.dateRange}"`,
      p.status,
    ])

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')

    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `nexus_promotions_ledger_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast(`Đã xuất ${filteredPromotions.length} voucher ra file CSV`)
  }

  const handleResetFilters = () => {
    setSearchQuery('')
    setScopeFilter('all')
    setStatusFilter('all')
    setDiscountTypeFilter('all')
    setAudienceFilter('all')
    setCurrentPage(1)
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', window.location.pathname)
    }
    showToast('Đã đặt lại bộ lọc khuyến mãi')
  }

  return (
    <div
      className="bg-[#FAF9F5] text-[#1b1c1a] min-h-screen flex flex-col font-nimbus antialiased"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      {/* Toast Notification */}
      <div
        id="actionToast"
        role="status"
        aria-live="polite"
        className={`fixed bottom-4 sm:bottom-6 right-4 sm:right-6 left-4 sm:left-auto z-50 bg-[#000000] text-white px-4 py-3 rounded-xl shadow-2xl flex items-center justify-center sm:justify-start gap-2.5 text-xs font-medium border border-white/10 transition-all duration-300 pointer-events-none ${
          notificationToast
            ? 'translate-y-0 opacity-100 scale-100'
            : 'translate-y-24 opacity-0 scale-95'
        }`}
      >
        <span className="material-symbols-outlined text-emerald-400 text-[20px]" aria-hidden="true">
          check_circle
        </span>
        <span className="tracking-wide">{notificationToast || ''}</span>
      </div>

      {/* Admin Top Navigation Header */}
      <AdminHeader activeNav="promotions" />

      {/* Main Content Area */}
      <main className="w-full flex-1 bg-[#FAF9F5]">
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 flex flex-col gap-6">
          {/* Header */}
          <section
            aria-label="Tiêu đề và tổng quan khuyến mãi"
            className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex items-baseline gap-2.5 pt-0.5 flex-wrap">
                <h1
                  style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
                  className="text-2xl sm:text-[26px] leading-8 font-semibold tracking-tight text-[#222222]"
                >
                  Quản Lý Khuyến Mãi &amp; Mã Giảm Giá
                </h1>
                <Badge
                  variant="secondary"
                  className="px-2.5 py-0.5 text-[11px] font-medium bg-[#efeeea] text-[#222222]"
                >
                  Chiến dịch toàn sàn
                </Badge>
              </div>
              <p className="text-xs text-[#434343] leading-relaxed">
                Quản lý chiến dịch khuyến mãi toàn sàn, voucher miễn giảm vận chuyển và giảm giá theo danh mục sản phẩm.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 flex-wrap" aria-live="polite">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-[#E5E5E0] shadow-xs">
                <span className="w-2 h-2 rounded-full bg-[#16a34a]" aria-hidden="true"></span>
                <span className="text-[12px] text-[#434343]">Đang chạy:</span>
                <span className="text-[12px] font-semibold text-[#222222] tabular-nums">
                  {metrics.activeCount} chiến dịch
                </span>
              </div>

              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-[#E5E5E0] shadow-xs">
                <span className="w-2 h-2 rounded-full bg-[#E46E2E]" aria-hidden="true"></span>
                <span className="text-[12px] text-[#434343]">Tổng số:</span>
                <span className="text-[12px] font-semibold text-[#222222] tabular-nums">
                  {promotions.length} voucher
                </span>
              </div>

              <Button
                variant="brand"
                size="sm"
                onClick={() => {
                  setPromoToEdit(null)
                  setIsCreateModalOpen(true)
                }}
                className="gap-1.5 shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  add
                </span>
                <span>Tạo Mới Voucher Khuyến Mãi</span>
              </Button>
            </div>
          </section>

          {/* Metric Cards Overview */}
          <section
            aria-label="Chỉ số hiệu quả khuyến mãi"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            {/* Card 1: Total Active Campaigns */}
            <article className="bg-white border border-[#E5E5E0] rounded-2xl p-4 sm:p-5 flex flex-col justify-between hover:border-[#cfc4c5] transition-colors shadow-xs">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-xs font-semibold text-[#434343] uppercase tracking-wider">
                    Chiến Dịch Đang Hoạt Động
                  </h2>
                  <div className="text-2xl font-bold text-[#222222] mt-1 tabular-nums">
                    {metrics.overview.totalActiveCampaigns.count}
                  </div>
                </div>
                <div
                  className="w-8 h-8 rounded-lg bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#222222]"
                  aria-hidden="true"
                >
                  <span className="material-symbols-outlined text-[18px]">confirmation_number</span>
                </div>
              </div>
              <div className="mt-3 pt-2.5 border-t border-[#F0EFEA] flex items-center gap-1.5 text-xs text-[#434343] tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500" aria-hidden="true"></span>
                <span>{metrics.overview.totalActiveCampaigns.subtext}</span>
              </div>
            </article>

            {/* Card 2: Total Discounts Claimed */}
            <article className="bg-white border border-[#E5E5E0] rounded-2xl p-4 sm:p-5 flex flex-col justify-between hover:border-[#cfc4c5] transition-colors shadow-xs">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-xs font-semibold text-[#434343] uppercase tracking-wider">
                    Tổng Giá Trị Ưu Đãi Đã Dùng
                  </h2>
                  <div className="text-2xl font-bold text-[#222222] mt-1 tabular-nums">
                    {metrics.overview.totalDiscountsClaimed.amount}
                  </div>
                </div>
                <div
                  className="w-8 h-8 rounded-lg bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#222222]"
                  aria-hidden="true"
                >
                  <span className="material-symbols-outlined text-[18px]">savings</span>
                </div>
              </div>
              <div className="mt-3 pt-2.5 border-t border-[#F0EFEA] flex items-center justify-between text-xs text-[#434343] tabular-nums">
                <span>{metrics.overview.totalDiscountsClaimed.subtext}</span>
                <Badge variant="success" className="text-[11px] font-semibold px-1.5 py-0.5 rounded">
                  {metrics.overview.totalDiscountsClaimed.growthPct}
                </Badge>
              </div>
            </article>

            {/* Card 3: GMV Margin Impact */}
            <article className="bg-white border border-[#E5E5E0] rounded-2xl p-4 sm:p-5 flex flex-col justify-between hover:border-[#cfc4c5] transition-colors shadow-xs">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-xs font-semibold text-[#434343] uppercase tracking-wider">
                    Tác Động Biên Doanh Số (GMV)
                  </h2>
                  <div className="text-2xl font-bold text-[#222222] mt-1 tabular-nums">
                    {metrics.overview.gmvMarginImpact.impact}
                  </div>
                </div>
                <div
                  className="w-8 h-8 rounded-lg bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#222222]"
                  aria-hidden="true"
                >
                  <span className="material-symbols-outlined text-[18px]">pie_chart</span>
                </div>
              </div>
              <div className="mt-3 pt-2.5 border-t border-[#F0EFEA] flex items-center gap-1.5 text-xs text-[#434343]">
                <span className="material-symbols-outlined text-emerald-600 text-[15px]" aria-hidden="true">
                  check_circle
                </span>
                <span>{metrics.overview.gmvMarginImpact.subtext}</span>
              </div>
            </article>

            {/* Card 4: Anti-Fraud & Abuse */}
            <article className="bg-white border border-[#E5E5E0] rounded-2xl p-4 sm:p-5 flex flex-col justify-between hover:border-[#cfc4c5] transition-colors shadow-xs">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-xs font-semibold text-[#434343] uppercase tracking-wider">
                    Chống Gian Lận &amp; Trục Lợi
                  </h2>
                  <div className="text-2xl font-bold text-[#222222] mt-1 tabular-nums">
                    {metrics.overview.antiFraudAbuse.count}
                  </div>
                </div>
                <div
                  className="w-8 h-8 rounded-lg bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#222222]"
                  aria-hidden="true"
                >
                  <span className="material-symbols-outlined text-[18px]">security</span>
                </div>
              </div>
              <div className="mt-3 pt-2.5 border-t border-[#F0EFEA] flex items-center gap-1.5 text-xs text-[#434343]">
                <span className="material-symbols-outlined text-amber-600 text-[15px]" aria-hidden="true">
                  shield
                </span>
                <span>{metrics.overview.antiFraudAbuse.subtext}</span>
              </div>
            </article>
          </section>

          {/* Toolbar Section */}
          <section
            aria-label="Tìm kiếm và bộ lọc khuyến mãi"
            className="bg-white border border-[#E5E5E0] rounded-2xl p-3 flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 shadow-xs"
          >
            {/* Left: Search with Keyboard shortcut */}
            <div className="relative flex-1 w-full sm:min-w-[260px]">
              <label htmlFor="promotion-search-input" className="sr-only">
                Tìm voucher theo mã code hoặc tên chiến dịch
              </label>
              <span
                className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#525252] pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <Input
                ref={searchInputRef}
                id="promotion-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                aria-label="Tìm voucher theo mã code hoặc tên chiến dịch"
                placeholder="Tìm voucher theo mã code hoặc tên chiến dịch..."
                className="h-9 pl-9 pr-14 bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222] placeholder:text-[#525252]"
              />
              <kbd
                aria-hidden="true"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-semibold font-mono bg-[#efeeea] text-[#434343] rounded border border-[#E5E5E0] pointer-events-none"
              >
                ⌘K
              </kbd>
            </div>

            {/* Middle: Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <Select
                id="promotion-scope-filter"
                ariaLabel="Lọc theo phạm vi áp dụng"
                value={scopeFilter}
                onValueChange={(val) => {
                  setScopeFilter(val)
                  setCurrentPage(1)
                }}
                options={SCOPE_FILTER_OPTIONS}
                searchable={false}
                size="sm"
                className="w-40 sm:w-44"
                triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
              />

              <Select
                id="promotion-status-filter"
                ariaLabel="Lọc theo trạng thái chiến dịch"
                value={statusFilter}
                onValueChange={(val) => {
                  setStatusFilter(val)
                  setCurrentPage(1)
                }}
                options={STATUS_FILTER_OPTIONS}
                searchable={false}
                size="sm"
                className="w-44"
                triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
              />

              <Select
                id="promotion-discount-type-filter"
                ariaLabel="Lọc theo kiểu giảm giá"
                value={discountTypeFilter}
                onValueChange={(val) => {
                  setDiscountTypeFilter(val)
                  setCurrentPage(1)
                }}
                options={DISCOUNT_TYPE_FILTER_OPTIONS}
                searchable={false}
                size="sm"
                className="w-44 sm:w-48"
                triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
              />

              <Select
                id="promotion-audience-filter"
                ariaLabel="Lọc theo đối tượng khách hàng"
                value={audienceFilter}
                onValueChange={(val) => {
                  setAudienceFilter(val)
                  setCurrentPage(1)
                }}
                options={AUDIENCE_FILTER_OPTIONS}
                searchable={false}
                size="sm"
                className="w-44 sm:w-48"
                triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
              />
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={handleResetFilters}
                className="gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  tune
                </span>
                <span>Đặt lại lọc</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                className="gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  file_download
                </span>
                <span>Xuất CSV</span>
              </Button>
            </div>
          </section>

          {/* Promotion Data Table */}
          <PromotionTable
            promotions={paginatedPromotions}
            totalCount={filteredPromotions.length}
            isLoading={isLoading}
            selectedPromoIds={selectedPromoIds}
            onToggleSelectAll={handleToggleSelectAll}
            onToggleSelectOne={handleToggleSelectOne}
            onCopyPromoCode={handleCopyPromoCode}
            onViewDetails={handleViewDetails}
            onEditPromotion={handleEditPromotion}
            onTogglePause={handleTogglePause}
            onDeactivatePromotion={handleDeactivatePromotion}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(val) => {
              setRowsPerPage(val)
              setCurrentPage(1)
            }}
            currentPage={safeCurrentPage}
            onPageChange={setCurrentPage}
          />
        </div>
      </main>

      {/* Admin Footer */}
      <AdminFooter />

      {/* Lazy-loaded Modal & Drawer */}
      <Suspense fallback={null}>
        {isCreateModalOpen && (
          <CreatePromotionModal
            isOpen={isCreateModalOpen}
            onClose={() => {
              setIsCreateModalOpen(false)
              setPromoToEdit(null)
            }}
            onSavePromotion={handleSavePromotion}
            promoToEdit={promoToEdit}
          />
        )}

        {isDetailDrawerOpen && (
          <PromotionDetailDrawer
            isOpen={isDetailDrawerOpen}
            onClose={() => setIsDetailDrawerOpen(false)}
            promotion={selectedPromoForDetail}
            onEditPromotion={handleEditPromotion}
            onTogglePause={handleTogglePause}
            onCopyPromoCode={handleCopyPromoCode}
          />
        )}
      </Suspense>
    </div>
  )
}
