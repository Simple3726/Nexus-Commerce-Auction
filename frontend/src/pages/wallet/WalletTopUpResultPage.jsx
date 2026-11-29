import { useEffect, useState, useMemo } from 'react'
import { CatalogHeader } from '../../components/layout/CatalogHeader'
import { CatalogFooter } from '../../components/layout/CatalogFooter'
import { Button } from '../../components/ui'
import { formatVND } from '../../utils/currency'
import { getWalletByType, verifyVnPayReturnDirect } from '../../api/wallet'
import { getAuthUser } from '../../utils/auth'
import {
  useDispatch,
  invalidateBuyerWalletCache,
  setBuyerWalletCache,
} from '../../store'

const VNPAY_CODE_MESSAGES = {
  '00': 'Giao dịch nạp tiền thành công. Số dư ví của bạn đã được cộng tức thì.',
  '07': 'Trừ tiền thành công. Giao dịch bị nghi ngờ bất thường hoặc đang được kiểm duyệt.',
  '09': 'Thẻ/Tài khoản của khách hàng chưa đăng ký dịch vụ InternetBanking tại ngân hàng.',
  '10': 'Khách hàng xác thực thông tin thẻ/tài khoản không đúng quá 3 lần.',
  '11': 'Đã hết hạn chờ thanh toán VNPAY. Vui lòng tạo yêu cầu nạp tiền mới.',
  '12': 'Thẻ/Tài khoản ngân hàng của khách hàng đang bị khóa.',
  '13': 'Quý khách nhập sai mật khẩu xác thực OTP. Vui lòng thực hiện lại giao dịch.',
  '24': 'Giao dịch nạp tiền đã bị hủy bởi người dùng.',
  '51': 'Tài khoản ngân hàng của quý khách không đủ số dư để thực hiện giao dịch.',
  '65': 'Tài khoản của quý khách đã vượt quá hạn mức giao dịch trong ngày của ngân hàng.',
  '75': 'Ngân hàng thanh toán đang bảo trì hệ thống. Vui lòng thử lại sau.',
  '79': 'Khách hàng nhập sai mật khẩu thanh toán quá số lần quy định.',
  '99': 'Giao dịch nạp tiền không thành công hoặc phát sinh lỗi từ cổng thanh toán.',
}

function readReturnAuctionFromStorage() {
  if (typeof window === 'undefined' || !window.sessionStorage) return null
  try {
    const raw = sessionStorage.getItem('nexus_return_to_auction')
    if (!raw) return null
    const parsed = raw.startsWith('{') ? JSON.parse(raw) : { path: raw, title: '' }
    const path = String(parsed?.path || '').trim()
    if (!path.startsWith('/auctions/') || path.startsWith('//')) return null
    return {
      path,
      title: parsed?.title ? String(parsed.title) : '',
    }
  } catch {
    return null
  }
}

