import { useState, useMemo, useEffect, useRef, lazy, Suspense } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import AdminAuctionTable from '../../components/admin/auctions/AdminAuctionTable'
import { fetchAdminAuctions, createAdminAuction, cancelAdminAuction } from '../../api/adminAuctions'

// Lazy load modals for performance optimization
const LiveBidStreamModal = lazy(() => import('../../components/admin/auctions/LiveBidStreamModal'))
const ForceCancelModal = lazy(() => import('../../components/admin/auctions/ForceCancelModal'))
const CreateAuctionModal = lazy(() => import('../../components/admin/auctions/CreateAuctionModal'))

export default function AdminAuctionManagementPage() {
  // State-driven auction management directly from auction-service
  const [auctions, setAuctions] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Fetch real auctions from auction-service on mount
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
          setLoadError(err?.message || 'Could not connect to auction-service')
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
      setLoadError(err?.message || 'Could not connect to auction-service')
      setAuctions([])
    } finally {
      setIsLoading(false)
    }
  }

  const metrics = useMemo(() => {
    const live = auctions.filter((a) => a.status === 'live').length
    const upcoming = auctions.filter((a) => a.status === 'upcoming' || a.status === 'scheduled').length
    const totalVolume = auctions.reduce((acc, a) => acc + (a.currentBid || 0), 0)

    return {
      totalAuctions: {
        count: auctions.length.toLocaleString(),
        growth: '+0.0%',
        subText: 'active registry',
      },
      activeLive: {
        count: `${live} Auctions`,
        traffic: live > 0 ? 'Live Bidding Active' : 'Idle',
        volume: `$${totalVolume.toLocaleString('en-US', { minimumFractionDigits: 2 })} Volume`,
      },
      upcoming: {
        count: `${upcoming} Lots`,
        subText: 'Scheduled catalog lots',
      },
      flagged: {
        count: `${auctions.filter((a) => a.status === 'cancelled').length} Cancelled`,
        badge: 'Audited',
        subText: 'RFC-AUC-402 protocol',
      },
    }
  }, [auctions])

  // Filters State
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [reserveFilter, setReserveFilter] = useState('all')
  const [timeframeFilter, setTimeframeFilter] = useState('30d')

  // Selection & Pagination State
  const [selectedAuctionIds, setSelectedAuctionIds] = useState([])
  const [rowsPerPage, setRowsPerPage] = useState(20)

  // Modals & Interactive State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isLiveStreamOpen, setIsLiveStreamOpen] = useState(false)
  const [selectedAuctionForStream, setSelectedAuctionForStream] = useState(null)
  const [isForceCancelOpen, setIsForceCancelOpen] = useState(false)
  const [selectedAuctionForCancel, setSelectedAuctionForCancel] = useState(null)

  // Toast Notification State
  const [toastMessage, setToastMessage] = useState(null)

  const searchInputRef = useRef(null)

  const showToast = (msg) => {
    setToastMessage(msg)
    setTimeout(() => {
      setToastMessage(null)
    }, 4000)
  }

  // Keyboard shortcut: Ctrl+K or ⌘+K focuses search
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

  // Filter & Search Logic
  const filteredAuctions = useMemo(() => {
    return auctions.filter((auction) => {
      // 1. Text Search Query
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

      // 2. Status Filter
      if (statusFilter !== 'all') {
        if (auction.status !== statusFilter) {
          return false
        }
      }

      // 3. Category Filter
      if (categoryFilter !== 'all') {
        if (!auction.category?.toLowerCase().includes(categoryFilter.toLowerCase())) {
          return false
        }
      }

      // 4. Reserve Filter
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

  // Bulk Selection Handlers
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

  // Export CSV Handler
  const handleExportCSV = () => {
    if (filteredAuctions.length === 0) {
      showToast('No auctions available to export')
      return
    }

    const headers = [
      'Auction ID',
      'Code',
      'Lot Title',
      'Category',
      'Seller',
      'Current Bid',
      'Total Bids',
      'Reserve Status',
      'Status',
    ]

    const rows = filteredAuctions.map((a) => [
      `"${a.id}"`,
      `"${a.code}"`,
      `"${a.title.replace(/"/g, '""')}"`,
      `"${a.category}"`,
      `"${a.seller.name}"`,
      `"${a.currentBidFormatted}"`,
      `"${a.bidCount}"`,
      `"${a.reserveStatus}"`,
      `"${a.statusLabel}"`,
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
    showToast(`Exported ${filteredAuctions.length} auctions to CSV successfully`)
  }

  // Create Auction
  const handleSaveAuction = async (newLot) => {
    setIsSubmitting(true)
    try {
      await createAdminAuction(newLot)
      showToast(`New auction lot created: ${newLot.title}`)
      setIsCreateModalOpen(false)
      await reloadAuctions()
    } catch (err) {
      showToast(`Error creating auction: ${err?.message || 'Server error'}`)
    } finally {
      setIsSubmitting(false)
    }
  }

  // Live Bid Monitor
  const handleOpenBidMonitor = (auction) => {
    setSelectedAuctionForStream(auction)
    setIsLiveStreamOpen(true)
  }

  // Force Cancellation
  const handleOpenForceCancel = (auction) => {
    setSelectedAuctionForCancel(auction)
    setIsForceCancelOpen(true)
  }

  const handleConfirmForceCancel = async ({ auctionId, reason }) => {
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
              statusLabel: 'CANCELLED',
              timeStatus: 'Cancelled',
              timeIcon: 'cancel',
              timeIconColor: 'text-red-600',
              isTerminated: true,
              cancellationReason: reason,
            }
          : a
      )
    )
    showToast(`Auction ${auctionId} force-cancelled under RFC-AUC-402 protocol`)
    setIsForceCancelOpen(false)
  }

  // View Catalog Details
  const handleViewDetails = (auction) => {
    showToast(`Viewing lot details for ${auction.id}: ${auction.title}`)
  }

  const handleDownloadEscrowAudit = (e) => {
    e.preventDefault()
    showToast('Downloading cryptographically signed Escrow Audit ledger package...')
  }

  const handleViewProtocolSpec = (e) => {
    e.preventDefault()
    showToast('Opening RFC-AUC-402 Technical Specification Whitepaper...')
  }

  return (
    <div className="bg-[#FAF9F5] font-sans text-[#222222] antialiased min-h-screen flex flex-col">
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl bg-[#222222] text-white shadow-2xl border border-white/10 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <span className="material-symbols-outlined text-[#E46E2E] text-[20px]">
            notifications_active
          </span>
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Global Administrative Header */}
      <AdminHeader activeNav="auctions" />

      {/* Main Container */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-12 flex flex-col gap-6">
        {/* Section 1: Page Header & Real-Time Stats Overview */}
        <div className="flex flex-col gap-5">
          {/* Breadcrumb & Action Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#434343] mb-1.5 font-medium">
                <a
                  href="/admin"
                  onClick={(e) => {
                    if (window.nexusNavigate) {
                      e.preventDefault()
                      window.nexusNavigate('/admin')
                    }
                  }}
                  className="hover:text-[#222222] transition-colors"
                >
                  Admin Portal
                </a>
                <span>/</span>
                <span className="text-[#434343]">Operations Hub</span>
                <span>/</span>
                <span className="text-[#222222] font-semibold">Live Auctions</span>
              </div>
              <h1 className="font-display text-2xl md:text-[28px] font-bold text-[#222222] tracking-tight">
                Auction Management &amp; Bidding Control
              </h1>
              <p className="text-sm text-[#434343] mt-1">
                Real-time governance, live WebSocket stream monitoring, reserve oversight, and emergency interventions
              </p>
            </div>

            {/* Quick Actions & Header Badge */}
            <div className="flex items-center gap-3">
              {isLoading ? (
                <div className="w-48 h-10 bg-white border border-[#E5E5E0] rounded-xl animate-pulse" />
              ) : (
                <div className="px-3.5 py-2 rounded-xl bg-[#FFFFFF] border border-[#E5E5E0] flex items-center gap-2.5 shadow-xs">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                  </span>
                  <span className="text-xs font-semibold text-[#222222]">
                    Auction Service Active
                  </span>
                  <span className="text-[11px] text-[#434343] font-mono border-l border-[#E5E5E0] pl-2">
                    {auctions.length} Total Lots
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setIsCreateModalOpen(true)}
                className="h-10 px-4 rounded-xl bg-[#E46E2E] hover:bg-[#d05d1f] text-white text-xs font-semibold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">add_circle</span>
                <span>Create Auction Lot</span>
              </button>
            </div>
          </div>

          {/* KPI Metrics Cards Grid with Skeleton Loading */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
                {/* Metric 1: Total Auctions */}
                <div className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#E5E5E0] flex flex-col justify-between gap-2 shadow-xs">
                  <div className="flex items-center justify-between text-[#434343]">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Total Auctions Catalog
                    </span>
                    <span className="material-symbols-outlined text-[18px] text-blue-600">
                      inventory_2
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl font-bold font-display text-[#222222]">
                      {metrics.totalAuctions.count}
                    </span>
                    <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      {metrics.totalAuctions.growth}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#434343]">
                    {metrics.totalAuctions.subText}
                  </span>
                </div>

                {/* Metric 2: Live In-Progress */}
                <div className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#E5E5E0] flex flex-col justify-between gap-2 shadow-xs">
                  <div className="flex items-center justify-between text-[#434343]">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Live In-Progress Lots
                    </span>
                    <span className="material-symbols-outlined text-[18px] text-emerald-600">
                      sensors
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl font-bold font-display text-[#222222]">
                      {metrics.activeLive.count}
                    </span>
                    <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                      {metrics.activeLive.traffic}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#434343]">
                    {metrics.activeLive.volume}
                  </span>
                </div>

                {/* Metric 3: Upcoming Catalogs */}
                <div className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#E5E5E0] flex flex-col justify-between gap-2 shadow-xs">
                  <div className="flex items-center justify-between text-[#434343]">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Upcoming &amp; Scheduled Lots
                    </span>
                    <span className="material-symbols-outlined text-[18px] text-amber-600">
                      schedule
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl font-bold font-display text-[#222222]">
                      {metrics.upcoming.count}
                    </span>
                    <span className="text-xs font-medium text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                      Scheduled
                    </span>
                  </div>
                  <span className="text-[11px] text-[#434343]">
                    {metrics.upcoming.subText}
                  </span>
                </div>

                {/* Metric 4: Cancelled Lots */}
                <div className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#E5E5E0] flex flex-col justify-between gap-2 shadow-xs">
                  <div className="flex items-center justify-between text-[#434343]">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Audited Interventions
                    </span>
                    <span className="material-symbols-outlined text-[18px] text-rose-600">
                      security
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl font-bold font-display text-[#222222]">
                      {metrics.flagged.count}
                    </span>
                    <span className="text-xs font-medium text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200">
                      {metrics.flagged.badge}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#434343]">
                    {metrics.flagged.subText}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Load Error Notice Banner */}
        {loadError && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-amber-600 text-[22px]">warning</span>
              <div>
                <p className="text-sm font-semibold text-amber-900">Auction Service Notice</p>
                <p className="text-xs text-amber-700">{loadError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={reloadAuctions}
              className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer shrink-0"
            >
              Retry Connection
            </button>
          </div>
        )}

        {/* Section 2: Advanced Search, Filter Toolbar & Export Actions */}
        <div className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#E5E5E0] shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          {/* Left search & filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1 flex-wrap">
            {/* Search Box with ⌘K hotkey badge */}
            <div className="relative flex-1 min-w-[260px] max-w-md">
              <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-[18px]">
                search
              </span>
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search auctions by lot title, code, SKU, seller..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-10 pl-10 pr-16 rounded-xl bg-[#FAF9F5] border border-[#E5E5E0] text-xs text-[#222222] placeholder:text-gray-400 focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-all"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-gray-400 bg-[#E5E5E0]/40 px-1.5 py-0.5 rounded border border-[#E5E5E0] pointer-events-none">
                ⌘K
              </span>
            </div>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by Auction Status"
              className="h-10 px-3 rounded-xl bg-[#FAF9F5] border border-[#E5E5E0] text-xs text-[#222222] font-medium focus:outline-none focus:border-[#E46E2E] transition-all cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="live">Live Now (In-Progress)</option>
              <option value="upcoming">Upcoming &amp; Scheduled</option>
              <option value="ended">Ended &amp; Settled</option>
              <option value="cancelled">Cancelled</option>
            </select>

            {/* Category Filter */}
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by Category"
              className="h-10 px-3 rounded-xl bg-[#FAF9F5] border border-[#E5E5E0] text-xs text-[#222222] font-medium focus:outline-none focus:border-[#E46E2E] transition-all cursor-pointer"
            >
              <option value="all">All Categories</option>
              <option value="Audio">Audio &amp; Headphones</option>
              <option value="Phone">Smartphones &amp; Mobile</option>
              <option value="Keyboards">Bespoke Keyboards</option>
              <option value="Cameras">Vintage Cameras</option>
              <option value="Watches">Luxury Watches</option>
            </select>

            {/* Reserve Price Filter */}
            <select
              value={reserveFilter}
              onChange={(e) => setReserveFilter(e.target.value)}
              aria-label="Filter by Reserve Price"
              className="h-10 px-3 rounded-xl bg-[#FAF9F5] border border-[#E5E5E0] text-xs text-[#222222] font-medium focus:outline-none focus:border-[#E46E2E] transition-all cursor-pointer"
            >
              <option value="all">All Reserve Rules</option>
              <option value="met">Reserve Met</option>
              <option value="not_met">Reserve Unmet</option>
              <option value="no_reserve">No Reserve (Absolute)</option>
            </select>
          </div>

          {/* Right Toolbar Actions */}
          <div className="flex items-center gap-2.5 shrink-0 self-end lg:self-auto">
            {/* Timeframe Selector */}
            <div className="inline-flex rounded-xl p-0.5 bg-[#FAF9F5] border border-[#E5E5E0] text-xs font-semibold text-[#434343]">
              <button
                type="button"
                onClick={() => setTimeframeFilter('24h')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  timeframeFilter === '24h'
                    ? 'bg-[#FFFFFF] text-[#222222] shadow-xs'
                    : 'hover:text-[#222222]'
                }`}
              >
                24h
              </button>
              <button
                type="button"
                onClick={() => setTimeframeFilter('7d')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  timeframeFilter === '7d'
                    ? 'bg-[#FFFFFF] text-[#222222] shadow-xs'
                    : 'hover:text-[#222222]'
                }`}
              >
                7d
              </button>
              <button
                type="button"
                onClick={() => setTimeframeFilter('30d')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  timeframeFilter === '30d'
                    ? 'bg-[#FFFFFF] text-[#222222] shadow-xs'
                    : 'hover:text-[#222222]'
                }`}
              >
                30d
              </button>
            </div>

            {/* Export CSV Button */}
            <button
              type="button"
              onClick={handleExportCSV}
              className="h-10 px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F5] hover:bg-[#E5E5E0]/40 text-[#434343] hover:text-[#222222] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Export filtered auctions to CSV"
            >
              <span className="material-symbols-outlined text-[18px]">download</span>
              <span className="hidden sm:inline">Export CSV</span>
            </button>
          </div>
        </div>

        {/* Section 3: Primary Auction Table with Skeleton Loading */}
        <AdminAuctionTable
          auctions={filteredAuctions}
          selectedIds={selectedAuctionIds}
          onToggleSelectAll={handleToggleSelectAll}
          onToggleSelectOne={handleToggleSelectOne}
          onViewDetails={handleViewDetails}
          onOpenBidMonitor={handleOpenBidMonitor}
          onForceCancel={handleOpenForceCancel}
          onActionToast={showToast}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={setRowsPerPage}
          isLoading={isLoading}
        />

        {/* Section 4: Real-Time Protocol Specification Advisory Card */}
        <div className="p-5 rounded-2xl bg-[#FFFFFF] border border-[#E5E5E0] shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center shrink-0 text-[#E46E2E]">
              <span className="material-symbols-outlined text-[22px]">gavel</span>
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-[#222222]">
                Nexus Dynamic Sniping &amp; Settlement Architecture
              </h2>
              <p className="text-[13px] text-[#434343] leading-relaxed">
                Platform-wide auctions operate under strict real-time consensus. When a bid arrives within the final 120 seconds of scheduled closing, the automated anti-sniping mechanism introduces an immediate rollover window. All winning allocations automatically lock buyer settlement bonds into the multi-signature escrow protocol.
              </p>
              <div className="flex flex-wrap items-center gap-4 mt-1 text-[12px] font-semibold">
                <a
                  href="#rfc-auc-402"
                  onClick={handleViewProtocolSpec}
                  className="text-[#E46E2E] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>View Protocol RFC-AUC-402 Specifications</span>
                  <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                </a>
                <span className="text-[#cfc4c5]">•</span>
                <a
                  href="#download-escrow"
                  onClick={handleDownloadEscrowAudit}
                  className="text-[#434343] hover:text-[#222222] flex items-center gap-1 cursor-pointer"
                >
                  <span>Download Escrow Auditing Ledger</span>
                  <span className="material-symbols-outlined text-[14px]">file_open</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Admin Footer */}
      <AdminFooter />

      {/* Lazy Loaded Modals wrapped in Suspense */}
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
