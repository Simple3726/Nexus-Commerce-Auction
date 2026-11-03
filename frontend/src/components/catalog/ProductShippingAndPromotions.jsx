import React, { useState, useEffect, useMemo } from 'react';

// Vietnam Administrative Regions Data for Address Selector
const VIETNAM_LOCATIONS = {
  'Đà Nẵng': {
    'Hải Châu': [
      'Phường Hải Châu I',
      'Phường Hải Châu II',
      'Phường Thạch Thang',
      'Phường Thuận Phước',
      'Phường Hòa Thuận Đông',
      'Phường Hòa Thuận Tây',
      'Phường Nam Dương',
      'Phường Phước Ninh',
    ],
    'Thanh Khê': [
      'Phường Vĩnh Trung',
      'Phường Tân Chính',
      'Phường Thạc Gián',
      'Phường Chính Gián',
      'Phường Tam Thuận',
      'Phường Xuân Hà',
    ],
    'Sơn Trà': [
      'Phường An Hải Bắc',
      'Phường An Hải Tây',
      'Phường An Hải Đông',
      'Phường Phước Mỹ',
      'Phường Thọ Quang',
      'Phường Nại Hiên Đông',
    ],
    'Ngũ Hành Sơn': ['Phường Khuê Mỹ', 'Phường Mỹ An', 'Phường Hòa Quý', 'Phường Hòa Hải'],
  },
  'Hà Nội': {
    'Hoàn Kiếm': [
      'Phường Hàng Bạc',
      'Phường Hàng Trống',
      'Phường Tràng Tiền',
      'Phường Lý Thái Tổ',
      'Phường Cửa Đông',
      'Phường Đồng Xuân',
    ],
    'Cầu Giấy': [
      'Phường Dịch Vọng',
      'Phường Dịch Vọng Hậu',
      'Phường Yên Hòa',
      'Phường Trung Hòa',
      'Phường Mai Dịch',
      'Phường Nghĩa Đô',
    ],
    'Ba Đình': [
      'Phường Điện Biên',
      'Phường Kim Mã',
      'Phường Đội Cấn',
      'Phường Liễu Giai',
      'Phường Giảng Võ',
    ],
    'Đống Đa': ['Phường Láng Hạ', 'Phường Ô Chợ Dừa', 'Phường Văn Miếu', 'Phường Cát Linh'],
  },
  'TP. Hồ Chí Minh': {
    'Quận 1': [
      'Phường Bến Nghé',
      'Phường Bến Thành',
      'Phường Đa Kao',
      'Phường Tân Định',
      'Phường Nguyễn Thái Bình',
    ],
    'Quận 7': [
      'Phường Tân Phong',
      'Phường Tân Phú',
      'Phường Tân Kiểng',
      'Phường Tân Quy',
      'Phường Phú Thuận',
    ],
    'Bình Thạnh': [
      'Phường 25',
      'Phường 26',
      'Phường 19',
      'Phường 21',
      'Phường 22',
    ],
    'Thủ Đức': [
      'Phường Thảo Điền',
      'Phường An Phú',
      'Phường Linh Trung',
      'Phường Hiệp Bình Chánh',
    ],
  },
};

