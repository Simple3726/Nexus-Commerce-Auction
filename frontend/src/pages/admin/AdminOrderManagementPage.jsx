import { useState, useMemo } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import OrderMetricsOverview from '../../components/admin/orders/OrderMetricsOverview'
import OrderToolbar from '../../components/admin/orders/OrderToolbar'
import OrderTable from '../../components/admin/orders/OrderTable'
import OrderDetailDrawer from '../../components/admin/orders/OrderDetailDrawer'
import ForceReleaseEscrowModal from '../../components/admin/orders/ForceReleaseEscrowModal'
export default function AdminOrderManagementPage() {
  const [orders, setOrders] = useState([])

  const metrics = useMemo(() => {
    const totalCount = orders.length
    const gmv = orders.reduce((sum, o) => sum + (o.totalAmount || o.price || 0), 0)
    const formattedGmv = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(gmv)
    const inTransit = orders.filter((o) => o.status === 'in_transit' || o.status === 'shipping').length
    const escrowOrders = orders.filter((o) => o.type === 'auction' || o.status === 'escrow_hold').length

    return {
      totalOrders: {
        count: totalCount.toLocaleString(),
        growth: '+0.0%',
        subText: 'Total orders recorded',
      },
      totalGmv: {
        value: formattedGmv,
        growth: '+0.0%',
        subText: 'Volume gross merchandise',
      },
      escrowSecured: {
        badge: 'Escrow Bonded',
        value: formattedGmv,
        lockedCount: `${escrowOrders} transactions in vault custody`,
      },
      pendingSettlement: {
        count: inTransit.toString(),
        slaWarning: inTransit > 0 ? 'Active delivery' : 'All Clear',
        subText: 'Awaiting courier signoff',
      },
    }
  }, [orders])

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')

  // Selection State
  const [selectedOrderIds, setSelectedOrderIds] = useState([])

  // Modal / Drawer State
  const [selectedOrderForDetail, setSelectedOrderForDetail] = useState(null)
  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false)
  const [selectedOrderForEscrow, setSelectedOrderForEscrow] = useState(null)
  const [isEscrowModalOpen, setIsEscrowModalOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState(null)

  const showToast = (message, icon = 'check_circle') => {
    setToastMessage({ message, icon })
    setTimeout(() => {
      setToastMessage(null)
    }, 3500)
  }

  // Filter Logic
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchId = order.id.toLowerCase().includes(q)
        const matchNumber = order.orderNumber.toLowerCase().includes(q)
        const matchBuyer = order.buyer?.name?.toLowerCase().includes(q) || false
        const matchSeller = order.seller?.name?.toLowerCase().includes(q) || false
        const matchTracking = order.fulfillment?.trackingNumber?.toLowerCase().includes(q) || false
        const matchSku = order.items?.[0]?.sku?.toLowerCase().includes(q) || false
        const matchTitle = order.items?.[0]?.title?.toLowerCase().includes(q) || false

        if (
          !matchId &&
          !matchNumber &&
          !matchBuyer &&
          !matchSeller &&
          !matchTracking &&
          !matchSku &&
          !matchTitle
        ) {
          return false
        }
      }

      // Status
      if (statusFilter !== 'all') {
        if (order.status !== statusFilter) {
          return false
        }
      }

      // Type
      if (typeFilter !== 'all') {
        if (order.type !== typeFilter) {
          return false
        }
      }

      return true
    })
  }, [orders, searchQuery, statusFilter, typeFilter])

  // Selection Handlers
  const handleToggleSelectAll = () => {
    if (selectedOrderIds.length === filteredOrders.length) {
      setSelectedOrderIds([])
    } else {
      setSelectedOrderIds(filteredOrders.map((o) => o.id))
    }
  }

  const handleToggleSelectOrder = (orderId) => {
    setSelectedOrderIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    )
  }

  const handleResetFilters = () => {
    setSearchQuery('')
    setStatusFilter('all')
    setTypeFilter('all')
    setSelectedOrderIds([])
    showToast('Filters reset to default view')
  }

  // Inspect Handlers
  const handleInspectOrder = (order) => {
    setSelectedOrderForDetail(order)
    setIsDetailDrawerOpen(true)
  }

  const handleOpenEscrowModal = (order) => {
    setSelectedOrderForEscrow(order)
    setIsEscrowModalOpen(true)
  }

  const handleCopyTracking = (tracking) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(tracking)
    }
    showToast(`Tracking ${tracking} copied to clipboard!`, 'content_copy')
  }

  // Escrow Ruling Settlement Handler
  const handleConfirmEscrowAction = (orderId, actionType) => {
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          if (actionType === 'release') {
            return {
              ...ord,
              status: 'DELIVERED',
              statusLabel: 'Delivered & Settled',
              statusColor: 'emerald',
              financials: {
                ...ord.financials,
                escrowLocked: 0.0,
                payoutStatus: 'Settled & Transferred to Seller',
              },
            }
          } else if (actionType === 'refund') {
            return {
              ...ord,
              status: 'REFUNDED',
              statusLabel: 'Refunded to Buyer',
              statusColor: 'neutral',
              financials: {
                ...ord.financials,
                escrowLocked: 0.0,
                payoutStatus: '100% Refunded to Buyer Wallet',
              },
            }
          } else if (actionType === 'freeze') {
            return {
              ...ord,
              status: 'DISPUTED',
              statusLabel: 'Disputed / Frozen',
              statusColor: 'rose',
              financials: {
                ...ord.financials,
                payoutStatus: 'Escrow Frozen (Under Investigation)',
              },
            }
          }
        }
        return ord
      })
    )

    if (actionType === 'release') {
      showToast(`Escrow released for ${orderId}. Funds dispatched to seller.`, 'verified')
    } else if (actionType === 'refund') {
      showToast(`Order ${orderId} refunded to buyer successfully.`, 'undo')
    } else {
      showToast(`Order ${orderId} frozen. Escalated to Dispute Center.`, 'security')
    }
  }

  // Batch actions
  const handleBatchAction = (type) => {
    if (type === 'release') {
      setOrders((prev) =>
        prev.map((ord) => {
          if (selectedOrderIds.includes(ord.id)) {
            return {
              ...ord,
              status: 'DELIVERED',
              statusLabel: 'Delivered & Settled',
              financials: { ...ord.financials, escrowLocked: 0.0 },
            }
          }
          return ord
        })
      )
      showToast(`Batch released escrow for ${selectedOrderIds.length} orders.`, 'verified')
      setSelectedOrderIds([])
    } else if (type === 'freeze') {
      setOrders((prev) =>
        prev.map((ord) => {
          if (selectedOrderIds.includes(ord.id)) {
            return {
              ...ord,
              status: 'DISPUTED',
              statusLabel: 'Disputed / Frozen',
            }
          }
          return ord
        })
      )
      showToast(`Batch frozen funds for ${selectedOrderIds.length} orders.`, 'ac_unit')
      setSelectedOrderIds([])
    }
  }

  // Export CSV
  const handleExportCsv = () => {
    const headers = [
      'Order ID',
      'Created Time',
      'Type',
      'Status',
      'Item Title',
      'SKU',
      'Buyer Name',
      'Buyer Email',
      'Seller Name',
      'Total Amount ($)',
      'Escrow Locked ($)',
      'Carrier',
      'Tracking Number',
    ]

    const rows = filteredOrders.map((o) => [
      o.orderNumber,
      `"${o.displayTime}"`,
      o.type,
      o.status,
      `"${o.items?.[0]?.title || ''}"`,
      o.items?.[0]?.sku || '',
      `"${o.buyer?.name || ''}"`,
      o.buyer?.email || '',
      `"${o.seller?.name || ''}"`,
      o.financials?.totalAmount || 0,
      o.financials?.escrowLocked || 0,
      `"${o.fulfillment?.carrier || ''}"`,
      `"${o.fulfillment?.trackingNumber || ''}"`,
    ])

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')

    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `nexus_admin_orders_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    showToast('Orders report CSV exported successfully!', 'download_done')
  }

  const handleRefresh = () => {
    showToast('Order telemetry & carrier tracking synchronized.', 'sync')
  }

  return (
    <div className="bg-[#faf9f5] font-sans text-[#1b1c1a] min-h-screen flex flex-col">
      {/* Global Admin Header with active nav set to 'orders' */}
      <AdminHeader activeNav="orders" />

      {/* Toast Notification Container */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 transform transition-all duration-300 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#000000] text-white shadow-2xl border border-white/10 animate-in slide-in-from-bottom-5">
          <span className="material-symbols-outlined text-[20px] text-emerald-400">
            {toastMessage.icon || 'check_circle'}
          </span>
          <span className="text-xs font-medium tracking-wide">
            {toastMessage.message}
          </span>
        </div>
      )}

      {/* Main Container */}
      <main className="w-full pt-20 pb-16 flex-1 bg-[#faf9f5]">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-5">
          {/* Top KPI Metrics Overview */}
          <OrderMetricsOverview
            metrics={metrics}
            onExportCsv={handleExportCsv}
            onRefresh={handleRefresh}
          />

          {/* Search & Filter Toolbar */}
          <OrderToolbar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            typeFilter={typeFilter}
            onTypeFilterChange={setTypeFilter}
            selectedCount={selectedOrderIds.length}
            totalFiltered={filteredOrders.length}
            onResetFilters={handleResetFilters}
            onBatchAction={handleBatchAction}
          />

          {/* Orders Table */}
          <OrderTable
            orders={filteredOrders}
            selectedOrderIds={selectedOrderIds}
            onToggleSelectAll={handleToggleSelectAll}
            onToggleSelectOrder={handleToggleSelectOrder}
            onInspectOrder={handleInspectOrder}
            onOpenEscrowModal={handleOpenEscrowModal}
            onCopyTracking={handleCopyTracking}
          />
        </div>
      </main>

      {/* Slide-over Order Detail Drawer */}
      <OrderDetailDrawer
        order={selectedOrderForDetail}
        isOpen={isDetailDrawerOpen}
        onClose={() => setIsDetailDrawerOpen(false)}
        onOpenEscrowModal={(order) => {
          setIsDetailDrawerOpen(false)
          handleOpenEscrowModal(order)
        }}
        onCopyTracking={handleCopyTracking}
        onShowToast={showToast}
      />

      {/* Escrow Settlement & Arbitration Modal */}
      <ForceReleaseEscrowModal
        order={selectedOrderForEscrow}
        isOpen={isEscrowModalOpen}
        onClose={() => setIsEscrowModalOpen(false)}
        onConfirmAction={handleConfirmEscrowAction}
      />

      {/* Global Admin Footer */}
      <AdminFooter />
    </div>
  )
}
