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
    <div className="bg-white border border-line rounded-xl p-6 sm:p-7 shadow-xs space-y-6">
      {/* Header */}
      <div className="pb-4 border-b border-line">
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-primary-fixed/50 text-primary flex items-center justify-center text-xs font-bold">
            4
          </span>
          <h2 className="text-lg font-bold text-ink">Settlement & Escrow Funding</h2>
        </div>
        <p className="text-xs text-muted mt-1 leading-relaxed">
          Select funding method. Funds remain locked in an escrow account under strict consignee custody protocols.
        </p>
      </div>

      {/* Escrow Guarantee Highlight Banner */}
      <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-600/30 flex items-start gap-3.5">
        <div className="w-8 h-8 rounded-lg bg-amber-600 text-white flex items-center justify-center shrink-0 mt-0.5">
          <span className="material-symbols-outlined text-[20px]">shield_lock</span>
        </div>
        <div className="space-y-1">
          <h4 className="text-xs sm:text-sm font-bold text-ink">
            Nexus 7-Day Inspection Escrow Guarantee
          </h4>
          <p className="text-xs text-secondary leading-relaxed">
            Your payment is held in a protected escrow vault. The consignor/seller does{' '}
            <strong className="text-ink">not</strong> receive payment until you physically inspect the lot, verify condition reports, and authorize final release.
          </p>
        </div>
      </div>

      {/* Payment Method Selector Tabs */}
      <div className="space-y-3">
        <label className="text-xs font-bold text-secondary uppercase tracking-wider block">
          Choose Funding Source
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Option 0: VietQR / E-Wallet Instant QR Scan */}
          <div
            onClick={() => onSelectMethod?.('qr_pay')}
            className={`p-4 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between ${
              selectedMethod === 'qr_pay'
                ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/40'
                : 'border-line hover:border-outline-variant bg-surface'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
                    qr_code_2
                  </span>
                  VietQR Scan
                </span>
                <span
                  className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                    selectedMethod === 'qr_pay' ? 'border-[#E46E2E] bg-[#E46E2E]' : 'border-line'
                  }`}
                >
                  {selectedMethod === 'qr_pay' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  )}
                </span>
              </div>
              <p className="text-xs text-muted">Techcombank / MoMo / ZaloPay</p>
              <p className="text-xs font-medium text-secondary mt-1">40+ Vietnam Bank Apps</p>
            </div>
            <span className="inline-block mt-3 text-[10px] font-bold text-[#E46E2E] bg-[#FFF8F5] px-2 py-0.5 rounded border border-[#E46E2E]/30">
              INSTANT 3S VERIFIED
            </span>
          </div>

          {/* Option 1: Nexus Vault Balance */}
          <div
            onClick={() => onSelectMethod?.('vault')}
            className={`p-4 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between ${
              selectedMethod === 'vault'
                ? 'border-primary bg-primary-container/20 ring-1 ring-primary/40'
                : 'border-line hover:border-outline-variant bg-surface'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-primary">
                    account_balance_wallet
                  </span>
                  Nexus Vault
                </span>
                <span
                  className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                    selectedMethod === 'vault' ? 'border-primary bg-primary' : 'border-line'
                  }`}
                >
                  {selectedMethod === 'vault' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  )}
                </span>
              </div>
              <p className="text-xs text-muted">Available Escrow Reserve:</p>
              <p className="text-base font-bold text-ink tabular-nums mt-0.5">
                ${vaultBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
            </div>
            <span className="inline-block mt-3 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              0% PROCESSING FEE
            </span>
          </div>

          {/* Option 2: Credit / Debit Card */}
          <div
            onClick={() => onSelectMethod?.('card')}
            className={`p-4 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between ${
              selectedMethod === 'card'
                ? 'border-primary bg-primary-container/20 ring-1 ring-primary/40'
                : 'border-line hover:border-outline-variant bg-surface'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-primary">
                    credit_card
                  </span>
                  Credit / Debit
                </span>
                <span
                  className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                    selectedMethod === 'card' ? 'border-primary bg-primary' : 'border-line'
                  }`}
                >
                  {selectedMethod === 'card' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  )}
                </span>
              </div>
              <p className="text-xs text-muted">Stripe Enterprise Rail</p>
              <p className="text-xs font-medium text-secondary mt-1">Visa, Mastercard, Amex</p>
            </div>
            <span className="inline-block mt-3 text-[10px] font-bold text-ink bg-surface-container px-2 py-0.5 rounded border border-outline-variant">
              INSTANT AUTHORIZATION
            </span>
          </div>

          {/* Option 3: Institutional Wire / USDC */}
          <div
            onClick={() => onSelectMethod?.('wire')}
            className={`p-4 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between ${
              selectedMethod === 'wire'
                ? 'border-primary bg-primary-container/20 ring-1 ring-primary/40'
                : 'border-line hover:border-outline-variant bg-surface'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-primary">
                    account_balance
                  </span>
                  Bank Wire / USDC
                </span>
                <span
                  className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                    selectedMethod === 'wire' ? 'border-primary bg-primary' : 'border-line'
                  }`}
                >
                  {selectedMethod === 'wire' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  )}
                </span>
              </div>
              <p className="text-xs text-muted">High-Value Settlement</p>
              <p className="text-xs font-medium text-secondary mt-1">Fedwire or Arbitrum</p>
            </div>
            <span className="inline-block mt-3 text-[10px] font-bold text-secondary bg-surface-container px-2 py-0.5 rounded border border-outline-variant">
              SAME-DAY VERIFICATION
            </span>
          </div>
        </div>
      </div>

      {/* Details Box depending on selected method */}
      {selectedMethod === 'qr_pay' && (
        <div className="p-5 rounded-xl border border-[#E46E2E]/40 bg-[#FFF8F5] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E46E2E]/20">
            <span className="text-xs font-bold text-[#222222] flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">qr_code_scanner</span>
              VietQR / Banking App Instant Payment
            </span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#E46E2E] text-white">
              Instant 3s Escrow
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5">
            <div className="relative p-3 bg-white rounded-xl border border-[#E5E5E0] shadow-xs shrink-0">
              <img
                src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=2|99|0912345678|NEXUS%20COMMERCE|nexus@nexus.vn|0|0|NEXUS%20COMMERCE"
                alt="VietQR Code"
                className="w-32 h-32 object-contain"
              />
              <div className="absolute inset-0 m-auto w-7 h-7 rounded-md bg-[#222222] text-white font-bold text-xs flex items-center justify-center border border-white">
                N
              </div>
            </div>

            <div className="space-y-2 text-xs text-[#434343] flex-1">
              <p className="font-bold text-[#222222]">
                Bank: Techcombank (Ngân hàng TMCP Kỹ Thương Việt Nam)
              </p>
              <p>Account Number: <strong className="font-mono text-sm text-[#222222]">19038472910028</strong></p>
              <p>Account Holder: <strong className="text-[#222222]">NEXUS COMMERCE JSC</strong></p>
              <p className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">verified</span>
                Instant verification supported via all 40+ Vietnam Banking Apps, MoMo, ZaloPay, VNPay.
              </p>
              <button
                type="button"
                onClick={() => {
                  if (window.nexusNavigate) window.nexusNavigate('/checkout');
                  else window.location.href = '/checkout';
                }}
                className="mt-2 px-4 py-2 rounded-lg bg-[#E46E2E] hover:bg-[#ce5e20] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">fullscreen</span>
                <span>Open Dedicated Fullscreen QR Payment</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedMethod === 'card' && (
        <div className="p-5 rounded-xl border border-line bg-surface/50 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-line">
            <span className="text-xs font-bold text-ink">Enter Card Credentials</span>
            <div className="flex items-center gap-2 text-xs text-secondary">
              <span className="material-symbols-outlined text-[16px] text-emerald-600">lock</span>
              <span>256-bit SSL Encrypted</span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-secondary uppercase tracking-wider">
                Card Number
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={cardDetails.cardNumber}
                  onChange={(e) => handleCardChange('cardNumber', e.target.value)}
                  placeholder="4000 1234 5678 9010"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-white text-ink text-sm focus:outline-hidden focus:border-primary pl-10"
                />
                <span className="material-symbols-outlined absolute left-3 top-3 text-[18px] text-secondary">
                  credit_card
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-secondary uppercase tracking-wider">
                  Cardholder Name
                </label>
                <input
                  type="text"
                  value={cardDetails.cardName}
                  onChange={(e) => handleCardChange('cardName', e.target.value)}
                  placeholder="Alexander Vance"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-white text-ink text-sm focus:outline-hidden focus:border-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-secondary uppercase tracking-wider">
                  Expiry (MM/YY)
                </label>
                <input
                  type="text"
                  value={cardDetails.expiry}
                  onChange={(e) => handleCardChange('expiry', e.target.value)}
                  placeholder="12/28"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-white text-ink text-sm focus:outline-hidden focus:border-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-secondary uppercase tracking-wider">
                  CVV / CVC
                </label>
                <input
                  type="password"
                  value={cardDetails.cvv}
                  onChange={(e) => handleCardChange('cvv', e.target.value)}
                  placeholder="•••"
                  maxLength={4}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-white text-ink text-sm focus:outline-hidden focus:border-primary"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedMethod === 'vault' && (
        <div className="p-4 rounded-xl border border-line bg-surface flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-2xl text-primary">
              verified
            </span>
            <div>
              <p className="text-xs font-bold text-ink">Nexus Vault Auto-Debit Active</p>
              <p className="text-xs text-muted">
                Order total will be earmarked directly from your secured wallet into escrow.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
            Sufficient Funds Available
          </span>
        </div>
      )}

      {selectedMethod === 'wire' && (
        <div className="p-4 rounded-xl border border-line bg-surface space-y-2">
          <p className="text-xs font-bold text-ink">Institutional Wire Instructions</p>
          <p className="text-xs text-muted leading-relaxed">
            Upon order submission, a unique escrow routing reference number (SWIFT/Fedwire) will be generated and assigned to your legal entity. Escrow confirmation takes 2–4 hours.
          </p>
        </div>
      )}
    </div>
  );
};
