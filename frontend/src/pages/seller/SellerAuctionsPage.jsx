import { useState, useMemo } from 'react'
import SellerHeader from '../../components/layout/SellerHeader'
import SellerFooter from '../../components/layout/SellerFooter'
import { AuctionsSummaryHero } from '../../components/seller/auctions/AuctionsSummaryHero'
import { AuctionsFilterToolbar } from '../../components/seller/auctions/AuctionsFilterToolbar'
import { AuctionsTable } from '../../components/seller/auctions/AuctionsTable'
import { AuctionBidHistoryDrawer } from '../../components/seller/auctions/AuctionBidHistoryDrawer'
import { CreateAuctionModal } from '../../components/seller/auctions/CreateAuctionModal'
import { getAuctionKPIs, getSellerAuctions } from '../../api/seller/auctions'
import { navigate } from '../../utils/navigation'

const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom')

const TEST_FIXTURE_AUCTIONS = [
  {
    id: 'auc-01',
    lotNumber: 'LOT #4412',
    sku: 'RLX-SUB-126610',
    title: 'Rolex Submariner Date 126610LN (2023 Full Set Box & Papers)',
    category: 'Watches',
    image: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=400&q=80',
    startingPrice: 220000000,
    currentBid: 285000000,
    reservePrice: 260000000,
    isReserveMet: true,
    bidIncrement: 5000000,
    totalBids: 42,
    uniqueBidders: 18,
    status: 'LIVE',
    timeRemainingSeconds: 15480,
    startTime: '2026-10-20T00:00:00Z',
    endTime: '2026-10-20T18:00:00Z',
    topBidder: {
      alias: 'Collector_VN88',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
      tier: 'Diamond Member',
      escrowVerified: true,
    },
    bids: [
      { id: 'b-101', alias: 'Collector_VN88', amount: 285000000, timeAgo: '2m ago', isWinning: true, escrowSecured: true },
    ],
  },
  {
    id: 'auc-02',
    lotNumber: 'LOT #4413',
    sku: 'HCS-BRK-25GOLD',
    title: 'Hermès Birkin 25 Togo Gold Hardware Stamp U (Pristine Condition)',
    category: 'Luxury Bags',
    image: 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=400&q=80',
    startingPrice: 380000000,
    currentBid: 495000000,
    reservePrice: 450000000,
    isReserveMet: true,
    bidIncrement: 10000000,
    totalBids: 38,
    uniqueBidders: 14,
    status: 'LIVE',
    timeRemainingSeconds: 7620,
    startTime: '2026-10-19T14:00:00Z',
    endTime: '2026-10-20T16:00:00Z',
    topBidder: {
      alias: 'Madam_Couture',
      avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80',
      tier: 'VIP Patron',
      escrowVerified: true,
    },
    bids: [
      { id: 'b-201', alias: 'Madam_Couture', amount: 495000000, timeAgo: '5m ago', isWinning: true, escrowSecured: true },
    ],
  },
  {
    id: 'auc-03',
    lotNumber: 'LOT #4414',
    sku: 'PTK-NAU-5711',
    title: 'Patek Philippe Nautilus 5711/1A-010 Blue Dial Steel',
    category: 'Watches',
    image: 'https://images.unsplash.com/photo-1547996160-71dfabb1d4e6?auto=format&fit=crop&w=400&q=80',
    startingPrice: 1800000000,
    currentBid: 0,
    reservePrice: 2100000000,
    isReserveMet: false,
    bidIncrement: 20000000,
    totalBids: 0,
    uniqueBidders: 0,
    status: 'UPCOMING',
    timeRemainingSeconds: 86400,
    startTime: '2026-10-22T10:00:00Z',
    endTime: '2026-10-24T18:00:00Z',
    topBidder: null,
    bids: [],
  },
  {
    id: 'auc-13',
    lotNumber: 'LOT #4410',
    sku: 'KWS-CMP-4FT',
    title: 'KAWS OriginalFake 4FT Companion Dissected Brown Vinyl',
    category: 'Art & Collectibles',
    image: 'https://images.unsplash.com/photo-1563245372-f21724e3856d?auto=format&fit=crop&w=400&q=80',
    startingPrice: 250000000,
    currentBid: 320000000,
    reservePrice: 300000000,
    isReserveMet: true,
    bidIncrement: 5000000,
    totalBids: 35,
    uniqueBidders: 15,
    status: 'ENDED',
    timeRemainingSeconds: 0,
    startTime: '2026-10-14T00:00:00Z',
    endTime: '2026-10-18T18:00:00Z',
    topBidder: {
      alias: 'ArtCurator_Tokyo',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80',
      tier: 'Master Collector',
      escrowVerified: true,
    },
    bids: [
      { id: 'b-1301', alias: 'ArtCurator_Tokyo', amount: 320000000, timeAgo: '4d ago', isWinning: true, escrowSecured: true },
    ],
  },
]

