import { useState, useEffect, useRef, useCallback } from 'react';
import { formatVND } from '../../utils/currency';

export const CheckoutStepOtpPayment = ({
  pricing,
  onBackToCheckout,
  onPaymentVerified,
  isVerified = false,
  orderRef = 'NEXUS ORD8829',
  consigneePhone = '+84 912 345 678',
  consigneeEmail = 'alexander.vance@nexus-market.com',
}) => {
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [timeLeft, setTimeLeft] = useState(300); // 5 minutes (300s)
  const [resendCooldown, setResendCooldown] = useState(60); // 60s cooldown
  const [noticeMessage, setNoticeMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const inputRefs = useRef([]);
  const isSubmittingRef = useRef(false);

  const totalAmount = pricing?.totalAmount || 17489;

  // Mask phone for security: +84 •••• ••• 678
  const maskedPhone = consigneePhone
    ? consigneePhone.replace(/(\+?\d{2,3})\s*(\d{3,4})\s*(\d{3,4})/, '$1 •••• ••• $3')
    : '+84 •••• ••• 678';

  // Reset submitting lock when digits are cleared or modified below 6
  useEffect(() => {
    if (digits.join('').length < 6) {
      isSubmittingRef.current = false;
    }
  }, [digits]);

  const triggerVerify = useCallback(() => {
    if (isVerified || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    onPaymentVerified?.();
  }, [isVerified, onPaymentVerified]);

  // Countdown timer (300 seconds)
  useEffect(() => {
    if (isVerified) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setTimeLeft(300);
          setNoticeMessage('Mã OTP đã được tự động làm mới để đảm bảo an toàn giao dịch.');
          return 300;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isVerified]);

  // Resend cooldown timer (60s)
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleDigitChange = (index, value) => {
    const char = value.slice(-1);
    if (char && !/^[0-9]$/.test(char)) return;

    setErrorMessage('');
    const newDigits = [...digits];
    newDigits[index] = char;
    setDigits(newDigits);

    // Auto advance to next input
    if (char && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    // Auto-check when all 6 digits are entered
    const fullCode = newDigits.join('');
    if (fullCode.length === 6) {
      setTimeout(() => {
        triggerVerify();
      }, 150);
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        inputRefs.current[index - 1]?.focus();
      }
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').trim();
    if (/^[0-9]{6}$/.test(pasted)) {
      setDigits(pasted.split(''));
      setErrorMessage('');
      inputRefs.current[5]?.focus();
      setTimeout(() => {
        triggerVerify();
      }, 150);
    }
  };

  const handleResend = useCallback(() => {
    if (resendCooldown > 0) return;
    setResendCooldown(60);
    setDigits(['', '', '', '', '', '']);
    setErrorMessage('');
    setNoticeMessage(`Mã xác thực OTP mới đã được gửi tới ${maskedPhone}.`);
    setTimeout(() => setNoticeMessage(''), 4500);
    inputRefs.current[0]?.focus();
  }, [resendCooldown, maskedPhone]);

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    if (isVerified) return;

    const code = digits.join('');
    if (code.length < 6) {
      setErrorMessage('Vui lòng nhập đầy đủ 6 chữ số mã OTP.');
      return;
    }

    triggerVerify();
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 font-sans">
      <div className="bg-white rounded-2xl border border-[#E5E5E0] shadow-xs overflow-hidden relative">
        {/* Top Status Bar inside Card */}
        <div className="bg-[#FAF9F5] border-b border-[#E5E5E0] px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E46E2E] opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-[#E46E2E]" />
            </span>
            <div>
              <span className="text-xs sm:text-sm font-semibold text-[#222222] block">
                Waiting for OTP payment verification...
              </span>
              <span className="text-[11px] text-[#71717A] font-medium hidden sm:block">
                Hệ thống bảo chứng NEXUS Escrow đang chờ bạn xác thực mã OTP để kích hoạt giao dịch.
              </span>
            </div>
          </div>
        </div>

        {/* Dynamic Notice Banner */}
        {noticeMessage && (
          <div className="bg-[#FFF8F5] border-b border-[#E46E2E]/20 px-6 py-2.5 text-xs text-[#E46E2E] font-medium flex items-center justify-between gap-2 animate-fadeIn">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px]">info</span>
              <span>{noticeMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setNoticeMessage('')}
              className="text-[#E46E2E] hover:opacity-80 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[14px]">close</span>
            </button>
          </div>
        )}

        {/* Two-Column Split Body */}
        <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Left Column: Beneficiary & Order Escrow Info */}
          <div className="md:col-span-5 space-y-4">
            <div className="bg-[#FAF9F5] rounded-2xl border border-[#E5E5E0] p-5 text-xs space-y-3.5">
              <div className="flex items-center gap-2 pb-2.5 border-b border-[#E5E5E0] text-[#222222] font-bold">
                <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">verified_user</span>
                <span>Thông tin giao dịch / Order Info</span>
              </div>

              <div className="flex justify-between items-center py-1">
                <span className="text-[#71717A]">Mã đơn hàng:</span>
                <span className="font-mono font-bold text-[#222222]">{orderRef}</span>
              </div>

              <div className="flex justify-between items-center py-1 border-t border-[#E5E5E0]">
                <span className="text-[#71717A]">Đơn vị bảo chứng:</span>
                <span className="font-bold text-[#222222] text-right">NEXUS Escrow Custody</span>
              </div>

              <div className="flex justify-between items-center py-1 border-t border-[#E5E5E0]">
                <span className="text-[#71717A]">Phương thức:</span>
                <span className="font-bold text-[#E46E2E] text-right">Online OTP Payment</span>
              </div>

              <div className="flex justify-between items-center py-1 border-t border-[#E5E5E0]">
                <span className="text-[#71717A]">Số điện thoại nhận OTP:</span>
                <span className="font-mono font-bold text-[#222222] text-right">{maskedPhone}</span>
              </div>
            </div>

            {/* Total Amount Due Callout */}
            <div className="p-4 rounded-2xl bg-[#FFF8F5] border border-[#E46E2E]/20 text-center">
              <span className="text-[11px] font-bold text-[#71717A] uppercase tracking-wider block">
                Tổng tiền thanh toán / Total Payment Due
              </span>
              <span className="text-2xl sm:text-3xl font-extrabold text-[#E46E2E] mt-1 block font-sans">
                {formatVND(totalAmount)}
              </span>
              <p className="text-[10px] text-[#71717A] mt-1">
                Đã bao gồm phí vận chuyển và bảo đảm ký quỹ 7 ngày.
              </p>
            </div>
          </div>

          {/* Right Column: 6-Digit OTP Input & Verification Form */}
          <div className="md:col-span-7 space-y-6">
            <div className="text-center sm:text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFF8F5] border border-[#E46E2E]/20 text-xs font-semibold text-[#E46E2E] mb-2">
                <span className="material-symbols-outlined text-[16px]">lock</span>
                <span>Xác thực thanh toán 3D Secure</span>
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-[#222222]">
                Nhập mã xác thực OTP (6 chữ số)
              </h3>
              <p className="text-xs text-[#71717A] mt-1 leading-relaxed">
                Mã xác thực gồm 6 chữ số đã được gửi qua SMS tới số{' '}
                <strong className="text-[#222222]">{maskedPhone}</strong> và email{' '}
                <strong className="text-[#222222]">{consigneeEmail}</strong>.
              </p>
            </div>

            {/* OTP Input Boxes Form */}
            <form onSubmit={handleSubmit} className="space-y-4 select-none cursor-default">
              <div
                className="flex justify-center sm:justify-start items-center gap-2.5 sm:gap-3 select-none cursor-default py-1"
                onClick={(e) => {
                  if (e.target.tagName !== 'INPUT') {
                    const emptyIdx = digits.findIndex((d) => !d);
                    const targetIdx = emptyIdx !== -1 ? emptyIdx : 5;
                    inputRefs.current[targetIdx]?.focus();
                  }
                }}
              >
                {digits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => (inputRefs.current[idx] = el)}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(idx, e)}
                    onPaste={handlePaste}
                    aria-label={`OTP Digit ${idx + 1}`}
                    disabled={isVerified}
                    className="w-11 h-14 sm:w-13 sm:h-16 text-center text-xl sm:text-2xl font-bold font-mono text-[#222222] bg-white border-2 border-[#E5E5E0] focus:border-[#E46E2E] focus:ring-2 focus:ring-[#E46E2E]/20 rounded-xl outline-hidden transition-all shadow-2xs select-text cursor-text"
                  />
                ))}
              </div>

              {/* Error Message */}
              {errorMessage && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-600 font-medium flex items-center gap-2 animate-fadeIn">
                  <span className="material-symbols-outlined text-[16px]">error</span>
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Resend Row */}
              <div className="flex flex-wrap items-center justify-end gap-3 pt-2 text-xs">
                <div className="flex items-center gap-1 text-[#71717A]">
                  <span>Chưa nhận được mã?</span>
                  {resendCooldown > 0 ? (
                    <span className="font-semibold text-[#E46E2E]">Gửi lại sau ({resendCooldown}s)</span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResend}
                      className="font-bold text-[#E46E2E] hover:underline cursor-pointer"
                    >
                      Gửi lại mã OTP
                    </button>
                  )}
                </div>
              </div>
            </form>

            {/* Escrow Guarantee Pill */}
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-800">
              <span className="material-symbols-outlined text-[18px] text-emerald-600 shrink-0 mt-0.5">
                shield
              </span>
              <p className="leading-relaxed">
                <strong>Bảo chứng ký quỹ NEXUS:</strong> Số tiền được giữ an toàn tại tài khoản ủy thác Escrow. Người bán chỉ nhận được tiền sau khi bạn kiểm tra và xác nhận hài lòng với sản phẩm.
              </p>
            </div>
          </div>
        </div>

        {/* Micro-State STEP 2B: OTP_VERIFIED Overlay */}
        {isVerified && (
          <div className="absolute inset-0 backdrop-blur-sm bg-white/95 flex flex-col items-center justify-center text-center p-6 animate-in fade-in zoom-in duration-300 z-20">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-3 shadow-inner">
              <span className="material-symbols-outlined text-[36px] font-bold">check</span>
            </div>
            <span className="text-base sm:text-lg font-extrabold text-[#222222] tracking-wide">
              OTP Payment Verified!
            </span>
            <span className="text-xs text-emerald-600 font-semibold mt-1">
              Settling transaction in escrow...
            </span>
          </div>
        )}

        {/* Bottom Action Footer */}
        <div className="bg-[#FAF9F5] border-t border-[#E5E5E0] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToCheckout}
            disabled={isVerified}
            className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#71717A] hover:text-[#222222] disabled:opacity-50 transition-colors cursor-pointer py-1.5 px-3 rounded-lg hover:bg-neutral-100"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            <span>Change Payment Method</span>
          </button>

          <div className="flex items-center gap-3">
            {/* 5-minute Countdown Timer Badge */}
            <div className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFF8F5] border border-[#E46E2E]/30 text-xs sm:text-sm font-bold text-[#E46E2E]">
              <span className="material-symbols-outlined text-[16px]">schedule</span>
              <span>Expires in {formatTimer(timeLeft)}</span>
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={isVerified}
              className="px-6 h-11 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white font-bold text-xs sm:text-sm tracking-wide flex items-center gap-2 shadow-md hover:shadow-lg disabled:opacity-75 transition-all cursor-pointer"
            >
              {isVerified ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  <span>Verifying Payment...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[20px]">check_circle</span>
                  <span>I Have Completed Payment</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CheckoutStepOtpPayment;

