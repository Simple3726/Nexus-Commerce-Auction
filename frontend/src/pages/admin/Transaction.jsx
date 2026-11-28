import { lazy, Suspense, useState, useMemo, useEffect, useCallback } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import Icon from '../../components/common/Icon'
import { Badge, Button, Card, Input, PaginationBar, Select, Skeleton } from '../../components/ui'
import { formatVND } from '../../utils/currency'
import { fetchAdminOrders, updateAdminOrderStatus } from '../../api/orders'
import { getPublicUserProfile } from '../../api/user'

const PAYMENT_METHOD_LABELS_VI = {
  WALLET_ESCROW: 'Ví NEXUS',
  WALLET: 'Ví NEXUS',
  COD: 'COD (Thu hộ)',
  VNPAY: 'VNPAY',
  QR_PAY: 'VietQR',
  STRIPE: 'Stripe',
}

const TransactionDetailDrawer = lazy(() =>
  import('../../components/admin/transactions/TransactionDetailDrawer')
)

const TYPE_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Tất cả loại giao dịch' },
  { value: 'ORDER_PAYMENT', label: 'Thanh toán đơn hàng' },
  { value: 'AUCTION_SETTLEMENT', label: 'Quyết toán đấu giá' },
  { value: 'AUCTION_DEPOSIT', label: 'Tiền cọc đấu giá' },
  { value: 'REFUND', label: 'Hoàn tiền' },
]

const PAYMENT_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Tất cả cổng thanh toán' },
  { value: 'VNPAY', label: 'VNPAY' },
  { value: 'QR_PAY', label: 'VietQR' },
  { value: 'COD', label: 'COD (Nhận hàng)' },
  { value: 'STRIPE', label: 'Stripe Quốc Tế' },
  { value: 'WALLET_ESCROW', label: 'Ví Ký Quỹ Escrow' },
]

const STATUS_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'ESCROW_HELD', label: 'Ký quỹ an toàn' },
  { value: 'COMPLETED', label: 'Đã giải ngân' },
  { value: 'PENDING', label: 'Chờ xử lý' },
  { value: 'REFUNDED', label: 'Đã hoàn tiền' },
]