// Vouchers list matching Tiki layout adapted to Nexus style
export const PRODUCT_VOUCHERS = [
  {
    id: 'v-30k',
    code: 'NOV2026NEW06',
    brand: 'NEXUS',
    brandBadge: 'NEXUS',
    tag: 'KH mới',
    title: 'Giảm 30K',
    subtitle: 'Cho đơn hàng từ 699K',
    expiry: '31/12/26',
    discountAmount: 30000,
    minOrder: 699000,
    conditions: [
      'Giảm 30K cho đơn hàng từ 699K.',
      'Không áp dụng cho các sản phẩm trong danh mục Sữa cho bé dưới 24 tháng, Điện Thoại - Máy Tính Bảng, Dịch Vụ Bảo Vệ Điện Thoại, Phiếu quà tặng, Rượu mạnh, Rượu gạo - Soju - Sake, Các loại rượu khác, Voucher - Dịch vụ, Quảng cáo Nexus Ads, Sản phẩm dịch vụ số, Phiếu đặt cọc, Sản phẩm Tài chính - Bảo hiểm, Đặt vé máy bay online.',
      'Chỉ áp dụng cho khách hàng mới.',
      'Mỗi khách hàng được sử dụng tối đa 1 lần.',
    ],
  },
  {
    id: 'v-25k',
    code: 'SAIGIO25K',
    brand: 'SAIGIO',
    brandBadge: 'SAIGIO',
    tag: 'Thương hiệu',
    title: 'Giảm 25K',
    subtitle: 'Cho đơn hàng từ 800K',
    expiry: '31/12/26',
    discountAmount: 25000,
    minOrder: 800000,
    conditions: [
      'Giảm 25K cho đơn hàng từ 800K.',
      'Áp dụng cho tất cả các sản phẩm chính hãng của gian hàng Saigio trên Nexus.',
      'Hạn sử dụng đến 31/12/2026.',
      'Mỗi tài khoản được lưu và sử dụng 1 lần.',
    ],
  },
  {
    id: 'v-4pct',
    code: 'NEXUS4PCT',
    brand: 'NEXUS',
    brandBadge: 'NEXUS',
    tag: 'KH mới',
    title: 'Giảm 4% tối đa 25K',
    subtitle: 'Cho đơn hàng từ 599K',
    expiry: '31/12/26',
    discountAmount: 25000,
    minOrder: 599000,
    conditions: [
      'Giảm 4% tối đa 25.000 đ cho đơn hàng từ 599K.',
      'Áp dụng cho khách hàng thành viên đặt hàng qua ứng dụng hoặc website.',
      'Hạn sử dụng đến 31/12/2026.',
    ],
  },
  {
    id: 'v-6pct',
    code: 'NEXUS6PCT',
    brand: 'NEXUS',
    brandBadge: 'NEXUS',
    tag: 'KH mới',
    title: 'Giảm 6% tối đa 20K',
    subtitle: 'Cho đơn hàng từ 399K',
    expiry: '31/12/26',
    discountAmount: 20000,
    minOrder: 399000,
    conditions: [
      'Giảm 6% tối đa 20.000 đ cho đơn hàng từ 399K.',
      'Chỉ áp dụng cho đơn hàng thanh toán qua cổng Escrow hoặc VNPAY.',
      'Hạn sử dụng đến 31/12/2026.',
    ],
  },
];

/**
 * Format estimated delivery date (2 business days ahead)
 */
function getEstimatedDelivery() {
  const date = new Date();
  date.setDate(date.getDate() + 3);

  const daysOfWeek = [
    'Chủ Nhật',
    'Thứ Hai',
    'Thứ Ba',
    'Thứ Tư',
    'Thứ Năm',
    'Thứ Sáu',
    'Thứ Bảy',
  ];
  const dayName = daysOfWeek[date.getDay()];
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');

  return {
    dayLabel: `Giao ${dayName}`,
    dateLabel: `Ngày ${dd}/${mm}`,
  };
}

/**
 * Main Shipping & Promotions Section Component
 */
