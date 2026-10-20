import { useState, useMemo } from 'react'
import SellerHeader from '../../components/layout/SellerHeader'
import SellerFooter from '../../components/layout/SellerFooter'
import { AuctionsSummaryHero } from '../../components/seller/auctions/AuctionsSummaryHero'
import { AuctionsFilterToolbar } from '../../components/seller/auctions/AuctionsFilterToolbar'
import { AuctionsTable } from '../../components/seller/auctions/AuctionsTable'
import { AuctionBidHistoryDrawer } from '../../components/seller/auctions/AuctionBidHistoryDrawer'
import { CreateAuctionModal } from '../../components/seller/auctions/CreateAuctionModal'
import { AiAuctionAdvisorModal } from '../../components/seller/auctions/AiAuctionAdvisorModal'
import {
  SELLER_AUCTIONS_DATA,
  getAuctionKPIs,
} from '../../api/seller/auctions.mock'
import { navigate } from '../../utils/navigation'

export function SellerAuctionsPage() {
  const [auctions, setAuctions] = useState(() => [...SELLER_AUCTIONS_DATA])
  const [activeTab, setActiveTab] = useState('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All Categories')
  const [sortBy, setSortBy] = useState('ending_soon')

  // Modals & Drawers
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isAiAdvisorOpen, setIsAiAdvisorOpen] = useState(false)
  const [selectedLotForBidHistory, setSelectedLotForBidHistory] = useState(null)
  const [aiPresetValues, setAiPresetValues] = useState(null)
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
  const handleRefresh = () => {
    setAuctions([...SELLER_AUCTIONS_DATA])
    showToast('Auction feeds synchronized with Nexus Engine!')
  }

  // Create new auction
  const handleCreateAuction = (newLot) => {
    setAuctions((prev) => [newLot, ...prev])
    setAiPresetValues(null)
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

  // Handle applying Argon 4 AI Recommendation
  const handleApplyAiRecommendation = (rec) => {
    setAiPresetValues(rec)
    setIsCreateModalOpen(true)
    showToast('Argon 4 valuation parameters applied to Create Auction form!')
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
          onCreateAuction={() => {
            setAiPresetValues(null)
            setIsCreateModalOpen(true)
          }}
          onOpenAiAdvisor={() => setIsAiAdvisorOpen(true)}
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
        key={isCreateModalOpen ? (aiPresetValues?.title || 'open') : 'closed'}
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false)
          setAiPresetValues(null)
        }}
        onCreateAuction={handleCreateAuction}
        initialValues={aiPresetValues}
      />

      {/* Argon 4 AI Pricing & Timing Advisor Modal */}
      <AiAuctionAdvisorModal
        isOpen={isAiAdvisorOpen}
        onClose={() => setIsAiAdvisorOpen(false)}
        onApplyRecommendation={handleApplyAiRecommendation}
      />

      {/* Footer */}
      <SellerFooter />
    </div>
  )
}

export default SellerAuctionsPage
