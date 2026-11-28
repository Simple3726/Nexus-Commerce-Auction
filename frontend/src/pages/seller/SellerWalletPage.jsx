import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import SellerHeader from '../../components/layout/SellerHeader'
import SellerFooter from '../../components/layout/SellerFooter'
import { Select } from '../../components/ui'
import {
  getSellerWallet,
  getSellerTransactions,
  requestSellerWithdrawalOtp,
  resendSellerWithdrawalOtp,
  verifySellerWithdrawalOtp,
  getMyPayouts,
} from '../../api/wallet'
import WithdrawOtpModal from '../../components/wallet/WithdrawOtpModal'
import { VIETNAM_BANKS } from '../../api/user'
import { formatVND, parseVNDAmount } from '../../utils/currency'
import { getAuthUser } from '../../utils/auth'
import { navigate } from '../../utils/navigation'

export default function SellerWalletPage() {
  const [currentUser] = useState(() => getAuthUser())
  const [wallet, setWallet] = useState(null)
  const [transactions, setTransactions] = useState([])
  const [payouts, setPayouts] = useState([])
  const [activeTab, setActiveTab] = useState('transactions') // 'transactions' | 'withdraw' | 'payouts' | 'policy'
  const [txFilter, setTxFilter] = useState('ALL')
  const [isLoading, setIsLoading] = useState(true)
  const [errorNotice, setErrorNotice] = useState(null)
  const [toast, setToast] = useState(null)
  const tabSectionRef = useRef(null)

  const handleQuickSwitchTab = useCallback((tab) => {
    setActiveTab(tab)
    requestAnimationFrame(() => {
      tabSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }, [])

  // Withdraw State
  const [withdrawAmount, setWithdrawAmount] = useState('')
  const [selectedBankCode, setSelectedBankCode] = useState('VCB')
  const [accountNumber, setAccountNumber] = useState('')
  const [accountHolder, setAccountHolder] = useState(currentUser?.name || currentUser?.alias || '')
  const [isSubmittingWithdraw, setIsSubmittingWithdraw] = useState(false)

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }, [])

  // 1. Load Seller Wallet Data
  const loadSellerWalletData = useCallback(async () => {
    setIsLoading(true)
    setErrorNotice(null)
    try {
      const w = await getSellerWallet()
      setWallet(w)

      const [txData, poData] = await Promise.allSettled([
        getSellerTransactions({ page: 0, size: 50 }),
        getMyPayouts({ page: 0, size: 20 }),
      ])

      if (txData.status === 'fulfilled') {
        setTransactions(txData.value?.content || [])
      }
      if (poData.status === 'fulfilled') {
        setPayouts(poData.value?.content || [])
      }
    } catch (err) {
      console.warn('Lỗi tải ví người bán:', err)
      setErrorNotice(
        err?.message ||
          'Không thể tải dữ liệu Ví Doanh Thu. Vui lòng đảm bảo gian hàng của bạn đã được phê duyệt.'
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    getSellerWallet()
      .then((w) => {
        if (!active) return
        setWallet(w)
        return Promise.allSettled([
          getSellerTransactions({ page: 0, size: 50 }),
          getMyPayouts({ page: 0, size: 20 }),
        ])
      })
      .then((results) => {
        if (!active || !results) return
        if (results[0].status === 'fulfilled') {
          setTransactions(results[0].value?.content || [])
        }
        if (results[1].status === 'fulfilled') {
          setPayouts(results[1].value?.content || [])
        }
      })
      .catch((err) => {
        if (!active) return
        console.warn('Lỗi tải ví người bán:', err)
        setErrorNotice(
          err?.message ||
            'Không thể tải dữ liệu Ví Doanh Thu. Vui lòng đảm bảo gian hàng của bạn đã được phê duyệt.'
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  // Filter transactions
  const filteredTransactions = useMemo(() => {
    if (txFilter === 'ALL') return transactions
    return transactions.filter((t) => {
      if (txFilter === 'REVENUE') {
        return [
          'ESCROW_RELEASE',
          'AUCTION_DEPOSIT_FORFEIT_CREDIT',
          'ORDER_REVENUE',
          'ORDER',
          'ORDER_SETTLEMENT',
          'AUCTION_SETTLEMENT',
        ].includes(t.referenceType)
      }
      if (txFilter === 'PAYOUT') {
        return ['WITHDRAWAL', 'PAYOUT', 'WITHDRAW', 'SELLER_PAYOUT'].includes(t.referenceType)
      }
      return true
    })
  }, [transactions, txFilter])

  // Available balance
  const availableBalance = wallet?.availableBalance || 0
  const holdBalance = wallet?.holdBalance || 0
  const totalBalance = wallet?.balance || availableBalance + holdBalance

  const [otpChallenge, setOtpChallenge] = useState(null)

  // 2. Handle Withdraw Submission (Step 1: Send Email OTP)
  const handleWithdrawSubmit = async (e) => {
    e.preventDefault()
    const numericAmount = parseVNDAmount(withdrawAmount)

    if (!numericAmount || numericAmount < 100000) {
      showToast('Hạn mức rút tiền tối thiểu cho người bán là 100,000 VND.', 'error')
      return
    }

    if (numericAmount > availableBalance) {
      showToast('Số tiền rút vượt quá Doanh thu khả dụng hiện tại của gian hàng.', 'error')
      return
    }

    if (!accountNumber.trim()) {
      showToast('Vui lòng nhập số tài khoản ngân hàng nhận tiền.', 'error')
      return
    }

    if (!accountHolder.trim()) {
      showToast('Vui lòng nhập họ và tên chủ tài khoản thụ hưởng.', 'error')
      return
    }

    try {
      setIsSubmittingWithdraw(true)
      const challenge = await requestSellerWithdrawalOtp({
        amount: numericAmount,
        bankCode: selectedBankCode,
        bankAccountNumber: accountNumber.trim(),
        bankAccountHolder: accountHolder.trim().toUpperCase(),
      })

      setOtpChallenge(challenge)
      showToast(
        `Mã OTP 6 số đã được gửi tới ${challenge.maskedEmail || 'email của bạn'}.`,
        'success'
      )
    } catch (err) {
      showToast(err?.message || 'Không thể gửi mã OTP rút doanh thu. Vui lòng thử lại.', 'error')
    } finally {
      setIsSubmittingWithdraw(false)
    }
  }

  const handleVerifySellerWithdrawOtp = async (otpCode) => {
    const payout = await verifySellerWithdrawalOtp({ otpCode })
    setOtpChallenge(null)
    showToast(
      `Rút ${formatVND(payout?.amount || 0)} thành công qua xác thực OTP Email!`,
      'success'
    )
    setWithdrawAmount('')
    setAccountNumber('')
    setActiveTab('payouts')
    await loadSellerWalletData()
  }

  const handleResendSellerWithdrawOtp = async () => {
    const updated = await resendSellerWithdrawalOtp()
    setOtpChallenge(updated)
    return updated
  }

  const setPresetWithdrawPercent = (percent) => {
    if (availableBalance <= 0) return
    const calculated = Math.floor((availableBalance * percent) / 100)
    setWithdrawAmount(calculated > 0 ? calculated.toLocaleString('vi-VN') : '')
  }

  const selectedBankObj = useMemo(() => {
    return (
      VIETNAM_BANKS.find((b) => b.code === selectedBankCode) || {
        code: selectedBankCode,
        name: selectedBankCode,
      }
    )
  }, [selectedBankCode])

  return (
    <div
      className="bg-[#FAF9F5] text-[#222222] antialiased min-h-screen flex flex-col"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      {/* Centered Circular Loading Overlay */}
      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          aria-label="Đang tải dữ liệu ví người bán"
          className="fixed inset-0 z-50 flex items-center justify-center bg-white/75 backdrop-blur-[2px]"
        >
          <div className="flex flex-col items-center gap-3">
            <div
              aria-hidden="true"
              className="w-11 h-11 rounded-full border-4 border-[#E46E2E]/20 border-t-[#E46E2E] animate-spin"
            />
            <span className="sr-only">Đang tải dữ liệu ví người bán...</span>
          </div>
        </div>
      )}
      {/* Toast Alert */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-5 py-3.5 rounded-xl shadow-2xl text-xs font-semibold flex items-center gap-3 transition-all duration-300 animate-in fade-in slide-in-from-bottom-3 ${
            toast.type === 'error'
              ? 'bg-rose-600 text-white'
              : 'bg-[#222222] text-white border border-[#E5E2DA]'
          }`}
        >
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              toast.type === 'error' ? 'bg-white' : 'bg-[#E46E2E]'
            }`}
          />
          <span>{toast.message}</span>
        </div>
      )}

      {/* Seller Hub Header with activeTab="wallet" */}
      <SellerHeader activeTab="wallet" />

      {/* Main Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Navigation Breadcrumb & Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E2DA] pb-5">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#737373] mb-1">
              <span>Kênh Người Bán</span>
              <span>/</span>
              <span className="text-[#222222] font-semibold">Tài chính & Ví Doanh Thu</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#222222] flex items-center gap-2.5">
              <span className="material-symbols-outlined text-[#E46E2E] text-2xl">
                account_balance_wallet
              </span>
              <span>Ví Doanh Thu Gian Hàng</span>
            </h1>
            <p className="text-xs text-[#737373] mt-0.5">
              Quản lý dòng tiền kinh doanh, theo dõi doanh thu đơn hàng, số dư đối soát và lệnh rút tiền về ngân hàng.
            </p>
          </div>

          {/* Quick Actions & Switch to Buyer Wallet */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (window.nexusNavigate) window.nexusNavigate('/wallet')
                else window.location.assign('/wallet')
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#737373] hover:text-[#222222] bg-white hover:bg-[#F4F1EA] border border-[#DDD8CE] rounded-lg shadow-sm transition-all cursor-pointer"
              title="Chuyển sang Ví Mua Sắm cá nhân"
            >
              <span className="material-symbols-outlined text-base text-slate-500">
                shopping_bag
              </span>
              <span>Sang Ví Mua Sắm (Buyer)</span>
            </button>

            <button
              type="button"
              onClick={() => loadSellerWalletData()}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#222222] bg-white hover:bg-[#F4F1EA] border border-[#DDD8CE] rounded-lg shadow-sm transition-all cursor-pointer disabled:opacity-50"
              title="Làm mới dữ liệu ví"
            >
              <span
                className={`material-symbols-outlined text-base ${
                  isLoading ? 'animate-spin text-[#E46E2E]' : ''
                }`}
              >
                refresh
              </span>
              <span className="hidden sm:inline">Làm mới</span>
            </button>
          </div>
        </div>

        {/* Error Notice if Store not approved or wallet error */}
        {errorNotice && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-amber-800 text-xs">
            <span className="material-symbols-outlined text-amber-600 text-lg shrink-0 mt-0.5">
              warning
            </span>
            <div className="flex-1">
              <p className="font-semibold mb-1">Thông báo hệ thống Ví Người Bán</p>
              <p className="text-amber-700 leading-relaxed">{errorNotice}</p>
              <button
                type="button"
                onClick={() => navigate('/seller/register')}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#E46E2E] hover:underline"
              >
                <span>Kiểm tra hồ sơ đăng ký gian hàng</span>
                <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </button>
            </div>
          </div>
        )}

        {/* Balance Hero Overview Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Card 1: Doanh thu khả dụng */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#1E293B] to-[#0F172A] text-white p-6 rounded-2xl shadow-xl border border-slate-700/50 flex flex-col justify-between">
            <div className="absolute -top-12 -right-12 w-36 h-36 bg-[#E46E2E]/15 rounded-full blur-2xl pointer-events-none" />
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-wider text-slate-300 font-medium">
                  Doanh thu khả dụng
                </span>
                <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-full flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Rút ngay
                </span>
              </div>
              <div className="text-3xl font-extrabold tracking-tight mt-3 text-white">
                {isLoading ? (
                  <div className="h-9 w-40 bg-slate-700/60 rounded animate-pulse" />
                ) : (
                  formatVND(availableBalance)
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Tiền từ đơn hàng đã hoàn tất giao hàng & đối soát thành công.
              </p>
            </div>

            <div className="pt-5 mt-4 border-t border-slate-700/60 flex items-center justify-between">
              <span className="text-xs text-slate-300">Tài khoản ví: {wallet?.id ? `#${wallet.id.slice(0, 8)}` : 'SELLER'}</span>
              <button
                type="button"
                onClick={() => handleQuickSwitchTab('withdraw')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#E46E2E] hover:bg-[#CE5E20] rounded-lg shadow-sm transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm">payments</span>
                <span>Rút doanh thu</span>
              </button>
            </div>
          </div>

          {/* Card 2: Doanh thu tạm giữ / Ký quỹ đối soát */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-[#E5E2DA] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-wider text-[#737373] font-medium">
                  Doanh thu chờ đối soát
                </span>
                <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 rounded-full flex items-center gap-1">
                  <span className="material-symbols-outlined text-[11px]">schedule</span>
                  Đang giao hàng
                </span>
              </div>
              <div className="text-3xl font-extrabold tracking-tight mt-3 text-[#222222]">
                {isLoading ? (
                  <div className="h-9 w-32 bg-[#F4F1EA] rounded animate-pulse" />
                ) : (
                  formatVND(holdBalance)
                )}
              </div>
              <p className="text-[11px] text-[#737373] mt-1">
                Khoản tiền tạm giữ khi đang xử lý lệnh rút hoặc có khiếu nại cần đối soát.
              </p>
            </div>

            <div className="pt-5 mt-4 border-t border-[#F0ECE1] flex items-center justify-between text-xs text-[#737373]">
              <span className="flex items-center gap-1">
                <span className="material-symbols-outlined text-sm text-amber-500">lock_clock</span>
                <span>Giải ngân ngay khi giao thành công</span>
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('policy')}
                className="text-[#E46E2E] font-semibold hover:underline"
              >
                Quy định đối soát
              </button>
            </div>
          </div>

          {/* Card 3: Tổng tích lũy gian hàng */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-[#E5E2DA] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-wider text-[#737373] font-medium">
                  Tổng tài sản ví Seller
                </span>
                <span className="px-2 py-0.5 text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-full">
                  Khả dụng + Tạm giữ
                </span>
              </div>
              <div className="text-3xl font-extrabold tracking-tight mt-3 text-[#222222]">
                {isLoading ? (
                  <div className="h-9 w-36 bg-[#F4F1EA] rounded animate-pulse" />
                ) : (
                  formatVND(totalBalance)
                )}
              </div>
              <p className="text-[11px] text-[#737373] mt-1">
                Tổng giá trị quy đổi đang được bảo chứng trên hệ thống Nexus Escrow.
              </p>
            </div>

            <div className="pt-5 mt-4 border-t border-[#F0ECE1] flex items-center justify-between text-xs text-[#737373]">
              <span>Đơn vị tính: <strong>VND (Việt Nam Đồng)</strong></span>
              <span className="text-emerald-600 font-semibold flex items-center gap-1">
                <span className="material-symbols-outlined text-sm">verified_user</span>
                Bảo vệ Escrow
              </span>
            </div>
          </div>
        </div>

        {/* Tab Navigation Pill Bar */}
        <div ref={tabSectionRef} className="flex items-center gap-2 border-b border-[#E5E2DA] overflow-x-auto pb-px scroll-mt-24">
          <button
            type="button"
            onClick={() => setActiveTab('transactions')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'transactions'
                ? 'border-[#E46E2E] text-[#E46E2E]'
                : 'border-transparent text-[#737373] hover:text-[#222222]'
            }`}
          >
            <span className="material-symbols-outlined text-base">receipt_long</span>
            <span>Dòng tiền doanh thu</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-[#F4F1EA] text-[#434343]">
              {transactions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('withdraw')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'withdraw'
                ? 'border-[#E46E2E] text-[#E46E2E]'
                : 'border-transparent text-[#737373] hover:text-[#222222]'
            }`}
          >
            <span className="material-symbols-outlined text-base">payments</span>
            <span>Rút doanh thu về Ngân hàng</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('payouts')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'payouts'
                ? 'border-[#E46E2E] text-[#E46E2E]'
                : 'border-transparent text-[#737373] hover:text-[#222222]'
            }`}
          >
            <span className="material-symbols-outlined text-base">history</span>
            <span>Lịch sử yêu cầu rút tiền</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-[#F4F1EA] text-[#434343]">
              {payouts.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('policy')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'policy'
                ? 'border-[#E46E2E] text-[#E46E2E]'
                : 'border-transparent text-[#737373] hover:text-[#222222]'
            }`}
          >
            <span className="material-symbols-outlined text-base">policy</span>
            <span>Chính sách đối soát</span>
          </button>
        </div>

        {/* Tab 1: Transactions Table */}
        {activeTab === 'transactions' && (
          <div className="bg-white rounded-2xl border border-[#E5E2DA] shadow-sm overflow-hidden">
            {/* Table Header & Filters */}
            <div className="p-4 sm:p-5 border-b border-[#F0ECE1] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-[#222222]">Lịch sử giao dịch dòng tiền gian hàng</h2>
                <p className="text-xs text-[#737373] mt-0.5">
                  Toàn bộ biến động tăng giảm tiền doanh thu, tiền tạm giữ đơn hàng và đối soát rút tiền.
                </p>
              </div>

              {/* Filter Buttons */}
              <div className="flex items-center gap-1 bg-[#FAF9F5] p-1 rounded-xl border border-[#DDD8CE]">
                {[
                  { id: 'ALL', label: 'Tất cả' },
                  { id: 'REVENUE', label: 'Doanh thu' },
                  { id: 'PAYOUT', label: 'Rút tiền' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTxFilter(f.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                      txFilter === f.id
                        ? 'bg-white text-[#E46E2E] shadow-sm font-semibold'
                        : 'text-[#737373] hover:text-[#222222]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Table Content */}
            {isLoading ? (
              <div className="p-12 text-center">
                <div className="w-8 h-8 border-3 border-[#DDD8CE] border-t-[#E46E2E] rounded-full animate-spin mx-auto mb-3" />
                <p className="text-xs text-[#737373]">Đang tải dữ liệu giao dịch...</p>
              </div>
            ) : filteredTransactions.length === 0 ? (
              <div className="p-12 text-center">
                <span className="material-symbols-outlined text-4xl text-[#DDD8CE] mb-2">
                  account_balance_wallet
                </span>
                <p className="text-sm font-semibold text-[#222222]">Chưa có giao dịch doanh thu nào</p>
                <p className="text-xs text-[#737373] mt-1 max-w-sm mx-auto">
                  Khi khách hàng thanh toán đơn hàng hoặc đấu giá sản phẩm của bạn, doanh thu sẽ tự động được ghi nhận tại đây.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-[#FAF9F5] text-[#555555] font-semibold uppercase tracking-wide text-xs border-b border-[#F0ECE1]">
                    <tr>
                      <th className="py-4 px-4 whitespace-nowrap">Mã giao dịch / Thời gian</th>
                      <th className="py-4 px-4 whitespace-nowrap">Phân loại</th>
                      <th className="py-4 px-4 whitespace-nowrap">Mô tả / Tham chiếu</th>
                      <th className="py-4 px-4 text-right whitespace-nowrap">Biến động</th>
                      <th className="py-4 px-4 text-right whitespace-nowrap">Số dư khả dụng sau GD</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0ECE1]">
                    {filteredTransactions.map((tx) => {
                      const isPositive = tx.amount > 0
                      return (
                        <tr key={tx.id} className="hover:bg-[#FAF9F5]/70 transition-colors">
                          <td className="py-4 px-4 whitespace-nowrap">
                            <div className="tabular-nums font-semibold text-sm text-[#1A1A1A]">
                              #{tx.id ? tx.id.slice(0, 10) : '---'}
                            </div>
                            <div className="text-xs text-[#666666] tabular-nums mt-0.5">
                              {tx.createdAt ? new Date(tx.createdAt).toLocaleString('vi-VN') : '---'}
                            </div>
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                                tx.type === 'CREDIT' || isPositive
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}
                            >
                              {tx.type === 'CREDIT' || isPositive ? '+ Thu về' : '- Chi / Rút'}
                            </span>
                          </td>
                          <td className="py-4 px-4 max-w-[320px] min-w-[220px]">
                            <div
                              className="font-semibold text-sm text-[#1A1A1A] truncate"
                              title={tx.description || tx.referenceType || 'Giao dịch ví'}
                            >
                              {tx.description || tx.referenceType || 'Giao dịch ví'}
                            </div>
                            {tx.referenceId && (
                              <div
                                className="text-xs text-[#666666] tabular-nums mt-0.5 truncate"
                                title={`Tham chiếu: ${tx.referenceId}`}
                              >
                                Tham chiếu: {tx.referenceId}
                              </div>
                            )}
                          </td>
                          <td className="py-4 px-4 text-right whitespace-nowrap">
                            <span
                              className={`text-[15px] font-bold tabular-nums ${
                                isPositive ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {isPositive ? '+' : ''}
                              {formatVND(tx.amount)}
                            </span>
                          </td>
                          <td className="py-4 px-4 text-right text-[15px] font-semibold text-[#333333] tabular-nums whitespace-nowrap">
                            <div>
                              {(tx.availableBalanceAfter ?? tx.balanceAfter) != null
                                ? formatVND(tx.availableBalanceAfter ?? tx.balanceAfter)
                                : '---'}
                            </div>
                            {tx.holdBalanceAfter > 0 && (
                              <div className="text-xs font-normal text-amber-700 mt-0.5">
                                Đang giữ: {formatVND(tx.holdBalanceAfter)}
                              </div>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Withdraw Form */}
        {activeTab === 'withdraw' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Form Section */}
            <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-[#E5E2DA] shadow-sm">
              <div className="flex items-center gap-3 border-b border-[#F0ECE1] pb-4 mb-5">
                <div className="w-10 h-10 rounded-xl bg-[#FFF8F5] border border-[#FDBA74] flex items-center justify-center text-[#E46E2E]">
                  <span className="material-symbols-outlined text-xl">payments</span>
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#222222]">
                    Tạo yêu cầu rút doanh thu về Ngân hàng
                  </h2>
                  <p className="text-xs text-[#737373]">
                    Chuyển doanh thu khả dụng từ gian hàng về tài khoản ngân hàng thụ hưởng của bạn.
                  </p>
                </div>
              </div>

              <form onSubmit={handleWithdrawSubmit} className="space-y-5">
                {/* Available Balance Banner */}
                <div className="p-3.5 bg-[#FAF9F5] border border-[#DDD8CE] rounded-xl flex items-center justify-between">
                  <span className="text-xs text-[#737373]">Doanh thu có thể rút ngay:</span>
                  <span className="text-base font-extrabold text-emerald-600">
                    {formatVND(availableBalance)}
                  </span>
                </div>

                {/* Amount Input */}
                <div>
                  <label className="block text-xs font-semibold text-[#222222] mb-1.5">
                    Số tiền cần rút (VND) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={withdrawAmount}
                      onChange={(e) => setWithdrawAmount(e.target.value)}
                      placeholder="Ví dụ: 1,000,000"
                      className="w-full px-3.5 py-2.5 text-sm font-semibold rounded-xl border border-[#DDD8CE] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none transition"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#737373]">
                      VND
                    </span>
                  </div>

                  {/* Percentage Presets */}
                  <div className="flex items-center gap-2 mt-2">
                    {[25, 50, 75, 100].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setPresetWithdrawPercent(pct)}
                        className="px-2.5 py-1 text-[11px] font-semibold text-[#434343] hover:text-[#E46E2E] bg-[#FAF9F5] hover:bg-[#FFF8F5] border border-[#DDD8CE] hover:border-[#FDBA74] rounded-lg transition cursor-pointer"
                      >
                        {pct === 100 ? 'Tất cả (100%)' : `${pct}%`}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#737373] mt-1">
                    * Hạn mức rút tối thiểu: <strong>100,000 VND</strong> / lệnh.
                  </p>
                </div>

                {/* Bank Selector */}
                <div>
                  <label htmlFor="sellerBankSelect" className="block text-xs font-semibold text-[#222222] mb-1.5">
                    Ngân hàng thụ hưởng <span className="text-rose-500">*</span>
                  </label>
                  <Select
                    id="sellerBankSelect"
                    value={selectedBankCode}
                    onValueChange={setSelectedBankCode}
                    ariaLabel="Ngân hàng thụ hưởng"
                    placeholder="Chọn ngân hàng thụ hưởng"
                    searchable
                    options={VIETNAM_BANKS.map((bank) => ({
                      value: bank.code,
                      label: `${bank.name} (${bank.code})`,
                      badge: bank.code,
                    }))}
                  />
                </div>

                {/* Account Number */}
                <div>
                  <label className="block text-xs font-semibold text-[#222222] mb-1.5">
                    Số tài khoản ngân hàng <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="Nhập số tài khoản ngân hàng của bạn"
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-[#DDD8CE] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none transition"
                  />
                </div>

                {/* Account Holder Name */}
                <div>
                  <label className="block text-xs font-semibold text-[#222222] mb-1.5">
                    Họ và tên chủ tài khoản (Viết hoa không dấu) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={accountHolder}
                    onChange={(e) => setAccountHolder(e.target.value.toUpperCase())}
                    placeholder="Ví dụ: NGUYEN VAN A"
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-[#DDD8CE] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none transition uppercase font-semibold"
                  />
                  <p className="text-[11px] text-[#737373] mt-1">
                    * Tên chủ tài khoản ngân hàng phải trùng khớp với tên hồ sơ đại diện gian hàng.
                  </p>
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={isSubmittingWithdraw || availableBalance < 100000}
                  className="w-full py-3 px-4 rounded-xl text-xs font-bold text-white bg-[#E46E2E] hover:bg-[#CE5E20] transition shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmittingWithdraw ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Đang gửi mã OTP...</span>
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-base">mark_email_read</span>
                      <span>Nhận mã OTP rút doanh thu</span>
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* Information & Confirmation Summary */}
            <div className="lg:col-span-5 space-y-5">
              {/* Transfer Details Preview */}
              <div className="bg-white p-5 rounded-2xl border border-[#E5E2DA] shadow-sm">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#737373] mb-3">
                  Xác nhận thông tin thụ hưởng
                </h3>
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between py-1 border-b border-[#F0ECE1]">
                    <span className="text-[#737373]">Ngân hàng:</span>
                    <span className="font-semibold text-[#222222]">{selectedBankObj.name}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#F0ECE1]">
                    <span className="text-[#737373]">Số tài khoản:</span>
                    <span className="font-semibold text-[#222222]">
                      {accountNumber || '---'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#F0ECE1]">
                    <span className="text-[#737373]">Chủ tài khoản:</span>
                    <span className="font-semibold text-[#222222]">
                      {accountHolder || '---'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#F0ECE1]">
                    <span className="text-[#737373]">Phí rút tiền sàn:</span>
                    <span className="font-bold text-emerald-600">Miễn phí (0 VND)</span>
                  </div>
                  <div className="flex justify-between py-1 pt-2">
                    <span className="text-[#737373]">Phương thức xử lý:</span>
                    <span className="font-semibold text-emerald-700">Tự động tức thì qua OTP Email</span>
                  </div>
                </div>
              </div>

              {/* Safety & Compliance Policy Card */}
              <div className="bg-[#FAF9F5] p-5 rounded-2xl border border-[#DDD8CE]">
                <div className="flex items-center gap-2 text-xs font-bold text-[#222222] mb-2">
                  <span className="material-symbols-outlined text-[#E46E2E] text-base">security</span>
                  <span>Quy định rút doanh thu người bán</span>
                </div>
                <ul className="text-[11px] text-[#737373] space-y-2 list-disc list-inside leading-relaxed">
                  <li>Giao dịch rút tiền được xác thực tự động bằng mã OTP 6 chữ số gửi tới email tài khoản (hiệu lực 5 phút).</li>
                  <li>Doanh thu phải có nguồn gốc từ các đơn hàng hợp lệ đã hoàn tất đối soát.</li>
                  <li>Số tiền rút bị khóa theo đúng thông tin ngân hàng đã nhập khi yêu cầu OTP.</li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Payouts List */}
        {activeTab === 'payouts' && (
          <div className="bg-white rounded-2xl border border-[#E5E2DA] shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-[#F0ECE1] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#222222]">Danh sách yêu cầu rút tiền</h2>
                <p className="text-xs text-[#737373] mt-0.5">
                  Theo dõi trạng thái xét duyệt và chuyển khoản của các lệnh rút doanh thu.
                </p>
              </div>
              <button
                type="button"
                onClick={() => loadSellerWalletData()}
                className="text-xs font-semibold text-[#E46E2E] hover:underline flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-sm">refresh</span>
                <span>Cập nhật</span>
              </button>
            </div>

            {isLoading ? (
              <div className="p-12 text-center">
                <div className="w-8 h-8 border-3 border-[#DDD8CE] border-t-[#E46E2E] rounded-full animate-spin mx-auto mb-3" />
                <p className="text-xs text-[#737373]">Đang tải danh sách yêu cầu rút tiền...</p>
              </div>
            ) : payouts.length === 0 ? (
              <div className="p-12 text-center">
                <span className="material-symbols-outlined text-4xl text-[#DDD8CE] mb-2">
                  receipt
                </span>
                <p className="text-sm font-semibold text-[#222222]">Chưa có yêu cầu rút tiền nào</p>
                <p className="text-xs text-[#737373] mt-1 max-w-sm mx-auto">
                  Bạn có thể chuyển sang tab &quot;Rút doanh thu về Ngân hàng&quot; để gửi lệnh rút đầu tiên.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-[#FAF9F5] text-[#555555] font-semibold uppercase tracking-wide text-xs border-b border-[#F0ECE1]">
                    <tr>
                      <th className="py-4 px-4 whitespace-nowrap">Mã yêu cầu / Ngày tạo</th>
                      <th className="py-4 px-4 whitespace-nowrap">Số tiền rút</th>
                      <th className="py-4 px-4 whitespace-nowrap">Thông tin thụ hưởng</th>
                      <th className="py-4 px-4 whitespace-nowrap">Trạng thái</th>
                      <th className="py-4 px-4 whitespace-nowrap">Ghi chú sàn</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0ECE1]">
                    {payouts.map((po) => {
                      let statusBadge = (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
                          Chờ duyệt
                        </span>
                      )
                      if (po.status === 'COMPLETED' || po.status === 'APPROVED') {
                        statusBadge = (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                            <span className="material-symbols-outlined text-[13px]">check_circle</span>
                            Đã chuyển tiền
                          </span>
                        )
                      } else if (po.status === 'REJECTED') {
                        statusBadge = (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
                            <span className="material-symbols-outlined text-[13px]">cancel</span>
                            Từ chối
                          </span>
                        )
                      }

                      return (
                        <tr key={po.id} className="hover:bg-[#FAF9F5]/70 transition-colors">
                          <td className="py-4 px-4 whitespace-nowrap">
                            <div className="tabular-nums font-semibold text-sm text-[#1A1A1A]">
                              #{po.id ? po.id.slice(0, 10) : '---'}
                            </div>
                            <div className="text-xs text-[#666666] tabular-nums mt-0.5">
                              {po.createdAt ? new Date(po.createdAt).toLocaleString('vi-VN') : '---'}
                            </div>
                          </td>
                          <td className="py-4 px-4 font-bold text-[15px] text-[#1A1A1A] tabular-nums whitespace-nowrap">
                            {formatVND(po.amount)}
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
                            <div className="font-semibold text-sm text-[#1A1A1A] tabular-nums">
                              {po.bankCode} - {po.bankAccountNumber}
                            </div>
                            <div className="text-xs text-[#666666] uppercase mt-0.5">
                              {po.bankAccountHolder || po.bankAccountName || '---'}
                            </div>
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">{statusBadge}</td>
                          <td className="py-4 px-4 text-[#555555] text-[13px] max-w-xs">
                            {po.note || po.adminNote || po.rejectionReason || 'Xác thực OTP Email'}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Policy & Settlement Info */}
        {activeTab === 'policy' && (
          <div className="bg-white rounded-2xl border border-[#E5E2DA] p-6 sm:p-8 shadow-sm space-y-6">
            <div>
              <h2 className="text-base font-bold text-[#222222] mb-1">
                Chính sách đối soát và Luồng tiền Nexus Escrow
              </h2>
              <p className="text-xs text-[#737373]">
                Hệ thống ký quỹ bảo vệ kép (Nexus Dual-Escrow Engine) vận hành tự động nhằm đảm bảo minh bạch tài chính.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="p-4 rounded-xl bg-[#FAF9F5] border border-[#DDD8CE] space-y-2">
                <div className="w-8 h-8 rounded-lg bg-white border border-[#DDD8CE] flex items-center justify-center text-[#E46E2E]">
                  <span className="material-symbols-outlined text-base">schedule</span>
                </div>
                <h3 className="text-xs font-bold text-[#222222]">1. Giải ngân ngay khi giao hàng</h3>
                <p className="text-[11px] text-[#737373] leading-relaxed">
                  Khi đơn hàng chuyển sang trạng thái Đã giao thành công, 100% tiền hàng (0% phí sàn, không bao gồm phí vận chuyển GHN) sẽ được cộng trực tiếp vào Doanh thu khả dụng.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#FAF9F5] border border-[#DDD8CE] space-y-2">
                <div className="w-8 h-8 rounded-lg bg-white border border-[#DDD8CE] flex items-center justify-center text-emerald-600">
                  <span className="material-symbols-outlined text-base">verified</span>
                </div>
                <h3 className="text-xs font-bold text-[#222222]">2. Rút tiền nhanh chóng</h3>
                <p className="text-[11px] text-[#737373] leading-relaxed">
                  Người bán có thể gửi yêu cầu rút tiền về bất kỳ tài khoản ngân hàng nào tại Việt Nam. Lệnh rút được duyệt và thực hiện chuyển khoản 24/7.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#FAF9F5] border border-[#DDD8CE] space-y-2">
                <div className="w-8 h-8 rounded-lg bg-white border border-[#DDD8CE] flex items-center justify-center text-indigo-600">
                  <span className="material-symbols-outlined text-base">shield</span>
                </div>
                <h3 className="text-xs font-bold text-[#222222]">3. Bảo hiểm gian lận</h3>
                <p className="text-[11px] text-[#737373] leading-relaxed">
                  Toàn bộ giao dịch đều được ghi nhận phân tán qua hệ thống Audit Event Log và Optimistic Locking, triệt tiêu rủi ro duplicate payment hoặc double-spending.
                </p>
              </div>
            </div>
          </div>
        )}
      </main>

      <WithdrawOtpModal
        isOpen={Boolean(otpChallenge)}
        otpChallenge={otpChallenge}
        onVerify={handleVerifySellerWithdrawOtp}
        onResend={handleResendSellerWithdrawOtp}
        onClose={() => setOtpChallenge(null)}
      />

      {/* Seller Footer */}
      <SellerFooter />
    </div>
  )
}