function mapOrderToTransaction(order) {
  const orderId = order.id || order.orderId
  const orderCode = order.orderNumber || String(orderId || '')
  const upperStatus = String(order.status || 'PENDING_PAYMENT').toUpperCase()
  const amount = Number(order.totalAmount || 0)
  const subtotal = Number(order.subtotal ?? amount)
  const discountAmount = Number(order.discountAmount ?? 0)
  const shippingFee = Number(order.shippingFee || 0)
  const platformFee = 0
  const netPayout = Math.max(0, subtotal - discountAmount)
  const isAuction =
    order.type === 'AUCTION_WIN' ||
    String(order.source || '').toUpperCase().includes('AUCTION')

  let txnStatus = 'ESCROW_HELD'
  let statusLabel = 'Đang giữ Escrow'
  if (upperStatus === 'DELIVERED') {
    txnStatus = 'COMPLETED'
    statusLabel = 'Đã giải ngân cho Người bán'
  } else if (upperStatus === 'REFUNDED' || upperStatus === 'CANCELLED') {
    txnStatus = 'REFUNDED'
    statusLabel = upperStatus === 'REFUNDED' ? 'Đã hoàn tiền' : 'Đã hủy giao dịch'
  } else if (upperStatus === 'PENDING_PAYMENT') {
    txnStatus = 'PENDING'
    statusLabel = 'Chờ xác nhận thanh toán'
  }

  const type =
    txnStatus === 'REFUNDED'
      ? 'REFUND'
      : isAuction
        ? 'AUCTION_SETTLEMENT'
        : 'ORDER_PAYMENT'
  const typeLabel =
    type === 'REFUND'
      ? 'Hoàn tiền'
      : isAuction
        ? 'Quyết toán đấu giá'
        : 'Thanh toán đơn hàng'

  const rawMethod = String(order.paymentMethod || 'COD').toUpperCase()
  const paymentMethod = rawMethod === 'WALLET' ? 'WALLET_ESCROW' : rawMethod
  const paymentMethodLabel = PAYMENT_METHOD_LABELS_VI[paymentMethod] || paymentMethod

  const buyerId = order.userId || order.buyer?.id || null
  const sellerId = order.seller?.id || order.items?.[0]?.sellerId || null

  const buyerName =
    order.receiver?.fullName ||
    order.destination?.recipientName ||
    order.buyer?.name ||
    'Khách hàng NEXUS'
  const buyerPhone =
    order.receiver?.phone || order.destination?.phone || order.buyer?.phone || ''
  const buyerEmail =
    order.buyer?.email && order.buyer.email !== buyerPhone ? order.buyer.email : ''

  const rawReviewSellerName =
    order.sellerReview?.sellerName &&
    !['Đối tác NEXUS', 'NEXUS Official Store', 'Gian hàng đối tác'].includes(order.sellerReview.sellerName)
      ? order.sellerReview.sellerName
      : ''

  const initialSellerName =
    (order.seller?.name && order.seller.name !== 'Gian hàng đối tác' ? order.seller.name : '') ||
    rawReviewSellerName ||
    (sellerId ? `Gian hàng #${String(sellerId).slice(0, 8)}` : 'Gian hàng trên sàn')

  const latestHistory = Array.isArray(order.statusHistory) && order.statusHistory.length > 0
    ? order.statusHistory[order.statusHistory.length - 1]
    : null

  return {
    id: `TXN-${orderCode.replace(/^#?ORD-/, '')}`,
    orderId,
    orderCode,
    orderStatus: upperStatus,
    type,
    typeLabel,
    paymentMethod,
    paymentMethodLabel,
    gatewayRef: order.trackingNumber || orderCode,
    amount,
    shippingFee,
    platformFee,
    netPayout,
    status: txnStatus,
    statusLabel,
    createdAt: order.createdAt || new Date().toISOString(),
    releasedAt: order.completedAt || null,
    buyer: {
      id: buyerId,
      name: buyerName,
      email: buyerEmail,
      phone: buyerPhone,
    },
    seller: {
      id: sellerId,
      name: '',
      storeName: initialSellerName,
      email: '',
      phone: '',
      storeId: sellerId || '',
    },
    note:
      latestHistory?.note ||
      `Trạng thái đơn hàng: ${order.statusLabel || upperStatus}`,
  }
}

const ALLOWED_STATUS_FILTERS = ['ESCROW_HELD', 'COMPLETED', 'PENDING', 'REFUNDED']

function readStatusFilterFromUrl() {
  if (typeof window === 'undefined') return 'ALL'
  const raw = new URLSearchParams(window.location.search).get('status')
  const upper = raw ? raw.trim().toUpperCase() : ''
  return ALLOWED_STATUS_FILTERS.includes(upper) ? upper : 'ALL'
}

