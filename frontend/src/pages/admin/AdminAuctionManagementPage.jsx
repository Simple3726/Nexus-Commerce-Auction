import { useState, useMemo, useEffect, useRef } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import AdminAuctionTable from '../../components/admin/auctions/AdminAuctionTable'
import LiveBidStreamModal from '../../components/admin/auctions/LiveBidStreamModal'
import ForceCancelModal from '../../components/admin/auctions/ForceCancelModal'
import CreateAuctionModal from '../../components/admin/auctions/CreateAuctionModal'
import { MOCK_ADMIN_AUCTIONS } from '../../data/mockAdminAuctions'
import { fetchAdminAuctions } from '../../api/adminAuctions'

export default function AdminAuctionManagementPage() {
  const [auctions, setAuctions] = useState(() => {
    try {
      const saved = localStorage.getItem('nexus_admin_auctions')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
    } catch {
      // ignore
    }
    return MOCK_ADMIN_AUCTIONS
  })

  useEffect(() => {
    let isMounted = true
    const loadAuctions = async () => {
      try {
        const list = await fetchAdminAuctions()
        if (isMounted && Array.isArray(list) && list.length > 0) {
          setAuctions(list)
          try {
            localStorage.setItem('nexus_admin_auctions', JSON.stringify(list))
          } catch {
            // ignore
          }
        }
      } catch (err) {
        console.warn('Failed to fetch admin auctions:', err)
      }
    }
    loadAuctions()

    const handleUpdate = () => {
      try {
        const saved = localStorage.getItem('nexus_admin_auctions')
        if (saved) {
          const parsed = JSON.parse(saved)
          if (Array.isArray(parsed) && parsed.length > 0) setAuctions(parsed)
        }
      } catch {
        // ignore
      }
    }
    window.addEventListener('nexus_admin_auctions_updated', handleUpdate)
    return () => {
      isMounted = false
      window.removeEventListener('nexus_admin_auctions_updated', handleUpdate)
    }
  }, [])

  const metrics = useMemo(() => {
    const live = auctions.filter((a) => a.status === 'live').length
    const upcoming = auctions.filter((a) => a.status === 'upcoming' || a.status === 'scheduled').length
    return {
      totalAuctions: {
        count: auctions.length.toLocaleString(),
        growth: '+0.0%',
        subText: 'vs baseline',
      },
      activeLive: {
        count: `${live} Auctions`,
        traffic: live > 0 ? 'Active Traffic' : 'Idle',
        volume: '$0.00 Current Vol',
      },
      upcoming: {
        count: `${upcoming} Lots`,
        subText: 'Scheduled catalog open',
      },
      flagged: {
        count: '0 Flagged',
        badge: 'Nominal',
        subText: 'All auctions compliant',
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
  const [notificationToast, setNotificationToast] = useState(null)

  const searchInputRef = useRef(null)

  const showToast = (message) => {
    setNotificationToast(message)
    setTimeout(() => {
      setNotificationToast(null)
    }, 3500)
  }

  // Keyboard shortcut: ⌘K or Ctrl+K to focus search input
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
  const filteredAuctions = useMemo(() => {
    return auctions.filter((auction) => {
      // Search Query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const matchTitle = auction.title.toLowerCase().includes(query)
        const matchId = auction.id.toLowerCase().includes(query)
        const matchSeller = auction.seller?.name.toLowerCase().includes(query)
        const matchCategory = auction.category.toLowerCase().includes(query)
        if (!matchTitle && !matchId && !matchSeller && !matchCategory) {
          return false
        }
      }

      // Status Filter
      if (statusFilter !== 'all') {
        if (statusFilter === 'live') {
          if (auction.status !== 'LIVE' && auction.status !== 'CLOSING') {
            return false
          }
        } else if (statusFilter === 'upcoming') {
          if (auction.status !== 'UPCOMING') {
            return false
          }
        } else if (statusFilter === 'escrow') {
          if (auction.status !== 'ESCROW HELD') {
            return false
          }
        } else if (statusFilter === 'settled') {
          if (auction.status !== 'ENDED') {
            return false
          }
        } else if (statusFilter === 'cancelled') {
          if (auction.status !== 'CANCELLED') {
            return false
          }
        }
      }

      // Category Filter
      if (categoryFilter !== 'all') {
        const catMap = {
          vintage_horology: 'Vintage Horology',
          rangefinders_optics: 'Classic Rangefinders & Optics',
          artisan_keyboards: 'Artisan Keyboards & Computing',
          rare_footwear: 'Rare Footwear & Apparel',
          first_editions: 'First Editions & Manuscripts',
        }
        const targetCategory = catMap[categoryFilter] || categoryFilter
        if (
          auction.category.toLowerCase() !== targetCategory.toLowerCase() &&
          !auction.category.toLowerCase().includes(categoryFilter.toLowerCase())
        ) {
          return false
        }
      }

      // Reserve Status Filter
      if (reserveFilter !== 'all') {
        if (reserveFilter === 'reserve_met') {
          if (!auction.reserveMet || auction.isNoReserve) return false
        } else if (reserveFilter === 'reserve_pending') {
          if (auction.reserveMet || auction.isNoReserve) return false
        } else if (reserveFilter === 'no_reserve') {
          if (!auction.isNoReserve) return false
        }
      }

      return true
    })
  }, [auctions, searchQuery, statusFilter, categoryFilter, reserveFilter])

  // Selection Handlers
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

  // Export Ledger CSV
  const handleExportCsv = () => {
    const headers = [
      'Lot ID',
      'Title',
      'Category',
      'Seller Name',
      'Seller Email',
      'Current Bid (USD)',
      'Starting Price (USD)',
      'Reserve Price (USD)',
      'Total Bids',
      'Status',
      'Time Remaining',
    ]

    const rows = filteredAuctions.map((a) => [
      a.id,
      `"${a.title.replace(/"/g, '""')}"`,
      `"${a.category}"`,
      `"${a.seller.name}"`,
      `"${a.seller.email}"`,
      a.currentBid,
      a.startingPrice,
      a.reservePrice || 0,
      a.totalBids,
      a.status,
      `"${a.timeRemaining}"`,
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
  const handleSaveAuction = (newLot) => {
    setAuctions((prev) => {
      const updated = [newLot, ...prev]
      try {
        localStorage.setItem('nexus_admin_auctions', JSON.stringify(updated))
        window.dispatchEvent(new Event('nexus_admin_auctions_updated'))
      } catch {
        // ignore
      }
      return updated
    })
    showToast(`New auction lot created: ${newLot.title}`)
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

  const handleConfirmForceCancel = ({ auctionId, reason }) => {
    setAuctions((prev) => {
      const updated = prev.map((a) =>
        a.id === auctionId
          ? {
              ...a,
              status: 'CANCELLED',
              statusLabel: 'CANCELLED',
              timeRemaining: 'Cancelled',
              isTerminated: true,
              cancellationReason: reason,
            }
          : a
      )
      try {
        localStorage.setItem('nexus_admin_auctions', JSON.stringify(updated))
        window.dispatchEvent(new Event('nexus_admin_auctions_updated'))
      } catch {
        // ignore
      }
      return updated
    })
    showToast(`Auction ${auctionId} force-cancelled under RFC-AUC-402 protocol`)
  }

  // View Catalog Details
  const handleViewDetails = (auction) => {
    showToast(`Viewing lot details for ${auction.id}: ${auction.title}`)
  }

  const handleDownloadEscrowAudit = (e) => {
    e.preventDefault()
    handleExportCsv()
  }

  const handleViewProtocolSpec = (e) => {
    e.preventDefault()
    showToast('RFC-AUC-402 Live Consensus & Escrow Specification v4.2 active')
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
      <AdminHeader activeNav="auctions" />

      {/* Main Content Area */}
      <main className="w-full flex-1 pt-24 xl:pt-20 bg-[#FAF9F5]">
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
          {/* Top Breadcrumb & Header Zone */}
          <div className="flex flex-col gap-2">
            {/* Breadcrumb */}
            <nav className="flex items-center gap-2 text-[12px] text-[#434343]">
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
              <span className="text-[#cfc4c5]">/</span>
              <span className="text-[#434343]">Operations &amp; Governance</span>
              <span className="text-[#cfc4c5]">/</span>
              <span className="font-semibold text-[#222222]">Auction Management</span>
            </nav>

            {/* Title & Live Status Badges */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h1 className="text-[26px] font-bold tracking-tight text-[#222222] leading-tight flex items-center gap-2.5">
                  <span>Auction Management</span>
                  <span className="text-[12px] font-semibold tracking-wide uppercase px-2 py-0.5 rounded bg-surface-container text-[#434343] font-mono border border-[#E5E5E0]">
                    Live Engine v4.2
                  </span>
                </h1>
                <p className="text-[14px] text-[#434343] mt-1">
                  Monitor platform-wide live auctions, track bidding activities, handle settlements, and perform administrative force cancellations
                </p>
              </div>

              {/* Operational Telemetry Badges */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Live Engine Badge */}
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E5E5E0] shadow-2xs">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <span className="text-[12px] font-medium text-[#222222]">
                    Live Engine:{' '}
                    <span className="font-semibold text-emerald-600">WebSocket 99.98% SLA</span>
                  </span>
                </div>

                {/* Escrow Active Badge */}
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E5E5E0] shadow-2xs">
                  <span className="material-symbols-outlined text-[16px] text-[#434343]">
                    lock_clock
                  </span>
                  <span className="text-[12px] font-medium text-[#222222]">
                    Escrow Bonded:{' '}
                    <span className="font-semibold text-[#222222]">$4.85M Active</span>
                  </span>
                </div>

                {/* Anti-Sniping Badge */}
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E5E5E0] shadow-2xs">
                  <span className="material-symbols-outlined text-[16px] text-[#E46E2E]">
                    timelapse
                  </span>
                  <span className="text-[12px] font-medium text-[#222222]">
                    Anti-Sniping:{' '}
                    <span className="font-semibold text-[#E46E2E]">2m Extension Active</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 1: Summary Metrics Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Metric 1: Total Auctions */}
            <div className="bg-[#FFFFFF] p-5 rounded-xl border border-[#E5E5E0] flex flex-col justify-between transition-all hover:border-[#cfc4c5] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium text-[#434343]">
                  Total Auctions (All-Time)
                </span>
                <div className="w-8 h-8 rounded-lg bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#222222]">
                  <span className="material-symbols-outlined text-[18px]">gavel</span>
                </div>
              </div>
              <div className="mt-3">
                <div className="text-[28px] font-bold text-[#222222] tracking-tight leading-none">
                  {metrics.totalAuctions.count}
                </div>
                <div className="flex items-center gap-1.5 mt-2">
                  <span className="flex items-center text-[12px] font-semibold text-emerald-600">
                    <span className="material-symbols-outlined text-[14px]">trending_up</span>{' '}
                    {metrics.totalAuctions.growth}
                  </span>
                  <span className="text-[12px] text-[#434343]">
                    {metrics.totalAuctions.subText}
                  </span>
                </div>
              </div>
            </div>

            {/* Metric 2: Active Live Auctions */}
            <div className="bg-[#FFFFFF] p-5 rounded-xl border border-[#E5E5E0] flex flex-col justify-between transition-all hover:border-[#cfc4c5] shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-medium text-[#434343]">
                    Active Live Auctions
                  </span>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                </div>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700">
                  <span className="material-symbols-outlined text-[18px]">sensors</span>
                </div>
              </div>
              <div className="mt-3">
                <div className="text-[28px] font-bold text-[#222222] tracking-tight leading-none">
                  {metrics.activeLive.count}
                </div>
                <div className="flex items-center gap-2 mt-2 text-[12px]">
                  <span className="font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                    {metrics.activeLive.traffic}
                  </span>
                  <span className="text-[#434343] font-mono font-medium">
                    {metrics.activeLive.volume}
                  </span>
                </div>
              </div>
            </div>

            {/* Metric 3: Upcoming Scheduled */}
            <div className="bg-[#FFFFFF] p-5 rounded-xl border border-[#E5E5E0] flex flex-col justify-between transition-all hover:border-[#cfc4c5] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium text-[#434343]">
                  Upcoming Scheduled
                </span>
                <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-700">
                  <span className="material-symbols-outlined text-[18px]">calendar_today</span>
                </div>
              </div>
              <div className="mt-3">
                <div className="text-[28px] font-bold text-[#222222] tracking-tight leading-none">
                  {metrics.upcoming.count}
                </div>
                <div className="flex items-center gap-1.5 mt-2 text-[12px] text-[#434343]">
                  <span className="material-symbols-outlined text-[14px] text-sky-600">
                    schedule
                  </span>
                  <span>{metrics.upcoming.subtext || metrics.upcoming.subText}</span>
                </div>
              </div>
            </div>

            {/* Metric 4: Flagged / Disputed */}
            <div className="bg-[#FFFFFF] p-5 rounded-xl border border-[#E5E5E0] flex flex-col justify-between transition-all hover:border-[#cfc4c5] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium text-[#434343]">
                  Flagged / Disputed Lots
                </span>
                <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-700">
                  <span className="material-symbols-outlined text-[18px]">warning</span>
                </div>
              </div>
              <div className="mt-3">
                <div className="text-[28px] font-bold text-[#ba1a1a] tracking-tight leading-none flex items-center gap-2">
                  <span>{metrics.flagged.count}</span>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                    {metrics.flagged.badge}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-2 text-[12px] text-[#434343]">
                  <span>{metrics.flagged.subtext || metrics.flagged.subText}</span>
                </div>
              </div>
            </div>

          </div>

          {/* Section 2: Toolbar & Filter Area */}
          <div className="bg-[#FFFFFF] p-4 rounded-xl border border-[#E5E5E0] flex flex-col gap-3 shadow-xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Search Field */}
              <div className="relative flex-1 max-w-lg">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#434343] text-[18px]">
                  search
                </span>
                <input
                  ref={searchInputRef}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-14 py-2 bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg text-[13px] text-[#222222] placeholder-[#7e7576] focus:outline-none focus:border-[#222222] focus:bg-[#FFFFFF] transition-all"
                  placeholder="Search auctions by product name, ID, or seller..."
                  type="text"
                />
                <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono bg-[#FFFFFF] border border-[#E5E5E0] rounded text-[#434343] shadow-2xs">
                  ⌘K
                </kbd>
              </div>

              {/* Action CTA Buttons */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="hidden sm:flex items-center gap-1.5 px-3 py-2 text-[12px] font-medium text-[#434343] bg-[#FAF9F5] rounded-lg border border-[#E5E5E0]">
                  <span>
                    Showing <strong className="text-[#222222]">{filteredAuctions.length}</strong>{' '}
                    of 48 active
                  </span>
                </div>
                <button
                  onClick={handleExportCsv}
                  className="flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg text-[#222222] hover:bg-[#efeeea] transition-colors cursor-pointer"
                  type="button"
                >
                  <span className="material-symbols-outlined text-[16px]">file_download</span>
                  <span>Export Ledger (CSV)</span>
                </button>
                <button
                  onClick={() => setIsCreateModalOpen(true)}
                  className="flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold bg-[#E46E2E] text-white rounded-lg hover:bg-[#d05d1f] transition-colors shadow-xs cursor-pointer"
                  type="button"
                >
                  <span className="material-symbols-outlined text-[16px]">add_circle</span>
                  <span>Create Admin Auction</span>
                </button>
              </div>
            </div>

            {/* Advanced Filter Dropdowns */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 pt-3 border-t border-[#E5E5E0]">
              {/* Status Filter */}
              <div className="relative">
                <label className="block text-[10px] uppercase font-bold tracking-wider text-[#434343] mb-1">
                  Status
                </label>
                <div className="relative">
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full appearance-none bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg px-2.5 py-1.5 text-[12px] text-[#222222] font-medium focus:outline-none focus:border-[#222222] pr-7 cursor-pointer"
                  >
                    <option value="all">All Statuses (48 Live, 126 Upcoming, 14.2k Ended)</option>
                    <option value="live">Live Auctions (48)</option>
                    <option value="upcoming">Upcoming Lots (126)</option>
                    <option value="escrow">Ended / Pending Escrow (29)</option>
                    <option value="settled">Settled &amp; Completed (14,198)</option>
                    <option value="cancelled">Force Cancelled (18)</option>
                  </select>
                  <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[#434343] text-[16px] pointer-events-none">
                    unfold_more
                  </span>
                </div>
              </div>

              {/* Category Filter */}
              <div className="relative">
                <label className="block text-[10px] uppercase font-bold tracking-wider text-[#434343] mb-1">
                  Category
                </label>
                <div className="relative">
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="w-full appearance-none bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg px-2.5 py-1.5 text-[12px] text-[#222222] font-medium focus:outline-none focus:border-[#222222] pr-7 cursor-pointer"
                  >
                    <option value="all">All Categories (Horology, Cameras, Audio, Art)</option>
                    <option value="vintage_horology">Vintage Horology</option>
                    <option value="rangefinders_optics">Classic Rangefinders &amp; Optics</option>
                    <option value="artisan_keyboards">Artisan Keyboards &amp; Computing</option>
                    <option value="rare_footwear">Rare Footwear &amp; Apparel</option>
                    <option value="first_editions">First Editions &amp; Manuscripts</option>
                  </select>
                  <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[#434343] text-[16px] pointer-events-none">
                    unfold_more
                  </span>
                </div>
              </div>

              {/* Reserve Status Filter */}
              <div className="relative">
                <label className="block text-[10px] uppercase font-bold tracking-wider text-[#434343] mb-1">
                  Reserve Status
                </label>
                <div className="relative">
                  <select
                    value={reserveFilter}
                    onChange={(e) => setReserveFilter(e.target.value)}
                    className="w-full appearance-none bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg px-2.5 py-1.5 text-[12px] text-[#222222] font-medium focus:outline-none focus:border-[#222222] pr-7 cursor-pointer"
                  >
                    <option value="all">All Reserve Types (Met, Pending, None)</option>
                    <option value="reserve_met">Reserve Met</option>
                    <option value="reserve_pending">Reserve Pending / Unmet</option>
                    <option value="no_reserve">No Reserve Auction (Absolute)</option>
                  </select>
                  <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[#434343] text-[16px] pointer-events-none">
                    unfold_more
                  </span>
                </div>
              </div>

              {/* Timeframe Window Filter */}
              <div className="relative">
                <label className="block text-[10px] uppercase font-bold tracking-wider text-[#434343] mb-1">
                  Timeframe Window
                </label>
                <div className="relative">
                  <select
                    value={timeframeFilter}
                    onChange={(e) => setTimeframeFilter(e.target.value)}
                    className="w-full appearance-none bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg px-2.5 py-1.5 text-[12px] text-[#222222] font-medium focus:outline-none focus:border-[#222222] pr-7 cursor-pointer"
                  >
                    <option value="30d">Last 30 Days</option>
                    <option value="48h">Next 48 Hours</option>
                    <option value="7d">Last 7 Days</option>
                    <option value="quarter">Current Fiscal Quarter</option>
                    <option value="custom">Custom Date Range...</option>
                  </select>
                  <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[#434343] text-[16px] pointer-events-none">
                    unfold_more
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Admin Auction Data Table */}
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
          />

          {/* Section 4: Bottom Governance & Protocol Notice Card */}
          <div className="bg-[#FFFFFF] p-5 sm:p-6 rounded-xl border border-[#E5E5E0] flex flex-col md:flex-row items-start gap-4 shadow-xs">
            <div className="w-10 h-10 rounded-lg bg-[#FAF9F5] border border-[#E5E5E0] shrink-0 flex items-center justify-center text-[#222222]">
              <span className="material-symbols-outlined text-[22px]">verified_user</span>
            </div>
            <div className="flex flex-col gap-1.5 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-bold text-[#222222] tracking-tight uppercase">
                  NEXUS LIVE AUCTION INTEGRITY &amp; ESCROW SETTLEMENT PROTOCOL (RFC-AUC-402)
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200">
                  ENFORCEMENT ACTIVE
                </span>
              </div>
              <p className="text-[13px] text-[#434343] leading-relaxed">
                Platform-wide auctions operate under strict real-time cryptographic consensus. When a bid arrives within the final 120 seconds of scheduled closing, the automated anti-sniping mechanism introduces an immediate 2-minute rollover window to ensure bid fairness. All winning allocations automatically lock buyer settlement bonds into the multi-signature escrow protocol. Administrative force cancellations generate non-repudiable ledger logs and dispatch immediate refunds to highest proxy bidders.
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

      {/* Live Bid Stream Monitor Drawer Modal */}
      <LiveBidStreamModal
        isOpen={isLiveStreamOpen}
        onClose={() => setIsLiveStreamOpen(false)}
        auction={selectedAuctionForStream}
        onForceCancel={handleOpenForceCancel}
      />

      {/* Admin Force Cancel Safeguard Dialog */}
      <ForceCancelModal
        isOpen={isForceCancelOpen}
        onClose={() => setIsForceCancelOpen(false)}
        auction={selectedAuctionForCancel}
        onConfirm={handleConfirmForceCancel}
      />

      {/* Create / Schedule Auction Lot Modal */}
      <CreateAuctionModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSaveAuction={handleSaveAuction}
      />
    </div>
  )
}
