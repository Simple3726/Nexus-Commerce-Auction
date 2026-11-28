import { useEffect, useState } from 'react'
import { formatVND } from '../../utils/currency'

function WithdrawOtpModalContent({
  otpChallenge,
  onVerify,
  onResend,
  onClose,
}) {
  const [otpCode, setOtpCode] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [isVerifying, setIsVerifying] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [cooldown, setCooldown] = useState(otpChallenge?.resendCooldownSeconds ?? 60)

  useEffect(() => {
    if (cooldown <= 0) return undefined
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  const handleSubmit = async (e) => {
    e.preventDefault()
    const cleanOtp = otpCode.trim()
    if (!/^\d{6}$/.test(cleanOtp)) {
      setErrorMsg('Vui lòng nhập đủ 6 chữ số mã OTP.')
      return
    }

    setErrorMsg('')
    setIsVerifying(true)
    try {
      await onVerify(cleanOtp)
    } catch (err) {
      setErrorMsg(err?.message || 'Mã OTP không chính xác hoặc đã hết hạn.')
    } finally {
      setIsVerifying(false)
    }
  }

  const handleResend = async () => {
    if (cooldown > 0 || isResending) return
    setErrorMsg('')
    setIsResending(true)
    try {
      const updated = await onResend()
      setOtpCode('')
      setCooldown(updated?.resendCooldownSeconds ?? 60)
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể gửi lại mã OTP. Vui lòng thử lại.')
    } finally {
      setIsResending(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="withdraw-otp-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between bg-[#FAF8F5]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#E46E2E] flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">mark_email_read</span>
            </div>
            <div>
              <h3 id="withdraw-otp-modal-title" className="text-sm font-bold text-neutral-900">
                Xác thực OTP rút tiền
              </h3>
              <p className="text-[11px] text-neutral-500">
                Mã 6 số đã gửi tới <span className="font-semibold text-neutral-800">{otpChallenge.maskedEmail || 'email của bạn'}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại OTP"
            className="text-neutral-400 hover:text-neutral-700 p-1 rounded-lg cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="rounded-xl bg-neutral-50 border border-neutral-200/80 p-3.5 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-neutral-500">Số tiền rút:</span>
              <span className="font-bold text-[#E46E2E]">{formatVND(otpChallenge.amount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Ngân hàng nhận:</span>
              <span className="font-semibold text-neutral-900">
                {otpChallenge.bankCode} • {otpChallenge.bankAccountNumber}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Chủ tài khoản:</span>
              <span className="font-semibold text-neutral-900 uppercase">{otpChallenge.bankAccountHolder}</span>
            </div>
          </div>

          <div>
            <label htmlFor="withdraw-otp-input" className="block text-xs font-bold text-neutral-800 mb-1.5">
              Nhập mã OTP 6 chữ số (hiệu lực 5 phút)
            </label>
            <input
              id="withdraw-otp-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="w-full px-4 py-3 text-center text-2xl font-extrabold tracking-[0.5em] rounded-xl border border-neutral-300 focus:outline-none focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent text-neutral-900"
            />
          </div>

          {errorMsg && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-between text-xs">
            <span className="text-neutral-500">Chưa nhận được mã?</span>
            <button
              type="button"
              onClick={handleResend}
              disabled={cooldown > 0 || isResending}
              className="font-semibold text-[#E46E2E] hover:underline disabled:text-neutral-400 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
            >
              {isResending
                ? 'Đang gửi lại...'
                : cooldown > 0
                ? `Gửi lại mã sau ${cooldown}s`
                : 'Gửi lại mã OTP'}
            </button>
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-xl border border-neutral-300 text-neutral-700 font-semibold text-xs hover:bg-neutral-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isVerifying || otpCode.length !== 6}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#E46E2E] hover:bg-[#D05D1F] disabled:opacity-50 text-white font-bold text-xs shadow-sm cursor-pointer"
            >
              {isVerifying ? 'Đang xác thực...' : 'Xác nhận rút tiền'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/**
 * Shared Email OTP verification modal for self-service wallet withdrawals (BUYER & SELLER).
 */
export default function WithdrawOtpModal({
  isOpen,
  otpChallenge,
  onVerify,
  onResend,
  onClose,
}) {
  if (!isOpen || !otpChallenge) return null

  return (
    <WithdrawOtpModalContent
      otpChallenge={otpChallenge}
      onVerify={onVerify}
      onResend={onResend}
      onClose={onClose}
    />
  )
}
