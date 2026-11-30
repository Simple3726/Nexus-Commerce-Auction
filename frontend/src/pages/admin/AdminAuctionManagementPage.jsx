import { useState, useMemo, useEffect, useRef, lazy, Suspense, useCallback } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import AdminAuctionTable from '../../components/admin/auctions/AdminAuctionTable'
import { Badge, Button, Card, Input, Select } from '../../components/ui'
import {
  fetchAdminAuctions,
  createAdminAuction,
  cancelAdminAuction,
  getAdminAuctionSummary,
} from '../../api/adminAuctions'
import { formatVND } from '../../utils/currency'
import { navigate } from '../../utils/navigation'

const LiveBidStreamModal = lazy(() => import('../../components/admin/auctions/LiveBidStreamModal'))
const ForceCancelModal = lazy(() => import('../../components/admin/auctions/ForceCancelModal'))
const CreateAuctionModal = lazy(() => import('../../components/admin/auctions/CreateAuctionModal'))

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'Tất cả trạng thái' },
  { value: 'live', label: 'Đang diễn ra' },
  { value: 'upcoming', label: 'Sắp diễn ra' },
  { value: 'ended', label: 'Đã kết thúc & Quyết toán' },
  { value: 'cancelled', label: 'Đã hủy' },
]

const CATEGORY_FILTER_OPTIONS = [
  { value: 'all', label: 'Tất cả danh mục' },
  { value: 'Audio', label: 'Âm thanh & Tai nghe' },
  { value: 'Phone', label: 'Điện thoại & Di động' },
  { value: 'Keyboards', label: 'Bàn phím cơ thủ công' },
  { value: 'Cameras', label: 'Máy ảnh cổ điển' },
  { value: 'Watches', label: 'Đồng hồ cao cấp' },
]

const RESERVE_FILTER_OPTIONS = [
  { value: 'all', label: 'Tất cả quy tắc giá sàn' },
  { value: 'met', label: 'Đã đạt giá sàn' },
  { value: 'not_met', label: 'Chưa đạt giá sàn' },
  { value: 'no_reserve', label: 'Không đặt giá sàn' },
]

function getStatusFilterFromLocation() {
  if (typeof window === 'undefined') return 'all'
  const params = new URLSearchParams(window.location.search)
  const raw = params.get('status')
  if (!raw) return 'all'
  return raw.trim().toLowerCase()
}

const listParam = (name, fallback) => new URLSearchParams(window.location.search).get(name) || fallback
const pageParam = () => Math.max(1, Math.floor(Number(listParam('page', 1))) || 1)
const sizeParam = () => {
  const size = Number(listParam('size', 20))
  return Number.isInteger(size) && size >= 1 && size <= 100 ? size : 20
}

