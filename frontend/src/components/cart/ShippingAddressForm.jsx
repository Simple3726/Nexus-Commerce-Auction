export const ShippingAddressForm = ({
  formData = {
    fullName: 'Alexander Vance',
    phone: '+1 (555) 234-5678',
    street: '742 Evergreen Terrace',
    apartment: 'Apt 4B',
    city: 'Springfield',
    state: 'OR',
    zipCode: '97477',
    country: 'United States',
    saveToProfile: true,
  },
  onChange,
  savedAddresses = [
    {
      id: 'addr-1',
      title: 'Primary Residence (Default)',
      fullName: 'Alexander Vance',
      street: '742 Evergreen Terrace, Apt 4B',
      cityStateZip: 'Springfield, OR 97477, United States',
      phone: '+1 (555) 234-5678',
      isDefault: true,
    },
    {
      id: 'addr-2',
      title: 'Nexus Studio Vault & Office',
      fullName: 'Alexander Vance (Studio Vault)',
      street: '450 Sutter St, Suite 1400',
      cityStateZip: 'San Francisco, CA 94108, United States',
      phone: '+1 (415) 890-1122',
      isDefault: false,
    },
  ],
  selectedSavedId = 'addr-1',
  onSelectSavedAddress,
  isEditingManual = false,
  onToggleManualEdit,
}) => {
  const handleInputChange = (field, value) => {
    if (onChange) {
      onChange({ ...formData, [field]: value });
    }
  };

  return (
    <div className="bg-white border border-[#E5E5E0] rounded-2xl p-6 sm:p-7 shadow-xs space-y-6 font-sans">
      {/* Header */}
      <div className="flex items-start justify-between pb-4 border-b border-[#E5E5E0] flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center text-xs font-bold border border-[#E46E2E]/20">
              2
            </span>
            <h2 className="text-base sm:text-lg font-bold text-[#222222]">Shipping & Consignee Address</h2>
          </div>
          <p className="text-xs text-[#71717A] mt-1 leading-relaxed">
            Consignment custody and insured white-glove transport require an authorized legal consignee signature.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onToggleManualEdit?.(!isEditingManual)}
          className="text-xs font-semibold text-[#E46E2E] hover:underline flex items-center gap-1 cursor-pointer transition-colors py-1 px-2.5 rounded-lg hover:bg-[#FFF8F5]"
        >
          <span className="material-symbols-outlined text-[16px]">
            {isEditingManual ? 'view_list' : 'add'}
          </span>
          <span>{isEditingManual ? 'Use Saved Addresses' : 'Enter New Address'}</span>
        </button>
      </div>

      {!isEditingManual ? (
        /* Saved Addresses Selector */
        <div className="space-y-3">
          <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider block">
            Select Verified Delivery Destination
          </label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {savedAddresses.map((addr) => {
              const isSelected = selectedSavedId === addr.id;
              return (
                <div
                  key={addr.id}
                  onClick={() => onSelectSavedAddress?.(addr.id)}
                  className={`p-4 rounded-xl border text-left cursor-pointer transition-all relative ${
                    isSelected
                      ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                      : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between mb-2">
                    <span className="text-xs font-bold text-[#222222] flex items-center gap-1.5">
                      <span
                        className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                          isSelected ? 'border-[#E46E2E] bg-[#E46E2E]' : 'border-[#E5E5E0]'
                        }`}
                      >
                        {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                      {addr.title}
                    </span>
                    {addr.isDefault && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF9F5] border border-[#E5E5E0] text-[#71717A]">
                        DEFAULT
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#222222] font-semibold pl-5">{addr.fullName}</div>
                  <div className="text-xs text-[#71717A] pl-5 leading-relaxed mt-0.5">
                    {addr.street}
                    <br />
                    {addr.cityStateZip}
                  </div>
                  <div className="text-xs text-[#71717A] pl-5 mt-2 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">phone</span>
                    <span>{addr.phone}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Manual Address Input Form */
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
                Full Legal Name <span className="text-[#E46E2E]">*</span>
              </label>
              <input
                type="text"
                value={formData.fullName}
                onChange={(e) => handleInputChange('fullName', e.target.value)}
                placeholder="Alexander Vance"
                className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
                Contact Phone <span className="text-[#E46E2E]">*</span>
              </label>
              <input
                type="tel"
                value={formData.phone}
                onChange={(e) => handleInputChange('phone', e.target.value)}
                placeholder="+1 (555) 234-5678"
                className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
              Street Address <span className="text-[#E46E2E]">*</span>
            </label>
            <input
              type="text"
              value={formData.street}
              onChange={(e) => handleInputChange('street', e.target.value)}
              placeholder="742 Evergreen Terrace"
              className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
                Suite / Apt / Unit
              </label>
              <input
                type="text"
                value={formData.apartment}
                onChange={(e) => handleInputChange('apartment', e.target.value)}
                placeholder="Apt 4B (Optional)"
                className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
                City <span className="text-[#E46E2E]">*</span>
              </label>
              <input
                type="text"
                value={formData.city}
                onChange={(e) => handleInputChange('city', e.target.value)}
                placeholder="Springfield"
                className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
                State / Zip <span className="text-[#E46E2E]">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={formData.state}
                  onChange={(e) => handleInputChange('state', e.target.value)}
                  placeholder="OR"
                  className="w-16 h-10 px-2.5 text-sm text-center rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
                />
                <input
                  type="text"
                  value={formData.zipCode}
                  onChange={(e) => handleInputChange('zipCode', e.target.value)}
                  placeholder="97477"
                  className="flex-1 h-10 px-3 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
              Country / Region <span className="text-[#E46E2E]">*</span>
            </label>
            <select
              value={formData.country}
              onChange={(e) => handleInputChange('country', e.target.value)}
              className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
            >
              <option value="United States">United States (Escrow Transit Tier 1)</option>
              <option value="Vietnam">Vietnam (Saigon / Hanoi White-Glove Hub)</option>
              <option value="United Kingdom">United Kingdom (Mayfair Escrow)</option>
              <option value="Switzerland">Switzerland (Geneva FreePort Transit)</option>
              <option value="Singapore">Singapore (Marina Bay Transit)</option>
            </select>
          </div>

          <label className="flex items-center gap-2 pt-2 cursor-pointer">
            <input
              type="checkbox"
              checked={formData.saveToProfile}
              onChange={(e) => handleInputChange('saveToProfile', e.target.checked)}
              className="w-4 h-4 rounded text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E]"
            />
            <span className="text-xs text-[#222222] font-medium">
              Save this address as primary for future consignment settlements
            </span>
          </label>
        </div>
      )}
    </div>
  );
};

export default ShippingAddressForm;