export const ProductShippingAndPromotions = () => {
  // Destination Address State
  const [shippingAddress, setShippingAddress] = useState(() => {
    try {
      return (
        localStorage.getItem('nexus_destination_address') ||
        'Q. Hải Châu, P. Hải Châu I, Đà Nẵng'
      );
    } catch {
      return 'Q. Hải Châu, P. Hải Châu I, Đà Nẵng';
    }
  });

  // Modal States
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState(false);
  const [selectedVoucherForTerms, setSelectedVoucherForTerms] = useState(null);

  // Saved Vouchers State
  const [savedVoucherIds, setSavedVoucherIds] = useState(() => {
    try {
      const saved = sessionStorage.getItem('nexus_saved_vouchers');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Copied code feedback state
  const [copiedCode, setCopiedCode] = useState(null);

  const deliveryEst = useMemo(() => getEstimatedDelivery(), []);

  // Save Voucher Handler
  const handleToggleSaveVoucher = (voucherId) => {
    setSavedVoucherIds((prev) => {
      let updated;
      if (prev.includes(voucherId)) {
        updated = prev.filter((id) => id !== voucherId);
      } else {
        updated = [...prev, voucherId];
      }
      try {
        sessionStorage.setItem('nexus_saved_vouchers', JSON.stringify(updated));
      } catch {
        // Ignore storage write error
      }
      return updated;
    });
  };

  // Copy Code Handler
  const handleCopyCode = (code) => {
    try {
      navigator.clipboard?.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="space-y-3 pt-1">
      {/* 1. THÔNG TIN VẬN CHUYỂN CARD */}
      <div className="bg-white border border-line rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
        {/* Header with Title and Address Row */}
        <div>
          <h4 className="text-sm font-bold text-ink">Thông tin vận chuyển</h4>
          <div className="flex items-center justify-between gap-2 mt-1.5 text-xs">
            <span className="text-secondary line-clamp-1">
              Giao đến <strong className="text-ink font-semibold">{shippingAddress}</strong>
            </span>
            <button
              type="button"
              onClick={() => setIsAddressModalOpen(true)}
              className="text-[#E46E2E] hover:text-[#ce5e20] font-bold text-xs hover:underline cursor-pointer shrink-0 transition-colors"
            >
              Đổi
            </button>
          </div>
        </div>

        <hr className="border-line/70" />

        {/* Delivery Estimate Row */}
        <div className="flex items-start gap-2.5 text-xs">
          <span className="material-symbols-outlined text-[20px] text-[#E46E2E] shrink-0 mt-0.5">
            local_shipping
          </span>
          <div className="space-y-0.5 leading-snug">
            <div className="font-bold text-ink">{deliveryEst.dayLabel}</div>
            <div className="text-secondary">
              {deliveryEst.dateLabel}:{' '}
              <span className="text-emerald-600 font-bold">Miễn phí</span>{' '}
              <span className="line-through text-neutral-400 text-[11px] ml-1">32.700₫</span>
            </div>
          </div>
        </div>

        <hr className="border-line/70" />

        {/* FreeShip Xtra Banner */}
        <div className="flex items-center gap-2 text-xs text-secondary flex-wrap">
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-extrabold tracking-wider bg-emerald-600 text-white italic uppercase shadow-2xs">
            FREESHIP XTRA
          </span>
          <span className="text-xs text-ink font-medium">
            Freeship 15k đơn từ 45k, Freeship 30k đơn từ 100k
          </span>
          <span
            className="material-symbols-outlined text-[15px] text-neutral-400 hover:text-ink cursor-pointer ml-auto"
            title="Điều kiện áp dụng Freeship Xtra"
          >
            info
          </span>
        </div>
      </div>

      {/* 2. ƯU ĐÃI KHÁC (VOUCHERS) CARD */}
      <div
        onClick={() => setIsVoucherModalOpen(true)}
        className="bg-white border border-line hover:border-[#E46E2E]/40 rounded-xl p-4 sm:p-5 shadow-xs space-y-2 cursor-pointer transition-all group"
      >
        <h4 className="text-sm font-bold text-ink">Ưu đãi khác</h4>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs text-secondary font-medium">
            10 Mã Giảm Giá
          </span>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-md bg-[#FFF8F5] text-[#E46E2E] border border-[#E46E2E]/30 group-hover:bg-[#FFEFE8] transition-colors">
              Giảm 30K
            </span>
            <span className="inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-md bg-[#FFF8F5] text-[#E46E2E] border border-[#E46E2E]/30 group-hover:bg-[#FFEFE8] transition-colors">
              Giảm 25K
            </span>
            <span className="material-symbols-outlined text-[18px] text-secondary group-hover:text-[#E46E2E] transition-colors">
              chevron_right
            </span>
          </div>
        </div>
      </div>

      {/* MODAL 1: MÃ GIẢM GIÁ LIST MODAL */}
      {isVoucherModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
          onClick={() => {
            setIsVoucherModalOpen(false);
            setSelectedVoucherForTerms(null);
          }}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 sm:p-5 border-b border-line">
              <h3 className="text-base sm:text-lg font-bold text-ink">Mã Giảm Giá</h3>
              <button
                type="button"
                onClick={() => {
                  setIsVoucherModalOpen(false);
                  setSelectedVoucherForTerms(null);
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-ink hover:bg-neutral-100 transition-colors cursor-pointer"
                aria-label="Đóng"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="overflow-y-auto p-4 sm:p-5 space-y-3.5 divide-y divide-transparent">
              {PRODUCT_VOUCHERS.map((voucher) => {
                const isSaved = savedVoucherIds.includes(voucher.id);
                return (
                  <div
                    key={voucher.id}
                    className="bg-white border border-line hover:border-[#E46E2E]/50 rounded-xl overflow-hidden flex items-stretch shadow-2xs hover:shadow-xs transition-all relative"
                  >
                    {/* Left Brand Badge (Nexus Orange Theme) */}
                    <div className="w-24 sm:w-28 shrink-0 bg-gradient-to-br from-[#E46E2E] to-[#ce5e20] text-white flex flex-col items-center justify-center p-3 text-center relative select-none">
                      <span className="material-symbols-outlined text-2xl mb-1 text-white/90">
                        local_offer
                      </span>
                      <span className="text-xs font-black tracking-wider uppercase">
                        {voucher.brand}
                      </span>
                      <span className="text-[9px] text-white/80 font-medium">OFFICIAL</span>

                      {/* Ticket notches on the divider */}
                      <span
                        aria-hidden="true"
                        className="absolute -top-1.5 -right-1.5 w-3 h-3 bg-white rounded-full border-b border-l border-line z-10"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-white rounded-full border-t border-l border-line z-10"
                      />
                    </div>

                    {/* Middle Dashed Perforation Line */}
                    <div className="w-0 border-r border-dashed border-line/90 relative" />

                    {/* Right Content */}
                    <div className="flex-1 p-3 sm:p-4 flex flex-col justify-between gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded bg-[#FFF8F5] text-[#E46E2E] border border-[#E46E2E]/25">
                          {voucher.tag}
                        </span>

                        {/* Info Button -> opens conditions modal */}
                        <button
                          type="button"
                          onClick={() => setSelectedVoucherForTerms(voucher)}
                          className="text-neutral-400 hover:text-[#E46E2E] transition-colors p-0.5 cursor-pointer"
                          title="Xem điều kiện"
                        >
                          <span className="material-symbols-outlined text-[17px]">info</span>
                        </button>
                      </div>

                      {/* Title & Subtitle */}
                      <div>
                        <div className="text-sm sm:text-base font-bold text-ink leading-tight">
                          {voucher.title}
                        </div>
                        <div className="text-xs text-secondary mt-0.5">{voucher.subtitle}</div>
                      </div>

                      {/* Expiry & CTA */}
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-100">
                        <span className="text-[11px] text-neutral-400 font-mono">
                          HSD: {voucher.expiry}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleToggleSaveVoucher(voucher.id)}
                          className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            isSaved
                              ? 'bg-neutral-100 text-neutral-500 border border-neutral-200 hover:bg-neutral-200'
                              : 'bg-[#E46E2E] hover:bg-[#ce5e20] text-white shadow-2xs hover:shadow-xs active:scale-95'
                          }`}
                        >
                          {isSaved ? 'Đã lưu' : 'Lưu'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: VOUCHER TERMS & CONDITIONS POPUP */}
      {selectedVoucherForTerms && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-60 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
          onClick={() => setSelectedVoucherForTerms(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with Code and Copy */}
            <div className="p-4 sm:p-5 border-b border-line space-y-3 bg-neutral-50/50">
              <div className="flex items-center justify-between">
                <span className="text-xs text-secondary font-medium">Mã voucher</span>
                <div className="flex items-center gap-1.5 font-mono font-bold text-sm text-ink bg-white px-2.5 py-1 rounded-md border border-line shadow-2xs">
                  <span>{selectedVoucherForTerms.code}</span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(selectedVoucherForTerms.code)}
                    className="text-[#E46E2E] hover:text-[#ce5e20] transition-colors p-0.5 cursor-pointer"
                    title="Sao chép mã"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      {copiedCode === selectedVoucherForTerms.code ? 'check' : 'content_copy'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-secondary">
                <span>Hạn sử dụng</span>
                <span className="font-semibold text-ink">{selectedVoucherForTerms.expiry}</span>
              </div>
            </div>

            {/* Conditions List */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs">
              <h5 className="font-bold text-ink text-sm">Điều kiện áp dụng</h5>
              <ul className="space-y-2 text-secondary leading-relaxed list-disc list-inside">
                {selectedVoucherForTerms.conditions.map((item, idx) => (
                  <li key={idx} className="pl-1">
                    <span className="text-neutral-700">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Footer Back CTA */}
            <div className="p-4 border-t border-line bg-white">
              <button
                type="button"
                onClick={() => setSelectedVoucherForTerms(null)}
                className="w-full py-2.5 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: ĐỊA CHỈ GIAO HÀNG MODAL */}
      {isAddressModalOpen && (
        <ShippingAddressModal
          currentAddress={shippingAddress}
          onClose={() => setIsAddressModalOpen(false)}
          onSelectAddress={(addr) => {
            setShippingAddress(addr);
            try {
              localStorage.setItem('nexus_destination_address', addr);
            } catch {
              // Ignore
            }
            setIsAddressModalOpen(false);
          }}
        />
      )}
    </div>
  );
};

/**
 * Shipping Address Selection Modal Component
 */
const ShippingAddressModal = ({ currentAddress, onClose, onSelectAddress }) => {
  const [addressChoice, setAddressChoice] = useState('saved'); // 'saved' | 'custom'

  const [province, setProvince] = useState('Đà Nẵng');
  const [district, setDistrict] = useState('Hải Châu');
  const [ward, setWard] = useState('Phường Hải Châu I');

  // Handle Province Change
  const handleProvinceChange = (e) => {
    const newProv = e.target.value;
    setProvince(newProv);
    const availableDistricts = Object.keys(VIETNAM_LOCATIONS[newProv] || {});
    const firstDistrict = availableDistricts[0] || '';
    setDistrict(firstDistrict);
    const availableWards = VIETNAM_LOCATIONS[newProv]?.[firstDistrict] || [];
    setWard(availableWards[0] || '');
  };

  // Handle District Change
  const handleDistrictChange = (e) => {
    const newDist = e.target.value;
    setDistrict(newDist);
    const availableWards = VIETNAM_LOCATIONS[province]?.[newDist] || [];
    setWard(availableWards[0] || '');
  };

  // Handle Submit
  const handleConfirm = () => {
    if (addressChoice === 'saved') {
      onSelectAddress(currentAddress);
    } else {
      const formatted = `${ward}, Q. ${district}, ${province}`;
      onSelectAddress(formatted);
    }
  };

  const availableDistricts = Object.keys(VIETNAM_LOCATIONS[province] || {});
  const availableWards = VIETNAM_LOCATIONS[province]?.[district] || [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-line">
          <h3 className="text-base sm:text-lg font-bold text-ink">Địa chỉ giao hàng</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-ink hover:bg-neutral-100 transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto p-4 sm:p-6 space-y-4 text-xs sm:text-sm">
          <p className="text-secondary text-xs leading-relaxed">
            Hãy chọn địa chỉ nhận hàng để được dự báo thời gian giao hàng cùng phí đóng gói, vận
            chuyển một cách chính xác nhất.
          </p>

          {/* Quick Login button (styled like Tiki's top option) */}
          <button
            type="button"
            onClick={() => {
              if (window.nexusNavigate) {
                window.nexusNavigate('/login');
              } else {
                window.history.pushState({}, '', '/login');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 text-amber-900 border border-amber-400/40 font-bold text-xs transition-colors cursor-pointer text-center"
          >
            Đăng nhập để chọn địa chỉ giao hàng
          </button>

          {/* Or Divider */}
          <div className="relative flex items-center justify-center my-2">
            <div className="border-t border-line w-full" />
            <span className="bg-white px-3 text-[11px] text-neutral-400 uppercase tracking-wider absolute">
              hoặc
            </span>
          </div>

          {/* Radio Options */}
          <div className="space-y-3 pt-1">
            {/* Option 1: Saved / Current Address */}
            <label className="flex items-start gap-3 p-3 rounded-xl border border-line hover:border-[#E46E2E]/40 cursor-pointer transition-colors">
              <input
                type="radio"
                name="shipping_destination_option"
                checked={addressChoice === 'saved'}
                onChange={() => setAddressChoice('saved')}
                className="mt-0.5 text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer"
              />
              <div className="text-xs">
                <span className="font-semibold text-ink block">{currentAddress}</span>
                <span className="text-neutral-400 text-[11px]">Địa chỉ giao mặc định</span>
              </div>
            </label>

            {/* Option 2: Choose other custom region */}
            <label className="flex items-start gap-3 p-3 rounded-xl border border-line hover:border-[#E46E2E]/40 cursor-pointer transition-colors">
              <input
                type="radio"
                name="shipping_destination_option"
                checked={addressChoice === 'custom'}
                onChange={() => setAddressChoice('custom')}
                className="mt-0.5 text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer"
              />
              <div className="text-xs w-full">
                <span className="font-semibold text-ink block mb-2">Chọn khu vực giao hàng khác</span>

                {addressChoice === 'custom' && (
                  <div className="space-y-2.5 mt-3 pt-2 border-t border-line/60">
                    {/* Province Select */}
                    <div className="space-y-1">
                      <label className="text-[11px] text-secondary font-medium block">
                        Tỉnh/Thành phố
                      </label>
                      <select
                        value={province}
                        onChange={handleProvinceChange}
                        className="w-full bg-[#f4f4f0] border border-line rounded-lg px-3 py-2 text-xs text-ink focus:outline-hidden focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] cursor-pointer"
                      >
                        {Object.keys(VIETNAM_LOCATIONS).map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* District Select */}
                    <div className="space-y-1">
                      <label className="text-[11px] text-secondary font-medium block">
                        Quận/Huyện
                      </label>
                      <select
                        value={district}
                        onChange={handleDistrictChange}
                        className="w-full bg-[#f4f4f0] border border-line rounded-lg px-3 py-2 text-xs text-ink focus:outline-hidden focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] cursor-pointer"
                      >
                        {availableDistricts.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Ward Select */}
                    <div className="space-y-1">
                      <label className="text-[11px] text-secondary font-medium block">
                        Phường/Xã
                      </label>
                      <select
                        value={ward}
                        onChange={(e) => setWard(e.target.value)}
                        className="w-full bg-[#f4f4f0] border border-line rounded-lg px-3 py-2 text-xs text-ink focus:outline-hidden focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] cursor-pointer"
                      >
                        {availableWards.map((w) => (
                          <option key={w} value={w}>
                            {w}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </label>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="p-4 sm:p-5 border-t border-line bg-white">
          <button
            type="button"
            onClick={handleConfirm}
            className="w-full py-3.5 px-6 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] active:scale-[0.99] text-white font-bold text-xs sm:text-sm uppercase tracking-wider transition-all shadow-sm hover:shadow cursor-pointer"
          >
            GIAO ĐẾN ĐỊA CHỈ NÀY
          </button>
        </div>
      </div>
    </div>
  );
};