export default function Transaction() {
  const [transactions, setTransactions] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [submittingTxnId, setSubmittingTxnId] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState(() => readStatusFilterFromUrl())
  const [paymentFilter, setPaymentFilter] = useState('ALL')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  useEffect(() => {
    const syncFromUrl = () => {
      setStatusFilter(readStatusFilterFromUrl())
      setCurrentPage(1)
    }
    window.addEventListener('popstate', syncFromUrl)
    return () => window.removeEventListener('popstate', syncFromUrl)
  }, [])

  // Modals & Drawers
  const [selectedTxn, setSelectedTxn] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)
  const [copiedCode, setCopiedCode] = useState(false)

  const handleSearchChange = (value) => {
    setSearchQuery(value)
    setCurrentPage(1)
  }

  const handleTypeFilterChange = (value) => {
    setTypeFilter(value)
    setCurrentPage(1)
  }

  const handleStatusFilterChange = (value) => {
    setStatusFilter(value)
    setCurrentPage(1)
  }

  const handlePaymentFilterChange = (value) => {
    setPaymentFilter(value)
    setCurrentPage(1)
  }

  const showToast = (msg) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3000)
  }

  const loadTransactions = useCallback(async () => {
    setIsLoading(true)
    try {
      const orders = await fetchAdminOrders({ limit: 100 })
      const list = Array.isArray(orders) ? orders : []
      const mapped = list.map(mapOrderToTransaction)
      setTransactions(mapped)
      setSelectedTxn((prev) =>
        prev ? mapped.find((t) => t.id === prev.id) || prev : null
      )
      setIsLoading(false)

      // Enrich real seller store names & buyer names in background without blocking ledger render
      const userIdsToFetch = Array.from(
        new Set(
          mapped
            .flatMap((t) => [t.seller?.id, t.buyer?.id])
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
            items.map((t) => {
              const sp = t.seller?.id ? profileMap.get(String(t.seller.id)) : null
              const bp = t.buyer?.id ? profileMap.get(String(t.buyer.id)) : null
              if (!sp && !bp) return t

              const nextSeller = sp
                ? (() => {
                    const storeName = String(
                      sp.store_name || sp.storeName || sp.full_name || sp.fullName || t.seller.storeName
                    ).trim()
                    const ownerName = String(sp.full_name || sp.fullName || sp.alias || '').trim()
                    return {
                      ...t.seller,
                      storeName: storeName || t.seller.storeName,
                      name: ownerName && ownerName !== storeName ? ownerName : '',
                      phone: sp.phone || t.seller.phone || '',
                    }
                  })()
                : t.seller

              const nextBuyer = bp
                ? {
                    ...t.buyer,
                    name:
                      t.buyer.name && t.buyer.name !== 'Khách hàng NEXUS'
                        ? t.buyer.name
                        : bp.full_name || bp.fullName || t.buyer.name,
                    phone: t.buyer.phone || bp.phone || '',
                  }
                : t.buyer

              return {
                ...t,
                seller: nextSeller,
                buyer: nextBuyer,
              }
            })

          setTransactions((prev) => applyProfiles(prev))
          setSelectedTxn((prev) => {
            if (!prev) return null
            return applyProfiles([prev])[0] || prev
          })
        }
      }
    } catch (err) {
      console.warn('Cannot load admin transactions:', err?.message)
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) loadTransactions()
    })
    return () => {
      active = false
    }
  }, [loadTransactions])

  // Summary Metrics
  const metrics = useMemo(() => {
    const totalGmv = transactions
      .filter((t) => t.status === 'COMPLETED' || t.status === 'ESCROW_HELD')
      .reduce((sum, t) => sum + t.amount, 0)
    const escrowLocked = transactions
      .filter((t) => t.status === 'ESCROW_HELD')
      .reduce((sum, t) => sum + t.amount, 0)
    const totalDisbursed = transactions
      .filter((t) => t.status === 'COMPLETED')
      .reduce((sum, t) => sum + t.netPayout, 0)
    const pendingCount = transactions.filter((t) => t.status === 'PENDING').length

    return {
      totalGmv,
      escrowLocked,
      totalDisbursed,
      pendingCount,
      totalTxnCount: transactions.length,
    }
  }, [transactions])

  // Filter logic
  const filteredTransactions = useMemo(() => {
    return transactions.filter((item) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchId = item.id.toLowerCase().includes(q)
        const matchOrder = item.orderCode.toLowerCase().includes(q)
        const matchBuyer =
          item.buyer.name.toLowerCase().includes(q) ||
          (item.buyer.email || '').toLowerCase().includes(q) ||
          (item.buyer.phone || '').toLowerCase().includes(q)
        const matchSeller =
          (item.seller.name || '').toLowerCase().includes(q) ||
          (item.seller.storeName || '').toLowerCase().includes(q)
        const matchRef = item.gatewayRef.toLowerCase().includes(q)
        if (!matchId && !matchOrder && !matchBuyer && !matchSeller && !matchRef) return false
      }

      if (typeFilter !== 'ALL' && item.type !== typeFilter) return false
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false
      if (paymentFilter !== 'ALL' && item.paymentMethod !== paymentFilter) return false

      return true
    })
  }, [transactions, searchQuery, typeFilter, statusFilter, paymentFilter])

  // Admin action: Force release escrow to seller
  const handleReleaseEscrow = async (txnId) => {
    const target = transactions.find((t) => t.id === txnId) || (selectedTxn?.id === txnId ? selectedTxn : null)
    if (!target || submittingTxnId) return
    if (!window.confirm(`Xác nhận giải ngân ký quỹ cho giao dịch ${txnId}? Tiền sẽ được chuyển ngay cho Người bán.`)) {
      return
    }
    setSubmittingTxnId(txnId)
    try {
      await updateAdminOrderStatus(
        target.orderId || target.orderCode,
        'DELIVERED',
        'Quản trị viên can thiệp giải ngân ký quỹ thủ công theo yêu cầu kiểm toán.',
        false
      )
      await loadTransactions()
      showToast(`Đã giải ngân thành công giao dịch ${txnId}`)
    } catch (err) {
      showToast(`Lỗi giải ngân giao dịch ${txnId}: ${err?.message || 'Vui lòng thử lại sau'}`)
    } finally {
      setSubmittingTxnId(null)
    }
  }

  // Admin action: Force refund to buyer
  const handleRefund = async (txnId) => {
    const target = transactions.find((t) => t.id === txnId) || (selectedTxn?.id === txnId ? selectedTxn : null)
    if (!target || submittingTxnId) return
    if (!window.confirm(`Xác nhận hoàn tiền 100% cho Người mua trong giao dịch ${txnId}?`)) {
      return
    }
    setSubmittingTxnId(txnId)
    try {
      await updateAdminOrderStatus(
        target.orderId || target.orderCode,
        'REFUNDED',
        'Quản trị viên đã thực hiện hoàn tiền trực tiếp qua cổng thanh toán.',
        false
      )
      await loadTransactions()
      showToast(`Đã hoàn tiền thành công giao dịch ${txnId}`)
    } catch (err) {
      showToast(`Lỗi hoàn tiền giao dịch ${txnId}: ${err?.message || 'Vui lòng thử lại sau'}`)
    } finally {
      setSubmittingTxnId(null)
    }
  }

  const handleExportCsv = () => {
    const headers = [
      'Mã Giao Dịch',
      'Mã Đơn Hàng',
      'Loại',
      'Cổng Thanh Toán',
      'Số Tiền (VNĐ)',
      'Thực Nhận Seller (VNĐ)',
      'Trạng Thái',
    ]
    const rows = filteredTransactions.map((t) => [
      t.id,
      t.orderCode,
      `"${t.typeLabel}"`,
      t.paymentMethod,
      t.amount,
      t.netPayout,
      `"${t.statusLabel}"`,
    ])
    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')
    const link = document.createElement('a')
    link.setAttribute('href', encodeURI(csvContent))
    link.setAttribute('download', `nexus_transactions_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast('Đã xuất danh sách đối soát giao dịch định dạng CSV!')
  }

  const handleCopy = (text) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text)
      setCopiedCode(true)
      setTimeout(() => setCopiedCode(false), 2000)
    }
  }

  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / pageSize))
  const safeCurrentPage = Math.min(currentPage, totalPages)
  const paginatedTransactions = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * pageSize
    return filteredTransactions.slice(startIndex, startIndex + pageSize)
  }, [filteredTransactions, safeCurrentPage, pageSize])

  return (
    <div
      className="min-h-screen bg-[#FAF9F5] flex flex-col font-nimbus"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      <AdminHeader activeNav={statusFilter === 'ESCROW_HELD' ? 'settlements' : 'transactions'} />

      {/* Main Content */}
      <main className="flex-1 max-w-[1536px] w-full mx-auto px-4 sm:px-6 pt-6 pb-12">
        {/* Toast Alert */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 right-6 z-50 bg-[#1b1c1a] text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 text-xs font-medium border border-gray-700 animate-in fade-in duration-150"
          >
            <Icon name="check_circle" className="size-4 text-emerald-400" aria-hidden="true" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#1B1C1A] tracking-tight flex items-center gap-2.5 flex-wrap">
              <span>Sổ Cái Giao Dịch &amp; Quản Lý Ký Quỹ</span>
              <Badge className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                Quyết Toán Thời Gian Thực
              </Badge>
            </h1>
            <p className="text-xs text-[#574239] mt-0.5">
              Theo dõi toàn bộ dòng tiền thanh toán đơn hàng, tiền cọc đấu giá, quỹ bảo chứng ký quỹ và quyết toán tài chính
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              className="gap-1.5 text-xs font-semibold text-[#5A5A5A] hover:text-[#222222] bg-white border-[#E5E2DA] rounded-xl shadow-2xs hover:bg-[#F4F1EA] whitespace-nowrap"
            >
              <Icon name="file_download" className="size-4" aria-hidden="true" />
              <span>Xuất Báo Cáo CSV</span>
            </Button>
          </div>
        </div>

        {/* Metrics Grid */}
        <section aria-label="Tổng quan sổ cái giao dịch" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {isLoading && transactions.length === 0 ? (
            [...Array(4)].map((_, idx) => (
              <Card key={idx} className="bg-white border-[#E5E2DA] rounded-2xl p-4 shadow-xs space-y-3" aria-busy="true">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="w-8 h-8 rounded-lg" />
                </div>
                <Skeleton className="h-7 w-36" />
                <Skeleton className="h-3 w-40" />
              </Card>
            ))
          ) : (
            <>
          {/* 1. Total Volume */}
          <Card className="bg-white border-[#E5E2DA] rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#574239] uppercase tracking-wider truncate">
                Tổng Khối Lượng Giao Dịch
              </span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0" aria-hidden="true">
                <Icon name="payments" className="size-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-[#1B1C1A] tabular-nums tracking-tight">{formatVND(metrics.totalGmv)}</div>
            <div className="mt-2 text-xs text-[#574239] truncate">
              Gồm đơn hàng TMĐT và chốt đấu giá
            </div>
          </Card>

          {/* 2. Escrow in Custody */}
          <Card className="bg-white border-[#E5E2DA] rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#574239] uppercase tracking-wider truncate">
                Ký Quỹ Đang Giữ
              </span>
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0" aria-hidden="true">
                <Icon name="lock" className="size-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-blue-700 tabular-nums tracking-tight">{formatVND(metrics.escrowLocked)}</div>
            <div className="mt-2 text-xs text-blue-700 font-medium truncate">
              Bảo chứng trong tài khoản trung gian
            </div>
          </Card>

          {/* 3. Total Disbursed to Sellers */}
          <Card className="bg-white border-[#E5E2DA] rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#574239] uppercase tracking-wider truncate">
                Đã Giải Ngân Người Bán
              </span>
              <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0" aria-hidden="true">
                <Icon name="account_balance" className="size-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-purple-700 tabular-nums tracking-tight">{formatVND(metrics.totalDisbursed)}</div>
            <div className="mt-2 text-xs text-purple-700 font-medium truncate">
              Đã chuyển ví người bán (0% phí sàn)
            </div>
          </Card>

          {/* 4. Pending Verification */}
          <Card className="bg-white border-[#E5E2DA] rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#574239] uppercase tracking-wider truncate">
                Chờ Ngân Hàng Xác Nhận
              </span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0" aria-hidden="true">
                <Icon name="pending" className="size-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-amber-700 tabular-nums tracking-tight">{metrics.pendingCount} giao dịch</div>
            <div className="mt-2 text-xs text-amber-700 font-medium truncate">
              {metrics.pendingCount > 0 ? 'Đang chờ webhook IPN' : 'Tất cả đã đối soát khớp'}
            </div>
          </Card>
            </>
          )}
        </section>

        {/* Filter Toolbar & Ledger Table */}
        <Card className="bg-white border-[#E5E2DA] rounded-2xl shadow-xs overflow-hidden mb-6">
          <div
            role="region"
            aria-label="Bộ lọc và tìm kiếm giao dịch"
            className="p-4 border-b border-[#E5E2DA] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-[#FAF9F5]"
          >
            <div className="relative flex-1 max-w-md">
              <label htmlFor="admin-txn-search" className="sr-only">
                Tìm mã giao dịch TXN, đơn hàng, người mua, người bán hoặc mã đối soát
              </label>
              <Icon
                name="search"
                className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#574239] pointer-events-none"
                aria-hidden="true"
              />
              <Input
                id="admin-txn-search"
                type="text"
                placeholder="Tìm mã giao dịch TXN, đơn hàng, người mua, người bán, mã đối soát..."
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="w-full h-9 pl-9 pr-3 text-xs bg-white border-[#E5E2DA] rounded-xl focus-visible:border-[#E46E2E] text-[#222222]"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="min-w-[180px]">
                <Select
                  value={typeFilter}
                  onValueChange={handleTypeFilterChange}
                  searchable={false}
                  size="sm"
                  ariaLabel="Lọc theo loại giao dịch"
                  options={TYPE_FILTER_OPTIONS}
                  className="bg-white border-[#E5E2DA] rounded-xl text-xs"
                />
              </div>

              <div className="min-w-[180px]">
                <Select
                  value={paymentFilter}
                  onValueChange={handlePaymentFilterChange}
                  searchable={false}
                  size="sm"
                  ariaLabel="Lọc theo cổng thanh toán"
                  options={PAYMENT_FILTER_OPTIONS}
                  className="bg-white border-[#E5E2DA] rounded-xl text-xs"
                />
              </div>

              <div className="min-w-[165px]">
                <Select
                  value={statusFilter}
                  onValueChange={handleStatusFilterChange}
                  searchable={false}
                  size="sm"
                  ariaLabel="Lọc theo trạng thái giao dịch"
                  options={STATUS_FILTER_OPTIONS}
                  className="bg-white border-[#E5E2DA] rounded-xl text-xs"
                />
              </div>
            </div>
          </div>

          {/* Transactions Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E2DA] bg-[#F4F1EA]/60 text-[11px] font-bold text-[#434343] uppercase tracking-wider">
                  <th scope="col" className="py-3 px-2.5 whitespace-nowrap">Mã Giao Dịch &amp; Đơn Hàng</th>
                  <th scope="col" className="py-3 px-2.5 whitespace-nowrap">Người Mua ➔ Người Bán</th>
                  <th scope="col" className="py-3 px-2.5 whitespace-nowrap">Phương Thức</th>
                  <th scope="col" className="py-3 px-2.5 whitespace-nowrap">Số Tiền (VNĐ)</th>
                  <th scope="col" className="py-3 px-2.5 whitespace-nowrap">Trạng Thái</th>
                  <th scope="col" className="py-3 px-2.5 text-right whitespace-nowrap">
                    Thao Tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DA] text-xs leading-5">
                {isLoading && transactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[#574239]" aria-live="polite">
                      <Icon name="sync" className="size-7 mx-auto text-[#E46E2E] animate-spin mb-2" aria-hidden="true" />
                      <p className="font-semibold text-sm text-[#222222]">Đang đồng bộ sổ cái giao dịch...</p>
                    </td>
                  </tr>
                ) : filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[#574239]">
                      <Icon name="receipt_long" className="size-8 mx-auto text-gray-300 mb-2" aria-hidden="true" />
                      <p className="font-semibold text-sm text-[#222222]">Chưa có dữ liệu giao dịch nào</p>
                      <p className="text-xs text-[#574239] mt-1">Các giao dịch thanh toán đơn hàng và đấu giá mới sẽ tự động hiển thị tại đây.</p>
                    </td>
                  </tr>
                ) : (
                  paginatedTransactions.map((t) => (
                    <tr key={t.id} className="group hover:bg-[#FAF9F5] transition-colors">
                      {/* TXN & Order ID */}
                      <td className="py-3 px-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="text-xs font-semibold text-[#1B1C1A] tabular-nums truncate max-w-[185px]"
                            title={t.id}
                          >
                            {t.id}
                          </span>
                          <Badge
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border-0 whitespace-nowrap shrink-0 ${
                              t.type === 'AUCTION_SETTLEMENT' || t.type === 'AUCTION_DEPOSIT'
                                ? 'bg-purple-100 text-purple-800'
                                : t.type === 'REFUND'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {t.typeLabel}
                          </Badge>
                        </div>
                        <p
                          className="text-[11px] text-[#574239] tabular-nums mt-0.5 truncate max-w-[260px]"
                          title={`Đơn: ${t.orderCode} • ${new Date(t.createdAt).toLocaleDateString('vi-VN')}`}
                        >
                          Đơn: <span className="font-medium text-[#1B1C1A]">{t.orderCode}</span> • {new Date(t.createdAt).toLocaleDateString('vi-VN')}
                        </p>
                      </td>

                      {/* Parties */}
                      <td className="py-3 px-2.5 whitespace-nowrap">
                        <div className="font-semibold text-[#1B1C1A] truncate max-w-[160px]" title={t.buyer.name}>
                          {t.buyer.name}
                        </div>
                        <div
                          className="text-[11px] text-[#574239] flex items-center gap-1 mt-0.5 truncate max-w-[160px]"
                          title={t.seller.storeName}
                        >
                          <Icon name="storefront" className="size-3.5 text-[#E46E2E] shrink-0" aria-hidden="true" />
                          <span className="truncate">{t.seller.storeName}</span>
                        </div>
                      </td>

                      {/* Payment Method */}
                      <td className="py-3 px-2.5 whitespace-nowrap">
                        <Badge className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F4F1EA] text-[#1B1C1A] border border-[#E5E2DA] whitespace-nowrap">
                          <Icon name="credit_card" className="size-3 text-[#574239]" aria-hidden="true" />
                          {t.paymentMethodLabel || t.paymentMethod}
                        </Badge>
                        <p className="text-[11px] text-[#574239] tabular-nums mt-0.5 truncate max-w-[110px]" title={t.gatewayRef}>
                          Ref: {t.gatewayRef}
                        </p>
                      </td>

                      {/* Total Amount */}
                      <td className="py-3 px-2.5 whitespace-nowrap">
                        <div className="font-bold text-[13px] text-[#1B1C1A] tabular-nums">{formatVND(t.amount)}</div>
                        <div className="text-[11px] text-[#574239] tabular-nums">
                          Thực nhận: {formatVND(t.netPayout)}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-2.5 whitespace-nowrap">
                        {t.status === 'ESCROW_HELD' ? (
                          <Badge className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" aria-hidden="true" />
                            Đang giữ Escrow
                          </Badge>
                        ) : t.status === 'COMPLETED' ? (
                          <Badge className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
                            Đã giải ngân
                          </Badge>
                        ) : t.status === 'REFUNDED' ? (
                          <Badge className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-600" aria-hidden="true" />
                            Đã hoàn tiền
                          </Badge>
                        ) : (
                          <Badge className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-600" aria-hidden="true" />
                            Chờ xác nhận
                          </Badge>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => setSelectedTxn(t)}
                            className="px-2 py-1 text-[11px] font-semibold text-[#5A5A5A] hover:text-[#222222] bg-white border-[#E5E2DA] rounded-lg hover:bg-[#F4F1EA]"
                            title="Xem chi tiết dòng tiền"
                          >
                            Chi tiết
                          </Button>

                          {t.status === 'ESCROW_HELD' && (
                            <>
                              <Button
                                type="button"
                                variant="default"
                                size="xs"
                                disabled={submittingTxnId === t.id}
                                onClick={() => handleReleaseEscrow(t.id)}
                                className="px-2 py-1 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg shadow-2xs"
                                title="Giải ngân tiền cho người bán"
                              >
                                Giải ngân
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                disabled={submittingTxnId === t.id}
                                onClick={() => handleRefund(t.id)}
                                className="px-2 py-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border-rose-200 rounded-lg"
                                title="Hoàn tiền 100% cho người mua"
                              >
                                Hoàn tiền
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {!isLoading && filteredTransactions.length > 0 && (
            <PaginationBar
              currentPage={safeCurrentPage}
              totalPages={totalPages}
              totalItems={filteredTransactions.length}
              pageSize={pageSize}
              pageSizeOptions={[10, 20, 50, 100]}
              onPageChange={setCurrentPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize)
                setCurrentPage(1)
              }}
              itemLabel="giao dịch"
              ariaLabel="Phân trang lịch sử giao dịch"
              className="px-4 py-3 border-t border-[#E5E2DA] bg-[#FAF9F5]/60 rounded-none border-x-0 border-b-0"
            />
          )}
        </Card>
      </main>

      {/* Lazy-loaded Transaction Detail Drawer */}
      <Suspense fallback={null}>
        {selectedTxn && (
          <TransactionDetailDrawer
            transaction={selectedTxn}
            submittingTxnId={submittingTxnId}
            copiedCode={copiedCode}
            onClose={() => setSelectedTxn(null)}
            onCopy={handleCopy}
            onRefund={handleRefund}
            onReleaseEscrow={handleReleaseEscrow}
          />
        )}
      </Suspense>

      <AdminFooter />
    </div>
  )
}
