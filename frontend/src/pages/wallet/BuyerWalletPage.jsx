import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { CatalogHeader } from '../../components/layout/CatalogHeader'
import { CatalogFooter } from '../../components/layout/CatalogFooter'
import {
  Button,
  Card,
  CardContent,
  Input,
  PaginationBar,
  Select,
} from '../../components/ui'
import {
  getWalletByType,
  getWalletTransactions,
  initiateTopUp,
  verifyVnPayReturnDirect,
  requestWithdrawalOtp,
  resendWithdrawalOtp,
  verifyWithdrawalOtp,
  getMyPayouts,
} from '../../api/wallet'
import WithdrawOtpModal from '../../components/wallet/WithdrawOtpModal'
import { VIETNAM_BANKS } from '../../api/user'
import { formatVND, parseVNDAmount } from '../../utils/currency'
import { getAuthUser, ROLES } from '../../utils/auth'
import {
  useDispatch,
  useStore,
  selectCachedBuyerWallet,
  selectCachedWalletTransactions,
  selectCachedWalletPayouts,
  setBuyerWalletCache,
  setBuyerWalletTransactionsCache,
  setBuyerPayoutsCache,
  invalidateBuyerWalletCache,
} from '../../store'

const TOPUP_PRESETS = [50000, 100000, 200000, 500000, 1000000, 2000000, 5000000]

const WALLET_REFERENCE_TYPE_LABELS = {
  TOP_UP: 'Nạp tiền ví',
  ORDER_PAYMENT: 'Thanh toán đơn hàng',
  ORDER: 'Thanh toán đơn hàng',
  AUCTION_DEPOSIT_HOLD: 'Giữ cọc đấu giá',
  AUCTION_DEPOSIT_RELEASE: 'Hoàn cọc đấu giá',
  AUCTION_DEPOSIT_REFUND: 'Hoàn cọc đấu giá',
  AUCTION_DEPOSIT_FORFEIT: 'Khấu trừ cọc đấu giá',
  AUCTION_DEPOSIT_FORFEIT_SETTLE: 'Khấu trừ cọc đấu giá',
  AUCTION_DEPOSIT_FORFEIT_CREDIT: 'Bồi thường cọc đấu giá',
  AUCTION_DEPOSIT_SETTLE: 'Quyết toán cọc đấu giá',
  AUCTION_DEPOSIT_OFFSET: 'Quyết toán cọc đấu giá',
  AUCTION_DEPOSIT: 'Đặt cọc đấu giá',
  AUCTION_SETTLEMENT: 'Thanh toán đấu giá',
  AUCTION_PAYMENT: 'Thanh toán đấu giá',
  PAYOUT: 'Rút tiền',
  WITHDRAW: 'Rút tiền',
  WITHDRAWAL: 'Rút tiền',
  SELLER_PAYOUT: 'Rút tiền',
  REFUND: 'Hoàn tiền',
  ORDER_REFUND: 'Hoàn tiền đơn hàng',
  ESCROW_HOLD: 'Tạm giữ ký quỹ',
  ESCROW_RELEASE: 'Giải ngân ký quỹ',
  PLATFORM_FEE: 'Phí nền tảng',
  ORDER_REVENUE: 'Doanh thu đơn hàng',
}

