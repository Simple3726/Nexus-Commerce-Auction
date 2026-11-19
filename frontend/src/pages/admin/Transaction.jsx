import { useState, useMemo, useEffect, useCallback } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import Icon from '../../components/common/Icon'
import { formatVND } from '../../utils/currency'
import { fetchAdminOrders, updateAdminOrderStatus } from '../../api/orders'

function mapOrderToTransaction(order) {
  const orderId = order.id || order.orderId
  const orderCode = order.orderNumber || String(orderId || '')
  const upperStatus = String(order.status || 'PENDING_PAYMENT').toUpperCase()
  const amount = Number(order.totalAmount || 0)
  const shippingFee = Number(order.shippingFee || 0)
  const platformFee = Math.round(amount * 0.05)
  const netPayout = Math.max(0, amount - platformFee)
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

  const buyerName =
    order.receiver?.fullName ||
    order.destination?.recipientName ||
    'Khách hàng NEXUS'
  const buyerPhone =
    order.receiver?.phone || order.destination?.phone || ''
  const sellerName =
    order.sellerReview?.sellerName || 'Đối tác NEXUS'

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
      name: buyerName,
      email: buyerPhone || 'Đã xác thực',
      phone: buyerPhone,
    },
    seller: {
      name: sellerName,
      storeName: sellerName,
      storeId: order.items?.[0]?.sellerId || 'SLR-NEXUS',
    },
    note:
      latestHistory?.note ||
      `Trạng thái đơn hàng: ${order.statusLabel || upperStatus}`,
  }
}

