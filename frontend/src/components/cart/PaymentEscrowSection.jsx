export const PaymentEscrowSection = ({
  selectedMethod = 'vnpay', // 'vnpay' | 'cod'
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

      {/* Payment Method Selector: Only 2 options (VNPAY & Tiền mặt COD) */}
      <div className="space-y-3">
        <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider block">
          Choose Funding Source
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Option 1: VNPAY Payment */}
          <div
            onClick={() => onSelectMethod?.('vnpay')}
            className={`p-4 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between ${
              selectedMethod === 'vnpay'
                ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-[#222222] flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
                    account_balance
                  </span>
                  Cổng thanh toán VNPAY
                </span>
                <span
                  className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                    selectedMethod === 'vnpay' ? 'border-[#E46E2E] bg-[#E46E2E]' : 'border-[#E5E5E0]'
                  }`}
                >
                  {selectedMethod === 'vnpay' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  )}
                </span>
              </div>
              <p className="text-xs text-[#71717A]">Thẻ ATM / QR / Tài khoản ngân hàng nội địa</p>
              <p className="text-xs font-medium text-[#71717A] mt-1">Hơn 40 ngân hàng & ví điện tử</p>
            </div>
            <span className="inline-block mt-3 text-[10px] font-bold text-[#E46E2E] bg-[#FFF8F5] px-2 py-0.5 rounded-full border border-[#E46E2E]/30">
              VNPAY SECURE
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
