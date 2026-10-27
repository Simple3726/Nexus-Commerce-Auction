export default function EntityAssociationSection({
  userSearch,
  onUserSearchChange,
  associatedUser,
  entitySku,
  onEntitySkuChange,
  associatedEntity,
  escrowHoldToggle,
  onEscrowHoldToggleChange,
}) {
  return (
    <div className="flex flex-col gap-4">
      {/* Section Header */}
      <div className="flex items-center justify-between border-b border-[#E5E5E0] pb-2">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-md bg-[#222222] text-[#FFFFFF] flex items-center justify-center text-[12px] font-bold">
            2
          </span>
          <h2 className="text-base font-bold text-[#222222]">
            User &amp; Transaction Asset Association
          </h2>
        </div>
        <span className="text-xs text-[#434343]">Entity binding</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* User Search Input */}
        <div className="flex flex-col gap-1.5 md:col-span-1">
          <label
            className="text-xs font-semibold text-[#222222] flex items-center justify-between"
            htmlFor="userSearch"
          >
            <span>
              Associated User / Customer Account <span className="text-red-500">*</span>
            </span>
            <span className="text-[11px] font-medium text-emerald-700">
              Account Verified
            </span>
          </label>
          <div className="relative">
            <span className="material-symbols-outlined absolute left-3 top-3 text-[18px] text-[#434343]">
              search
            </span>
            <input
              id="userSearch"
              type="text"
              value={userSearch}
              onChange={(e) => onUserSearchChange(e.target.value)}
              placeholder="Search by #USR ID or email, e.g., #USR-10492"
              className="w-full h-11 pl-10 pr-3.5 text-sm text-[#222222] placeholder-[#434343]/60 bg-[#FFFFFF] border border-[#E5E5E0] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition-all"
            />
          </div>

          {/* Verified Customer Pill */}
          {associatedUser && (
            <div className="mt-1 flex items-center justify-between p-2 rounded-lg bg-[#efeeea] border border-[#E5E5E0]">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-[#222222] text-[#FFFFFF] text-[11px] font-bold flex items-center justify-center">
                  {associatedUser.initials}
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-semibold text-[#222222] leading-tight">
                    {associatedUser.name}
                  </span>
                  <span className="text-[10px] text-[#434343] leading-none">
                    {associatedUser.id} • {associatedUser.tier}
                  </span>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                <span className="material-symbols-outlined text-[13px]">
                  check_circle
                </span>
                {associatedUser.kycStatus}
              </span>
            </div>
          )}
        </div>

        {/* Related Entity ID / SKU */}
        <div className="flex flex-col gap-1.5 md:col-span-1">
          <label
            className="text-xs font-semibold text-[#222222] flex items-center justify-between"
            htmlFor="entitySku"
          >
            <span>Related Entity / Reference ID</span>
            <span className="text-[11px] text-[#434343] font-normal">Optional</span>
          </label>
          <div className="relative">
            <span className="material-symbols-outlined absolute left-3 top-3 text-[18px] text-[#434343]">
              tag
            </span>
            <input
              id="entitySku"
              type="text"
              value={entitySku}
              onChange={(e) => onEntitySkuChange(e.target.value)}
              placeholder="e.g., Auction Lot #409, Order #NX-88204, or Dispute #DSP-102"
              className="w-full h-11 pl-10 pr-3.5 text-sm text-[#222222] placeholder-[#434343]/60 bg-[#FFFFFF] border border-[#E5E5E0] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition-all"
            />
          </div>

          {/* Entity Association Meta */}
          {associatedEntity && (
            <div className="mt-1 flex items-center justify-between p-2 rounded-lg bg-[#efeeea] border border-[#E5E5E0]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#434343] text-[18px]">
                  {associatedEntity.icon || 'gavel'}
                </span>
                <div className="flex flex-col">
                  <span className="text-xs font-semibold text-[#222222] leading-tight">
                    {associatedEntity.title}
                  </span>
                  <span className="text-[10px] text-[#434343] leading-none">
                    {associatedEntity.vaultStatus}
                  </span>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-[#222222]">
                {associatedEntity.value}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Escrow Protection Checkbox / Toggle */}
      <div className="mt-2 p-3.5 rounded-lg bg-amber-50/60 border border-amber-200/80 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="pt-0.5">
            <input
              id="escrowHoldToggle"
              type="checkbox"
              checked={escrowHoldToggle}
              onChange={(e) => onEscrowHoldToggleChange(e.target.checked)}
              className="w-4 h-4 rounded text-[#E46E2E] accent-[#E46E2E] focus:ring-[#E46E2E] border-[#E5E5E0] cursor-pointer"
            />
          </div>
          <div className="flex flex-col">
            <label
              htmlFor="escrowHoldToggle"
              className="text-xs font-semibold text-[#222222] cursor-pointer flex items-center gap-1.5 flex-wrap"
            >
              <span>Apply Escrow Hold Protection immediately to related transaction</span>
              <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-amber-200 text-amber-900">
                Recommended
              </span>
            </label>
            <p className="text-xs text-[#434343] mt-0.5 leading-relaxed">
              Freezes settlement disbursement from multi-sig vault for Lot #409 until ticket resolution is certified by an authorized dispute officer.
            </p>
          </div>
        </div>
        <span className="material-symbols-outlined text-amber-700 text-[20px] shrink-0">
          lock
        </span>
      </div>
    </div>
  )
}
