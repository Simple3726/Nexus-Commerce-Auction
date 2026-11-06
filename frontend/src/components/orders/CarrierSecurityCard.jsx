import { useState } from 'react';
import { CarrierMapModal } from './CarrierMapModal';

export const CarrierSecurityCard = ({ carrier = {} }) => {
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);

  const driver = carrier.driver || {
    name: 'Nhân viên giao nhận đối tác',
    badge: 'NEXUS Courier',
    vehicle: 'Xe giao nhận chuyên dụng',
    tamperSeal: 'Niêm phong NEXUS Authentic',
  };

  return (
    <>
      <div className="bg-white border border-[#E5E5E0] rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0]">
          <h3 className="text-base font-bold text-[#222222] flex items-center gap-2">
            <span className="material-symbols-outlined text-[#E46E2E]">local_shipping</span>
            <span>Đơn vị & Nhân viên giao hàng</span>
          </h3>
          <span className="text-xs text-[#71717A] font-semibold bg-[#FAF9F5] px-2 py-0.5 rounded-md border border-[#E5E5E0]">
            {carrier.provider || 'GHTK / Viettel Post'}
          </span>
        </div>

        <div className="space-y-3 text-xs sm:text-sm">
          <div className="flex justify-between items-center py-1 border-b border-[#E5E5E0]">
            <span className="text-[#71717A]">Dịch vụ giao vận</span>
            <span className="font-semibold text-[#222222]">{carrier.fullName || 'Giao hàng tiêu chuẩn'}</span>
          </div>

          <div className="flex justify-between items-center py-1 border-b border-[#E5E5E0]">
            <span className="text-[#71717A]">Nhân viên phụ trách</span>
            <span className="font-semibold text-[#222222]">
              {driver.name} {driver.badge ? `(${driver.badge})` : ''}
            </span>
          </div>

          <div className="flex justify-between items-center py-1 border-b border-[#E5E5E0]">
            <span className="text-[#71717A]">Phương tiện di chuyển</span>
            <span className="font-semibold text-[#222222] tabular-nums">
              {driver.vehicle || 'Xe chuyên dụng'}
            </span>
          </div>

          <div className="flex justify-between items-center py-1">
            <span className="text-[#71717A]">Niêm phong an toàn</span>
            <span className="font-semibold text-emerald-700 flex items-center gap-1">
              <span className="material-symbols-outlined text-sm text-emerald-600">verified</span>
              <span>{driver.tamperSeal}</span>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsMapModalOpen(true)}
          className="w-full mt-2 py-2.5 px-4 bg-[#FAF9F5] border border-[#E5E5E0] hover:bg-neutral-100 rounded-xl text-xs font-bold text-[#222222] transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
        >
          <span className="material-symbols-outlined text-base text-[#E46E2E]">map</span>
          <span>Xem bản đồ hành trình giao vận</span>
        </button>
      </div>

      <CarrierMapModal
        isOpen={isMapModalOpen}
        onClose={() => setIsMapModalOpen(false)}
        carrier={carrier}
      />
    </>
  );
};
