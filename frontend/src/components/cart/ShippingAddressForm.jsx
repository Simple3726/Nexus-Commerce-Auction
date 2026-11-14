export const ShippingAddressForm = ({
  formData = {
    fullName: 'Nguyễn Minh Quân',
    phone: '0901234567',
    street: '123 Đường Lê Lợi',
    apartment: 'Căn hộ 4B',
    city: 'TP. Hồ Chí Minh',
    state: 'Q1',
    zipCode: '700000',
    country: 'Vietnam',
    saveToProfile: true,
  },
  onChange,
  savedAddresses = [
    {
      id: 'addr-1',
      title: 'Nhà riêng (Mặc định)',
      fullName: 'Nguyễn Minh Quân',
      street: '123 Đường Lê Lợi, Căn hộ 4B',
      cityStateZip: 'Quận 1, TP. Hồ Chí Minh 700000, Việt Nam',
      phone: '0901234567',
      isDefault: true,
    },
    {
      id: 'addr-2',
      title: 'Văn phòng Nexus Studio',
      fullName: 'Nguyễn Minh Quân (Văn phòng)',
      street: '45 Nguyễn Huệ, Tầng 14',
      cityStateZip: 'Quận 1, TP. Hồ Chí Minh 700000, Việt Nam',
      phone: '0909888777',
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
            <h2 className="text-base sm:text-lg font-bold text-[#222222]">Địa chỉ nhận hàng</h2>
          </div>
          <p className="text-xs text-[#71717A] mt-1 leading-relaxed">
            Vận chuyển bảo hiểm yêu cầu thông tin người nhận chính xác để xác thực khi bàn giao kiện hàng.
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
          <span>{isEditingManual ? 'Dùng địa chỉ đã lưu' : 'Nhập địa chỉ mới'}</span>
        </button>
      </div>

      {!isEditingManual ? (
        /* Saved Addresses Selector */
        <div className="space-y-3">
          <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider block">
            Chọn địa chỉ giao hàng đã xác thực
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
                        MẶC ĐỊNH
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
                Họ và tên người nhận <span className="text-[#E46E2E]">*</span>
              </label>
              <input
                type="text"
                value={formData.fullName}
                onChange={(e) => handleInputChange('fullName', e.target.value)}
                placeholder="Nguyễn Minh Quân"
                className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
                Số điện thoại liên hệ <span className="text-[#E46E2E]">*</span>
              </label>
              <input
                type="tel"
                value={formData.phone}
                onChange={(e) => handleInputChange('phone', e.target.value)}
                placeholder="0901234567"
                className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
              Địa chỉ đường / Số nhà <span className="text-[#E46E2E]">*</span>
            </label>
            <input
              type="text"
              value={formData.street}
              onChange={(e) => handleInputChange('street', e.target.value)}
              placeholder="123 Đường Lê Lợi"
              className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
                Tòa nhà / Căn hộ / Phòng
              </label>
              <input
                type="text"
                value={formData.apartment}
                onChange={(e) => handleInputChange('apartment', e.target.value)}
                placeholder="Căn hộ 4B (Tùy chọn)"
                className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
                Tỉnh / Thành phố <span className="text-[#E46E2E]">*</span>
              </label>
              <input
                type="text"
                value={formData.city}
                onChange={(e) => handleInputChange('city', e.target.value)}
                placeholder="TP. Hồ Chí Minh"
                className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
                Quận / Mã bưu chính <span className="text-[#E46E2E]">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={formData.state}
                  onChange={(e) => handleInputChange('state', e.target.value)}
                  placeholder="Q1"
                  className="w-16 h-10 px-2.5 text-sm text-center rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
                />
                <input
                  type="text"
                  value={formData.zipCode}
                  onChange={(e) => handleInputChange('zipCode', e.target.value)}
                  placeholder="700000"
                  className="flex-1 h-10 px-3 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
              Quốc gia / Khu vực <span className="text-[#E46E2E]">*</span>
            </label>
            <select
              value={formData.country}
              onChange={(e) => handleInputChange('country', e.target.value)}
              className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
            >
              <option value="Vietnam">Việt Nam (Kho trung tâm TP.HCM / Hà Nội)</option>
              <option value="Singapore">Singapore (Trạm trung chuyển Marina Bay)</option>
              <option value="United States">Hoa Kỳ (Trạm vận chuyển ký quỹ Quốc tế)</option>
              <option value="United Kingdom">Vương quốc Anh (Trạm ký quỹ Mayfair)</option>
              <option value="Switzerland">Thụy Sĩ (Kho ngoại quan Geneva)</option>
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
              Lưu làm địa chỉ mặc định cho các đơn hàng tiếp theo
            </span>
          </label>
        </div>
      )}
    </div>
  );
};

export default ShippingAddressForm;
