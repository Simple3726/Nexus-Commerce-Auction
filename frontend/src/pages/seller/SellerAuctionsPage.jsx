import { Suspense, lazy, useState, useMemo, useEffect, useCallback } from 'react'
import SellerHeader from '../../components/layout/SellerHeader'
import SellerFooter from '../../components/layout/SellerFooter'
import { AuctionsSummaryHero } from '../../components/seller/auctions/AuctionsSummaryHero'
import { AuctionsFilterToolbar } from '../../components/seller/auctions/AuctionsFilterToolbar'
import { AuctionsTable } from '../../components/seller/auctions/AuctionsTable'
import {
  formatVND,
  getAuctionKPIs,
  getSellerAuctionDashboard,
  getSellerAuctions,
  cancelSellerAuction,
} from '../../api/seller/auctions'
import { navigate } from '../../utils/navigation'
import { toAuctionPath } from '../../utils/productSlug'

const AuctionBidHistoryDrawer = lazy(() =>
  import('../../components/seller/auctions/AuctionBidHistoryDrawer').then((m) => ({
    default: m.AuctionBidHistoryDrawer,
  }))
)
const AuctionInquiriesDrawer = lazy(() =>
  import('../../components/seller/auctions/AuctionInquiriesDrawer').then((m) => ({
    default: m.AuctionInquiriesDrawer,
  }))
)
const CreateAuctionModal = lazy(() =>
  import('../../components/seller/auctions/CreateAuctionModal').then((m) => ({
    default: m.CreateAuctionModal,
  }))
)
const CancelAuctionModal = lazy(() =>
  import('../../components/seller/auctions/CancelAuctionModal').then((m) => ({
    default: m.CancelAuctionModal,
  }))
)

const PAGE_SIZE = 10