export default function Transaction() {
  const [transactions, setTransactions] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [submittingTxnId, setSubmittingTxnId] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [paymentFilter, setPaymentFilter] = useState('ALL')

  // Modals & Drawers
  const [selectedTxn, setSelectedTxn] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)
  const [copiedCode, setCopiedCode] = useState(false)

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
    } catch (err) {
      console.warn('Cannot load admin transactions:', err?.message)
    } finally {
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
    const totalPlatformFee = transactions
      .filter((t) => t.status === 'COMPLETED')
      .reduce((sum, t) => sum + t.platformFee, 0)
    const pendingCount = transactions.filter((t) => t.status === 'PENDING').length

    return {
      totalGmv,
      escrowLocked,
      totalPlatformFee,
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
        const matchBuyer = item.buyer.name.toLowerCase().includes(q) || item.buyer.email.toLowerCase().includes(q)
        const matchSeller = item.seller.name.toLowerCase().includes(q) || item.seller.storeName.toLowerCase().includes(q)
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
      'Phí Sàn (VNĐ)',
      'Thực Nhận Seller (VNĐ)',
      'Trạng Thái',
    ]
    const rows = filteredTransactions.map((t) => [
      t.id,
      t.orderCode,
      `"${t.typeLabel}"`,
      t.paymentMethod,
      t.amount,
      t.platformFee,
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

  return (
    <div className="min-h-screen bg-[#FAF9F5] flex flex-col font-sans">
      <AdminHeader activeNav="transactions" />

      {/* Main Content */}
      <main className="flex-1 max-w-[1536px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12">
        {/* Toast Alert */}
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 bg-[#1b1c1a] text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 text-xs font-medium border border-gray-700 animate-in fade-in duration-150">
            <Icon name="check_circle" className="size-4 text-emerald-400" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-[#222222] tracking-tight flex items-center gap-2.5">
              <span>Sổ Cái Giao Dịch &amp; Quản Lý Ký Quỹ</span>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                Quyết Toán Thời Gian Thực
              </span>
            </h1>
            <p className="text-xs text-[#737373] mt-0.5">
              Theo dõi toàn bộ dòng tiền thanh toán đơn hàng, tiền cọc đấu giá, quỹ bảo chứng ký quỹ và quyết toán tài chính
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadTransactions}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#5A5A5A] hover:text-[#222222] bg-white border border-[#E5E2DA] rounded-xl shadow-2xs hover:bg-[#F4F1EA] transition-all cursor-pointer disabled:opacity-50"
            >
              <Icon name="sync" className={`size-4 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Làm Mới</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#5A5A5A] hover:text-[#222222] bg-white border border-[#E5E2DA] rounded-xl shadow-2xs hover:bg-[#F4F1EA] transition-all cursor-pointer"
            >
              <Icon name="file_download" className="size-4" />
              <span>Xuất Báo Cáo CSV</span>
            </button>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {/* 1. Total Volume */}
          <div className="bg-white border border-[#E5E2DA] rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#737373] uppercase tracking-wider">
                Tổng Khối Lượng Giao Dịch
              </span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Icon name="payments" className="size-4" />
              </div>
            </div>
            <div className="text-2xl font-black text-[#222222]">{formatVND(metrics.totalGmv)}</div>
            <div className="mt-2 text-[11px] text-[#737373]">
              Gồm đơn hàng TMĐT và chốt đấu giá
            </div>
          </div>

          {/* 2. Escrow in Custody */}
          <div className="bg-white border border-[#E5E2DA] rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#737373] uppercase tracking-wider">
                Ký Quỹ Đang Giữ
              </span>
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <Icon name="lock" className="size-4" />
              </div>
            </div>
            <div className="text-2xl font-black text-blue-700">{formatVND(metrics.escrowLocked)}</div>
            <div className="mt-2 text-[11px] text-blue-600 font-medium">
              Bảo chứng an toàn trong tài khoản trung gian
            </div>
          </div>

          {/* 3. Platform Commission Earned */}
          <div className="bg-white border border-[#E5E2DA] rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#737373] uppercase tracking-wider">
                Doanh Thu Phí Sàn
              </span>
              <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                <Icon name="account_balance" className="size-4" />
              </div>
            </div>
            <div className="text-2xl font-black text-purple-700">{formatVND(metrics.totalPlatformFee)}</div>
            <div className="mt-2 text-[11px] text-purple-600 font-medium">
              Phí hoa hồng 5% và phí dịch vụ đấu giá
            </div>
          </div>

          {/* 4. Pending Verification */}
          <div className="bg-white border border-[#E5E2DA] rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#737373] uppercase tracking-wider">
                Chờ Ngân Hàng Xác Nhận
              </span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                <Icon name="pending" className="size-4" />
              </div>
            </div>
            <div className="text-2xl font-black text-amber-700">{metrics.pendingCount} giao dịch</div>
            <div className="mt-2 text-[11px] text-amber-700 font-medium">
              {metrics.pendingCount > 0 ? 'Đang chờ webhook IPN' : 'Tất cả đã đối soát khớp'}
            </div>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="bg-white border border-[#E5E2DA] rounded-2xl shadow-xs overflow-hidden mb-6">
          <div className="p-4 border-b border-[#E5E2DA] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-[#FAF9F5]">
            <div className="relative flex-1 max-w-md">
              <Icon name="search" className="size-4 absolute left-3 top-2.5 text-[#737373]" />
              <input
                type="text"
                placeholder="Tìm mã giao dịch TXN, đơn hàng, người mua, người bán, mã đối soát..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-[#E5E2DA] rounded-xl focus:outline-none focus:border-[#E46E2E] text-[#222222]"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-[#E5E2DA] rounded-xl focus:outline-none focus:border-[#E46E2E] text-[#222222] cursor-pointer"
              >
                <option value="ALL">Tất cả loại giao dịch</option>
                <option value="ORDER_PAYMENT">🛒 Thanh toán đơn hàng</option>
                <option value="AUCTION_SETTLEMENT">🔨 Quyết toán đấu giá</option>
                <option value="AUCTION_DEPOSIT">🔒 Tiền cọc đấu giá</option>
                <option value="REFUND">↩️ Hoàn tiền</option>
              </select>

              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-[#E5E2DA] rounded-xl focus:outline-none focus:border-[#E46E2E] text-[#222222] cursor-pointer"
              >
                <option value="ALL">Tất cả cổng thanh toán</option>
                <option value="VNPAY">VNPAY</option>
                <option value="QR_PAY">VietQR</option>
                <option value="COD">COD (Nhận hàng)</option>
                <option value="STRIPE">Stripe Quốc Tế</option>
                <option value="WALLET_ESCROW">Ví Ký Quỹ Escrow</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-[#E5E2DA] rounded-xl focus:outline-none focus:border-[#E46E2E] text-[#222222] cursor-pointer"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="ESCROW_HELD">🔒 Ký quỹ an toàn</option>
                <option value="COMPLETED">✅ Đã giải ngân</option>
                <option value="PENDING">⏳ Chờ xử lý</option>
                <option value="REFUNDED">↩️ Đã hoàn tiền</option>
              </select>
            </div>
          </div>

          {/* Transactions Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E2DA] bg-[#F4F1EA]/60 text-[11px] font-bold text-[#737373] uppercase tracking-wider">
                  <th className="py-3 px-4">Mã Giao Dịch &amp; Đơn Hàng</th>
                  <th className="py-3 px-4">Người Mua ➔ Người Bán</th>
                  <th className="py-3 px-4">Phương Thức</th>
                  <th className="py-3 px-4">Số Tiền (VNĐ)</th>
                  <th className="py-3 px-4">Phí Sàn</th>
                  <th className="py-3 px-4">Trạng Thái</th>
                  <th className="py-3 px-4 text-right">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DA] text-xs">
                {isLoading && transactions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-[#737373]">
                      <Icon name="sync" className="size-7 mx-auto text-[#E46E2E] animate-spin mb-2" />
                      <p className="font-semibold text-sm text-[#222222]">Đang đồng bộ sổ cái giao dịch...</p>
                    </td>
                  </tr>
                ) : filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-[#737373]">
                      <Icon name="receipt_long" className="size-8 mx-auto text-gray-300 mb-2" />
                      <p className="font-semibold text-sm text-[#222222]">Chưa có dữ liệu giao dịch nào</p>
                      <p className="text-xs text-[#737373] mt-1">Các giao dịch thanh toán đơn hàng và đấu giá mới sẽ tự động hiển thị tại đây.</p>
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((t) => (
                    <tr key={t.id} className="hover:bg-[#FAF9F5] transition-colors">
                      {/* TXN & Order ID */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#222222]">{t.id}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              t.type === 'AUCTION_SETTLEMENT' || t.type === 'AUCTION_DEPOSIT'
                                ? 'bg-purple-100 text-purple-800'
                                : t.type === 'REFUND'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {t.typeLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#737373] font-mono mt-0.5">
                          Đơn: <span className="font-semibold text-[#222222]">{t.orderCode}</span> • {new Date(t.createdAt).toLocaleDateString('vi-VN')}
                        </p>
                      </td>

                      {/* Parties */}
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-[#222222] truncate max-w-[180px]">{t.buyer.name}</div>
                        <div className="text-[11px] text-[#737373] flex items-center gap-1 mt-0.5 truncate max-w-[180px]">
                          <Icon name="storefront" className="size-3 text-orange-600" />
                          <span>{t.seller.storeName}</span>
                        </div>
                      </td>

                      {/* Payment Method */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-gray-100 text-gray-800 border border-gray-200">
                          <Icon name="credit_card" className="size-3.5 text-gray-600" />
                          {t.paymentMethod}
                        </span>
                        <p className="text-[10px] text-[#737373] font-mono mt-0.5 truncate max-w-[130px]" title={t.gatewayRef}>
                          Ref: {t.gatewayRef}
                        </p>
                      </td>

                      {/* Total Amount */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-black text-sm text-[#222222]">{formatVND(t.amount)}</div>
                        <div className="text-[10px] text-[#737373]">
                          Thực nhận: {formatVND(t.netPayout)}
                        </div>
                      </td>

                      {/* Platform Fee */}
                      <td className="py-3.5 px-4 whitespace-nowrap font-medium text-purple-700">
                        {formatVND(t.platformFee)}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {t.status === 'ESCROW_HELD' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />
                            Đang giữ Escrow
                          </span>
                        ) : t.status === 'COMPLETED' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                            Đã giải ngân
                          </span>
                        ) : t.status === 'REFUNDED' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                            Đã hoàn tiền
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                            Chờ xác nhận
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedTxn(t)}
                            className="px-2.5 py-1 text-xs font-semibold text-[#5A5A5A] hover:text-[#222222] bg-white border border-[#E5E2DA] rounded-lg transition-colors cursor-pointer hover:bg-[#F4F1EA]"
                            title="Xem chi tiết dòng tiền"
                          >
                            Chi tiết
                          </button>

                          {t.status === 'ESCROW_HELD' && (
                            <>
                              <button
                                type="button"
                                disabled={submittingTxnId === t.id}
                                onClick={() => handleReleaseEscrow(t.id)}
                                className="px-2.5 py-1 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg shadow-2xs transition-colors cursor-pointer"
                                title="Giải ngân tiền cho người bán"
                              >
                                Giải ngân
                              </button>
                              <button
                                type="button"
                                disabled={submittingTxnId === t.id}
                                onClick={() => handleRefund(t.id)}
                                className="px-2.5 py-1 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                                title="Hoàn tiền 100% cho người mua"
                              >
                                Hoàn tiền
                              </button>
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
        </div>
      </main>

      {/* Transaction Detail Drawer */}
      {selectedTxn && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-xs transition-opacity" onClick={() => setSelectedTxn(null)} />
          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-lg bg-white shadow-2xl flex flex-col border-l border-[#E5E2DA]">
              {/* Header */}
              <div className="p-6 border-b border-[#E5E2DA] flex items-center justify-between bg-[#FAF9F5]">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                    <Icon name="receipt" className="size-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#222222]">Chi Tiết Giao Dịch &amp; Đối Soát</h3>
                    <p className="text-[11px] text-[#737373] font-mono">{selectedTxn.id}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTxn(null)}
                  className="p-1.5 text-[#737373] hover:text-[#222222] hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                >
                  <Icon name="close" className="size-5" />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Total amount highlight */}
                <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-md">
                  <span className="text-[11px] uppercase tracking-wider text-emerald-100 font-semibold">
                    Tổng Giá Trị Giao Dịch
                  </span>
                  <div className="text-3xl font-black mt-1 font-mono">
                    {formatVND(selectedTxn.amount)}
                  </div>
                  <div className="mt-3 pt-3 border-t border-emerald-400/40 flex items-center justify-between text-xs text-emerald-100">
                    <span>Mã đơn: <strong>{selectedTxn.orderCode}</strong></span>
                    <span>Cổng: <strong>{selectedTxn.paymentMethod}</strong></span>
                  </div>
                </div>

                {/* Ledger Breakdowns */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-[#737373] uppercase tracking-wider">
                    Phân Bổ Dòng Tiền &amp; Thu Phí Sàn
                  </h4>
                  <div className="p-4 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl space-y-2.5 text-xs">
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-[#737373]">Khách hàng thanh toán:</span>
                      <span className="font-bold text-[#222222]">{formatVND(selectedTxn.amount)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-[#737373]">Phí hoa hồng sàn thu:</span>
                      <span className="font-bold text-purple-700">- {formatVND(selectedTxn.platformFee)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-[#737373]">Cước vận chuyển:</span>
                      <span className="font-medium text-[#222222]">{formatVND(selectedTxn.shippingFee)}</span>
                    </div>
                    <div className="flex justify-between py-1 pt-1.5 font-bold">
                      <span className="text-emerald-800">Thực nhận chuyển cho Người bán:</span>
                      <span className="font-mono text-emerald-700 text-sm">{formatVND(selectedTxn.netPayout)}</span>
                    </div>
                  </div>
                </div>

                {/* Gateway Reference & Bank Code */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-[#737373] uppercase tracking-wider">
                    Thông Tin Đối Soát Ngân Hàng
                  </h4>
                  <div className="p-4 bg-white border border-[#E5E2DA] rounded-xl space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[#737373]">Mã tham chiếu ngân hàng:</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(selectedTxn.gatewayRef)}
                        className="text-[11px] text-[#E46E2E] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Icon name={copiedCode ? 'check' : 'content_copy'} className="size-3" />
                        <span>{copiedCode ? 'Đã sao chép' : 'Sao chép'}</span>
                      </button>
                    </div>
                    <div className="font-mono text-xs p-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-800 break-all">
                      {selectedTxn.gatewayRef}
                    </div>

                    <div className="mt-2 text-[11px] text-[#737373] leading-relaxed">
                      {selectedTxn.note}
                    </div>
                  </div>
                </div>

                {/* Parties details */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl text-xs">
                    <span className="text-[10px] text-[#737373] uppercase font-bold">Người Mua</span>
                    <p className="font-bold text-[#222222] mt-1">{selectedTxn.buyer.name}</p>
                    <p className="text-[11px] text-[#737373] truncate">{selectedTxn.buyer.email}</p>
                    <p className="text-[11px] text-[#737373]">{selectedTxn.buyer.phone}</p>
                  </div>

                  <div className="p-3 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl text-xs">
                    <span className="text-[10px] text-[#737373] uppercase font-bold">Người Bán</span>
                    <p className="font-bold text-orange-700 mt-1">{selectedTxn.seller.storeName}</p>
                    <p className="text-[11px] text-[#737373]">{selectedTxn.seller.name}</p>
                    <p className="text-[10px] font-mono text-gray-500">{selectedTxn.seller.storeId}</p>
                  </div>
                </div>
              </div>

              {/* Drawer Footer Actions */}
              <div className="p-4 border-t border-[#E5E2DA] bg-[#FAF9F5] flex items-center justify-between gap-3">
                {selectedTxn.status !== 'REFUNDED' ? (
                  <button
                    type="button"
                    disabled={submittingTxnId === selectedTxn.id}
                    onClick={() => handleRefund(selectedTxn.id)}
                    className="px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 border border-rose-200 disabled:opacity-50 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Icon name="replay" className="size-4" />
                    <span>Hoàn Tiền Cho Người Mua</span>
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-rose-700">Đã hoàn tiền cho Người mua</span>
                )}

                {selectedTxn.status === 'ESCROW_HELD' && (
                  <button
                    type="button"
                    disabled={submittingTxnId === selectedTxn.id}
                    onClick={() => handleReleaseEscrow(selectedTxn.id)}
                    className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Icon name="check_circle" className="size-4" />
                    <span>Giải Ngân Ngay</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <AdminFooter />
    </div>
  )
}