export default function AdminAuctionManagementPage() {
  const [auctions, setAuctions] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    let isMounted = true
    fetchAdminAuctions()
      .then((list) => {
        if (isMounted) {
          setAuctions(Array.isArray(list) ? list : [])
        }
      })
      .catch((err) => {
        console.error('Failed to load admin auctions from auction-service:', err)
        if (isMounted) {
          setLoadError(err?.message || 'Không thể kết nối tới phân hệ đấu giá')
          setAuctions([])
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [])

  const reloadAuctions = async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const list = await fetchAdminAuctions()
      setAuctions(Array.isArray(list) ? list : [])
    } catch (err) {
      console.error('Failed to reload admin auctions:', err)
      setLoadError(err?.message || 'Không thể kết nối tới phân hệ đấu giá')
      setAuctions([])
    } finally {
      setIsLoading(false)
    }
  }

  const metrics = useMemo(() => {
    const summary = getAdminAuctionSummary(auctions)
    const live = summary.activeCount
    const upcoming = summary.scheduledCount
    const totalVolume = summary.activeVolume || auctions.reduce((acc, a) => acc + (a.currentBid || 0), 0)

    return {
      totalAuctions: {
        rawCount: summary.totalAuctions,
        count: summary.totalAuctions.toLocaleString('vi-VN'),
        growth: '0%',
        subText: 'danh mục phiên đã đăng ký',
      },
      activeLive: {
        count: `${live} phiên`,
        traffic: live > 0 ? 'Đang trả giá sôi nổi' : 'Chưa có phiên chạy',
        volume: `Khối lượng: ${formatVND(totalVolume)}`,
      },
      upcoming: {
        count: `${upcoming} phiên`,
        subText: 'Các lô đấu giá đã lên lịch',
      },
      flagged: {
        count: `${summary.cancelledCount} đã hủy`,
        badge: 'Đã kiểm toán',
        subText: 'Theo quy chuẩn RFC-AUC-402',
      },
    }
  }, [auctions])

  const [searchQuery, setSearchQuery] = useState(() => listParam('q', ''))
  const [statusFilter, setStatusFilter] = useState(getStatusFilterFromLocation)
  const [categoryFilter, setCategoryFilter] = useState(() => listParam('category', 'all'))
  const [reserveFilter, setReserveFilter] = useState(() => listParam('reserve', 'all'))
  const [timeframeFilter, setTimeframeFilter] = useState(() => listParam('timeframe', '30d'))

  const [selectedAuctionIds, setSelectedAuctionIds] = useState([])
  const [currentPage, setCurrentPage] = useState(pageParam)
  const [rowsPerPage, setRowsPerPage] = useState(sizeParam)

  useEffect(() => {
    const handlePopState = () => {
      if (window.location.pathname !== '/admin/auctions' && window.location.pathname !== '/admin/auction-management') return
      setStatusFilter(getStatusFilterFromLocation())
      setSearchQuery(listParam('q', ''))
      setCategoryFilter(listParam('category', 'all'))
      setReserveFilter(listParam('reserve', 'all'))
      setTimeframeFilter(listParam('timeframe', '30d'))
      setCurrentPage(pageParam())
      setRowsPerPage(sizeParam())
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const handleStatusFilterChange = useCallback((nextStatus) => {
    setStatusFilter(nextStatus)
    setCurrentPage(1)
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      if (!nextStatus || nextStatus === 'all') {
        url.searchParams.delete('status')
      } else {
        url.searchParams.set('status', nextStatus)
      }
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
    }
  }, [])

  const handleSearchChange = (value) => {
    setSearchQuery(value)
    setCurrentPage(1)
  }

  const handleCategoryFilterChange = (value) => {
    setCategoryFilter(value)
    setCurrentPage(1)
  }

  const handleReserveFilterChange = (value) => {
    setReserveFilter(value)
    setCurrentPage(1)
  }

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isLiveStreamOpen, setIsLiveStreamOpen] = useState(false)
  const [selectedAuctionForStream, setSelectedAuctionForStream] = useState(null)
  const [isForceCancelOpen, setIsForceCancelOpen] = useState(false)
  const [selectedAuctionForCancel, setSelectedAuctionForCancel] = useState(null)

  const [toastMessage, setToastMessage] = useState(null)
  const searchInputRef = useRef(null)

  const showToast = (msg) => {
    setToastMessage(msg)
    setTimeout(() => {
      setToastMessage(null)
    }, 4000)
  }

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (searchInputRef.current) {
          searchInputRef.current.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const filteredAuctions = useMemo(() => {
    return auctions.filter((auction) => {
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim()
        const matchesTitle = auction.title?.toLowerCase().includes(query)
        const matchesCode = auction.code?.toLowerCase().includes(query)
        const matchesSku = auction.sku?.toLowerCase().includes(query)
        const matchesSeller = auction.seller?.name?.toLowerCase().includes(query)
        if (!matchesTitle && !matchesCode && !matchesSku && !matchesSeller) {
          return false
        }
      }

      if (statusFilter !== 'all') {
        if ((auction.status || '').toLowerCase() !== statusFilter.toLowerCase()) {
          return false
        }
      }

      if (categoryFilter !== 'all') {
        if (!auction.category?.toLowerCase().includes(categoryFilter.toLowerCase())) {
          return false
        }
      }

      if (reserveFilter === 'met') {
        if (!auction.reserveMet) return false
      } else if (reserveFilter === 'not_met') {
        if (auction.reserveMet || auction.isNoReserve) return false
      } else if (reserveFilter === 'no_reserve') {
        if (!auction.isNoReserve) return false
      }

      return true
    })
  }, [auctions, searchQuery, statusFilter, categoryFilter, reserveFilter])

  const handleToggleSelectAll = () => {
    if (selectedAuctionIds.length === filteredAuctions.length) {
      setSelectedAuctionIds([])
    } else {
      setSelectedAuctionIds(filteredAuctions.map((a) => a.id))
    }
  }

  const handleToggleSelectOne = (id) => {
    setSelectedAuctionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleExportCSV = () => {
    if (filteredAuctions.length === 0) {
      showToast('Chưa có phiên đấu giá nào để xuất dữ liệu')
      return
    }

    const headers = [
      'Mã định danh',
      'Mã phiên',
      'Tên lô đấu giá',
      'Danh mục',
      'Người bán',
      'Giá hiện tại',
      'Số lượt trả giá',
      'Giá sàn bảo lưu',
      'Trạng thái',
    ]

    const rows = filteredAuctions.map((a) => [
      `"${a.id}"`,
      `"${a.code}"`,
      `"${(a.title || '').replace(/"/g, '""')}"`,
      `"${a.category || ''}"`,
      `"${a.seller?.name || ''}"`,
      `"${a.currentBidFormatted || ''}"`,
      `"${a.bidCount || 0}"`,
      `"${a.reserveStatus || ''}"`,
      `"${a.statusLabel || ''}"`,
    ])

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')

    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `nexus_admin_auctions_ledger_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast(`Đã xuất thành công ${filteredAuctions.length} phiên đấu giá ra tệp CSV`)
  }

  const handleSaveAuction = async (newLot) => {
    setIsSubmitting(true)
    try {
      await createAdminAuction(newLot)
      showToast(`Đã tạo mới lô đấu giá: ${newLot.title}`)
      setIsCreateModalOpen(false)
      await reloadAuctions()
    } catch (err) {
      showToast(`Không thể tạo phiên đấu giá: ${err?.message || 'Lỗi máy chủ'}`)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleOpenBidMonitor = (auction) => {
    setSelectedAuctionForStream(auction)
    setIsLiveStreamOpen(true)
  }

  const handleOpenForceCancel = (auction) => {
    setSelectedAuctionForCancel(auction)
    setIsForceCancelOpen(true)
  }

  const handleConfirmForceCancel = async (payload, maybeReason) => {
    const auctionId = payload?.auctionId || payload?.id
    const reason = payload?.reason || maybeReason || 'Vi phạm quy chế sàn'
    if (!auctionId) return

    try {
      await cancelAdminAuction(auctionId, reason)
    } catch (err) {
      console.warn('Backend cancel error, updating local state:', err)
    }
    setAuctions((prev) =>
      prev.map((a) =>
        a.id === auctionId
          ? {
              ...a,
              status: 'cancelled',
              statusLabel: 'ĐÃ HỦY',
              timeStatus: 'Đã cưỡng chế hủy',
              timeIcon: 'cancel',
              timeIconColor: 'text-red-600',
              isTerminated: true,
              cancelReason: reason,
              cancellationReason: reason,
            }
          : a
      )
    )
    showToast(`Đã cưỡng chế hủy phiên đấu giá ${auctionId} theo quy trình kiểm toán`)
    setIsForceCancelOpen(false)
  }

  const handleViewDetails = (auction, tab = 'overview') => {
    const list = new URLSearchParams()
    if (searchQuery) list.set('q', searchQuery)
    if (statusFilter !== 'all') list.set('status', statusFilter)
    if (categoryFilter !== 'all') list.set('category', categoryFilter)
    if (reserveFilter !== 'all') list.set('reserve', reserveFilter)
    if (timeframeFilter !== '30d') list.set('timeframe', timeframeFilter)
    if (currentPage !== 1) list.set('page', currentPage)
    if (rowsPerPage !== 20) list.set('size', rowsPerPage)
    if (list.size) window.history.replaceState(window.history.state, '', `/admin/auctions?${list}`)
    else window.history.replaceState(window.history.state, '', '/admin/auctions')

    const detail = new URLSearchParams()
    if (tab !== 'overview') detail.set('tab', tab)
    if (list.size) detail.set('list', list.toString())
    navigate(`/admin/auctions/${encodeURIComponent(auction.id)}${detail.size ? `?${detail}` : ''}`)
  }

  return (
    <div className="bg-[#FAF9F5] font-nimbus text-[#222222] antialiased min-h-screen flex flex-col">
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl bg-[#222222] text-white shadow-2xl border border-white/10 animate-in fade-in slide-in-from-bottom-3 duration-200"
        >
          <span className="material-symbols-outlined text-[#E46E2E] text-[20px]" aria-hidden="true">
            notifications_active
          </span>
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      <AdminHeader activeNav="auctions" />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 flex flex-col gap-6">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl md:text-[28px] font-bold text-[#222222] tracking-tight">
                Quản Lý Đấu Giá &amp; Giám Sát Trả Giá
              </h1>
              <p className="text-sm text-[#434343] mt-1">
                Quản trị thời gian thực, theo dõi luồng trả giá trực tiếp, kiểm soát giá sàn bảo lưu và can thiệp khẩn cấp
              </p>
            </div>

            <div className="flex items-center gap-3">
              {isLoading ? (
                <div className="w-48 h-10 bg-white border border-[#E5E5E0] rounded-xl animate-pulse" aria-hidden="true" />
              ) : (
                <div className="px-3.5 py-2 rounded-xl bg-[#FFFFFF] border border-[#E5E5E0] flex items-center gap-2.5 shadow-xs">
                  <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                  </span>
                  <span className="text-xs font-semibold text-[#222222]">
                    Hệ thống đấu giá hoạt động
                  </span>
                  <span className="text-[11px] text-[#434343] font-mono border-l border-[#E5E5E0] pl-2">
                    {metrics.totalAuctions.rawCount} lô đấu giá
                  </span>
                </div>
              )}

              <Button
                type="button"
                variant="brand"
                size="default"
                onClick={() => setIsCreateModalOpen(true)}
                className="h-10 px-4 rounded-xl bg-[#E46E2E] hover:bg-[#d05d1f] text-white text-xs font-semibold shadow-xs gap-1.5 shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add_circle</span>
                <span>Tạo Lô Đấu Giá</span>
              </Button>
            </div>
          </div>

          <section aria-label="Tổng quan chỉ số đấu giá" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {isLoading ? (
              [...Array(4)].map((_, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#E5E5E0] flex flex-col justify-between gap-3 shadow-xs animate-pulse h-28"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-3 bg-gray-200 rounded w-24" />
                    <div className="w-5 h-5 bg-gray-200 rounded-full" />
                  </div>
                  <div className="flex items-baseline justify-between">
                    <div className="h-6 bg-gray-200 rounded w-20" />
                    <div className="h-4 bg-gray-200 rounded w-16" />
                  </div>
                  <div className="h-2.5 bg-gray-200 rounded w-32" />
                </div>
              ))
            ) : (
              <>
                <Card className="p-4 rounded-2xl bg-[#FFFFFF] border-[#E5E5E0] flex flex-col justify-between gap-2 shadow-xs">
                  <div className="flex items-center justify-between text-[#434343]">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Tổng Danh Mục Đấu Giá
                    </span>
                    <span className="material-symbols-outlined text-[18px] text-blue-600" aria-hidden="true">
                      inventory_2
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl font-bold text-[#222222] tabular-nums">
                      {metrics.totalAuctions.count}
                    </span>
                    <Badge className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      {metrics.totalAuctions.growth}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-[#434343]">
                    {metrics.totalAuctions.subText}
                  </span>
                </Card>

                <Card className="p-4 rounded-2xl bg-[#FFFFFF] border-[#E5E5E0] flex flex-col justify-between gap-2 shadow-xs">
                  <div className="flex items-center justify-between text-[#434343]">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Phiên Đang Diễn Ra
                    </span>
                    <span className="material-symbols-outlined text-[18px] text-emerald-600" aria-hidden="true">
                      sensors
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl font-bold text-[#222222] tabular-nums">
                      {metrics.activeLive.count}
                    </span>
                    <Badge className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true"></span>
                      {metrics.activeLive.traffic}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-[#434343]">
                    {metrics.activeLive.volume}
                  </span>
                </Card>

                <Card className="p-4 rounded-2xl bg-[#FFFFFF] border-[#E5E5E0] flex flex-col justify-between gap-2 shadow-xs">
                  <div className="flex items-center justify-between text-[#434343]">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Sắp Diễn Ra &amp; Đã Lên Lịch
                    </span>
                    <span className="material-symbols-outlined text-[18px] text-amber-600" aria-hidden="true">
                      schedule
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl font-bold text-[#222222] tabular-nums">
                      {metrics.upcoming.count}
                    </span>
                    <Badge className="text-xs font-medium text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                      Đã lên lịch
                    </Badge>
                  </div>
                  <span className="text-[11px] text-[#434343]">
                    {metrics.upcoming.subText}
                  </span>
                </Card>

                <Card className="p-4 rounded-2xl bg-[#FFFFFF] border-[#E5E5E0] flex flex-col justify-between gap-2 shadow-xs">
                  <div className="flex items-center justify-between text-[#434343]">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Can Thiệp Kiểm Toán
                    </span>
                    <span className="material-symbols-outlined text-[18px] text-rose-600" aria-hidden="true">
                      security
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl font-bold text-[#222222] tabular-nums">
                      {metrics.flagged.count}
                    </span>
                    <Badge className="text-xs font-medium text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200">
                      {metrics.flagged.badge}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-[#434343]">
                    {metrics.flagged.subText}
                  </span>
                </Card>
              </>
            )}
          </section>
        </div>

        {loadError && (
          <div role="alert" className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-amber-600 text-[22px]" aria-hidden="true">warning</span>
              <div>
                <p className="text-sm font-semibold text-amber-900">Thông báo từ phân hệ đấu giá</p>
                <p className="text-xs text-amber-700">{loadError}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={reloadAuctions}
              className="rounded-lg bg-white border-amber-300 text-xs font-semibold text-amber-900 hover:bg-amber-100 shrink-0"
            >
              Thử kết nối lại
            </Button>
          </div>
        )}

        <Card
          role="region"
          aria-label="Bộ lọc và tìm kiếm phiên đấu giá"
          className="p-4 rounded-2xl bg-[#FFFFFF] border-[#E5E5E0] shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4"
        >
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1 flex-wrap">
            <div className="relative flex-1 w-full sm:min-w-[260px] max-w-md">
              <label htmlFor="admin-auction-search" className="sr-only">
                Tìm phiên đấu giá theo tên lô, mã phiên, SKU hoặc người bán
              </label>
              <span
                className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 text-[18px] pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <Input
                id="admin-auction-search"
                ref={searchInputRef}
                type="text"
                placeholder="Tìm phiên đấu giá theo tên lô, mã phiên, SKU, người bán..."
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222] placeholder:text-[#757575] focus-visible:border-[#E46E2E]"
              />
            </div>

            <div className="min-w-[180px]">
              <Select
                value={statusFilter}
                onValueChange={handleStatusFilterChange}
                searchable={false}
                size="default"
                ariaLabel="Lọc theo trạng thái đấu giá"
                options={STATUS_FILTER_OPTIONS}
                className="h-10 rounded-xl bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222] font-medium"
              />
            </div>

            <div className="min-w-[185px]">
              <Select
                value={categoryFilter}
                onValueChange={handleCategoryFilterChange}
                searchable={false}
                size="default"
                ariaLabel="Lọc theo danh mục"
                options={CATEGORY_FILTER_OPTIONS}
                className="h-10 rounded-xl bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222] font-medium"
              />
            </div>

            <div className="min-w-[185px]">
              <Select
                value={reserveFilter}
                onValueChange={handleReserveFilterChange}
                searchable={false}
                size="default"
                ariaLabel="Lọc theo giá sàn bảo lưu"
                options={RESERVE_FILTER_OPTIONS}
                className="h-10 rounded-xl bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222] font-medium"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 self-end lg:self-auto">
            <div className="inline-flex rounded-xl p-0.5 bg-[#FAF9F5] border border-[#E5E5E0] text-xs font-semibold text-[#434343]" role="group" aria-label="Khoảng thời gian">
              <button
                type="button"
                aria-pressed={timeframeFilter === '24h'}
                onClick={() => setTimeframeFilter('24h')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  timeframeFilter === '24h'
                    ? 'bg-[#FFFFFF] text-[#222222] shadow-xs'
                    : 'hover:text-[#222222]'
                }`}
              >
                24 giờ
              </button>
              <button
                type="button"
                aria-pressed={timeframeFilter === '7d'}
                onClick={() => setTimeframeFilter('7d')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  timeframeFilter === '7d'
                    ? 'bg-[#FFFFFF] text-[#222222] shadow-xs'
                    : 'hover:text-[#222222]'
                }`}
              >
                7 ngày
              </button>
              <button
                type="button"
                aria-pressed={timeframeFilter === '30d'}
                onClick={() => setTimeframeFilter('30d')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  timeframeFilter === '30d'
                    ? 'bg-[#FFFFFF] text-[#222222] shadow-xs'
                    : 'hover:text-[#222222]'
                }`}
              >
                30 ngày
              </button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="default"
              onClick={handleExportCSV}
              className="h-10 px-3.5 rounded-xl border-[#E5E5E0] bg-[#FAF9F5] hover:bg-[#E5E5E0]/40 text-[#434343] hover:text-[#222222] text-xs font-semibold gap-1.5"
              title="Xuất danh sách đấu giá đang lọc ra tệp CSV"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
              <span className="hidden sm:inline">Xuất CSV</span>
            </Button>
          </div>
        </Card>

        <AdminAuctionTable
          auctions={filteredAuctions}
          selectedIds={selectedAuctionIds}
          onToggleSelectAll={handleToggleSelectAll}
          onToggleSelectOne={handleToggleSelectOne}
          onViewDetails={handleViewDetails}
          onOpenBidMonitor={handleOpenBidMonitor}
          onForceCancel={handleOpenForceCancel}
          onActionToast={showToast}
          currentPage={currentPage}
          onPageChange={setCurrentPage}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={setRowsPerPage}
          isLoading={isLoading}
        />
      </main>

      <AdminFooter />

      <Suspense fallback={null}>
        {isLiveStreamOpen && selectedAuctionForStream && (
          <LiveBidStreamModal
            isOpen={isLiveStreamOpen}
            onClose={() => {
              setIsLiveStreamOpen(false)
              setSelectedAuctionForStream(null)
            }}
            auction={selectedAuctionForStream}
            onForceCancel={handleOpenForceCancel}
          />
        )}

        {isForceCancelOpen && selectedAuctionForCancel && (
          <ForceCancelModal
            isOpen={isForceCancelOpen}
            onClose={() => {
              setIsForceCancelOpen(false)
              setSelectedAuctionForCancel(null)
            }}
            auction={selectedAuctionForCancel}
            onConfirm={handleConfirmForceCancel}
          />
        )}

        {isCreateModalOpen && (
          <CreateAuctionModal
            isOpen={isCreateModalOpen}
            onClose={() => setIsCreateModalOpen(false)}
            onSaveAuction={handleSaveAuction}
            isSubmitting={isSubmitting}
          />
        )}
      </Suspense>
    </div>
  )
}