export function SellerAuctionsPage({ initialAuctions } = {}) {
  const isFixtureMode = Array.isArray(initialAuctions)

  const [auctions, setAuctions] = useState(() => (isFixtureMode ? initialAuctions : []))
  const [pagination, setPagination] = useState({
    page: 0,
    size: PAGE_SIZE,
    totalElements: isFixtureMode ? initialAuctions.length : 0,
    totalPages: 1,
    hasNext: false,
  })
  const [isLoading, setIsLoading] = useState(!isFixtureMode)
  const [loadError, setLoadError] = useState(null)
  const [dashboardStats, setDashboardStats] = useState(null)

  const [activeTab, setActiveTab] = useState('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All Categories')
  const [sortBy, setSortBy] = useState('ending_soon')
  const [currentPage, setCurrentPage] = useState(0)

  // Modals & Drawers
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [editingAuction, setEditingAuction] = useState(null)
  const [cancelTargetAuction, setCancelTargetAuction] = useState(null)
  const [selectedLotForBidHistory, setSelectedLotForBidHistory] = useState(null)
  const [selectedLotForInquiries, setSelectedLotForInquiries] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)

  const showToast = useCallback((msg) => {
    setToastMessage(msg)
    setTimeout(() => {
      setToastMessage(null)
    }, 3200)
  }, [])

  const fetchAuctions = useCallback(
    async ({ page = currentPage, status = activeTab, keyword = searchTerm } = {}) => {
      if (isFixtureMode) return
      setIsLoading(true)
      setLoadError(null)
      try {
        const [list, stats] = await Promise.all([
          getSellerAuctions({
            page,
            size: PAGE_SIZE,
            status: status === 'ALL' ? undefined : status,
            keyword: keyword.trim() || undefined,
          }),
          getSellerAuctionDashboard().catch(() => null),
        ])
        setAuctions(Array.isArray(list) ? list : [])
        if (list?.pagination) {
          setPagination(list.pagination)
        }
        if (stats && typeof stats === 'object') {
          setDashboardStats(stats)
        }
      } catch (err) {
        setLoadError(err?.message || 'Không thể tải danh sách phiên đấu giá.')
      } finally {
        setIsLoading(false)
      }
    },
    [isFixtureMode, currentPage, activeTab, searchTerm]
  )

  useEffect(() => {
    if (isFixtureMode) return
    let isMounted = true

    Promise.resolve().then(() => {
      if (isMounted) setIsLoading(true)
    })

    Promise.all([
      getSellerAuctions({
        page: currentPage,
        size: PAGE_SIZE,
        status: activeTab === 'ALL' ? undefined : activeTab,
        keyword: searchTerm.trim() || undefined,
      }),
      getSellerAuctionDashboard().catch(() => null),
    ])
      .then(([live, stats]) => {
        if (!isMounted) return
        setAuctions(Array.isArray(live) ? live : [])
        if (live?.pagination) {
          setPagination(live.pagination)
        }
        if (stats && typeof stats === 'object') {
          setDashboardStats(stats)
        }
        setLoadError(null)
      })
      .catch((err) => {
        if (!isMounted) return
        setLoadError(err?.message || 'Không thể tải danh sách phiên đấu giá.')
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [isFixtureMode, currentPage, activeTab, searchTerm])

  // Calculate live KPI statistics
  const kpis = useMemo(() => {
    if (!isFixtureMode && dashboardStats) {
      const ended = Math.max(
        0,
        dashboardStats.totalAuctions - dashboardStats.activeCount - dashboardStats.scheduledCount
      )
      return {
        total: dashboardStats.totalAuctions,
        live: dashboardStats.activeCount,
        upcoming: dashboardStats.scheduledCount,
        ended,
        totalGMV: formatVND(dashboardStats.completedRevenue + dashboardStats.activeProjectedValue),
        activeBids: dashboardStats.totalBids,
        avgBidsPerAuction:
          dashboardStats.activeCount > 0
            ? (dashboardStats.totalBids / dashboardStats.activeCount).toFixed(1)
            : '0.0',
      }
    }
    return getAuctionKPIs(auctions)
  }, [auctions, dashboardStats, isFixtureMode])

  // Status counts for tabs
  const tabCounts = useMemo(() => {
    if (!isFixtureMode && dashboardStats) {
      return {
        total: dashboardStats.totalAuctions,
        live: dashboardStats.activeCount,
        upcoming: dashboardStats.scheduledCount,
        ended: Math.max(
          0,
          dashboardStats.totalAuctions - dashboardStats.activeCount - dashboardStats.scheduledCount
        ),
      }
    }
    return {
      total: auctions.length,
      live: auctions.filter((a) => a.status === 'LIVE').length,
      upcoming: auctions.filter((a) => a.status === 'UPCOMING').length,
      ended: auctions.filter((a) => a.status === 'ENDED').length,
    }
  }, [auctions, dashboardStats, isFixtureMode])

  // Filter & sort auctions
  const filteredAuctions = useMemo(() => {
    return auctions
      .filter((lot) => {
        if (activeTab === 'LIVE' && lot.status !== 'LIVE') return false
        if (activeTab === 'UPCOMING' && lot.status !== 'UPCOMING') return false
        if (activeTab === 'ENDED' && lot.status !== 'ENDED') return false

        if (selectedCategory !== 'All Categories' && lot.category !== selectedCategory) {
          return false
        }

        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase().trim()
          const matchTitle = (lot.title || '').toLowerCase().includes(q)
          const matchLot = (lot.lotNumber || '').toLowerCase().includes(q)
          const matchSku = (lot.sku || '').toLowerCase().includes(q)
          const matchBidder = lot.topBidder?.alias?.toLowerCase().includes(q)
          if (!matchTitle && !matchLot && !matchSku && !matchBidder) return false
        }

        return true
      })
      .sort((a, b) => {
        if (sortBy === 'ending_soon') {
          if (a.status === 'LIVE' && b.status !== 'LIVE') return -1
          if (b.status === 'LIVE' && a.status !== 'LIVE') return 1
          return (a.timeRemainingSeconds || 0) - (b.timeRemainingSeconds || 0)
        }
        if (sortBy === 'highest_bid') {
          return (b.currentBid || 0) - (a.currentBid || 0)
        }
        if (sortBy === 'most_bids') {
          return (b.totalBids || 0) - (a.totalBids || 0)
        }
        if (sortBy === 'price_low') {
          return (a.startingPrice || 0) - (b.startingPrice || 0)
        }
        if (sortBy === 'newest') {
          return String(b.createdAt || b.id || '').localeCompare(String(a.createdAt || a.id || ''))
        }
        return 0
      })
  }, [auctions, activeTab, selectedCategory, searchTerm, sortBy])

  // Refresh handler
  const handleRefresh = async () => {
    await fetchAuctions({ page: currentPage, status: activeTab, keyword: searchTerm })
    showToast('Đã đồng bộ dữ liệu phiên đấu giá mới nhất!')
  }

  // Created new auction via POST /api/v1/seller/auctions
  const handleCreateAuction = async (createdLot) => {
    if (createdLot) {
      setAuctions((prev) => [createdLot, ...prev])
      showToast(`Đã mở phiên đấu giá ${createdLot.lotNumber}: ${createdLot.title}!`)
    }
    if (!isFixtureMode) {
      await fetchAuctions({ page: 0, status: activeTab, keyword: searchTerm })
      setCurrentPage(0)
    }
  }

  // Updated scheduled auction via PUT /api/v1/seller/auctions/{id}
  const handleAuctionSaved = async (updatedLot) => {
    if (updatedLot) {
      setAuctions((prev) => prev.map((a) => (a.id === updatedLot.id ? { ...a, ...updatedLot } : a)))
      showToast(`Đã cập nhật cấu hình phiên đấu giá ${updatedLot.lotNumber || ''}!`)
    }
    if (!isFixtureMode) {
      await fetchAuctions({ page: currentPage, status: activeTab, keyword: searchTerm })
    }
  }

  // Cancelled auction via POST /api/v1/seller/auctions/{id}/cancel
  const handleConfirmCancel = async (auctionId, reason) => {
    const cancelled = await cancelSellerAuction(auctionId, reason)
    setAuctions((prev) =>
      prev.map((a) =>
        a.id === auctionId
          ? {
              ...a,
              ...cancelled,
              status: 'ENDED',
              rawStatus: 'CANCELLED',
              isCancelled: true,
              canEdit: false,
              canCancel: false,
            }
          : a
      )
    )
    showToast(`Đã hủy phiên đấu giá ${cancelled?.lotNumber || ''}.`)
    if (!isFixtureMode) {
      await fetchAuctions({ page: currentPage, status: activeTab, keyword: searchTerm })
    }
  }

  // Navigate to live auction room (/auctions/${slug || lot.id})
  const handleNavigateCockpit = (lotOrId) => {
    const targetLot =
      typeof lotOrId === 'object' && lotOrId !== null
        ? lotOrId
        : auctions.find((l) => l.id === lotOrId)
    const targetId = targetLot?.id || (typeof lotOrId === 'string' ? lotOrId : null)
    if (!targetId) return

    showToast(`Đang vào phòng đấu giá trực tiếp cho ${targetLot?.lotNumber || 'phiên này'}...`)
    navigate(toAuctionPath(targetLot || { id: targetId }))
  }

  return (
    <div
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
      className="bg-[#FAF9F5] text-[#222222] min-h-screen flex flex-col antialiased"
    >
      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 bg-[#1A1A1A] text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs flex items-center gap-2 border border-neutral-700 animate-bounce"
        >
          <span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#E46E2E]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Seller Navigation */}
      <SellerHeader
        activeTab="auctions"
        onTabChange={(tabId) => {
          if (tabId === 'dashboard') navigate('/seller')
          if (tabId === 'categories') navigate('/seller/categories')
          if (tabId === 'inventory') navigate('/seller/inventory')
          if (tabId === 'orders') navigate('/seller/orders')
          if (tabId === 'products') navigate('/seller/products')
          if (tabId === 'auctions') navigate('/seller/auctions')
        }}
      />

      {/* Main Content Workspace Canvas */}
      <main
        id="main-content"
        aria-label="Quản lý phiên đấu giá"
        className="flex-1 max-w-[1536px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5"
      >
        {/* 1. Auctions KPI & Action Hero */}
        <AuctionsSummaryHero
          kpis={kpis}
          onRefresh={handleRefresh}
          onCreateAuction={() => {
            setEditingAuction(null)
            setIsCreateModalOpen(true)
          }}
        />

        {/* 2. Status Tabs, Categories, Sort & Search Toolbar */}
        <AuctionsFilterToolbar
          activeTab={activeTab}
          onTabChange={(nextTab) => {
            setActiveTab(nextTab)
            setCurrentPage(0)
          }}
          counts={tabCounts}
          searchTerm={searchTerm}
          onSearchChange={(q) => {
            setSearchTerm(q)
            setCurrentPage(0)
          }}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          sortBy={sortBy}
          onSortChange={setSortBy}
        />

        {/* 3. Live Auctions Master Table */}
        <AuctionsTable
          auctions={filteredAuctions}
          isLoading={isLoading}
          error={loadError}
          onRetry={handleRefresh}
          pagination={!isFixtureMode ? pagination : null}
          onPageChange={(nextPage) => setCurrentPage(nextPage)}
          onOpenBidHistory={(lot) => setSelectedLotForBidHistory(lot)}
          onOpenInquiries={(lot) => setSelectedLotForInquiries(lot)}
          onEditAuction={(lot) => {
            setEditingAuction(lot)
            setIsCreateModalOpen(true)
          }}
          onCancelAuction={(lot) => setCancelTargetAuction(lot)}
          onNavigateCockpit={handleNavigateCockpit}
        />
      </main>

      {/* Slide-out Bid History Drawer */}
      {selectedLotForBidHistory && (
        <Suspense fallback={null}>
          <AuctionBidHistoryDrawer
            lot={selectedLotForBidHistory}
            isOpen={Boolean(selectedLotForBidHistory)}
            onClose={() => setSelectedLotForBidHistory(null)}
          />
        </Suspense>
      )}

      {/* Slide-out Buyer Inquiries Q&A Drawer */}
      {selectedLotForInquiries && (
        <Suspense fallback={null}>
          <AuctionInquiriesDrawer
            lot={selectedLotForInquiries}
            isOpen={Boolean(selectedLotForInquiries)}
            onClose={() => setSelectedLotForInquiries(null)}
            onAnswered={() => showToast('Đã gửi câu trả lời cho người mua.')}
          />
        </Suspense>
      )}

      {/* Create / Edit Auction Modal */}
      {isCreateModalOpen && (
        <Suspense fallback={null}>
          <CreateAuctionModal
            key={editingAuction?.id || 'create-auction'}
            isOpen={isCreateModalOpen}
            editingAuction={editingAuction}
            onClose={() => {
              setIsCreateModalOpen(false)
              setEditingAuction(null)
            }}
            onCreateAuction={handleCreateAuction}
            onAuctionSaved={handleAuctionSaved}
          />
        </Suspense>
      )}

      {/* Cancel Auction Modal */}
      {cancelTargetAuction && (
        <Suspense fallback={null}>
          <CancelAuctionModal
            key={cancelTargetAuction.id}
            isOpen={Boolean(cancelTargetAuction)}
            auction={cancelTargetAuction}
            onClose={() => setCancelTargetAuction(null)}
            onConfirmCancel={handleConfirmCancel}
          />
        </Suspense>
      )}

      {/* Footer */}
      <SellerFooter />
    </div>
  )
}

export default SellerAuctionsPage
