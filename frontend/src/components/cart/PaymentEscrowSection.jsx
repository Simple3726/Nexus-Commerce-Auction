export const PaymentEscrowSection = ({
  selectedMethod = 'qr_pay', // 'qr_pay' | 'cod'
  onSelectMethod,
}) => {
  return (
    <div className="bg-white border border-[#E5E5E0] rounded-2xl p-6 sm:p-7 shadow-xs space-y-6 font-sans">
      {/* Header */}
      <div className="pb-4 border-b border-[#E5E5E0]">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center text-xs font-bold border border-[#E46E2E]/20">
            4
          </span>
          <h2 className="text-base sm:text-lg font-bold text-[#222222]">Settlement & Escrow Funding</h2>
        </div>
        <p className="text-xs text-[#71717A] mt-1 leading-relaxed">
          Select funding method. Funds remain locked in an escrow account under strict consignee custody protocols.
        </p>
      </div>

      {/* Escrow Guarantee Highlight Banner */}
      <div className="p-4 rounded-xl bg-[#FFF8F5] border border-[#E46E2E]/30 flex items-start gap-3.5">
        <div className="w-8 h-8 rounded-lg bg-[#E46E2E] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
          <span className="material-symbols-outlined text-[20px]">shield_lock</span>
        </div>
        <div className="space-y-1">
          <h4 className="text-xs sm:text-sm font-bold text-[#222222]">
            Nexus 7-Day Inspection Escrow Guarantee
          </h4>
          <p className="text-xs text-[#71717A] leading-relaxed">
            Your payment is held in a protected escrow vault. The consignor/seller does{' '}
            <strong className="text-[#222222]">not</strong> receive payment until you physically inspect the lot, verify condition reports, and authorize final release.
          </p>
        </div>
      </div>

      {/* Payment Method Selector: Only 2 options (VietQR Scan & Tiền mặt COD) */}
      <div className="space-y-3">
        <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider block">
          Choose Funding Source
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Option 1: VietQR Scan */}
          <div
            onClick={() => onSelectMethod?.('qr_pay')}
            className={`p-4 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between ${
              selectedMethod === 'qr_pay'
                ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-[#222222] flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
                    qr_code_2
                  </span>
                  VietQR Scan
                </span>
                <span
                  className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                    selectedMethod === 'qr_pay' ? 'border-[#E46E2E] bg-[#E46E2E]' : 'border-[#E5E5E0]'
                  }`}
                >
                  {selectedMethod === 'qr_pay' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  )}
                </span>
              </div>
              <p className="text-xs text-[#71717A]">Techcombank / MoMo / ZaloPay</p>
              <p className="text-xs font-medium text-[#71717A] mt-1">40+ Vietnam Bank Apps</p>
            </div>
            <span className="inline-block mt-3 text-[10px] font-bold text-[#E46E2E] bg-[#FFF8F5] px-2 py-0.5 rounded-full border border-[#E46E2E]/30">
              INSTANT 3S VERIFIED
            </span>
          </div>

          {/* Option 2: Tiền mặt khi nhận hàng (Cash on Delivery - COD) */}
          <div
            onClick={() => onSelectMethod?.('cod')}
            className={`p-4 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between ${
              selectedMethod === 'cod'
                ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-[#222222] flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
                    payments
                  </span>
                  Tiền mặt khi nhận hàng (COD)
                </span>
                <span
                  className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                    selectedMethod === 'cod' ? 'border-[#E46E2E] bg-[#E46E2E]' : 'border-[#E5E5E0]'
                  }`}
                >
                  {selectedMethod === 'cod' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  )}
                </span>
              </div>
              <p className="text-xs text-[#71717A]">Thanh toán trực tiếp bằng tiền mặt</p>
              <p className="text-xs font-medium text-[#71717A] mt-1">Kiểm tra hàng trước khi thanh toán</p>
            </div>
            <span className="inline-block mt-3 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              PHYSICAL INSPECTION GUARANTEE
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PaymentEscrowSection;