const WALLET_TX_STATUS_META = {
  COMPLETED: {
    label: 'Hoàn tất',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  SUCCESS: {
    label: 'Hoàn tất',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  SUCCEEDED: {
    label: 'Hoàn tất',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  PAID: {
    label: 'Đã thanh toán',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  SETTLED: {
    label: 'Đã quyết toán',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  APPROVED: {
    label: 'Đã duyệt',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  PENDING: {
    label: 'Đang xử lý',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  PROCESSING: {
    label: 'Đang xử lý',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  HELD: {
    label: 'Đang tạm giữ',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  HOLD: {
    label: 'Đang tạm giữ',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  RELEASED: {
    label: 'Đã hoàn trả',
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  REFUNDED: {
    label: 'Đã hoàn tiền',
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  FAILED: {
    label: 'Thất bại',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  REJECTED: {
    label: 'Bị từ chối',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  CANCELLED: {
    label: 'Đã hủy',
    className: 'bg-neutral-100 text-neutral-600 border-neutral-200',
  },
  CANCELED: {
    label: 'Đã hủy',
    className: 'bg-neutral-100 text-neutral-600 border-neutral-200',
  },
  EXPIRED: {
    label: 'Hết hạn',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
}

function getWalletReferenceTypeLabel(referenceType) {
  if (!referenceType) return 'Giao dịch ví'
  const key = String(referenceType).trim().toUpperCase()
  return WALLET_REFERENCE_TYPE_LABELS[key] || referenceType
}

function getWalletTxStatusMeta(status) {
  const key = String(status || '').trim().toUpperCase()
  return (
    WALLET_TX_STATUS_META[key] || {
      label: status || 'Hoàn tất',
      className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    }
  )
}

const UUID_PAIR_RE = /^([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SINGLE_UUID_RE = /^([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function formatWalletReferenceId(referenceId) {
  if (!referenceId) return ''
  const raw = String(referenceId).trim()
  const pairMatch = raw.match(UUID_PAIR_RE)
  if (pairMatch) {
    return `#${pairMatch[1].toUpperCase()} · ${pairMatch[2].toUpperCase()}`
  }
  const singleMatch = raw.match(SINGLE_UUID_RE)
  if (singleMatch) {
    return `#${singleMatch[1].toUpperCase()}`
  }
  return raw
}

export default function BuyerWalletPage() {
  const dispatch = useDispatch()
  const reduxStore = useStore()
  const [currentUser, setCurrentUser] = useState(() => getAuthUser())
  const currentUserId = currentUser?.id ? String(currentUser.id) : null
  const initialWalletCache = selectCachedBuyerWallet(reduxStore?.getState(), currentUserId)
  const initialTxCache = selectCachedWalletTransactions(reduxStore?.getState(), currentUserId)
  const initialPayoutsCache = selectCachedWalletPayouts(reduxStore?.getState(), currentUserId)

  const [wallet, setWallet] = useState(() => initialWalletCache?.data || null)
  const [transactions, setTransactions] = useState(() => initialTxCache?.items || [])
  const [payouts, setPayouts] = useState(() => initialPayoutsCache?.items || [])
  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window !== 'undefined') {
      const tabParam = new URLSearchParams(window.location.search).get('tab')
      if (tabParam && ['transactions', 'topup', 'withdraw', 'payouts'].includes(tabParam)) {
        return tabParam
      }
    }
    return 'transactions'
  }) // 'transactions' | 'topup' | 'withdraw' | 'payouts'
  const [txFilter, setTxFilter] = useState('ALL')
  const [txPage, setTxPage] = useState(1)
  const [txPageSize, setTxPageSize] = useState(10)
  const [txTotalElements, setTxTotalElements] = useState(() => initialTxCache?.items?.length || 0)
  const [txTotalPages, setTxTotalPages] = useState(1)

  const [payoutPage, setPayoutPage] = useState(1)
  const [payoutPageSize, setPayoutPageSize] = useState(10)
  const [payoutTotalElements, setPayoutTotalElements] = useState(() => initialPayoutsCache?.items?.length || 0)
  const [payoutTotalPages, setPayoutTotalPages] = useState(1)

  const [isLoading, setIsLoading] = useState(() => !initialWalletCache?.data)
  const [toast, setToast] = useState(null)
  const [copiedRefId, setCopiedRefId] = useState(null)
  const tabSectionRef = useRef(null)

  const handleQuickSwitchTab = useCallback((tab) => {
    setActiveTab(tab)
    requestAnimationFrame(() => {
      tabSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }, [])

  // Top-up State
  const [topUpAmount, setTopUpAmount] = useState(200000)
  const [customTopUpInput, setCustomTopUpInput] = useState('')
  const [isSubmittingTopUp, setIsSubmittingTopUp] = useState(false)

  // Withdraw State
  const [withdrawAmount, setWithdrawAmount] = useState('')
  const [selectedBankCode, setSelectedBankCode] = useState('VCB')
  const [accountNumber, setAccountNumber] = useState('')
  const [accountHolder, setAccountHolder] = useState(currentUser?.name || '')
  const [isSubmittingWithdraw, setIsSubmittingWithdraw] = useState(false)

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }, [])

  const handleCopyReferenceId = useCallback(
    async (referenceId) => {
      if (!referenceId) return
      try {
        await navigator?.clipboard?.writeText(String(referenceId))
        setCopiedRefId(referenceId)
        showToast('Đã sao chép mã tham chiếu')
        setTimeout(() => {
          setCopiedRefId((prev) => (prev === referenceId ? null : prev))
        }, 2000)
      } catch {
        showToast('Không thể sao chép mã tham chiếu', 'error')
      }
    },
    [showToast]
  )

  // 1. Load Wallet Data
  const fetchTransactionsPage = useCallback(async (nextPage = 1, nextSize = 10) => {
    try {
      const txData = await getWalletTransactions('BUYER', {
        page: Math.max(0, nextPage - 1),
        size: nextSize,
      })
      const txList = txData?.content || []
      setTransactions(txList)
      setTxTotalElements(txData?.totalElements ?? txList.length)
      setTxTotalPages(
        txData?.totalPages ?? Math.max(1, Math.ceil((txData?.totalElements ?? txList.length) / nextSize))
      )
      dispatch(setBuyerWalletTransactionsCache({ items: txList, userId: currentUserId }))
    } catch (err) {
      console.warn('Lỗi tải lịch sử giao dịch ví:', err)
    }
  }, [dispatch, currentUserId])

  const fetchPayoutsPage = useCallback(async (nextPage = 1, nextSize = 10) => {
    try {
      const poData = await getMyPayouts({
        page: Math.max(0, nextPage - 1),
        size: nextSize,
      })
      const poList = poData?.content || []
      setPayouts(poList)
      setPayoutTotalElements(poData?.totalElements ?? poList.length)
      setPayoutTotalPages(
        poData?.totalPages ?? Math.max(1, Math.ceil((poData?.totalElements ?? poList.length) / nextSize))
      )
      dispatch(setBuyerPayoutsCache({ items: poList, userId: currentUserId }))
    } catch (err) {
      console.warn('Lỗi tải danh sách yêu cầu rút tiền:', err)
    }
  }, [dispatch, currentUserId])

  const loadWalletData = useCallback(async () => {
    try {
      dispatch(invalidateBuyerWalletCache())
      const w = await getWalletByType('BUYER')
      setWallet(w)
      dispatch(setBuyerWalletCache({ data: w, userId: currentUserId || w?.userId || null }))
      await Promise.allSettled([
        fetchTransactionsPage(txPage, txPageSize),
        fetchPayoutsPage(payoutPage, payoutPageSize),
      ])
    } catch (err) {
      console.warn('Lỗi tải thông tin ví:', err)
    } finally {
      setIsLoading(false)
    }
  }, [dispatch, currentUserId, fetchTransactionsPage, fetchPayoutsPage, txPage, txPageSize, payoutPage, payoutPageSize])

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const handleAuthSync = () => {
      const nextUser = getAuthUser()
      const nextUserId = nextUser?.id ? String(nextUser.id) : null
      setCurrentUser(nextUser)
      if (nextUserId !== currentUserId) {
        const nextCachedWallet = selectCachedBuyerWallet(reduxStore?.getState(), nextUserId)
        const nextCachedTx = selectCachedWalletTransactions(reduxStore?.getState(), nextUserId)
        const nextCachedPayouts = selectCachedWalletPayouts(reduxStore?.getState(), nextUserId)
        setWallet(nextCachedWallet?.data || null)
        setTransactions(nextCachedTx?.items || [])
        setPayouts(nextCachedPayouts?.items || [])
        setIsLoading(!nextCachedWallet?.data)
      }
    }
    window.addEventListener('nexus_auth_changed', handleAuthSync)
    window.addEventListener('nexus_user_updated', handleAuthSync)
    return () => {
      window.removeEventListener('nexus_auth_changed', handleAuthSync)
      window.removeEventListener('nexus_user_updated', handleAuthSync)
    }
  }, [reduxStore, currentUserId])

  useEffect(() => {
    let isMounted = true

    getWalletByType('BUYER')
      .then((w) => {
        if (!isMounted) return
        setWallet(w)
        dispatch(setBuyerWalletCache({ data: w, userId: currentUserId || w?.userId || null }))
        return Promise.allSettled([
          getWalletTransactions('BUYER', { page: 0, size: 10 }),
          getMyPayouts({ page: 0, size: 10 }),
        ])
      })
      .then((results) => {
        if (!isMounted || !results) return
        if (results[0].status === 'fulfilled') {
          const txRes = results[0].value
          const txList = txRes?.content || []
          setTransactions(txList)
          setTxTotalElements(txRes?.totalElements ?? txList.length)
          setTxTotalPages(
            txRes?.totalPages ?? Math.max(1, Math.ceil((txRes?.totalElements ?? txList.length) / 10))
          )
          dispatch(setBuyerWalletTransactionsCache({ items: txList, userId: currentUserId }))
        }
        if (results[1].status === 'fulfilled') {
          const poRes = results[1].value
          const poList = poRes?.content || []
          setPayouts(poList)
          setPayoutTotalElements(poRes?.totalElements ?? poList.length)
          setPayoutTotalPages(
            poRes?.totalPages ?? Math.max(1, Math.ceil((poRes?.totalElements ?? poList.length) / 10))
          )
          dispatch(setBuyerPayoutsCache({ items: poList, userId: currentUserId }))
        }
      })
      .catch((err) => {
        console.warn('Lỗi tải thông tin ví:', err)
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [dispatch, reduxStore, currentUserId])

  // 2. Handle VNPay Return URL params verification if redirected back from payment gateway
  useEffect(() => {
    if (typeof window === 'undefined') return
    const urlParams = new URLSearchParams(window.location.search)
    const hasVnPayParams =
      urlParams.has('vnp_ResponseCode') ||
      urlParams.has('vnp_TxnRef') ||
      urlParams.get('status') === 'success'

    if (hasVnPayParams) {
      const responseCode = urlParams.get('vnp_ResponseCode')
      const statusParam = urlParams.get('status')

      if (responseCode === '00' || statusParam === 'success') {
        const paramsObj = {}
        urlParams.forEach((val, key) => {
          paramsObj[key] = val
        })

        verifyVnPayReturnDirect(paramsObj)
          .then((updated) => {
            if (updated) setWallet(updated)
            showToast('Nạp tiền vào Ví thành công qua VNPAY! Số dư đã được cộng tức thì.', 'success')
            loadWalletData()
          })
          .catch(() => {
            showToast('Đã ghi nhận giao dịch nạp tiền. Số dư ví đang được cập nhật!', 'success')
            loadWalletData()
          })
      } else if (responseCode && responseCode !== '00') {
        const errMsg = `Giao dịch VNPAY không thành công (Mã phản hồi: ${responseCode}).`
        Promise.resolve().then(() => {
          showToast(errMsg, 'error')
        })
      }

      // Clean query params from URL without page reload
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [showToast, loadWalletData])

  // Filter transactions
  const filteredTransactions = useMemo(() => {
    if (txFilter === 'ALL') return transactions
    return transactions.filter((t) => {
      if (txFilter === 'TOP_UP') return t.referenceType === 'TOP_UP'
      if (txFilter === 'PAYOUT') return t.referenceType === 'PAYOUT' || t.referenceType === 'WITHDRAW'
      if (txFilter === 'ORDER') return t.referenceType === 'ORDER_PAYMENT' || t.referenceType === 'ORDER'
      if (txFilter === 'AUCTION') return t.referenceType.includes('AUCTION') || t.referenceType.includes('HOLD')
      return true
    })
  }, [transactions, txFilter])

  const effectiveTxTotal =
    txFilter !== 'ALL' ? filteredTransactions.length : Math.max(txTotalElements, filteredTransactions.length)
  const effectiveTxTotalPages =
    txFilter !== 'ALL'
      ? Math.max(1, Math.ceil(filteredTransactions.length / txPageSize))
      : Math.max(txTotalPages, Math.ceil(effectiveTxTotal / txPageSize))
  const safeTxPage = Math.min(txPage, effectiveTxTotalPages)
  const displayedTransactions = useMemo(() => {
    if (txFilter !== 'ALL' || filteredTransactions.length > txPageSize) {
      const start = (safeTxPage - 1) * txPageSize
      return filteredTransactions.slice(start, start + txPageSize)
    }
    return filteredTransactions
  }, [filteredTransactions, txFilter, safeTxPage, txPageSize])

  const effectivePayoutTotal = Math.max(payoutTotalElements, payouts.length)
  const effectivePayoutTotalPages = Math.max(
    payoutTotalPages,
    Math.ceil(effectivePayoutTotal / payoutPageSize)
  )
  const safePayoutPage = Math.min(payoutPage, effectivePayoutTotalPages)
  const displayedPayouts = useMemo(() => {
    if (payouts.length > payoutPageSize) {
      const start = (safePayoutPage - 1) * payoutPageSize
      return payouts.slice(start, start + payoutPageSize)
    }
    return payouts
  }, [payouts, safePayoutPage, payoutPageSize])

  // 3. Handle Top-up Submission
  const handleTopUpSubmit = async (e) => {
    e.preventDefault()
    const finalAmount = customTopUpInput ? parseVNDAmount(customTopUpInput) : topUpAmount
    if (!finalAmount || finalAmount < 10000) {
      showToast('Số tiền nạp tối thiểu là 10.000 đ', 'error')
      return
    }
    if (finalAmount > 100000000) {
      showToast('Số tiền nạp một lần tối đa là 100.000.000 đ', 'error')
      return
    }

    setIsSubmittingTopUp(true)
    try {
      const res = await initiateTopUp({
        amount: finalAmount,
        walletType: 'BUYER',
      })

      if (res?.paymentUrl) {
        showToast('Đang chuyển hướng tới cổng thanh toán VNPAY...', 'info')
        setTimeout(() => {
          window.location.href = res.paymentUrl
        }, 800)
      } else {
        showToast('Khởi tạo giao dịch VNPAY thành công.', 'success')
        loadWalletData()
      }
    } catch (err) {
      showToast(err?.message || 'Không thể kết nối cổng VNPAY. Vui lòng thử lại sau!', 'error')
    } finally {
      setIsSubmittingTopUp(false)
    }
  }

  // 4. Handle Withdraw Submission
  const handleWithdrawSubmit = async (e) => {
    e.preventDefault()
    const amountNum = parseVNDAmount(withdrawAmount)
    const available = wallet?.availableBalance ?? 0

    if (!amountNum || amountNum < 50000) {
      showToast('Số tiền rút tối thiểu là 50.000 đ', 'error')
      return
    }
    if (amountNum > available) {
      showToast(`Số dư khả dụng không đủ để rút ${formatVND(amountNum)}!`, 'error')
      return
    }
    if (!accountNumber.trim()) {
      showToast('Vui lòng nhập số tài khoản ngân hàng thụ hưởng', 'error')
      return
    }
    if (!accountHolder.trim()) {
      showToast('Vui lòng nhập tên chủ tài khoản ngân hàng', 'error')
      return
    }

    setIsSubmittingWithdraw(true)
    try {
      const challenge = await requestWithdrawalOtp({
        walletType: 'BUYER',
        amount: amountNum,
        bankCode: selectedBankCode,
        bankAccountNumber: accountNumber.trim(),
        bankAccountHolder: accountHolder.trim().toUpperCase(),
      })
      setOtpChallenge(challenge)
      showToast(`Mã OTP 6 số đã được gửi tới ${challenge.maskedEmail || 'email của bạn'}.`, 'success')
    } catch (err) {
      showToast(err?.message || 'Không thể gửi mã OTP rút tiền. Vui lòng thử lại!', 'error')
    } finally {
      setIsSubmittingWithdraw(false)
    }
  }

  const [otpChallenge, setOtpChallenge] = useState(null)

  const handleVerifyWithdrawOtp = async (otpCode) => {
    await verifyWithdrawalOtp({ walletType: 'BUYER', otpCode })
    setOtpChallenge(null)
    setWithdrawAmount('')
    setAccountNumber('')
    setActiveTab('payouts')
    showToast('Rút tiền thành công! Giao dịch đã được xử lý tức thì qua xác thực OTP Email.', 'success')
    await loadWalletData()
  }

  const handleResendWithdrawOtp = async () => {
    const updated = await resendWithdrawalOtp('BUYER')
    setOtpChallenge(updated)
    return updated
  }

  const isSeller = currentUser?.role === ROLES.SELLER || currentUser?.role === 'SELLER'
  const [isSellerBannerDismissed, setIsSellerBannerDismissed] = useState(() => {
    try {
      return localStorage.getItem('nexus_dismiss_seller_wallet_banner') === 'true'
    } catch {
      return false
    }
  })

  const handleDismissSellerBanner = () => {
    setIsSellerBannerDismissed(true)
    try {
      localStorage.setItem('nexus_dismiss_seller_wallet_banner', 'true')
    } catch {
      // ignore
    }
  }

  return (
    <div className="font-nimbus min-h-screen bg-[#FDFBF7] flex flex-col text-neutral-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-neutral-900 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Bỏ qua đến nội dung chính
      </a>
      <CatalogHeader />

      {/* Centered Circular Loading Overlay */}
      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          aria-label="Đang tải dữ liệu ví"
          className="fixed inset-0 z-50 flex items-center justify-center bg-white/75 backdrop-blur-[2px]"
        >
          <div className="flex flex-col items-center gap-3">
            <div
              aria-hidden="true"
              className="w-11 h-11 rounded-full border-4 border-[#E46E2E]/20 border-t-[#E46E2E] animate-spin"
            />
            <span className="sr-only">Đang tải dữ liệu ví...</span>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl text-white shadow-xl text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 ${
            toast.type === 'error' ? 'bg-rose-600' : toast.type === 'info' ? 'bg-blue-600' : 'bg-emerald-600'
          }`}
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
            {toast.type === 'error' ? 'error' : toast.type === 'info' ? 'info' : 'check_circle'}
          </span>
          <span>{toast.message}</span>
        </div>
      )}

      <main id="main-content" className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-24 sm:pb-12">
        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-neutral-600 mb-6">
          <a
            href="/"
            onClick={(e) => {
              if (window.nexusNavigate) {
                e.preventDefault()
                window.nexusNavigate('/')
              }
            }}
            className="hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E] rounded-sm transition-colors"
          >
            Trang chủ
          </a>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="text-neutral-900 font-medium">Ví Người Mua (NEXUS Wallet)</span>
        </nav>

        {/* Section 1: Hero Banner & Balance Cards */}
        <div className="bg-white rounded-3xl border border-neutral-200/80 shadow-xs p-6 sm:p-8 mb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-neutral-100">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[#FFF8F5] border border-[#FCD9C7] flex items-center justify-center text-[#E46E2E] shadow-2xs">
                <span className="material-symbols-outlined text-[32px]">account_balance_wallet</span>
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-900">
                    Ví Cá Nhân Người Mua
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    Hoạt động • Nexus Escrow
                  </span>
                </div>
                <p className="text-xs text-neutral-500 mt-1">
                  Chủ tài khoản:{' '}
                  <strong className="text-neutral-800">{currentUser?.alias || currentUser?.name || 'Thành viên NEXUS'}</strong>
                  {wallet?.id && (
                    <span className="ml-2 text-[11px] text-neutral-400">
                      (ID: {String(wallet.id).slice(0, 8)}...{String(wallet.id).slice(-4)})
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Quick Actions & Role Switcher */}
            <div className="flex items-center gap-3 flex-wrap">
              <Button
                type="button"
                onClick={() => handleQuickSwitchTab('topup')}
                className="px-5 py-2.5 h-auto rounded-xl bg-[#E46E2E] hover:bg-[#D05D1F] text-white text-xs font-bold inline-flex items-center gap-2 transition-all shadow-xs cursor-pointer"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]">add_circle</span>
                <span>Nạp tiền ví</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleQuickSwitchTab('withdraw')}
                className="px-5 py-2.5 h-auto rounded-xl bg-white hover:bg-neutral-50 text-neutral-800 text-xs font-bold border border-neutral-300 inline-flex items-center gap-2 transition-all cursor-pointer"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]">payments</span>
                <span>Rút tiền</span>
              </Button>
            </div>
          </div>

          {/* Seller Cross-Link Banner if current user is Seller */}
          {isSeller && !isSellerBannerDismissed && (
            <div className="relative mt-5 p-3.5 pr-9 sm:pr-10 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in duration-200">
              {/* Close Button at top-right corner */}
              <button
                type="button"
                onClick={handleDismissSellerBanner}
                className="absolute top-2 right-2 sm:top-2.5 sm:right-2.5 p-1 text-amber-700/60 hover:text-amber-950 hover:bg-amber-100/80 rounded-md transition-colors cursor-pointer"
                title="Đóng thông báo này"
                aria-label="Đóng thông báo này"
              >
                <span className="material-symbols-outlined text-[14px] leading-none block">close</span>
              </button>

              <div className="flex items-center gap-2.5 flex-1">
                <span className="material-symbols-outlined text-amber-700 text-[20px] shrink-0">storefront</span>
                <span className="text-xs text-amber-900 font-medium">
                  Tài khoản của bạn đã được duyệt làm <strong>Người Bán (Seller)</strong>. Quản lý doanh thu bán hàng và giải ngân ký quỹ tại Ví Người Bán.
                </span>
              </div>
              <div className="flex items-center shrink-0 self-start sm:self-auto">
                <a
                  href="/seller/wallet"
                  onClick={(e) => {
                    if (window.nexusNavigate) {
                      e.preventDefault()
                      window.nexusNavigate('/seller/wallet')
                    }
                  }}
                  className="text-xs font-bold text-[#E46E2E] hover:text-[#C55317] inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Mở Ví Người Bán</span>
                  <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                </a>
              </div>
            </div>
          )}

          {/* 3 Balance Metric Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
            {/* 1. Số dư khả dụng */}
            <div className="p-5 rounded-2xl bg-neutral-50 border border-neutral-200/90 relative overflow-hidden group">
              <div className="flex items-center justify-between text-neutral-500 mb-2">
                <span className="text-xs font-medium uppercase tracking-wider">Số dư khả dụng</span>
                <span className="material-symbols-outlined text-neutral-400 text-[20px]">savings</span>
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#E46E2E] tabular-nums tracking-tight">
                {isLoading ? '...' : formatVND(wallet?.availableBalance ?? 0)}
              </div>
              <p className="text-[11px] text-neutral-500 mt-2">
                Sẵn sàng thanh toán đơn hàng &amp; đặt giá đấu giá
              </p>
            </div>

            {/* 2. Đang ký quỹ / Giữ chỗ */}
            <div className="p-5 rounded-2xl bg-neutral-50 border border-neutral-200/90 relative overflow-hidden">
              <div className="flex items-center justify-between text-neutral-500 mb-2">
                <span className="text-xs font-medium uppercase tracking-wider">Đang ký quỹ / Tạm giữ</span>
                <span className="material-symbols-outlined text-neutral-400 text-[20px]">lock_clock</span>
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tabular-nums tracking-tight">
                {isLoading ? '...' : formatVND(wallet?.holdBalance ?? 0)}
              </div>
              <p className="text-[11px] text-neutral-500 mt-2">
                Bảo chứng cọc đấu giá &amp; đơn hàng đang xử lý
              </p>
            </div>

            {/* 3. Tổng số dư ví */}
            <div className="p-5 pr-12 sm:pr-5 rounded-2xl bg-neutral-50 border border-neutral-200/90 relative overflow-hidden">
              <div className="flex items-center justify-between text-neutral-500 mb-2">
                <span className="text-xs font-medium uppercase tracking-wider">Tổng tài sản ví</span>
                <span className="material-symbols-outlined text-neutral-400 text-[20px]">account_balance</span>
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tabular-nums tracking-tight">
                {isLoading ? '...' : formatVND(wallet?.balance ?? 0)}
              </div>
              <p className="text-[11px] text-neutral-500 mt-2">
                Đơn vị tiền tệ: <strong className="font-semibold text-neutral-700">VNĐ</strong>
              </p>
            </div>
          </div>
        </div>

        {/* Section 2: Tab Navigation */}
        <div
          ref={tabSectionRef}
          role="tablist"
          aria-label="Chức năng ví"
          className="grid grid-cols-2 sm:flex border-b border-neutral-200 mb-6 gap-2 sm:gap-6 scroll-mt-24"
        >
          <button
            id="tab-transactions"
            type="button"
            role="tab"
            aria-selected={activeTab === 'transactions'}
            aria-controls="panel-transactions"
            onClick={() => setActiveTab('transactions')}
            className={`pb-3 text-xs sm:text-sm font-bold border-b-2 cursor-pointer transition-all flex items-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E] rounded-t-sm ${
              activeTab === 'transactions'
                ? 'border-[#E46E2E] text-[#E46E2E]'
                : 'border-transparent text-neutral-600 hover:text-neutral-900'
            }`}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">receipt_long</span>
            <span>Biến động số dư ({effectiveTxTotal})</span>
          </button>

          <button
            id="tab-topup"
            type="button"
            role="tab"
            aria-selected={activeTab === 'topup'}
            aria-controls="panel-topup"
            onClick={() => setActiveTab('topup')}
            className={`pb-3 text-xs sm:text-sm font-bold border-b-2 cursor-pointer transition-all flex items-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E] rounded-t-sm ${
              activeTab === 'topup'
                ? 'border-[#E46E2E] text-[#E46E2E]'
                : 'border-transparent text-neutral-600 hover:text-neutral-900'
            }`}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">add_card</span>
            <span>Nạp tiền qua VNPAY</span>
          </button>

          <button
            id="tab-withdraw"
            type="button"
            role="tab"
            aria-selected={activeTab === 'withdraw'}
            aria-controls="panel-withdraw"
            onClick={() => setActiveTab('withdraw')}
            className={`pb-3 text-xs sm:text-sm font-bold border-b-2 cursor-pointer transition-all flex items-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E] rounded-t-sm ${
              activeTab === 'withdraw'
                ? 'border-[#E46E2E] text-[#E46E2E]'
                : 'border-transparent text-neutral-600 hover:text-neutral-900'
            }`}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">payments</span>
            <span>Rút tiền về Ngân hàng</span>
          </button>

          <button
            id="tab-payouts"
            type="button"
            role="tab"
            aria-selected={activeTab === 'payouts'}
            aria-controls="panel-payouts"
            onClick={() => setActiveTab('payouts')}
            className={`pb-3 text-xs sm:text-sm font-bold border-b-2 cursor-pointer transition-all flex items-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E] rounded-t-sm ${
              activeTab === 'payouts'
                ? 'border-[#E46E2E] text-[#E46E2E]'
                : 'border-transparent text-neutral-600 hover:text-neutral-900'
            }`}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">history</span>
            <span>Yêu cầu rút tiền ({effectivePayoutTotal})</span>
          </button>
        </div>

        {/* Section 3: Tab Content */}
        {/* TAB 1: Transactions Table */}
        {activeTab === 'transactions' && (
          <div
            id="panel-transactions"
            role="tabpanel"
            aria-labelledby="tab-transactions"
            className="bg-white rounded-2xl border border-neutral-200/80 shadow-xs overflow-hidden"
          >
            {/* Filter Toolbar */}
            <div className="p-4 sm:p-5 border-b border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-neutral-500 font-medium">Lọc giao dịch:</span>
                {[
                  { id: 'ALL', label: 'Tất cả' },
                  { id: 'TOP_UP', label: 'Nạp tiền' },
                  { id: 'ORDER', label: 'Mua hàng' },
                  { id: 'AUCTION', label: 'Đấu giá / Cọc' },
                  { id: 'PAYOUT', label: 'Rút tiền' },
                ].map((f) => (
                  <Button
                    key={f.id}
                    type="button"
                    size="sm"
                    variant={txFilter === f.id ? 'default' : 'secondary'}
                    aria-pressed={txFilter === f.id}
                    onClick={() => {
                      setTxFilter(f.id)
                      setTxPage(1)
                    }}
                    className={`h-auto px-3 py-1 rounded-full text-xs font-semibold ${
                      txFilter === f.id ? '' : 'text-neutral-600 hover:bg-neutral-200'
                    }`}
                  >
                    {f.label}
                  </Button>
                ))}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={loadWalletData}
                className="h-auto px-2.5 py-1.5 text-xs font-semibold text-[#E46E2E] hover:text-[#C55317] gap-1 self-start sm:self-auto"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[16px]">refresh</span>
                <span>Làm mới</span>
              </Button>
            </div>

            {/* Mobile Card View (< md) - Tier 1 Consumer Card-Table Hybrid */}
            <div className="md:hidden divide-y divide-neutral-100">
              {displayedTransactions.length === 0 ? (
                <div className="py-10 px-4 text-center text-neutral-400">
                  <span aria-hidden="true" className="material-symbols-outlined text-[36px] text-neutral-300">receipt_long</span>
                  <p className="text-neutral-600 font-medium text-xs mt-1">Chưa có giao dịch biến động số dư nào</p>
                </div>
              ) : (
                displayedTransactions.map((tx) => {
                  const isCredit = tx.direction === 'CREDIT'
                  const statusMeta = getWalletTxStatusMeta(tx.status)
                  return (
                    <div key={`m-${tx.id}`} className="p-4 space-y-2 bg-white">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-neutral-100 text-neutral-700">
                            {getWalletReferenceTypeLabel(tx.referenceType)}
                          </span>
                          {tx.status && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusMeta.className}`}
                            >
                              {statusMeta.label}
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-sm font-bold tabular-nums shrink-0 ${
                            isCredit ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {isCredit ? `+${formatVND(tx.amount)}` : `-${formatVND(tx.amount)}`}
                        </span>
                      </div>
                      {tx.referenceId && (
                        <div className="flex items-center gap-1.5 text-[11px] font-mono text-neutral-500">
                          <span>Mã tham chiếu:</span>
                          <span
                            className="font-medium text-neutral-700 break-all"
                            title={tx.referenceId}
                          >
                            {formatWalletReferenceId(tx.referenceId)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyReferenceId(tx.referenceId)}
                            aria-label={`Sao chép mã tham chiếu ${tx.referenceId}`}
                            title="Sao chép mã đầy đủ"
                            className="inline-flex items-center justify-center p-0.5 rounded text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
                          >
                            <span aria-hidden="true" className="material-symbols-outlined text-[14px]">
                              {copiedRefId === tx.referenceId ? 'check' : 'content_copy'}
                            </span>
                          </button>
                        </div>
                      )}
                      <p className="text-xs text-neutral-800 font-medium break-words">{tx.description}</p>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500 pt-1">
                        <span className="tabular-nums">
                          {new Date(tx.createdAt).toLocaleString('vi-VN', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </span>
                        <div className="text-right">
                          <span className="tabular-nums font-medium text-neutral-600 block">
                            Số dư khả dụng: {formatVND(tx.availableBalanceAfter ?? tx.balanceAfter)}
                          </span>
                          {tx.holdBalanceAfter > 0 && (
                            <span className="tabular-nums text-[10px] text-amber-700 block">
                              Đang giữ: {formatVND(tx.holdBalanceAfter)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            {/* Table (>= md) */}
            <div className="hidden md:block w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F5] text-neutral-500 uppercase tracking-wider font-semibold border-b border-neutral-100">
                  <tr>
                    <th scope="col" className="py-3.5 px-3 whitespace-nowrap">Thời gian</th>
                    <th scope="col" className="py-3.5 px-3">Mã giao dịch / Tham chiếu</th>
                    <th scope="col" className="py-3.5 px-3 whitespace-nowrap">Phân loại</th>
                    <th scope="col" className="py-3.5 px-3">Diễn giải</th>
                    <th scope="col" className="py-3.5 px-3 text-right whitespace-nowrap">Số tiền</th>
                    <th scope="col" className="py-3.5 px-3 text-right whitespace-nowrap">Số dư khả dụng sau GD</th>
                    <th scope="col" className="py-3.5 px-3 text-center whitespace-nowrap">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {displayedTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-neutral-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <span aria-hidden="true" className="material-symbols-outlined text-[36px] text-neutral-300">receipt_long</span>
                          <p className="text-neutral-600 font-medium">Chưa có giao dịch biến động số dư nào</p>
                          <p className="text-[11px] text-neutral-400">Các giao dịch nạp tiền, đặt cọc và thanh toán sẽ hiển thị tại đây.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    displayedTransactions.map((tx) => {
                      const isCredit = tx.direction === 'CREDIT'
                      const statusMeta = getWalletTxStatusMeta(tx.status)
                      return (
                        <tr
                          key={tx.id}
                          className="hover:bg-neutral-50/80 transition-colors"
                        >
                          <td className="py-3.5 px-3 text-neutral-500 whitespace-nowrap align-top tabular-nums">
                            {new Date(tx.createdAt).toLocaleString('vi-VN', {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            })}
                          </td>
                          <td className="py-3.5 px-3 font-medium text-neutral-800 align-top whitespace-nowrap">
                            {tx.referenceId ? (
                              <div className="inline-flex items-center gap-1.5">
                                <span
                                  className="font-mono text-neutral-800"
                                  title={tx.referenceId}
                                >
                                  {formatWalletReferenceId(tx.referenceId)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyReferenceId(tx.referenceId)}
                                  aria-label={`Sao chép mã tham chiếu ${tx.referenceId}`}
                                  title="Sao chép mã đầy đủ"
                                  className="inline-flex items-center justify-center p-0.5 rounded text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
                                >
                                  <span aria-hidden="true" className="material-symbols-outlined text-[14px]">
                                    {copiedRefId === tx.referenceId ? 'check' : 'content_copy'}
                                  </span>
                                </button>
                              </div>
                            ) : (
                              '---'
                            )}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap align-top">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-neutral-100 text-neutral-700">
                              {getWalletReferenceTypeLabel(tx.referenceType)}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-neutral-700 whitespace-normal [overflow-wrap:anywhere] align-top" title={tx.description}>
                            {tx.description}
                          </td>
                          <td className={`py-3.5 px-3 text-right font-bold tabular-nums whitespace-nowrap align-top ${
                            isCredit ? 'text-emerald-600' : 'text-rose-600'
                          }`}>
                            {isCredit ? `+${formatVND(tx.amount)}` : `-${formatVND(tx.amount)}`}
                          </td>
                          <td className="py-3.5 px-3 text-right font-medium text-neutral-600 tabular-nums whitespace-nowrap align-top">
                            <div>{formatVND(tx.availableBalanceAfter ?? tx.balanceAfter)}</div>
                            {tx.holdBalanceAfter > 0 && (
                              <div className="text-[10px] text-amber-700 font-normal mt-0.5">
                                Đang giữ: {formatVND(tx.holdBalanceAfter)}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-center whitespace-nowrap align-top">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusMeta.className}`}
                            >
                              {statusMeta.label}
                            </span>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            {effectiveTxTotal > 0 && (
              <PaginationBar
                currentPage={safeTxPage}
                totalPages={effectiveTxTotalPages}
                totalItems={effectiveTxTotal}
                pageSize={txPageSize}
                pageSizeOptions={[10, 20, 50]}
                onPageChange={(nextPage) => {
                  setTxPage(nextPage)
                  if (txFilter === 'ALL') {
                    fetchTransactionsPage(nextPage, txPageSize)
                  }
                }}
                onPageSizeChange={(nextSize) => {
                  setTxPageSize(nextSize)
                  setTxPage(1)
                  if (txFilter === 'ALL') {
                    fetchTransactionsPage(1, nextSize)
                  }
                }}
                itemLabel="giao dịch"
                ariaLabel="Phân trang giao dịch ví"
              />
            )}
          </div>
        )}

        {/* TAB 2: Top-up Form via VNPay */}
        {activeTab === 'topup' && (
          <Card
            id="panel-topup"
            role="tabpanel"
            aria-labelledby="tab-topup"
            className="max-w-2xl bg-white rounded-3xl border border-neutral-200/80 shadow-xs"
          >
            <CardContent className="p-6 sm:p-8">
              <h2 className="text-lg font-bold text-neutral-900 mb-1 flex items-center gap-2">
                <span aria-hidden="true" className="material-symbols-outlined text-[#E46E2E]">add_card</span>
                <span>Nạp tiền vào Ví Người Mua qua Cổng VNPAY</span>
              </h2>
              <p className="text-xs text-neutral-600 mb-6">
                Số tiền nạp sẽ được cộng trực tiếp vào ví sau khi giao dịch thành công.
              </p>

              <form onSubmit={handleTopUpSubmit} className="space-y-6">
                {/* Amount presets */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-2">
                    Chọn nhanh mức tiền nạp
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {TOPUP_PRESETS.map((preset) => {
                      const isSelected = !customTopUpInput && topUpAmount === preset
                      return (
                        <Button
                          key={preset}
                          type="button"
                          variant={isSelected ? 'outline' : 'ghost'}
                          aria-pressed={isSelected}
                          onClick={() => {
                            setTopUpAmount(preset)
                            setCustomTopUpInput('')
                          }}
                          className={`h-auto py-3 px-3 rounded-xl border text-xs font-bold ${
                            isSelected
                              ? 'border-[#E46E2E] bg-[#FFF8F5] text-[#E46E2E] hover:bg-[#FFF8F5] shadow-2xs'
                              : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300 hover:bg-neutral-50'
                          }`}
                        >
                          {formatVND(preset)}
                        </Button>
                      )
                    })}
                  </div>
                </div>

                {/* Custom amount */}
                <div>
                  <label htmlFor="customAmount" className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
                    Hoặc nhập số tiền tùy chọn (VNĐ)
                  </label>
                  <div className="relative">
                    <Input
                      id="customAmount"
                      type="text"
                      placeholder="Ví dụ: 300.000"
                      value={customTopUpInput}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\D/g, '')
                        if (raw) {
                          setCustomTopUpInput(Number(raw).toLocaleString('vi-VN'))
                        } else {
                          setCustomTopUpInput('')
                        }
                      }}
                      className="px-4 py-3 h-auto rounded-xl border-neutral-300 text-sm font-bold text-neutral-900 pr-14"
                    />
                    <span className="absolute right-4 top-3 text-xs font-bold text-neutral-400">VNĐ</span>
                  </div>
                  <p className="text-[11px] text-neutral-400 mt-1">Tối thiểu: 10.000 đ • Tối đa: 100.000.000 đ</p>
                </div>

                {/* Gateway selection */}
                <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200/80">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center font-bold text-blue-700 text-xs">
                        VNPAY
                      </div>
                      <div>
                        <p className="text-xs font-bold text-neutral-900">Cổng thanh toán điện tử VNPAY</p>
                        <p className="text-[11px] text-neutral-500">Hỗ trợ Thẻ ATM nội địa, Internet Banking &amp; Quét mã VNPAY-QR</p>
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-emerald-600">check_circle</span>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={isSubmittingTopUp}
                  className="w-full h-auto py-3.5 px-6 rounded-xl bg-[#E46E2E] hover:bg-[#D05D1F] disabled:opacity-50 text-white font-bold text-sm shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  {isSubmittingTopUp ? (
                    <>
                      <div aria-hidden="true" className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin"></div>
                      <span>Đang kết nối VNPAY...</span>
                    </>
                  ) : (
                    <>
                      <span aria-hidden="true" className="material-symbols-outlined text-[18px]">lock</span>
                      <span>
                        Xác nhận nạp {formatVND(customTopUpInput ? parseVNDAmount(customTopUpInput) : topUpAmount)} qua VNPAY
                      </span>
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {/* TAB 3: Withdraw Form */}
        {activeTab === 'withdraw' && (
          <div className="max-w-2xl bg-white rounded-3xl border border-neutral-200/80 p-6 sm:p-8 shadow-xs">
            <h2 className="text-lg font-bold text-neutral-900 mb-1 flex items-center gap-2">
              <span className="material-symbols-outlined text-[#E46E2E]">payments</span>
              <span>Yêu cầu rút tiền về Tài khoản Ngân hàng</span>
            </h2>
            <p className="text-xs text-neutral-500 mb-6">
              Số dư khả dụng hiện tại: <strong className="text-emerald-600">{formatVND(wallet?.availableBalance ?? 0)}</strong>
            </p>

            <form onSubmit={handleWithdrawSubmit} className="space-y-5">
              {/* Select Bank */}
              <div>
                <label htmlFor="bankSelect" className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                  Ngân hàng thụ hưởng
                </label>
                <Select
                  id="bankSelect"
                  value={selectedBankCode}
                  onValueChange={setSelectedBankCode}
                  ariaLabel="Ngân hàng thụ hưởng"
                  placeholder="Chọn ngân hàng thụ hưởng"
                  searchable
                  options={VIETNAM_BANKS.map((b) => ({
                    value: b.code,
                    label: `${b.name} (${b.code})`,
                    badge: b.code,
                  }))}
                />
              </div>

              {/* Account Number */}
              <div>
                <label htmlFor="accountNumber" className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
                  Số tài khoản ngân hàng
                </label>
                <Input
                  id="accountNumber"
                  type="text"
                  placeholder="Nhập số tài khoản ngân hàng..."
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value.replace(/[^0-9]/g, ''))}
                  className="px-4 py-3 h-auto rounded-xl border-neutral-300 text-sm text-neutral-900"
                />
              </div>

              {/* Account Holder */}
              <div>
                <label htmlFor="accountHolder" className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
                  Tên chủ tài khoản (Viết hoa không dấu)
                </label>
                <Input
                  id="accountHolder"
                  type="text"
                  placeholder="VÍ DỤ: NGUYEN VAN A"
                  value={accountHolder}
                  onChange={(e) => setAccountHolder(e.target.value.toUpperCase())}
                  className="px-4 py-3 h-auto rounded-xl border-neutral-300 text-sm font-bold uppercase text-neutral-900"
                />
              </div>

              {/* Amount to withdraw */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="withdrawAmount" className="text-xs font-bold uppercase tracking-wider text-neutral-600">
                    Số tiền cần rút (VNĐ)
                  </label>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={() => setWithdrawAmount(Number(wallet?.availableBalance ?? 0).toLocaleString('vi-VN'))}
                    className="h-auto p-0 text-[11px] font-bold text-[#E46E2E]"
                  >
                    Rút tối đa
                  </Button>
                </div>
                <div className="relative">
                  <Input
                    id="withdrawAmount"
                    type="text"
                    placeholder="Tối thiểu 50.000 đ"
                    value={withdrawAmount}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/\D/g, '')
                      setWithdrawAmount(raw ? Number(raw).toLocaleString('vi-VN') : '')
                    }}
                    className="px-4 py-3 h-auto rounded-xl border-neutral-300 text-sm font-bold text-neutral-900 pr-14"
                  />
                  <span className="absolute right-4 top-3 text-xs font-bold text-neutral-400">VNĐ</span>
                </div>
                <p className="text-[11px] text-neutral-400 mt-1">Phí rút tiền: <strong className="text-emerald-600 font-semibold">Miễn phí (0 đ)</strong></p>
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  disabled={isSubmittingWithdraw}
                  className="w-full h-auto py-3.5 px-6 rounded-xl bg-neutral-900 hover:bg-neutral-800 disabled:opacity-50 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2"
                >
                  {isSubmittingWithdraw ? (
                    <>
                      <div aria-hidden="true" className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin"></div>
                      <span>Đang gửi yêu cầu...</span>
                    </>
                  ) : (
                    <>
                      <span aria-hidden="true" className="material-symbols-outlined text-[18px]">mark_email_read</span>
                      <span>Nhận mã OTP xác nhận rút tiền</span>
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 4: Payout Requests History */}
        {activeTab === 'payouts' && (
          <div
            id="panel-payouts"
            role="tabpanel"
            aria-labelledby="tab-payouts"
            className="bg-white rounded-2xl border border-neutral-200/80 shadow-xs overflow-hidden"
          >
            <div className="p-4 sm:p-5 border-b border-neutral-100 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-neutral-900">Lịch sử rút tiền về ngân hàng</h2>
                <p className="text-[11px] text-neutral-500">Giao dịch rút tiền tự động qua xác thực OTP Email được xử lý tức thì không cần chờ duyệt.</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={loadWalletData}
                className="h-auto px-2.5 py-1.5 text-xs font-semibold text-[#E46E2E] hover:text-[#C55317] gap-1"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[16px]">refresh</span>
                <span>Làm mới</span>
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F5] text-neutral-500 uppercase tracking-wider font-semibold border-b border-neutral-100">
                  <tr>
                    <th scope="col" className="py-3 px-4">Ngày yêu cầu</th>
                    <th scope="col" className="py-3 px-4">Mã phiếu</th>
                    <th scope="col" className="py-3 px-4">Ngân hàng</th>
                    <th scope="col" className="py-3 px-4">Tài khoản thụ hưởng</th>
                    <th scope="col" className="py-3 px-4 text-right">Số tiền rút</th>
                    <th scope="col" className="py-3 px-4 text-center">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {displayedPayouts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-neutral-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <span aria-hidden="true" className="material-symbols-outlined text-[36px] text-neutral-300">payments</span>
                          <p className="text-neutral-600 font-medium">Chưa có yêu cầu rút tiền nào</p>
                          <p className="text-[11px] text-neutral-400">Khi bạn tạo lệnh rút tiền về ngân hàng, thông tin theo dõi sẽ xuất hiện ở đây.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    displayedPayouts.map((p) => {
                      const isApproved = p.status === 'APPROVED' || p.status === 'COMPLETED'
                      const isRejected = p.status === 'REJECTED'
                      return (
                        <tr key={p.id} className="hover:bg-neutral-50 transition-colors">
                          <td className="py-3 px-4 text-neutral-500 whitespace-nowrap">
                            {new Date(p.createdAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}
                          </td>
                          <td className="py-3 px-4 font-medium text-neutral-900">
                            #{String(p.id).slice(0, 8)}
                          </td>
                          <td className="py-3 px-4 font-semibold text-neutral-800">
                            {p.bankCode}
                          </td>
                          <td className="py-3 px-4 text-neutral-600">
                            {p.bankAccountNumber} • <span className="text-neutral-900 font-bold">{p.bankAccountHolder}</span>
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-neutral-900 tabular-nums">
                            {formatVND(p.amount)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                                isApproved
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : isRejected
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}
                            >
                              {isApproved ? 'Đã chuyển tiền' : isRejected ? 'Bị từ chối' : 'Đang xử lý'}
                            </span>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            {effectivePayoutTotal > 0 && (
              <PaginationBar
                currentPage={safePayoutPage}
                totalPages={effectivePayoutTotalPages}
                totalItems={effectivePayoutTotal}
                pageSize={payoutPageSize}
                pageSizeOptions={[10, 20, 50]}
                onPageChange={(nextPage) => {
                  setPayoutPage(nextPage)
                  fetchPayoutsPage(nextPage, payoutPageSize)
                }}
                onPageSizeChange={(nextSize) => {
                  setPayoutPageSize(nextSize)
                  setPayoutPage(1)
                  fetchPayoutsPage(1, nextSize)
                }}
                itemLabel="phiếu rút tiền"
                ariaLabel="Phân trang danh sách phiếu rút tiền"
              />
            )}
          </div>
        )}
      </main>

      <WithdrawOtpModal
        isOpen={Boolean(otpChallenge)}
        otpChallenge={otpChallenge}
        onVerify={handleVerifyWithdrawOtp}
        onResend={handleResendWithdrawOtp}
        onClose={() => setOtpChallenge(null)}
      />

      <CatalogFooter />
    </div>
  )
}
