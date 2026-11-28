import { lazy, Suspense, useState, useMemo, useEffect, useCallback } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import OrderMetricsOverview from '../../components/admin/orders/OrderMetricsOverview'
import OrderToolbar from '../../components/admin/orders/OrderToolbar'
import OrderTable from '../../components/admin/orders/OrderTable'

const OrderDetailDrawer = lazy(() => import('../../components/admin/orders/OrderDetailDrawer'))
const ForceReleaseEscrowModal = lazy(() => import('../../components/admin/orders/ForceReleaseEscrowModal'))

const SHIPPING_STATUSES = ['PROCESSING', 'SHIPPED', 'IN_TRANSIT', 'SHIPPING']

function getStatusFilterFromLocation() {
  if (typeof window === 'undefined') return 'all'
  const params = new URLSearchParams(window.location.search)
  const raw = params.get('status')
  if (!raw) return 'all'
  const normalized = raw.trim().toUpperCase()
  if (normalized === 'SHIPPING') return 'SHIPPING'
  return normalized
}
import { fetchAllAdminOrders, updateAdminOrderStatus, ORDER_STATUS_LABELS_VI } from '../../api/orders'
import { getPublicUserProfile } from '../../api/user'
import { useOrderRealtimeSync } from '../../hooks/useOrderRealtimeSync'

