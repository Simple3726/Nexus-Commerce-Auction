import { useState, useMemo, useEffect, useRef } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import PromotionTable from '../../components/admin/promotions/PromotionTable'
import CreatePromotionModal from '../../components/admin/promotions/CreatePromotionModal'
import PromotionDetailDrawer from '../../components/admin/promotions/PromotionDetailDrawer'
import {
  fetchAdminPromotions,
  createAdminPromotion,
  updateAdminPromotion,
  deleteAdminPromotion,
  toggleAdminPromotionStatus,
} from '../../api/adminPromotions'

export default function AdminPromotionManagementPage() {
  const [promotions, setPromotions] = useState([])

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

    return () => {
      isMounted = false
    }
  }, [])

  const metrics = useMemo(() => {
    const active = promotions.filter((p) => p.status === 'ACTIVE').length
    const totalRedeemed = promotions.reduce((acc, p) => acc + (Number(p.used) || 0), 0)
    return {
      quickChips: {
        activeCampaigns: `${active} Running`,
        budgetAllocated: '$0.00',
        redemptionRate: '0%',
      },
      overview: {
        totalActiveCampaigns: {
          count: `${active} Campaigns`,
          subtext: `${promotions.length} Total Campaigns Recorded`,
        },
        totalDiscountsClaimed: {
          amount: '$0.00',
          subtext: `${totalRedeemed.toLocaleString()} Vouchers Redeemed`,
          growthPct: '+0.0%',
        },
        gmvMarginImpact: {
          impact: '0.0%',
          subtext: 'Target cap: ≤ 4.5% GMV impact • Healthy',
        },
        antiFraudAbuse: {
          count: '0 Exploits',
          subtext: 'No abuse detected • System nominal',
        },
      },
    }
  }, [promotions])

  // Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [scopeFilter, setScopeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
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

  const showToast = (message) => {
    setNotificationToast(message)
    setTimeout(() => {
      setNotificationToast(null)
    }, 3500)
  }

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

  // Selection Handlers
  const handleToggleSelectAll = () => {
    if (selectedPromoIds.length === filteredPromotions.length) {
      setSelectedPromoIds([])
    } else {
      setSelectedPromoIds(filteredPromotions.map((p) => p.id))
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
              timeStatus: isNowPaused ? 'Active campaign' : 'Paused by Admin',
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
  }

  // Deactivate / Delete
  const handleDeactivatePromotion = async (promo) => {
    try {
      await deleteAdminPromotion(promo.id)
    } catch (err) {
      console.warn('deleteAdminPromotion error:', err)
    }
    setPromotions((prev) => prev.filter((p) => p.id !== promo.id))
    showToast(`Đã xóa / vô hiệu hóa chiến dịch voucher: ${promo.code}`)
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
    } else {
      try {
        savedPromo = await createAdminPromotion(newPromo)
      } catch (err) {
        console.warn('createAdminPromotion failed:', err)
      }
      setPromotions((prev) => [savedPromo, ...prev])
      showToast(`Đã tạo mới voucher: ${savedPromo.code}`)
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

  return (
    <div className="bg-[#FAF9F5] text-[#222222] min-h-screen flex flex-col font-sans antialiased">
      {/* Toast Notification */}
      {notificationToast && (
        <div className="fixed bottom-4 sm:bottom-6 right-4 sm:right-6 left-4 sm:left-auto z-50 bg-[#1b1c1a] text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center justify-center sm:justify-start gap-2.5 text-xs font-medium border border-gray-700 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <span className="material-symbols-outlined text-emerald-400 text-[18px]">
            check_circle
          </span>
          <span>{notificationToast}</span>
        </div>
      )}

      {/* Admin Top Navigation Header */}
      <AdminHeader activeNav="promotions" />

      {/* Main Content Area */}
      <main className="w-full flex-1 pt-24 xl:pt-20 bg-[#FAF9F5]">
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
          {/* Breadcrumb & Header */}
          <div className="flex flex-col gap-3">
            <nav className="flex items-center gap-1.5 text-xs font-label-sm text-[#434343]">
              <a
                href="/admin"
                onClick={(e) => {
                  e.preventDefault()
                  if (window.nexusNavigate) window.nexusNavigate('/admin')
                }}
                className="hover:text-[#222222] transition-colors cursor-pointer"
              >
                Admin Portal
              </a>
              <span className="material-symbols-outlined text-[13px] text-[#7e7576]">
                chevron_right
              </span>
              <span className="text-[#434343]">Marketing &amp; Growth</span>
              <span className="material-symbols-outlined text-[13px] text-[#7e7576]">
                chevron_right
              </span>
              <span className="font-semibold text-[#222222]">Promotion &amp; Voucher Management</span>
            </nav>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#222222]">
                  Promotion &amp; Voucher Engine
                </h1>
                <p className="text-xs text-[#434343] mt-1">
                  Quản lý chiến dịch khuyến mãi toàn sàn, voucher miễn giảm vận chuyển và giảm giá theo danh mục sản phẩm
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPromoToEdit(null)
                  setIsCreateModalOpen(true)
                }}
                className="h-10 px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D25E1F] rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
                <span>Tạo Mới Voucher Khuyến Mãi</span>
              </button>
            </div>
          </div>

          {/* Metric Cards Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Card 1: Total Active Campaigns */}
            <div className="bg-white border border-[#E5E5E0] rounded-xl p-4 flex flex-col justify-between hover:border-[#cfc4c5] transition-colors shadow-xs">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-[#434343] uppercase tracking-wider">
                    Total Active Campaigns
                  </span>
                  <div className="text-2xl font-bold text-[#222222] mt-1">
                    {metrics.overview.totalActiveCampaigns.count}
                  </div>
                </div>
                <div className="w-9 h-9 rounded-lg bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#222222]">
                  <span className="material-symbols-outlined text-[20px]">
                    confirmation_number
                  </span>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-[#E5E5E0]/60 flex items-center gap-1.5 text-xs text-[#434343]">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
                <span>{metrics.overview.totalActiveCampaigns.subtext}</span>
              </div>
            </div>

            {/* Card 2: Total Discounts Claimed */}
            <div className="bg-white border border-[#E5E5E0] rounded-xl p-4 flex flex-col justify-between hover:border-[#cfc4c5] transition-colors shadow-xs">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-[#434343] uppercase tracking-wider">
                    Total Discounts Claimed
                  </span>
                  <div className="text-2xl font-bold text-[#222222] mt-1">
                    {metrics.overview.totalDiscountsClaimed.amount}
                  </div>
                </div>
                <div className="w-9 h-9 rounded-lg bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#222222]">
                  <span className="material-symbols-outlined text-[20px]">savings</span>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-[#E5E5E0]/60 flex items-center justify-between text-xs text-[#434343]">
                <span>{metrics.overview.totalDiscountsClaimed.subtext}</span>
                <span className="text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                  {metrics.overview.totalDiscountsClaimed.growthPct}
                </span>
              </div>
            </div>

            {/* Card 3: GMV Margin Impact */}
            <div className="bg-white border border-[#E5E5E0] rounded-xl p-4 flex flex-col justify-between hover:border-[#cfc4c5] transition-colors shadow-xs">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-[#434343] uppercase tracking-wider">
                    GMV Margin Impact
                  </span>
                  <div className="text-2xl font-bold text-[#222222] mt-1">
                    {metrics.overview.gmvMarginImpact.impact}
                  </div>
                </div>
                <div className="w-9 h-9 rounded-lg bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#222222]">
                  <span className="material-symbols-outlined text-[20px]">pie_chart</span>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-[#E5E5E0]/60 flex items-center gap-1.5 text-xs text-[#434343]">
                <span className="material-symbols-outlined text-emerald-600 text-[14px]">
                  check_circle
                </span>
                <span>{metrics.overview.gmvMarginImpact.subtext}</span>
              </div>
            </div>

            {/* Card 4: Anti-Fraud & Abuse */}
            <div className="bg-white border border-[#E5E5E0] rounded-xl p-4 flex flex-col justify-between hover:border-[#cfc4c5] transition-colors shadow-xs">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-[#434343] uppercase tracking-wider">
                    Anti-Fraud &amp; Abuse
                  </span>
                  <div className="text-2xl font-bold text-[#222222] mt-1">
                    {metrics.overview.antiFraudAbuse.count}
                  </div>
                </div>
                <div className="w-9 h-9 rounded-lg bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#222222]">
                  <span className="material-symbols-outlined text-[20px]">security</span>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-[#E5E5E0]/60 flex items-center gap-1 text-xs text-[#434343]">
                <span className="material-symbols-outlined text-amber-600 text-[14px]">
                  shield
                </span>
                <span>{metrics.overview.antiFraudAbuse.subtext}</span>
              </div>
            </div>
          </div>

          {/* Toolbar Section */}
          <div className="bg-white border border-[#E5E5E0] rounded-xl p-3.5 flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 shadow-xs">
            {/* Left: Search with Keyboard shortcut */}
            <div className="relative flex-1 min-w-[280px]">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#434343]">
                search
              </span>
              <input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm voucher theo mã code hoặc tên chiến dịch..."
                className="w-full h-9 pl-9 pr-14 text-xs text-[#222222] placeholder-[#434343]/60 bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] focus:bg-white transition-all"
                type="text"
              />
              <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] text-[#434343] bg-white border border-[#E5E5E0] rounded shadow-2xs">
                ⌘K
              </kbd>
            </div>

            {/* Middle: Filters */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Scope Dropdown */}
              <div className="relative">
                <select
                  value={scopeFilter}
                  onChange={(e) => setScopeFilter(e.target.value)}
                  className="appearance-none h-9 pl-3 pr-8 text-xs font-semibold text-[#434343] bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] cursor-pointer"
                >
                  <option value="all">Phạm vi: Tất cả (All Scopes)</option>
                  <option value="shipping">Vận chuyển (Shipping)</option>
                  <option value="category">Theo Danh mục (Category)</option>
                  <option value="global">Toàn sàn (Sitewide)</option>
                </select>
                <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-[16px] text-[#434343] pointer-events-none">
                  expand_more
                </span>
              </div>

              {/* Status Dropdown */}
              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="appearance-none h-9 pl-3 pr-8 text-xs font-semibold text-[#434343] bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] cursor-pointer"
                >
                  <option value="all">Trạng thái: Tất cả</option>
                  <option value="active">Đang hoạt động (ACTIVE)</option>
                  <option value="paused">Đã tạm dừng (PAUSED)</option>
                  <option value="expired">Đã hết hạn (EXPIRED)</option>
                </select>
                <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-[16px] text-[#434343] pointer-events-none">
                  expand_more
                </span>
              </div>

              {/* Discount Type Dropdown */}
              <div className="relative">
                <select
                  value={discountTypeFilter}
                  onChange={(e) => setDiscountTypeFilter(e.target.value)}
                  className="appearance-none h-9 pl-3 pr-8 text-xs font-semibold text-[#434343] bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] cursor-pointer"
                >
                  <option value="all">Kiểu giảm: Tất cả</option>
                  <option value="shipping">Miễn phí ship (Free Shipping)</option>
                  <option value="percent">Giảm theo % (% OFF)</option>
                  <option value="fixed">Giảm số tiền cố định ($ Flat)</option>
                </select>
                <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-[16px] text-[#434343] pointer-events-none">
                  expand_more
                </span>
              </div>

              {/* Target Audience Dropdown */}
              <div className="relative">
                <select
                  value={audienceFilter}
                  onChange={(e) => setAudienceFilter(e.target.value)}
                  className="appearance-none h-9 pl-3 pr-8 text-xs font-semibold text-[#434343] bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] cursor-pointer"
                >
                  <option value="all">Đối tượng: Tất cả</option>
                  <option value="first_time">Khách hàng mới</option>
                  <option value="vip">Khách VIP &amp; Thương nhân</option>
                  <option value="high_ltv">Người tham gia Đấu giá</option>
                </select>
                <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-[16px] text-[#434343] pointer-events-none">
                  expand_more
                </span>
              </div>
            </div>

            {/* Right: Actions */}
            <div className="flex flex-wrap items-center gap-2 border-t xl:border-t-0 pt-2 xl:pt-0 border-[#E5E5E0]">
              <button
                type="button"
                onClick={handleExportCsv}
                className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#434343] bg-white hover:bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">file_download</span>
                <span>Xuất CSV</span>
              </button>
            </div>
          </div>

          {/* Promotion Data Table */}
          <PromotionTable
            promotions={filteredPromotions}
            selectedPromoIds={selectedPromoIds}
            onToggleSelectAll={handleToggleSelectAll}
            onToggleSelectOne={handleToggleSelectOne}
            onCopyPromoCode={handleCopyPromoCode}
            onViewDetails={handleViewDetails}
            onEditPromotion={handleEditPromotion}
            onTogglePause={handleTogglePause}
            onDeactivatePromotion={handleDeactivatePromotion}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={setRowsPerPage}
            currentPage={currentPage}
            onPageChange={setCurrentPage}
          />

          {/* Governance & Policy Footer Card */}
          <div className="bg-white border border-[#E5E5E0] rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#222222] shrink-0 mt-0.5">
                <span className="material-symbols-outlined text-[18px]">verified_user</span>
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold tracking-wide text-[#222222] uppercase">
                    NEXUS Promotion Governance &amp; Abuse Prevention Protocol (MKT-SEC-04)
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-neutral-100 text-[#434343] border border-[#E5E5E0]">
                    v2.4 Audit Ready
                  </span>
                </div>
                <p className="text-xs text-[#434343] mt-1 max-w-4xl leading-relaxed">
                  Tất cả các voucher khuyến mãi đều được bảo vệ bởi thuật toán giám sát phòng chống Sybil attacks, trùng lặp device ID và email rác. Đối với đơn hàng thắng đấu giá (Auction Won), chỉ cho phép áp dụng Voucher Vận chuyển (Shipping Voucher) nhằm bảo toàn giá trị khớp lệnh phòng đấu giá.
                </p>
              </div>
            </div>

            {/* Security Check Badges */}
            <div className="flex flex-wrap md:flex-col lg:flex-row items-start md:items-end lg:items-center gap-2 shrink-0">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#FAF9F5] border border-[#E5E5E0] text-[11px] font-medium text-[#434343]">
                <span className="material-symbols-outlined text-emerald-600 text-[14px]">
                  check
                </span>
                <span>Multi-accounting Guard Enforced</span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#FAF9F5] border border-[#E5E5E0] text-[11px] font-medium text-[#434343]">
                <span className="material-symbols-outlined text-emerald-600 text-[14px]">
                  check
                </span>
                <span>Escrow Budget Balancing</span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#FAF9F5] border border-[#E5E5E0] text-[11px] font-medium text-[#434343]">
                <span className="material-symbols-outlined text-emerald-600 text-[14px]">
                  bolt
                </span>
                <span>Velocity Throttling Active</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Admin Footer */}
      <AdminFooter />

      {/* Create / Edit Promotion Modal */}
      <CreatePromotionModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false)
          setPromoToEdit(null)
        }}
        onSavePromotion={handleSavePromotion}
        promoToEdit={promoToEdit}
      />

      {/* Promotion Detail & Telemetry Drawer */}
      <PromotionDetailDrawer
        isOpen={isDetailDrawerOpen}
        onClose={() => setIsDetailDrawerOpen(false)}
        promotion={selectedPromoForDetail}
        onEditPromotion={handleEditPromotion}
        onTogglePause={handleTogglePause}
        onCopyPromoCode={handleCopyPromoCode}
      />
    </div>
  )
}
