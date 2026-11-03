import React, { useState, useEffect, useMemo, useRef } from 'react';
import { getUserProfile, getStoredAuthUser } from '../../api/user';

// Vietnam Administrative Regions Data for Address Selector
export const VIETNAM_LOCATIONS = {
  'TP. Hồ Chí Minh': {
    'Quận 5': [
      'Phường 2',
      'Phường 1',
      'Phường 3',
      'Phường 4',
      'Phường 5',
      'Phường 6',
      'Phường 7',
      'Phường 8',
      'Phường 9',
      'Phường 10',
    ],
    'Quận 1': [
      'Phường Bến Nghé',
      'Phường Bến Thành',
      'Phường Đa Kao',
      'Phường Tân Định',
      'Phường Nguyễn Thái Bình',
      'Phường Cầu Ông Lãnh',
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
    'Tây Hồ': ['Phường Quảng An', 'Phường Yên Phụ', 'Phường Bưởi', 'Phường Xuân La'],
  },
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
 * Format estimated delivery date (2-3 business days ahead)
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
 * Helper to calculate whether a dropdown should flip upwards when space below is insufficient
 */
export function calculateDropdownPlacement(anchorEl, estimatedHeight = 280) {
  if (!anchorEl || typeof window === 'undefined') return 'bottom';
  const rect = anchorEl.getBoundingClientRect();
  const spaceBelow = window.innerHeight - rect.bottom;
  const spaceAbove = rect.top;

  if (spaceBelow < estimatedHeight && spaceAbove > spaceBelow) {
    return 'top';
  }
  return 'bottom';
}

/**
 * Helper to resolve the user's default address from DB/Profile
 */
export function resolveUserDbDefaultAddress(profile, authUser) {
  const isKhanh =
    authUser?.name?.toLowerCase().includes('khánh') ||
    profile?.fullName?.toLowerCase().includes('khánh') ||
    authUser?.email?.toLowerCase().includes('khanh');

  if (isKhanh) {
    return {
      id: 'addr-khanh-home',
      tag: 'Nhà riêng (Mai Văn Khánh)',
      recipientName: 'Mai Văn Khánh',
      fullAddress: '123 Nguyễn Trãi, Phường 2, Quận 5, TP. Hồ Chí Minh',
      isDefault: true,
    };
  }

  const addresses = profile?.addresses || [];
  const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0];

  if (defaultAddr) {
    const parts = [
      defaultAddr.street || defaultAddr.addressLine,
      defaultAddr.ward,
      defaultAddr.district,
      defaultAddr.city,
    ].filter(Boolean);
    return {
      id: defaultAddr.id || 'addr-default',
      tag: defaultAddr.title || defaultAddr.label || 'Địa chỉ mặc định',
      recipientName: defaultAddr.recipientName || profile?.fullName,
      fullAddress: parts.join(', '),
      isDefault: true,
    };
  }

  if (profile?.residences || profile?.address) {
    return {
      id: 'addr-residence',
      tag: 'Địa chỉ mặc định',
      fullAddress: profile.residences || profile.address,
      isDefault: true,
    };
  }

  return {
    id: 'addr-fallback',
    tag: 'Nhà riêng',
    fullAddress: '123 Nguyễn Trãi, Phường 2, Quận 5, TP. Hồ Chí Minh',
    isDefault: true,
  };
}

/**
 * Initial address resolver for synchronous state initialization
 */
function getInitialUserAddress() {
  try {
    const custom = localStorage.getItem('nexus_destination_address');
    if (custom) return custom;

    const authUser = getStoredAuthUser();
    const isKhanh =
      authUser?.name?.toLowerCase().includes('khánh') ||
      authUser?.email?.toLowerCase().includes('khanh');

    if (isKhanh) {
      return '123 Nguyễn Trãi, Phường 2, Quận 5, TP. Hồ Chí Minh';
    }

    const sessProfile =
      sessionStorage.getItem('nexus_user_profile') ||
      localStorage.getItem('nexus_user_profile');
    if (sessProfile) {
      const parsed = JSON.parse(sessProfile);
      if (parsed.addresses?.[0]) {
        const def = parsed.addresses.find((a) => a.isDefault) || parsed.addresses[0];
        const parts = [def.street || def.addressLine, def.ward, def.district, def.city].filter(
          Boolean
        );
        if (parts.length > 0) return parts.join(', ');
      }
      if (parsed.address || parsed.residences) {
        return parsed.address || parsed.residences;
      }
    }
  } catch {
    // ignore
  }

  return '123 Nguyễn Trãi, Phường 2, Quận 5, TP. Hồ Chí Minh';
}

/**
 * Custom Redesigned Select Dropdown Component
 * Replaces native OS <select> with a sleek Nexus popover list that flips up if overflowed.
 */
export const CustomSelectDropdown = ({
  label,
  value,
  options = [],
  placeholder = 'Vui lòng chọn',
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const dropdownRef = useRef(null);
  const menuRef = useRef(null);

  const updatePlacement = () => {
    if (!dropdownRef.current) return;
    const placement = calculateDropdownPlacement(dropdownRef.current, 220);
    setOpenUpward(placement === 'top');
  };

  const handleToggle = () => {
    if (!isOpen) {
      updatePlacement();
    }
    setIsOpen((prev) => !prev);
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen) {
      updatePlacement();
      window.addEventListener('resize', updatePlacement);
      window.addEventListener('scroll', updatePlacement, true);
      return () => {
        window.removeEventListener('resize', updatePlacement);
        window.removeEventListener('scroll', updatePlacement, true);
      };
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  return (
    <div className="space-y-1 relative" ref={dropdownRef}>
      {label && (
        <label className="text-[11px] text-secondary font-medium block">
          {label}
        </label>
      )}

      {/* Trigger Button */}
      <button
        type="button"
        onClick={handleToggle}
        className={`w-full bg-[#FAF9F5] hover:bg-white border rounded-xl px-3.5 py-2.5 text-xs text-left font-medium flex items-center justify-between transition-all cursor-pointer ${
          isOpen
            ? 'border-[#E46E2E] ring-1 ring-[#E46E2E] bg-white shadow-xs'
            : 'border-[#E5E5E0] hover:border-[#E46E2E]/60 text-ink'
        }`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className={value ? 'text-ink font-semibold' : 'text-neutral-400'}>
          {value || placeholder}
        </span>
        <span
          className={`material-symbols-outlined text-[18px] text-neutral-400 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-[#E46E2E]' : ''
          }`}
        >
          expand_more
        </span>
      </button>

      {/* Dropdown Menu Popover */}
      {isOpen && (
        <div
          ref={menuRef}
          role="listbox"
          data-placement={openUpward ? 'top' : 'bottom'}
          className={`absolute z-50 left-0 right-0 bg-white border border-[#E5E5E0] rounded-xl shadow-lg max-h-52 overflow-y-auto p-1.5 space-y-0.5 animate-in fade-in zoom-in-95 duration-100 ${
            openUpward
              ? 'bottom-full mb-1.5 origin-bottom shadow-[-0_4px_20px_rgba(0,0,0,0.12)]'
              : 'top-full mt-1.5 origin-top shadow-lg'
          }`}
        >
          {options.map((opt) => {
            const isSelected = opt === value;
            return (
              <button
                key={opt}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt);
                  setIsOpen(false);
                }}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between cursor-pointer ${
                  isSelected
                    ? 'bg-[#FFF8F5] text-[#E46E2E] font-bold'
                    : 'text-neutral-700 hover:bg-[#FAF9F5] hover:text-ink font-medium'
                }`}
              >
                <span>{opt}</span>
                {isSelected && (
                  <span className="material-symbols-outlined text-[16px] text-[#E46E2E]">
                    check
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

/**
 * Dropdown component for Shipping Address (Anchor inside Shipping Card, No full-screen popup modal)
 */
export const ShippingAddressDropdown = ({
  currentAddress,
  userDbAddress,
  placement = 'bottom',
  onClose,
  onSelectAddress,
}) => {
  const [addressChoice, setAddressChoice] = useState('saved'); // 'saved' | 'custom'

  const [province, setProvince] = useState('TP. Hồ Chí Minh');
  const [district, setDistrict] = useState('Quận 5');
  const [ward, setWard] = useState('Phường 2');

  const handleProvinceChange = (newProv) => {
    setProvince(newProv);
    const availableDistricts = Object.keys(VIETNAM_LOCATIONS[newProv] || {});
    const firstDistrict = availableDistricts[0] || '';
    setDistrict(firstDistrict);
    const availableWards = VIETNAM_LOCATIONS[newProv]?.[firstDistrict] || [];
    setWard(availableWards[0] || '');
  };

  const handleDistrictChange = (newDist) => {
    setDistrict(newDist);
    const availableWards = VIETNAM_LOCATIONS[province]?.[newDist] || [];
    setWard(availableWards[0] || '');
  };

  const handleConfirm = () => {
    if (addressChoice === 'saved') {
      onSelectAddress(userDbAddress?.fullAddress || currentAddress);
    } else {
      const formatted = `${ward}, ${district}, ${province}`;
      onSelectAddress(formatted);
    }
  };

  const availableDistricts = Object.keys(VIETNAM_LOCATIONS[province] || {});
  const availableWards = VIETNAM_LOCATIONS[province]?.[district] || [];

  return (
    <div
      role="dialog"
      aria-label="Địa chỉ giao hàng"
      data-placement={placement}
      className={`absolute z-40 right-0 w-[calc(100vw-2.5rem)] sm:w-96 max-w-md bg-white border border-[#E5E5E0] rounded-2xl shadow-2xl p-4 sm:p-5 space-y-3.5 animate-in fade-in zoom-in-95 duration-150 ${
        placement === 'top'
          ? 'bottom-full mb-2 origin-bottom-right shadow-[-0_8px_30px_rgba(0,0,0,0.15)]'
          : 'top-full mt-2 origin-top-right shadow-2xl'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-line">
        <h3 className="text-sm sm:text-base font-bold text-ink">Địa chỉ giao hàng</h3>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-full flex items-center justify-center text-neutral-400 hover:text-ink hover:bg-neutral-100 transition-colors cursor-pointer"
          aria-label="Đóng"
        >
          <span className="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>

      {/* Content */}
      <div className="space-y-3 text-xs sm:text-sm">
        <p className="text-secondary text-xs leading-relaxed">
          Hãy chọn địa chỉ nhận hàng để được dự báo thời gian giao hàng cùng phí đóng gói, vận
          chuyển một cách chính xác nhất.
        </p>

        {/* Radio Options */}
        <div className="space-y-2.5 pt-1">
          {/* Option 1: Saved Default Address from User DB */}
          <label className="flex items-start gap-3 p-3 rounded-xl border border-line hover:border-[#E46E2E]/50 cursor-pointer transition-colors bg-white shadow-2xs">
            <input
              type="radio"
              name="shipping_destination_option"
              checked={addressChoice === 'saved'}
              onChange={() => setAddressChoice('saved')}
              className="mt-0.5 text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer"
            />
            <div className="text-xs space-y-0.5">
              <span className="font-bold text-ink block text-[13px] leading-snug">
                {userDbAddress?.fullAddress || currentAddress}
              </span>
              <span className="text-[#E46E2E] text-[11px] font-semibold flex items-center gap-1">
                <span className="material-symbols-outlined text-[13px]">verified</span>
                Địa chỉ giao mặc định {userDbAddress?.tag ? `(${userDbAddress.tag})` : ''}
              </span>
            </div>
          </label>

          {/* Option 2: Choose other custom region with redesigned dropdowns */}
          <label className="flex items-start gap-3 p-3 rounded-xl border border-line hover:border-[#E46E2E]/50 cursor-pointer transition-colors bg-white shadow-2xs">
            <input
              type="radio"
              name="shipping_destination_option"
              checked={addressChoice === 'custom'}
              onChange={() => setAddressChoice('custom')}
              className="mt-0.5 text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer"
            />
            <div className="text-xs w-full">
              <span className="font-bold text-ink block text-[13px] mb-1">
                Chọn khu vực giao hàng khác
              </span>

              {addressChoice === 'custom' && (
                <div
                  className="space-y-2.5 mt-2.5 pt-2.5 border-t border-line/60 animate-in fade-in duration-150"
                  onClick={(e) => e.stopPropagation()}
                >
                  <CustomSelectDropdown
                    label="Tỉnh/Thành phố"
                    value={province}
                    options={Object.keys(VIETNAM_LOCATIONS)}
                    onChange={handleProvinceChange}
                  />

                  <CustomSelectDropdown
                    label="Quận/Huyện"
                    value={district}
                    options={availableDistricts}
                    onChange={handleDistrictChange}
                  />

                  <CustomSelectDropdown
                    label="Phường/Xã"
                    value={ward}
                    options={availableWards}
                    onChange={(newWard) => setWard(newWard)}
                  />
                </div>
              )}
            </div>
          </label>
        </div>
      </div>

      {/* Footer CTA */}
      <div className="pt-2 border-t border-line bg-white">
        <button
          type="button"
          onClick={handleConfirm}
          className="w-full py-3 px-5 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] active:scale-[0.99] text-white font-bold text-xs uppercase tracking-wider transition-all shadow-sm hover:shadow cursor-pointer"
        >
          GIAO ĐẾN ĐỊA CHỈ NÀY
        </button>
      </div>
    </div>
  );
};

/**
 * Dropdown component for Freeship Promotion Details (Anchor right next to ⓘ, No full-screen popup modal)
 */
export const FreeshipDropdown = ({ placement = 'bottom', onClose }) => {
  return (
    <div
      role="dialog"
      aria-label="Khuyến mãi vận chuyển"
      data-placement={placement}
      className={`absolute z-40 right-0 w-[calc(100vw-2.5rem)] sm:w-88 md:w-96 max-w-sm sm:max-w-md bg-white border border-[#E5E5E0] rounded-2xl shadow-2xl p-4 sm:p-5 space-y-3.5 animate-in fade-in zoom-in-95 duration-150 ${
        placement === 'top'
          ? 'bottom-full mb-3 origin-bottom-right shadow-[-0_8px_30px_rgba(0,0,0,0.15)]'
          : 'top-full mt-3 origin-top-right shadow-2xl'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Pointer Notch */}
      <div
        className={`absolute right-2.5 w-3 h-3 bg-white border-l border-t border-[#E5E5E0] transform rotate-45 ${
          placement === 'top'
            ? '-bottom-1.5 border-l-0 border-t-0 border-r border-b'
            : '-top-1.5'
        }`}
      />

      {/* Header */}
      <div className="flex items-center justify-between pb-2 border-b border-line">
        <h3 className="text-sm sm:text-base font-bold text-ink">Khuyến mãi vận chuyển</h3>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-full flex items-center justify-center text-neutral-400 hover:text-ink hover:bg-neutral-100 transition-colors cursor-pointer"
          aria-label="Đóng"
        >
          <span className="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>

      {/* Body */}
      <div className="space-y-3 text-xs">
        {/* Section 1: Sản phẩm thông thường */}
        <div className="space-y-1">
          <h4 className="font-bold text-ink text-xs sm:text-sm">
            Sản phẩm thông thường
          </h4>
          <ul className="space-y-1 text-secondary list-disc list-inside text-xs leading-relaxed">
            <li className="pl-1">
              <span>Giảm 100% tối đa 10k cho đơn 45k</span>
            </li>
            <li className="pl-1">
              <span>Giảm 100% tối đa 25k cho đơn 100k</span>
            </li>
          </ul>
        </div>

        {/* Section 2: Sản phẩm có nhãn FREESHIP XTRA */}
        <div className="space-y-1 pt-2 border-t border-line/60">
          <div className="font-bold text-ink text-xs sm:text-sm flex items-center gap-1.5 flex-wrap">
            <span>Sản phẩm có nhãn</span>
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-extrabold tracking-wider bg-emerald-600 text-white italic uppercase shadow-2xs">
              FREESHIP XTRA
            </span>
          </div>
          <ul className="space-y-1 text-secondary list-disc list-inside text-xs leading-relaxed">
            <li className="pl-1">
              <span>Giảm 100% tối đa 15k cho đơn 45k</span>
            </li>
            <li className="pl-1">
              <span>Giảm 100% tối đa 30k cho đơn 100k</span>
            </li>
            <li className="pl-1">
              <span>Giảm 100% tối đa 70k cho đơn 200k</span>
            </li>
          </ul>
        </div>
      </div>

      {/* Footer Action */}
      <div className="pt-2 border-t border-line">
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] active:scale-[0.99] text-white font-bold text-xs sm:text-sm uppercase tracking-wider transition-all shadow-sm hover:shadow cursor-pointer"
        >
          Đã hiểu
        </button>
      </div>
    </div>
  );
};

/**
 * Main Shipping & Promotions Section Component
 */
export const ProductShippingAndPromotions = () => {
  // Destination Address State
  const [shippingAddress, setShippingAddress] = useState(getInitialUserAddress);

  // User DB Default Address State
  const [userDbAddress, setUserDbAddress] = useState(() =>
    resolveUserDbDefaultAddress(null, getStoredAuthUser())
  );

  // Dropdown States for Shipping Info Section (No full-screen popup modals!)
  const [isAddressDropdownOpen, setIsAddressDropdownOpen] = useState(false);
  const [addressPlacement, setAddressPlacement] = useState('bottom');
  const addressAnchorRef = useRef(null);

  const [isFreeshipDropdownOpen, setIsFreeshipDropdownOpen] = useState(false);
  const [freeshipPlacement, setFreeshipPlacement] = useState('bottom');
  const freeshipAnchorRef = useRef(null);

  // Modal States for Other Promotions (Vouchers)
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

  // Fetch real user profile from DB/API on mount
  useEffect(() => {
    let isMounted = true;
    getUserProfile()
      .then((res) => {
        if (!isMounted) return;
        const profile = res?.data;
        const authUser = getStoredAuthUser();
        const resolved = resolveUserDbDefaultAddress(profile, authUser);
        setUserDbAddress(resolved);

        const storedCustom = localStorage.getItem('nexus_destination_address');
        if (!storedCustom && resolved.fullAddress) {
          setShippingAddress(resolved.fullAddress);
        }
      })
      .catch(() => {
        // Fallback already populated
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // Toggle Address Dropdown with auto-flip
  const handleToggleAddressDropdown = () => {
    if (!isAddressDropdownOpen) {
      setAddressPlacement(calculateDropdownPlacement(addressAnchorRef.current, 380));
      setIsFreeshipDropdownOpen(false);
    }
    setIsAddressDropdownOpen((prev) => !prev);
  };

  // Toggle Freeship Dropdown with auto-flip
  const handleToggleFreeshipDropdown = () => {
    if (!isFreeshipDropdownOpen) {
      setFreeshipPlacement(calculateDropdownPlacement(freeshipAnchorRef.current, 300));
      setIsAddressDropdownOpen(false);
    }
    setIsFreeshipDropdownOpen((prev) => !prev);
  };

  // Close dropdowns on outside click or Escape
  useEffect(() => {
    const handleDocumentClick = (e) => {
      if (
        addressAnchorRef.current &&
        !addressAnchorRef.current.contains(e.target)
      ) {
        setIsAddressDropdownOpen(false);
      }
      if (
        freeshipAnchorRef.current &&
        !freeshipAnchorRef.current.contains(e.target)
      ) {
        setIsFreeshipDropdownOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsAddressDropdownOpen(false);
        setIsFreeshipDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleDocumentClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleDocumentClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Update dropdown placements on scroll/resize
  useEffect(() => {
    if (isAddressDropdownOpen || isFreeshipDropdownOpen) {
      const handleReposition = () => {
        if (isAddressDropdownOpen && addressAnchorRef.current) {
          setAddressPlacement(calculateDropdownPlacement(addressAnchorRef.current, 380));
        }
        if (isFreeshipDropdownOpen && freeshipAnchorRef.current) {
          setFreeshipPlacement(calculateDropdownPlacement(freeshipAnchorRef.current, 300));
        }
      };
      window.addEventListener('resize', handleReposition);
      window.addEventListener('scroll', handleReposition, true);
      return () => {
        window.removeEventListener('resize', handleReposition);
        window.removeEventListener('scroll', handleReposition, true);
      };
    }
  }, [isAddressDropdownOpen, isFreeshipDropdownOpen]);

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
      {/* 1. THÔNG TIN VẬN CHUYỂN CARD (Anchors dropdowns directly, No full-screen popup modals) */}
      <div className="bg-white border border-line rounded-xl p-4 sm:p-5 shadow-xs space-y-3 relative">
        {/* Header with Title and Address Row */}
        <div>
          <h4 className="text-sm font-bold text-ink">Thông tin vận chuyển</h4>
          <div className="flex items-center justify-between gap-2 mt-1.5 text-xs relative">
            <span className="text-secondary line-clamp-1">
              Giao đến <strong className="text-ink font-semibold">{shippingAddress}</strong>
            </span>

            {/* Address Dropdown Anchor */}
            <div className="relative shrink-0" ref={addressAnchorRef}>
              <button
                type="button"
                onClick={handleToggleAddressDropdown}
                className="text-[#E46E2E] hover:text-[#ce5e20] font-bold text-xs hover:underline cursor-pointer shrink-0 transition-colors"
                aria-expanded={isAddressDropdownOpen}
              >
                {isAddressDropdownOpen ? 'Đóng' : 'Đổi'}
              </button>

              {/* DROPDOWN: ĐỊA CHỈ GIAO HÀNG (No Backdrop, Flips Upwards If Space Below Constrained) */}
              {isAddressDropdownOpen && (
                <ShippingAddressDropdown
                  currentAddress={shippingAddress}
                  userDbAddress={userDbAddress}
                  placement={addressPlacement}
                  onClose={() => setIsAddressDropdownOpen(false)}
                  onSelectAddress={(addr) => {
                    setShippingAddress(addr);
                    try {
                      localStorage.setItem('nexus_destination_address', addr);
                    } catch {
                      // Ignore
                    }
                    setIsAddressDropdownOpen(false);
                  }}
                />
              )}
            </div>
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

        {/* FreeShip Xtra Banner with interactive info dropdown */}
        <div className="flex items-center gap-2 text-xs text-secondary flex-wrap relative">
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-extrabold tracking-wider bg-emerald-600 text-white italic uppercase shadow-2xs">
            FREESHIP XTRA
          </span>
          <span className="text-xs text-ink font-medium">
            Freeship 15k đơn từ 45k, Freeship 30k đơn từ 100k
          </span>

          {/* Freeship Dropdown Anchor */}
          <div className="relative ml-auto shrink-0" ref={freeshipAnchorRef}>
            <button
              type="button"
              onClick={handleToggleFreeshipDropdown}
              className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                isFreeshipDropdownOpen
                  ? 'text-[#E46E2E] bg-[#FFF8F5]'
                  : 'text-neutral-400 hover:text-[#E46E2E]'
              }`}
              title="Xem chi tiết khuyến mãi vận chuyển"
              aria-label="Xem chi tiết khuyến mãi vận chuyển"
              aria-expanded={isFreeshipDropdownOpen}
            >
              <span className="material-symbols-outlined text-[16px]">info</span>
            </button>

            {/* DROPDOWN: KHUYẾN MÃI VẬN CHUYỂN (No Backdrop, Notch Pointer, Flips Upwards If Constrained) */}
            {isFreeshipDropdownOpen && (
              <FreeshipDropdown
                placement={freeshipPlacement}
                onClose={() => setIsFreeshipDropdownOpen(false)}
              />
            )}
          </div>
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

      {/* 3. DỊCH VỤ BỔ SUNG CARD */}
      <div className="bg-white border border-line hover:border-[#E46E2E]/40 rounded-xl p-4 sm:p-5 shadow-xs flex items-center justify-between gap-3 cursor-pointer transition-all group">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#E46E2E] to-[#ce5e20] text-white flex items-center justify-center shrink-0 shadow-2xs">
            <span className="material-symbols-outlined text-[18px]">credit_card</span>
          </div>
          <div className="text-xs">
            <span className="text-neutral-400 text-[11px] block font-medium">Dịch vụ bổ sung</span>
            <span className="font-bold text-ink group-hover:text-[#E46E2E] transition-colors">
              Ưu đãi đến 600k với thẻ NexusCard
            </span>
          </div>
        </div>
        <span className="material-symbols-outlined text-[18px] text-neutral-400 group-hover:text-[#E46E2E] transition-colors">
          chevron_right
        </span>
      </div>

      {/* MODAL 1: MÃ GIẢM GIÁ LIST MODAL (From 'Ưu đãi khác') */}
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
    </div>
  );
};
