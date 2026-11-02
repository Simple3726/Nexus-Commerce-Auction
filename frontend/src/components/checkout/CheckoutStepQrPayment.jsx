import { useState, useEffect, useCallback } from 'react';
import { MOCK_BANK_DETAILS } from '../../data/mockCheckoutData';

export const CheckoutStepQrPayment = ({
  pricing,
  onBackToCheckout,
  onPaymentVerified,
  isVerified = false,
  orderRef = 'NEXUS ORD8829'
}) => {
  // 5 minute countdown timer (300 seconds) - auto-resets after 5 minutes
  const [timeLeft, setTimeLeft] = useState(300);
  const [copiedField, setCopiedField] = useState(null);
  const [qrCycle, setQrCycle] = useState(1);
  const [noticeMessage, setNoticeMessage] = useState('');

  const totalAmount = pricing?.totalAmount || 17489;
  const vndAmount = Math.round(totalAmount * 25000);

  // Manual or automatic QR reset handler
  const handleResetQr = useCallback((isAuto = false) => {
    setTimeLeft(300);
    setQrCycle((c) => c + 1);
    setNoticeMessage(
      isAuto
        ? 'Mã QR đã được tự động làm mới (chu kỳ 5 phút) để bảo mật giao dịch.'
        : 'Mã QR đã được làm mới thành công (thời hạn 5 phút).'
    );
    setTimeout(() => {
      setNoticeMessage('');
    }, 4500);
  }, []);

  // Countdown timer effect with automatic reset every 5 minutes (300 seconds)
  useEffect(() => {
    if (isVerified) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          // Automatic reset after 5 minutes
          handleResetQr(true);
          return 300;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isVerified, handleResetQr]);

  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const copyToClipboard = (text, fieldName) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
    }
    setCopiedField(fieldName);
    setTimeout(() => {
      setCopiedField(null);
    }, 2000);
  };

  const handleDownloadQr = () => {
    const link = document.createElement('a');
    link.href = MOCK_BANK_DETAILS.qrCodeUrl;
    link.download = `nexus_payment_qr_${orderRef.replace(/\s+/g, '_')}_v${qrCycle}.png`;
    link.target = '_blank';
    link.click();
  };

  // Dynamic QR code representation (supports query cycle busting)
  const qrDisplayUrl = `${MOCK_BANK_DETAILS.qrCodeUrl}&cycle=${qrCycle}`;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <div className="bg-white rounded-2xl border border-[#E5E5E0] shadow-sm overflow-hidden">
        {/* Top Status Bar inside Card */}
        <div className="bg-[#FAF9F5] border-b border-[#E5E5E0] px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E46E2E] opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-[#E46E2E]" />
            </span>
            <div>
              <span className="text-xs sm:text-sm font-semibold text-[#222222] block">
                Waiting for QR payment confirmation...
              </span>
              <span className="text-[11px] text-neutral-500 font-medium hidden sm:block">
                Hệ thống tự động lắng nghe cổng VietQR và hoàn tất đơn hàng khi nhận được tiền.
              </span>
            </div>
          </div>

          {/* 5-minute Countdown Timer Badge & Reset Trigger */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF8F5] border border-[#E46E2E]/30 text-xs font-bold text-[#E46E2E]">
              <span className="material-symbols-outlined text-[16px]">schedule</span>
              <span>Expires in {formatTimer(timeLeft)}</span>
            </div>
            <button
              type="button"
              onClick={() => handleResetQr(false)}
              disabled={isVerified}
              title="Làm mới mã QR và đặt lại thời gian 5 phút"
              className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#E5E5E0] hover:border-[#E46E2E] hover:text-[#E46E2E] text-xs font-semibold text-[#434343] transition-colors cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[14px]">refresh</span>
              <span>Reset QR (5p)</span>
            </button>
          </div>
        </div>

        {/* Dynamic Reset Notice Banner */}
        {noticeMessage && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-2.5 text-xs text-amber-900 font-medium flex items-center justify-between gap-2 animate-fadeIn">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px] text-amber-700">info</span>
              <span>{noticeMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setNoticeMessage('')}
              className="text-amber-700 hover:text-amber-900 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[14px]">close</span>
            </button>
          </div>
        )}

        {/* Two-Column Split Body */}
        <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          {/* Left Column: Interactive QR Scanner Frame */}
          <div className="md:col-span-5 flex flex-col items-center justify-center">
            <div className="relative p-5 bg-white rounded-xl shadow-xs border border-[#E5E5E0]">
              {/* Four #E46E2E Corner Brackets */}
              <div className="absolute top-2 left-2 w-5 h-5 border-t-3 border-l-3 border-[#E46E2E] rounded-tl-sm pointer-events-none" />
              <div className="absolute top-2 right-2 w-5 h-5 border-t-3 border-r-3 border-[#E46E2E] rounded-tr-sm pointer-events-none" />
              <div className="absolute bottom-2 left-2 w-5 h-5 border-b-3 border-l-3 border-[#E46E2E] rounded-bl-sm pointer-events-none" />
              <div className="absolute bottom-2 right-2 w-5 h-5 border-b-3 border-r-3 border-[#E46E2E] rounded-br-sm pointer-events-none" />

              {/* QR Container & Matrix */}
              <div className="relative w-56 h-56 sm:w-60 sm:h-60 bg-white flex items-center justify-center overflow-hidden rounded-lg">
                <img
                  src={qrDisplayUrl}
                  alt="NEXUS VietQR Code"
                  className="w-full h-full object-contain p-2"
                />

                {/* Central NEXUS Badge */}
                <div className="absolute inset-0 m-auto w-11 h-11 rounded-lg bg-[#222222] border-2 border-white text-white flex items-center justify-center font-bold text-sm shadow-md pointer-events-none">
                  N
                </div>

                {/* Subtle animated scan-line effect in pending state */}
                {!isVerified && (
                  <div className="absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-[#E46E2E] to-transparent opacity-75 animate-bounce shadow-[0_0_12px_#E46E2E]" />
                )}

                {/* Micro-State STEP 2B: QR_VERIFIED Overlay */}
                {isVerified && (
                  <div className="absolute inset-0 backdrop-blur-sm bg-white/95 flex flex-col items-center justify-center text-center p-4 animate-in fade-in zoom-in duration-300">
                    <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-2 shadow-inner">
                      <span className="material-symbols-outlined text-[36px] font-bold">
                        check
                      </span>
                    </div>
                    <span className="text-sm font-extrabold text-[#222222] tracking-wide">
                      QR Payment Verified!
                    </span>
                    <span className="text-[11px] text-emerald-600 font-semibold mt-0.5">
                      Settling transaction in escrow...
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Quick action buttons underneath QR */}
            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                onClick={handleDownloadQr}
                className="flex items-center gap-1.5 text-xs font-semibold text-[#434343] hover:text-[#E46E2E] transition-colors cursor-pointer py-1 px-3 rounded-lg hover:bg-[#FAF9F5] border border-transparent hover:border-[#E5E5E0]"
              >
                <span className="material-symbols-outlined text-[18px]">download</span>
                <span>Download QR Code</span>
              </button>
            </div>
          </div>

          {/* Right Column: Amount to Pay & Recipient Information */}
          <div className="md:col-span-7 space-y-5">
            {/* Total Amount Due */}
            <div className="pb-4 border-b border-[#E5E5E0]">
              <span className="text-xs font-bold text-[#434343] uppercase tracking-wider block">
                Số tiền cần thanh toán / Total Payment Due
              </span>
              <div className="flex items-baseline gap-3 mt-1.5 flex-wrap">
                <span className="text-3xl font-extrabold text-[#E46E2E] font-sans">
                  ${totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
                <span className="text-sm font-bold text-[#222222] bg-[#FFF8F5] border border-[#E46E2E]/30 text-[#E46E2E] px-2.5 py-1 rounded-md">
                  ≈ {vndAmount.toLocaleString('vi-VN')} đ
                </span>
              </div>
              <p className="text-[11px] text-neutral-500 mt-1">
                Số tiền đã bao gồm phí vận chuyển và bảo chứng ký quỹ 7 ngày.
              </p>
            </div>

            {/* Recipient Bank Transfer Details Table */}
            <div className="bg-[#FAF9F5] rounded-xl border border-[#E5E5E0] p-4 text-xs space-y-3">
              <div className="flex items-center gap-1.5 pb-2 border-b border-[#E5E5E0] text-[#222222] font-bold">
                <span className="material-symbols-outlined text-[16px] text-[#E46E2E]">account_balance</span>
                <span>Thông tin người nhận / Beneficiary Details</span>
              </div>

              <div className="flex justify-between items-center py-1">
                <span className="text-[#434343]">Người nhận (Beneficiary):</span>
                <span className="font-bold text-[#222222] text-right">
                  {MOCK_BANK_DETAILS.accountHolder}
                </span>
              </div>

              <div className="flex justify-between items-center py-1 border-t border-[#E5E5E0]">
                <span className="text-[#434343]">Ngân hàng (Bank):</span>
                <span className="font-bold text-[#222222] text-right">
                  {MOCK_BANK_DETAILS.bankName} ({MOCK_BANK_DETAILS.branch})
                </span>
              </div>

              <div className="flex justify-between items-center py-1 border-t border-[#E5E5E0]">
                <span className="text-[#434343]">Số tài khoản (Account Number):</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-sm text-[#222222]">
                    {MOCK_BANK_DETAILS.accountNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(MOCK_BANK_DETAILS.accountNumber, 'account')}
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-[#E5E5E0] text-[11px] font-semibold text-[#434343] hover:text-[#E46E2E] hover:border-[#E46E2E] transition-all cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]">
                      {copiedField === 'account' ? 'done' : 'content_copy'}
                    </span>
                    <span>{copiedField === 'account' ? 'Copied!' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div className="flex justify-between items-center py-1 border-t border-[#E5E5E0]">
                <span className="text-[#434343]">Nội dung chuyển khoản (Memo):</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-xs bg-amber-50 text-amber-900 border border-amber-200 px-2 py-0.5 rounded">
                    {orderRef}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(orderRef, 'memo')}
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-[#E5E5E0] text-[11px] font-semibold text-[#434343] hover:text-[#E46E2E] hover:border-[#E46E2E] transition-all cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]">
                      {copiedField === 'memo' ? 'done' : 'content_copy'}
                    </span>
                    <span>{copiedField === 'memo' ? 'Copied!' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Live Auto-Detection Note */}
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-800">
              <span className="material-symbols-outlined text-[18px] text-emerald-600 shrink-0 mt-0.5">
                sync
              </span>
              <p className="leading-relaxed">
                <strong>Tự động xác nhận:</strong> Cổng thanh toán VietQR sẽ tự động phát hiện giao dịch khi bạn chuyển khoản thành công và tự động chuyển sang trang Hoàn tất đơn hàng.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Action Footer */}
        <div className="bg-[#FAF9F5] border-t border-[#E5E5E0] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToCheckout}
            disabled={isVerified}
            className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#434343] hover:text-[#222222] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            <span>Change Payment Method</span>
          </button>

          <button
            type="button"
            onClick={onPaymentVerified}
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
  );
};