export default function WalletTopUpResultPage() {
  const dispatch = useDispatch()
  const [wallet, setWallet] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [returnAuction] = useState(() => readReturnAuctionFromStorage())

  const handleReturnToAuction = () => {
    if (!returnAuction?.path) return
    try {
      sessionStorage.removeItem('nexus_return_to_auction')
    } catch {
      // ignore storage cleanup failure
    }
    if (window.nexusNavigate) window.nexusNavigate(returnAuction.path)
    else window.location.assign(returnAuction.path)
  }

  // Parse query params from URL
  const queryParams = useMemo(() => {
    if (typeof window === 'undefined') return {}
    const search = window.location.search
    const params = new URLSearchParams(search)

    const rawCode =
      params.get('responseCode') ||
      params.get('vnp_ResponseCode') ||
      params.get('code') ||
      ''
    const rawTxnRef = params.get('txnRef') || params.get('vnp_TxnRef') || ''
    const rawStatus = params.get('status') || ''

    let parsedAmount = Number(params.get('amount')) || 0
    if (!parsedAmount && params.get('vnp_Amount')) {
      parsedAmount = Math.round(Number(params.get('vnp_Amount')) / 100)
    }

    const isSuccess =
      rawStatus === 'success' ||
      rawCode === '00' ||
      (rawStatus !== 'failed' && rawCode === '00')

    return {
      status: rawStatus,
      isSuccess,
      responseCode: rawCode || (isSuccess ? '00' : '99'),
      txnRef: rawTxnRef,
      amount: parsedAmount,
      bankCode: params.get('bankCode') || params.get('vnp_BankCode') || 'NCB',
      balance: Number(params.get('balance')) || null,
      errorMessage: params.get('error') || '',
    }
  }, [])

  useEffect(() => {
    let isMounted = true

    async function syncWallet() {
      // 1. If direct VNPAY callback params exist in URL, ensure backend verification
      if (typeof window !== 'undefined') {
        const urlParams = new URLSearchParams(window.location.search)
        if (urlParams.has('vnp_ResponseCode') && urlParams.has('vnp_TxnRef')) {
          const paramsObj = {}
          urlParams.forEach((val, key) => {
            paramsObj[key] = val
          })
          try {
            await verifyVnPayReturnDirect(paramsObj)
          } catch (e) {
            console.warn('Direct VNPay verification fallback note:', e)
          }
        }
      }

      // 2. Fetch fresh live wallet data from backend
      dispatch(invalidateBuyerWalletCache())
      try {
        const liveWallet = await getWalletByType('BUYER')
        if (isMounted && liveWallet) {
          setWallet(liveWallet)
          const activeUser = getAuthUser()
          dispatch(
            setBuyerWalletCache({
              data: liveWallet,
              userId: activeUser?.id || liveWallet?.userId || null,
            })
          )
        }
      } catch (err) {
        console.warn('Không thể tải số dư ví sau khi nạp:', err)
      } finally {
        if (isMounted) setIsLoading(false)
      }
    }

    syncWallet()

    return () => {
      isMounted = false
    }
  }, [dispatch])

  const { isSuccess, responseCode, txnRef, amount, bankCode, errorMessage } = queryParams
  const displayMessage =
    errorMessage ||
    VNPAY_CODE_MESSAGES[responseCode] ||
    (isSuccess ? 'Giao dịch nạp tiền thành công.' : 'Giao dịch nạp tiền không thành công.')

  const availableBalance = wallet?.availableBalance ?? queryParams.balance ?? 0

  return (
    <div className="font-nimbus min-h-screen bg-[#FDFBF7] flex flex-col text-neutral-900 antialiased">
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
          aria-label="Đang xác thực giao dịch nạp ví"
          className="fixed inset-0 z-50 flex items-center justify-center bg-white/75 backdrop-blur-[2px]"
        >
          <div className="flex flex-col items-center gap-3">
            <div
              aria-hidden="true"
              className="w-11 h-11 rounded-full border-4 border-[#E46E2E]/20 border-t-[#E46E2E] animate-spin"
            />
            <span className="sr-only">Đang xác thực giao dịch nạp ví...</span>
          </div>
        </div>
      )}

      <main id="main-content" className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14">
        {/* Main Result Card */}
        <div className="bg-white rounded-3xl border border-neutral-200/90 shadow-sm p-6 sm:p-10 text-center animate-in fade-in duration-200">
          {/* Status Icon */}
          <div className="mx-auto mb-5 flex items-center justify-center">
            {isSuccess ? (
              <div className="w-20 h-20 rounded-full bg-emerald-50 border-2 border-emerald-500 text-emerald-600 flex items-center justify-center shadow-xs">
                <span className="material-symbols-outlined text-[44px] font-bold">check_circle</span>
              </div>
            ) : (
              <div className="w-20 h-20 rounded-full bg-rose-50 border-2 border-rose-500 text-rose-600 flex items-center justify-center shadow-xs">
                <span className="material-symbols-outlined text-[44px] font-bold">cancel</span>
              </div>
            )}
          </div>

          {/* Title & Message */}
          <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
            {isSuccess ? 'Nạp tiền vào Ví thành công!' : 'Nạp tiền không thành công'}
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-neutral-600 max-w-lg mx-auto leading-relaxed">
            {displayMessage}
          </p>


          {/* Transaction Metadata Card */}
          <div className="mt-8 bg-[#FAF8F5] rounded-2xl border border-neutral-200 p-5 sm:p-6 text-left space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200/80 pb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-600">
                Chi tiết giao dịch nạp ví
              </span>
              <span className="text-[11px] font-medium text-neutral-500">
                {new Date().toLocaleString('vi-VN')}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              {/* Deposit Amount */}
              {amount > 0 && (
                <div className="pb-3 sm:pb-0 border-b sm:border-b-0 border-neutral-200">
                  <span className="text-neutral-500 block mb-0.5">
                    {isSuccess ? 'Số tiền đã nạp:' : 'Số tiền giao dịch:'}
                  </span>
                  <span
                    className={`text-lg font-extrabold tabular-nums ${
                      isSuccess ? 'text-[#E46E2E]' : 'text-neutral-700'
                    }`}
                  >
                    {isSuccess ? `+${formatVND(amount)}` : formatVND(amount)}
                  </span>
                </div>
              )}

              {/* Current Available Balance */}
              <div className="pb-3 sm:pb-0 border-b sm:border-b-0 border-neutral-200">
                <span className="text-neutral-500 block mb-0.5">Số dư khả dụng hiện tại:</span>
                <span className="text-lg font-extrabold text-neutral-900">
                  {isLoading ? 'Đang cập nhật...' : formatVND(availableBalance)}
                </span>
              </div>

              {/* Transaction Ref */}
              <div>
                <span className="text-neutral-500 block mb-0.5">Mã tham chiếu (vnp_TxnRef):</span>
                <span className="font-semibold text-neutral-800 break-all">
                  {txnRef || '---'}
                </span>
              </div>

              {/* Payment Gateway */}
              <div>
                <span className="text-neutral-500 block mb-0.5">Cổng thanh toán:</span>
                <span className="font-semibold text-neutral-800 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-600 inline-block" />
                  <span>Cổng VNPAY Sandbox ({bankCode})</span>
                </span>
              </div>
            </div>
          </div>

          {/* Trust & Escrow Guarantee */}
          <div className="mt-6 flex items-center justify-center gap-2 text-xs text-neutral-500">
            <span className="material-symbols-outlined text-base text-emerald-600">
              verified_user
            </span>
            <span>Số dư được bảo chứng an toàn tuyệt đối qua hệ thống Nexus Escrow.</span>
          </div>

          {/* Action Buttons */}
          <div className="mt-8 w-full flex flex-col sm:flex-row items-center justify-center gap-3 flex-wrap">
            {returnAuction && (
              <Button
                type="button"
                onClick={handleReturnToAuction}
                title={
                  returnAuction.title
                    ? `Quay lại phòng đấu giá (${returnAuction.title})`
                    : 'Quay lại phòng đấu giá'
                }
                className="w-full sm:w-auto max-w-full min-w-0 h-auto px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm gap-2"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-base shrink-0">gavel</span>
                <span className="truncate">
                  {returnAuction.title
                    ? `Quay lại phòng đấu giá (${returnAuction.title})`
                    : 'Quay lại phòng đấu giá'}
                </span>
              </Button>
            )}

            <Button
              type="button"
              variant="brand"
              onClick={() => {
                if (window.nexusNavigate) window.nexusNavigate('/wallet')
                else window.location.assign('/wallet')
              }}
              className="w-full sm:w-auto h-auto px-6 py-3 rounded-xl font-bold text-xs shadow-sm gap-2"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-base">account_balance_wallet</span>
              <span>Về Ví Của Tôi</span>
            </Button>

            {isSuccess ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (window.nexusNavigate) window.nexusNavigate('/products')
                  else window.location.assign('/products')
                }}
                className="w-full sm:w-auto h-auto px-6 py-3 rounded-xl bg-white hover:bg-neutral-50 text-neutral-800 font-bold text-xs border-neutral-300 gap-2"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-base">shopping_bag</span>
                <span>Khám phá Mua sắm &amp; Đấu giá</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (window.nexusNavigate) window.nexusNavigate('/wallet')
                  else window.location.assign('/wallet')
                }}
                className="w-full sm:w-auto h-auto px-6 py-3 rounded-xl bg-white hover:bg-neutral-50 text-neutral-800 font-bold text-xs border-neutral-300 gap-2"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-base">refresh</span>
                <span>Thử nạp lại</span>
              </Button>
            )}
          </div>
        </div>
      </main>

      <CatalogFooter />
    </div>
  )
}
