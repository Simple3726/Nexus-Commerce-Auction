import { useState, useEffect } from 'react';
import { MOCK_BANK_DETAILS } from '../../data/mockCheckoutData';

export const CheckoutStepQrPayment = ({
  pricing,
  onBackToCheckout,
  onPaymentVerified,
  isVerified = false,
  orderRef = 'NEXUS ORD8829'
}) => {
  // 10 minute countdown timer (600 seconds)
  const [timeLeft, setTimeLeft] = useState(600);
  const [copiedField, setCopiedField] = useState(null);

  useEffect(() => {
    if (isVerified) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isVerified]);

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

  const totalAmount = pricing?.totalAmount || 17489;
  const vndAmount = Math.round(totalAmount * 25000);

  const handleDownloadQr = () => {
    // Generate simple SVG data URL to trigger download
    const link = document.createElement('a');
    link.href = MOCK_BANK_DETAILS.qrCodeUrl;
    link.download = `nexus_payment_qr_${orderRef.replace(/\s+/g, '_')}.png`;
    link.target = '_blank';
    link.click();
  };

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
            <span className="text-xs sm:text-sm font-semibold text-[#222222]">
              Waiting for QR payment confirmation...
            </span>
          </div>

          {/* Countdown timer badge */}
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF8F5] border border-[#E46E2E]/30 text-xs font-bold text-[#E46E2E]">
            <span className="material-symbols-outlined text-[16px]">schedule</span>
            <span>Expires in {formatTimer(timeLeft)}</span>
          </div>
        </div>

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
                  src={MOCK_BANK_DETAILS.qrCodeUrl}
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

            {/* Download QR Button */}
            <button
              type="button"
              onClick={handleDownloadQr}
              className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-[#434343] hover:text-[#E46E2E] transition-colors cursor-pointer py-1 px-3 rounded-lg hover:bg-[#FAF9F5]"
            >
              <span className="material-symbols-outlined text-[18px]">download</span>
              <span>Download QR Code</span>
            </button>
          </div>

          {/* Right Column: Manual Transfer Details & Instructions */}
          <div className="md:col-span-7 space-y-5">
            {/* Total Amount Display */}
            <div className="pb-4 border-b border-[#E5E5E0]">
              <span className="text-xs font-semibold text-[#434343] uppercase tracking-wider block">
                Total Payment Due
              </span>
              <div className="flex items-baseline gap-3 mt-1">
                <span className="text-3xl font-extrabold text-[#E46E2E] font-sans">
                  ${totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
                <span className="text-sm font-semibold text-neutral-500">
                  ≈ {vndAmount.toLocaleString('vi-VN')} đ
                </span>
              </div>
            </div>

            {/* Bank Transfer Details Table */}
            <div className="bg-[#FAF9F5] rounded-xl border border-[#E5E5E0] p-4 text-xs space-y-3">
              <div className="flex justify-between items-center py-1">
                <span className="text-[#434343]">Bank Name:</span>
                <span className="font-bold text-[#222222]">
                  {MOCK_BANK_DETAILS.bankName} ({MOCK_BANK_DETAILS.branch})
                </span>
              </div>

              <div className="flex justify-between items-center py-1 border-t border-[#E5E5E0]">
                <span className="text-[#434343]">Account Number:</span>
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
                <span className="text-[#434343]">Account Holder:</span>
                <span className="font-bold text-[#222222]">
                  {MOCK_BANK_DETAILS.accountHolder}
                </span>
              </div>

              <div className="flex justify-between items-center py-1 border-t border-[#E5E5E0]">
                <span className="text-[#434343]">Transfer Reference:</span>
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

            {/* Quick 3-Step Instruction */}
            <div className="pt-2">
              <h3 className="text-xs font-bold text-[#222222] uppercase tracking-wider mb-2.5">
                How to Pay:
              </h3>
              <ol className="text-xs text-[#434343] space-y-2 list-none">
                <li className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#E5E5E0] text-[#222222] font-bold text-[10px] flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>Open your Banking App or E-Wallet (MoMo, ZaloPay, VNPay).</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#E5E5E0] text-[#222222] font-bold text-[10px] flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>Scan the QR code above or perform a manual 24/7 bank transfer.</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#E5E5E0] text-[#222222] font-bold text-[10px] flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>Confirm transfer and click <strong>"I Have Completed Payment"</strong> below.</span>
                </li>
              </ol>
            </div>
          </div>
        </div>

        {/* Bottom Action Footer */}
        <div className="bg-[#FAF9F5] border-t border-[#E5E5E0] px-6 py-4 flex items-center justify-between gap-4">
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

