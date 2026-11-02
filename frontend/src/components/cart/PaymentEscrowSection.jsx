export const PaymentEscrowSection = ({
  selectedMethod = 'qr_pay', // 'qr_pay' | 'vault' | 'card' | 'wire'
  onSelectMethod,
  cardDetails = {
    cardNumber: '•••• •••• •••• 4242',
    cardName: 'Alexander Vance',
    expiry: '12/28',
    cvv: '•••',
    postalCode: '97477',
  },
  onChangeCardDetails,
  vaultBalance = 4250.0,
}) => {
  const handleCardChange = (field, value) => {
    if (onChangeCardDetails) {
      onChangeCardDetails({ ...cardDetails, [field]: value });
    }
  };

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

      {/* Payment Method Selector Tabs */}
      <div className="space-y-3">
        <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider block">
          Choose Funding Source
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Option 0: VietQR / E-Wallet Instant QR Scan */}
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

          {/* Option 1: Nexus Vault Balance */}
          <div
            onClick={() => onSelectMethod?.('vault')}
            className={`p-4 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between ${
              selectedMethod === 'vault'
                ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-[#222222] flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
                    account_balance_wallet
                  </span>
                  Nexus Vault
                </span>
                <span
                  className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                    selectedMethod === 'vault' ? 'border-[#E46E2E] bg-[#E46E2E]' : 'border-[#E5E5E0]'
                  }`}
                >
                  {selectedMethod === 'vault' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  )}
                </span>
              </div>
              <p className="text-xs text-[#71717A]">Available Escrow Reserve:</p>
              <p className="text-base font-bold text-[#222222] tabular-nums mt-0.5">
                ${vaultBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
            </div>
            <span className="inline-block mt-3 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              0% PROCESSING FEE
            </span>
          </div>

          {/* Option 2: Credit / Debit Card */}
          <div
            onClick={() => onSelectMethod?.('card')}
            className={`p-4 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between ${
              selectedMethod === 'card'
                ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-[#222222] flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
                    credit_card
                  </span>
                  Credit / Debit
                </span>
                <span
                  className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                    selectedMethod === 'card' ? 'border-[#E46E2E] bg-[#E46E2E]' : 'border-[#E5E5E0]'
                  }`}
                >
                  {selectedMethod === 'card' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  )}
                </span>
              </div>
              <p className="text-xs text-[#71717A]">Stripe Enterprise Rail</p>
              <p className="text-xs font-medium text-[#71717A] mt-1">Visa, Mastercard, Amex</p>
            </div>
            <span className="inline-block mt-3 text-[10px] font-bold text-[#222222] bg-[#FAF9F5] px-2 py-0.5 rounded-full border border-[#E5E5E0]">
              INSTANT AUTHORIZATION
            </span>
          </div>

          {/* Option 3: Institutional Wire / USDC */}
          <div
            onClick={() => onSelectMethod?.('wire')}
            className={`p-4 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between ${
              selectedMethod === 'wire'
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
                  Bank Wire / USDC
                </span>
                <span
                  className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                    selectedMethod === 'wire' ? 'border-[#E46E2E] bg-[#E46E2E]' : 'border-[#E5E5E0]'
                  }`}
                >
                  {selectedMethod === 'wire' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  )}
                </span>
              </div>
              <p className="text-xs text-[#71717A]">High-Value Settlement</p>
              <p className="text-xs font-medium text-[#71717A] mt-1">Fedwire or Arbitrum</p>
            </div>
            <span className="inline-block mt-3 text-[10px] font-bold text-[#71717A] bg-[#FAF9F5] px-2 py-0.5 rounded-full border border-[#E5E5E0]">
              SAME-DAY VERIFICATION
            </span>
          </div>
        </div>
      </div>

      {/* Details Box depending on selected method */}
      {selectedMethod === 'qr_pay' && (
        <div className="p-4 rounded-xl border border-[#E46E2E]/30 bg-[#FFF8F5] flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#E46E2E] text-white flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">qr_code_scanner</span>
            </div>
            <div>
              <p className="text-xs font-bold text-[#222222]">VietQR & Banking App Escrow</p>
              <p className="text-xs text-[#71717A]">
                Dynamic QR code with exact order amount and receiver information will be displayed at the payment confirmation step.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-[#E46E2E] bg-white px-2.5 py-1 rounded-full border border-[#E46E2E]/30">
            Instant 3s Escrow
          </span>
        </div>
      )}

      {selectedMethod === 'card' && (
        <div className="p-5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F5] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0]">
            <span className="text-xs font-bold text-[#222222]">Enter Card Credentials</span>
            <div className="flex items-center gap-1.5 text-xs text-[#71717A]">
              <span className="material-symbols-outlined text-[16px] text-emerald-600">lock</span>
              <span>256-bit SSL Encrypted</span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
                Card Number
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={cardDetails.cardNumber}
                  onChange={(e) => handleCardChange('cardNumber', e.target.value)}
                  placeholder="4000 1234 5678 9010"
                  className="w-full h-10 px-3.5 pl-10 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
                />
                <span className="material-symbols-outlined absolute left-3 top-2.5 text-[18px] text-[#71717A]">
                  credit_card
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
                  Cardholder Name
                </label>
                <input
                  type="text"
                  value={cardDetails.cardName}
                  onChange={(e) => handleCardChange('cardName', e.target.value)}
                  placeholder="Alexander Vance"
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
                  Expiration (MM/YY)
                </label>
                <input
                  type="text"
                  value={cardDetails.expiry}
                  onChange={(e) => handleCardChange('expiry', e.target.value)}
                  placeholder="12/28"
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
                  Security CVC
                </label>
                <input
                  type="password"
                  maxLength={4}
                  value={cardDetails.cvv}
                  onChange={(e) => handleCardChange('cvv', e.target.value)}
                  placeholder="•••"
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedMethod === 'wire' && (
        <div className="p-4 rounded-xl border border-[#E5E5E0] bg-[#FAF9F5] flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-2xl text-[#E46E2E]">account_balance</span>
            <div>
              <p className="text-xs font-bold text-[#222222]">Fedwire / SEPA / On-Chain USDC</p>
              <p className="text-xs text-[#71717A]">
                Wiring instructions and institutional settlement escrow wallet coordinates provided upon checkout.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-[#E46E2E] bg-[#FFF8F5] px-2.5 py-1 rounded-full border border-[#E46E2E]/30">
            Escrow Account Required
          </span>
        </div>
      )}
    </div>
  );
};

export default PaymentEscrowSection;