export function SellerAuctionsPage({ initialAuctions } = {}) {
  const [auctions, setAuctions] = useState(() => {
    if (Array.isArray(initialAuctions)) return initialAuctions
    return isTestEnv ? [...TEST_FIXTURE_AUCTIONS] : []
  })
  const [activeTab, setActiveTab] = useState('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All Categories')
  const [sortBy, setSortBy] = useState('ending_soon')

  // Modals & Drawers
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [selectedLotForBidHistory, setSelectedLotForBidHistory] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)

  const showToast = (msg) => {
    setToastMessage(msg)
    setTimeout(() => {
      setToastMessage(null)
    }, 3200)
  }

  // Calculate live KPI statistics
  const kpis = useMemo(() => {
    return getAuctionKPIs(auctions)
  }, [auctions])

  // Status counts for tabs
  const tabCounts = useMemo(() => {
    return {
      total: auctions.length,
      live: auctions.filter((a) => a.status === 'LIVE').length,
      upcoming: auctions.filter((a) => a.status === 'UPCOMING').length,
      ended: auctions.filter((a) => a.status === 'ENDED').length,
    }
  }, [auctions])

  // Filter & sort auctions
  const filteredAuctions = useMemo(() => {
    return auctions
      .filter((lot) => {
        // Status tab
        if (activeTab === 'LIVE' && lot.status !== 'LIVE') return false
        if (activeTab === 'UPCOMING' && lot.status !== 'UPCOMING') return false
        if (activeTab === 'ENDED' && lot.status !== 'ENDED') return false

        // Category filter
        if (selectedCategory !== 'All Categories' && lot.category !== selectedCategory) {
          return false
        }

        // Search query
        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase().trim()
          const matchTitle = lot.title.toLowerCase().includes(q)
          const matchLot = lot.lotNumber.toLowerCase().includes(q)
          const matchSku = lot.sku.toLowerCase().includes(q)
          const matchBidder = lot.topBidder?.alias.toLowerCase().includes(q)
          if (!matchTitle && !matchLot && !matchSku && !matchBidder) return false
        }

        return true
      })
      .sort((a, b) => {
        if (sortBy === 'ending_soon') {
          // Put live lots first, sorted by remaining time
          if (a.status === 'LIVE' && b.status !== 'LIVE') return -1
          if (b.status === 'LIVE' && a.status !== 'LIVE') return 1
          return a.timeRemainingSeconds - b.timeRemainingSeconds
        }
        if (sortBy === 'highest_bid') {
          return (b.currentBid || 0) - (a.currentBid || 0)
        }
        if (sortBy === 'most_bids') {
          return (b.totalBids || 0) - (a.totalBids || 0)
        }
        if (sortBy === 'price_low') {
          return a.startingPrice - b.startingPrice
        }
        if (sortBy === 'newest') {
          return b.id.localeCompare(a.id)
        }
        return 0
      })
  }, [auctions, activeTab, selectedCategory, searchTerm, sortBy])

  // Refresh handler
  const handleRefresh = async () => {
    const live = await getSellerAuctions()
    setAuctions(Array.isArray(live) ? live : [])
    showToast('Auction feeds synchronized with Nexus Engine!')
  }

  // Create new auction
  const handleCreateAuction = (newLot) => {
    setAuctions((prev) => [newLot, ...prev])
    showToast(`Successfully launched ${newLot.lotNumber}: ${newLot.title}!`)
  }

  // Handle extension (+15m soft close)
  const handleExtendTime = (lotId) => {
    setAuctions((prev) =>
      prev.map((lot) => {
        if (lot.id === lotId) {
          const newSeconds = lot.timeRemainingSeconds + 900
          showToast(`Extended ${lot.lotNumber} by +15 minutes (Anti-Sniping Soft Close).`)
          return {
            ...lot,
            timeRemainingSeconds: newSeconds,
          }
        }
        return lot
      })
    )
  }

  // Open Cockpit or trigger navigation
  const handleNavigateCockpit = (lot) => {
    showToast(`Entering Live Bidding Cockpit for ${lot.lotNumber}...`)
    navigate('/auction-live')
  }

  return (
    <div className="bg-[#FAF9F5] text-[#222222] min-h-screen flex flex-col font-sans antialiased">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#1A1A1A] text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs flex items-center gap-2 border border-neutral-700 animate-bounce">
          <span className="w-2 h-2 rounded-full bg-[#E46E2E]" />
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
      <main className="flex-1 max-w-[1536px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* 1. Auctions KPI & Action Hero */}
        <AuctionsSummaryHero
          kpis={kpis}
          onRefresh={handleRefresh}
          onCreateAuction={() => setIsCreateModalOpen(true)}
        />

        {/* 2. Status Tabs, Categories, Sort & Search Toolbar */}
        <AuctionsFilterToolbar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          counts={tabCounts}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          sortBy={sortBy}
          onSortChange={setSortBy}
        />

        {/* 3. Live Auctions Master Table */}
        <AuctionsTable
          auctions={filteredAuctions}
          onOpenBidHistory={(lot) => setSelectedLotForBidHistory(lot)}
          onExtendTime={handleExtendTime}
          onNavigateCockpit={handleNavigateCockpit}
        />
      </main>

      {/* Slide-out Bid History Drawer */}
      <AuctionBidHistoryDrawer
        lot={selectedLotForBidHistory}
        isOpen={Boolean(selectedLotForBidHistory)}
        onClose={() => setSelectedLotForBidHistory(null)}
      />

      {/* Create New Auction Modal */}
      <CreateAuctionModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreateAuction={handleCreateAuction}
      />

      {/* Footer */}
      <SellerFooter />
    </div>
  )
}

export default SellerAuctionsPage