function normalizeAdminOrder(raw) {
  if (!raw) return null;
  const id = raw.id || raw.orderId || 'NX-ORDER';
  const orderNumber = raw.orderNumber || (String(id).startsWith('#') ? id : `#${id}`);

  let buyerName = 'Khách hàng';
  let buyerPhone = '0901234567';
  let buyerAddress = 'Địa chỉ giao hàng';

  if (raw.receiver) {
    buyerName = raw.receiver.fullName || raw.receiver.name || buyerName;
    buyerPhone = raw.receiver.phone || buyerPhone;
    buyerAddress =
      [raw.receiver.address || raw.receiver.street, raw.receiver.ward, raw.receiver.city]
        .filter(Boolean)
        .join(', ') || buyerAddress;
  } else if (raw.destination) {
    buyerName = raw.destination.recipientName || buyerName;
    buyerPhone = raw.destination.phone || buyerPhone;
    buyerAddress = raw.destination.address || buyerAddress;
  } else if (raw.shippingAddress) {
    try {
      const parsed = typeof raw.shippingAddress === 'string' ? JSON.parse(raw.shippingAddress) : raw.shippingAddress;
      buyerName = parsed.fullName || parsed.recipientName || buyerName;
      buyerPhone = parsed.phone || buyerPhone;
      buyerAddress = parsed.street || parsed.fullAddress || [parsed.ward, parsed.city].filter(Boolean).join(', ') || buyerAddress;
    } catch {
      buyerAddress = String(raw.shippingAddress);
    }
  }

  const items = Array.isArray(raw.items) && raw.items.length > 0
    ? raw.items.map((it, idx) => ({
        id: it.orderItemId || it.id || `item-${idx}`,
        sellerId: it.sellerId || it.seller_id || null,
        title: it.productName || it.title || 'Sản phẩm Nexus',
        sku: it.skuCode || it.sku || `SKU-${idx}`,
        quantity: it.quantity || 1,
        unitPrice: Number(it.unitPrice || it.price || 0),
        image: it.productImageUrl || it.imageUrl || it.image || 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=120&auto=format&fit=crop&q=80',
        condition: it.condition || 'Chính hãng',
      }))
    : [
        {
          id: `item-${id}`,
          sellerId: raw.sellerId || raw.seller_id || null,
          title: raw.title || 'Sản phẩm giao dịch',
          sku: 'SKU-NEXUS',
          quantity: 1,
          unitPrice: Number(raw.totalAmount || 0),
          image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=120&auto=format&fit=crop&q=80',
          condition: 'Chính hãng',
        },
      ];

  const sellerId = raw.sellerId || raw.seller_id || raw.seller?.id || items[0]?.sellerId || null;
  const buyerId = raw.userId || raw.user_id || raw.buyerId || raw.buyer_id || raw.buyer?.id || null;
  const explicitSellerName =
    raw.seller?.storeName ||
    raw.seller?.name ||
    (raw.sellerReview?.sellerName && raw.sellerReview.sellerName !== 'NEXUS Official Store'
      ? raw.sellerReview.sellerName
      : null);

  const totalAmount = Number(raw.totalAmount || raw.subtotal || raw.financials?.totalDisbursed || 0);
  const subtotal = Number(raw.subtotal || totalAmount);
  const shippingFee = Number(raw.shippingFee || 0);
  const discountAmount = Number(raw.discountAmount || 0);
  const platformFee = 0;
  const netSellerPayout = Math.max(0, subtotal - discountAmount);
  const upperStatus = String(raw.status || 'PAID').toUpperCase();
  const escrowLocked = ['PAID', 'CONFIRMED', 'PROCESSING', 'SHIPPED'].includes(upperStatus) ? totalAmount : 0;

  return {
    id: String(id),
    orderId: String(id),
    orderNumber,
    createdAt: raw.createdAt || raw.placedAt || new Date().toISOString(),
    displayTime: raw.createdAt
      ? new Date(raw.createdAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
      : (raw.placedAt || 'Vừa xong'),
    type: raw.source === 'AUCTION' ? 'auction' : 'retail',
    paymentMethod: String(raw.paymentMethod || raw.payment_method || 'COD').toUpperCase(),
    status: raw.status || 'PAID',
    statusLabel: raw.statusLabel || ORDER_STATUS_LABELS_VI[raw.status] || raw.status,
    statusLockedByAdmin: Boolean(raw.statusLockedByAdmin),
    statusHistory: Array.isArray(raw.statusHistory) ? raw.statusHistory : [],
    buyer: {
      id: buyerId,
      name: buyerName,
      phone: buyerPhone,
      email: raw.buyer?.email || raw.email || '',
      avatar: raw.buyer?.avatar || raw.buyer?.avatarUrl || null,
      address: buyerAddress,
    },
    seller: {
      id: sellerId,
      name: explicitSellerName || (sellerId ? `Gian hàng #${String(sellerId).slice(0, 8)}` : 'Đối tác NEXUS'),
      avatar: raw.seller?.avatar || raw.seller?.avatarUrl || null,
      email: raw.seller?.email || '',
      tier: raw.seller?.tier || 'Đối tác NEXUS',
    },
    items,
    financials: {
      subtotal,
      shippingFee,
      platformFee,
      netSellerPayout,
      escrowTotal: totalAmount,
      escrowLocked,
      totalAmount,
      currency: 'VND',
    },
    fulfillment: {
      carrier: raw.carrier?.provider || raw.carrierCode || 'Giao Hàng Nhanh (GHN Express)',
      trackingNumber: raw.trackingNumber || raw.trackingCode || (raw.fulfillment?.trackingNumber) || 'Chưa tạo vận đơn',
    },
  };
}

export default function AdminOrderManagementPage() {
  const [orders, setOrders] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedOrderForDetail, setSelectedOrderForDetail] = useState(null)
  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false)
  const [selectedOrderForEscrow, setSelectedOrderForEscrow] = useState(null)
  const [isEscrowModalOpen, setIsEscrowModalOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState(null)

  const loadOrders = useCallback(async () => {
    setIsLoading(true)
    try {
      const data = await fetchAllAdminOrders()
      const list = Array.isArray(data) ? data : []
      const normalized = list.map(normalizeAdminOrder).filter(Boolean)
      setOrders(normalized)
      setIsLoading(false)
      setSelectedOrderForDetail((prev) => {
        if (!prev) return null
        return normalized.find((o) => o.id === prev.id) || prev
      })

      // Enrich real seller & buyer profiles in background without blocking table render
      const userIdsToFetch = Array.from(
        new Set(
          normalized
            .flatMap((o) => [o.seller?.id, o.buyer?.id])
            .filter(Boolean)
            .map(String)
        )
      )
      if (userIdsToFetch.length > 0) {
        const profileMap = new Map()
        await Promise.allSettled(
          userIdsToFetch.map(async (uid) => {
            const profile = await getPublicUserProfile(uid)
            if (profile && typeof profile === 'object') {
              profileMap.set(uid, profile)
            }
          })
        )
        if (profileMap.size > 0) {
          const applyProfiles = (items) =>
            items.map((o) => {
              const sp = o.seller?.id ? profileMap.get(String(o.seller.id)) : null
              const bp = o.buyer?.id ? profileMap.get(String(o.buyer.id)) : null
              if (!sp && !bp) return o
              return {
                ...o,
                seller: sp
                  ? {
                      ...o.seller,
                      name:
                        sp.store_name ||
                        sp.storeName ||
                        sp.full_name ||
                        sp.fullName ||
                        o.seller.name,
                      avatar: sp.avatar_url || sp.avatarUrl || o.seller.avatar,
                      trustScore: sp.trust_score ?? sp.trustScore ?? o.seller.trustScore ?? null,
                    }
                  : o.seller,
                buyer: bp
                  ? {
                      ...o.buyer,
                      avatar: bp.avatar_url || bp.avatarUrl || o.buyer.avatar,
                      name:
                        o.buyer.name && o.buyer.name !== 'Khách hàng'
                          ? o.buyer.name
                          : bp.full_name || bp.fullName || o.buyer.name,
                    }
                  : o.buyer,
              }
            })
          setOrders((prev) => applyProfiles(prev))
          setSelectedOrderForDetail((prev) => {
            if (!prev) return null
            return applyProfiles([prev])[0] || prev
          })
        }
      }
    } catch (err) {
      console.warn('Cannot load admin orders:', err?.message)
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) loadOrders()
    })
    return () => { active = false }
  }, [loadOrders])

  const handleRealtimeOrderEvent = useCallback(
    (event) => {
      const targetId = event?.orderId ? String(event.orderId) : null
      const nextStatus = String(event?.newStatus || '').toUpperCase()
      if (!targetId || !nextStatus) return
      const nextLabel = event.statusLabel || ORDER_STATUS_LABELS_VI[nextStatus] || nextStatus
      let matched = false
      setOrders((prev) =>
        prev.map((o) => {
          if (String(o.id) === targetId) {
            matched = true
            return {
              ...o,
              status: nextStatus,
              statusLabel: nextLabel,
              trackingNumber: event.trackingNumber ?? o.trackingNumber,
              statusLockedByAdmin:
                typeof event.statusLockedByAdmin === 'boolean'
                  ? event.statusLockedByAdmin
                  : o.statusLockedByAdmin,
              fulfillment: {
                ...(o.fulfillment || {}),
                trackingNumber: event.trackingNumber ?? o.fulfillment?.trackingNumber,
              },
            }
          }
          return o
        })
      )
      setSelectedOrderForDetail((prev) => {
        if (!prev || String(prev.id) !== targetId) return prev
        return {
          ...prev,
          status: nextStatus,
          statusLabel: nextLabel,
          trackingNumber: event.trackingNumber ?? prev.trackingNumber,
          statusLockedByAdmin:
            typeof event.statusLockedByAdmin === 'boolean'
              ? event.statusLockedByAdmin
              : prev.statusLockedByAdmin,
          fulfillment: {
            ...(prev.fulfillment || {}),
            trackingNumber: event.trackingNumber ?? prev.fulfillment?.trackingNumber,
          },
        }
      })
      if (!matched) {
        loadOrders()
      }
    },
    [loadOrders]
  )

  useOrderRealtimeSync({
    enabled: true,
    onOrderEvent: handleRealtimeOrderEvent,
    onSyncFallback: loadOrders,
  })

  const metrics = useMemo(() => {
    const totalCount = orders.length
    const gmv = orders.reduce(
      (sum, o) => sum + Number(o.financials?.totalAmount || o.financials?.escrowTotal || o.totalAmount || 0),
      0
    )
    const formatVnd = (amount) => new Intl.NumberFormat('vi-VN').format(Math.round(amount)) + ' đ'
    const formattedGmv = formatVnd(gmv)

    const inTransit = orders.filter((o) =>
      ['PROCESSING', 'SHIPPED', 'IN_TRANSIT', 'SHIPPING'].includes(String(o.status || '').toUpperCase())
    ).length

    const escrowActiveOrders = orders.filter((o) =>
      ['PAID', 'CONFIRMED', 'PROCESSING', 'SHIPPED'].includes(String(o.status || '').toUpperCase())
    )
    const escrowAmount = escrowActiveOrders.reduce(
      (sum, o) => sum + Number(o.financials?.escrowTotal || o.financials?.totalAmount || 0),
      0
    )

    return {
      totalOrders: {
        count: totalCount.toLocaleString('vi-VN'),
        subText: 'Tổng đơn hàng trên hệ thống',
      },
      totalGmv: {
        value: formattedGmv,
        subText: 'Tổng doanh số gộp toàn sàn',
      },
      escrowSecured: {
        value: formatVnd(escrowAmount),
        lockedCount: `${escrowActiveOrders.length} đơn đang giữ ký quỹ`,
      },
      pendingSettlement: {
        count: inTransit.toLocaleString('vi-VN'),
        subText: 'Đơn đang xử lý & giao hàng',
      },
    }
  }, [orders])

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState(getStatusFilterFromLocation)
  const [typeFilter, setTypeFilter] = useState('all')

  useEffect(() => {
    const handlePopState = () => {
      setStatusFilter(getStatusFilterFromLocation())
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const handleStatusFilterChange = useCallback((nextStatus) => {
    setStatusFilter(nextStatus)
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      if (!nextStatus || nextStatus === 'all') {
        url.searchParams.delete('status')
      } else {
        url.searchParams.set('status', nextStatus === 'SHIPPING' ? 'shipping' : nextStatus)
      }
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
    }
  }, [])

  // Selection State
  const [selectedOrderIds, setSelectedOrderIds] = useState([])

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
        if (statusFilter === 'SHIPPING') {
          if (!SHIPPING_STATUSES.includes(order.status)) {
            return false
          }
        } else if (order.status !== statusFilter) {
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
    handleStatusFilterChange('all')
    setTypeFilter('all')
    setSelectedOrderIds([])
    showToast('Đã đặt lại bộ lọc về mặc định')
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
    showToast(`Đã sao chép mã vận đơn ${tracking}!`, 'content_copy')
  }

  // Escrow Ruling Settlement Handler
  const handleConfirmEscrowAction = async (orderId, actionType, adminNote = '') => {
    const cleanNote = String(adminNote || '').trim()
    try {
      if (actionType === 'release') {
        await updateAdminOrderStatus(
          orderId,
          'DELIVERED',
          cleanNote || 'Admin giải ngân ký quỹ Escrow cho người bán',
          false
        )
        showToast(`Đã giải ngân ký quỹ cho đơn ${orderId}. Tiền đã chuyển cho người bán.`, 'verified')
      } else if (actionType === 'refund') {
        await updateAdminOrderStatus(
          orderId,
          'REFUNDED',
          cleanNote || 'Admin hoàn tiền 100% ký quỹ Escrow cho người mua',
          false
        )
        showToast(`Đã hoàn tiền đơn ${orderId} cho người mua thành công.`, 'undo')
      } else {
        const currentOrder = orders.find((o) => o.id === orderId)
        const currentStatus = currentOrder?.status || 'PROCESSING'
        await updateAdminOrderStatus(
          orderId,
          currentStatus,
          cleanNote || 'Admin đóng băng ký quỹ & khóa trạng thái đơn hàng',
          false
        )
        showToast(`Đã đóng băng đơn ${orderId}. Chuyển lên Trung tâm Tranh chấp.`, 'security')
      }
      await loadOrders()
    } catch (err) {
      showToast(`Lỗi thực thi phán quyết Escrow: ${err?.message || 'Không thể kết nối máy chủ'}`, 'error')
      throw err
    }
  }

  // Batch actions
  const handleBatchAction = async (type) => {
    if (selectedOrderIds.length === 0) return
    const targetIds = [...selectedOrderIds]
    try {
      if (type === 'release') {
        await Promise.all(
          targetIds.map((id) =>
            updateAdminOrderStatus(
              id,
              'DELIVERED',
              'Admin giải ngân hàng loạt ký quỹ Escrow cho người bán',
              false
            )
          )
        )
        showToast(`Đã giải ngân hàng loạt ký quỹ cho ${targetIds.length} đơn hàng.`, 'verified')
      } else if (type === 'freeze') {
        await Promise.all(
          targetIds.map((id) => {
            const ord = orders.find((o) => o.id === id)
            return updateAdminOrderStatus(
              id,
              ord?.status || 'PROCESSING',
              'Admin đóng băng hàng loạt ký quỹ Escrow',
              false
            )
          })
        )
        showToast(`Đã đóng băng hàng loạt ký quỹ cho ${targetIds.length} đơn hàng.`, 'ac_unit')
      }
      setSelectedOrderIds([])
      await loadOrders()
    } catch (err) {
      showToast(`Lỗi xử lý hàng loạt: ${err?.message || 'Vui lòng thử lại sau'}`, 'error')
    }
  }

  // Export CSV
  const handleExportCsv = () => {
    const headers = [
      'Mã đơn hàng',
      'Thời gian tạo',
      'Loại đơn',
      'Trạng thái',
      'Tên sản phẩm',
      'SKU',
      'Người mua',
      'Email người mua',
      'Người bán',
      'Tổng thanh toán (VNĐ)',
      'Đang ký quỹ (VNĐ)',
      'Đơn vị vận chuyển',
      'Mã vận đơn',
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

    showToast('Đã xuất báo cáo đơn hàng CSV thành công!', 'download_done')
  }

  const handleRefresh = () => {
    loadOrders()
    showToast('Đã đồng bộ dữ liệu đơn hàng và hành trình vận chuyển.', 'sync')
  }

  return (
    <div className="bg-[#faf9f5] font-nimbus text-[#1b1c1a] min-h-screen flex flex-col">
      {/* Global Admin Header with active nav set to 'orders' */}
      <AdminHeader activeNav="orders" />

      {/* Toast Notification Container */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 transform transition-all duration-300 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#000000] text-white shadow-2xl border border-white/10 animate-in slide-in-from-bottom-5"
        >
          <span className="material-symbols-outlined text-[20px] text-emerald-400" aria-hidden="true">
            {toastMessage.icon || 'check_circle'}
          </span>
          <span className="text-xs font-medium tracking-wide">
            {toastMessage.message}
          </span>
        </div>
      )}

      {/* Main Container */}
      <main className="w-full pt-6 pb-16 flex-1 bg-[#faf9f5]">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-5 lg:px-6 flex flex-col gap-5">
          {/* Top KPI Metrics Overview */}
          <OrderMetricsOverview
            metrics={metrics}
            isLoading={isLoading}
            onExportCsv={handleExportCsv}
            onRefresh={handleRefresh}
          />

          {/* Search & Filter Toolbar */}
          <OrderToolbar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            statusFilter={statusFilter}
            onStatusFilterChange={handleStatusFilterChange}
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
            isLoading={isLoading}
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
      <Suspense fallback={null}>
        {isDetailDrawerOpen && (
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
            onStatusChanged={loadOrders}
          />
        )}
      </Suspense>

      {/* Escrow Settlement & Arbitration Modal */}
      <Suspense fallback={null}>
        {isEscrowModalOpen && (
          <ForceReleaseEscrowModal
            order={selectedOrderForEscrow}
            isOpen={isEscrowModalOpen}
            onClose={() => setIsEscrowModalOpen(false)}
            onConfirmAction={handleConfirmEscrowAction}
          />
        )}
      </Suspense>

      {/* Global Admin Footer */}
      <AdminFooter />
    </div>
  )
}
