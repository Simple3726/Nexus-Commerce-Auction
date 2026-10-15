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
    <div className="bg-white border border-line rounded-xl p-6 sm:p-7 shadow-xs space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between pb-4 border-b border-line flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-primary-fixed/50 text-primary flex items-center justify-center text-xs font-bold">
              2
            </span>
            <h2 className="text-lg font-bold text-ink">Shipping & Consignee Address</h2>
          </div>
          <p className="text-xs text-muted mt-1 leading-relaxed">
            Consignment custody and insured white-glove transport require an authorized legal consignee signature.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onToggleManualEdit?.(!isEditingManual)}
          className="text-xs font-semibold text-primary hover:text-primary-hover flex items-center gap-1 cursor-pointer transition-colors"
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
          <label className="text-xs font-bold text-secondary uppercase tracking-wider block">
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
                      ? 'border-primary bg-primary-container/20 ring-1 ring-primary/40'
                      : 'border-line hover:border-outline-variant bg-surface'
                  }`}
                >
                  <div className="flex items-start justify-between mb-2">
                    <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                      <span
                        className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                          isSelected ? 'border-primary bg-primary' : 'border-line'
                        }`}
                      >
                        {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                      {addr.title}
                    </span>
                    {addr.isDefault && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-surface-container border border-outline-variant text-ink">
                        DEFAULT
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-ink font-semibold pl-5">{addr.fullName}</div>
                  <div className="text-xs text-secondary pl-5 leading-relaxed mt-0.5">
                    {addr.street}
                    <br />
                    {addr.cityStateZip}
                  </div>
                  <div className="text-xs text-muted pl-5 mt-2 flex items-center gap-1">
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
              <label className="text-xs font-bold text-secondary uppercase tracking-wider">
                Full Legal Name <span className="text-primary">*</span>
              </label>
              <input
                type="text"
                value={formData.fullName}
                onChange={(e) => handleInputChange('fullName', e.target.value)}
                placeholder="Alexander Vance"
                className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-ink text-sm focus:outline-hidden focus:border-primary focus:bg-white transition-colors"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-secondary uppercase tracking-wider">
                Contact Phone <span className="text-primary">*</span>
              </label>
              <input
                type="tel"
                value={formData.phone}
                onChange={(e) => handleInputChange('phone', e.target.value)}
                placeholder="+1 (555) 234-5678"
                className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-ink text-sm focus:outline-hidden focus:border-primary focus:bg-white transition-colors"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-secondary uppercase tracking-wider">
              Street Address <span className="text-primary">*</span>
            </label>
            <input
              type="text"
              value={formData.street}
              onChange={(e) => handleInputChange('street', e.target.value)}
              placeholder="742 Evergreen Terrace"
              className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-ink text-sm focus:outline-hidden focus:border-primary focus:bg-white transition-colors"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-secondary uppercase tracking-wider">
                Suite / Apt / Unit
              </label>
              <input
                type="text"
                value={formData.apartment}
                onChange={(e) => handleInputChange('apartment', e.target.value)}
                placeholder="Apt 4B (Optional)"
                className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-ink text-sm focus:outline-hidden focus:border-primary focus:bg-white transition-colors"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-secondary uppercase tracking-wider">
                City <span className="text-primary">*</span>
              </label>
              <input
                type="text"
                value={formData.city}
                onChange={(e) => handleInputChange('city', e.target.value)}
                placeholder="Springfield"
                className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-ink text-sm focus:outline-hidden focus:border-primary focus:bg-white transition-colors"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-secondary uppercase tracking-wider">
                  State / Prov
                </label>
                <input
                  type="text"
                  value={formData.state}
                  onChange={(e) => handleInputChange('state', e.target.value)}
                  placeholder="OR"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-ink text-sm focus:outline-hidden focus:border-primary focus:bg-white transition-colors"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-secondary uppercase tracking-wider">
                  Postal / ZIP
                </label>
                <input
                  type="text"
                  value={formData.zipCode}
                  onChange={(e) => handleInputChange('zipCode', e.target.value)}
                  placeholder="97477"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-ink text-sm focus:outline-hidden focus:border-primary focus:bg-white transition-colors"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-secondary uppercase tracking-wider">
              Destination Country <span className="text-primary">*</span>
            </label>
            <select
              value={formData.country}
              onChange={(e) => handleInputChange('country', e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-ink text-sm focus:outline-hidden focus:border-primary focus:bg-white transition-colors"
            >
              <option value="United States">United States</option>
              <option value="Vietnam">Vietnam</option>
              <option value="United Kingdom">United Kingdom</option>
              <option value="Japan">Japan</option>
              <option value="Germany">Germany</option>
              <option value="France">France</option>
              <option value="Singapore">Singapore</option>
            </select>
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer pt-2">
            <input
              type="checkbox"
              checked={formData.saveToProfile}
              onChange={(e) => handleInputChange('saveToProfile', e.target.checked)}
              className="w-4 h-4 rounded text-primary focus:ring-primary border-line cursor-pointer"
            />
            <span className="text-xs text-secondary font-medium">
              Save this address as a default verified destination in my Nexus Profile
            </span>
          </label>
        </div>
      )}
    </div>
  );
};
