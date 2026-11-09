import { useState } from 'react';
import { CarrierMapModal } from './CarrierMapModal';
import { CENTRAL_WAREHOUSE } from '../../api/shipping';
import { Card, Badge, Button } from '../ui';

export const CarrierSecurityCard = ({ carrier = {} }) => {
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);

  const driver = carrier.driver || {
    name: 'Bưu tá Giao Hàng Nhanh',
    badge: 'GHN Express',
    phone: '1900 636677',
    vehicle: 'Xe giao nhận chuyên dụng GHN',
    tamperSeal: 'Niêm phong bảo chứng NEXUS',
  };

  const warehouseDisplay = carrier.warehouse || CENTRAL_WAREHOUSE.fullDisplay;
  const trackingCodeDisplay = carrier.trackingCode || 'Chưa tạo vận đơn';

  return (
    <>
      <Card className="p-6 space-y-4 font-sans">
        <div className="flex items-center justify-between pb-3 border-b border-surface-container-high">
          <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-primary">local_shipping</span>
            <span>Đơn vị &amp; Vận đơn GHN</span>
          </h3>
          <Badge variant="outline" className="text-xs font-semibold bg-orange-50 text-[#E46E2E] border-orange-200">
            {carrier.provider || 'GHN Express'}
          </Badge>
        </div>

        <div className="space-y-3 text-xs sm:text-sm">
          <div className="flex justify-between items-center py-1 border-b border-surface-container-high gap-3">
            <span className="text-secondary shrink-0">Đơn vị vận chuyển</span>
            <span className="font-semibold text-on-surface text-right">
              {carrier.fullName || 'Giao Hàng Nhanh (GHN Express)'}
            </span>
          </div>

          <div className="flex justify-between items-center py-1 border-b border-surface-container-high gap-3">
            <span className="text-secondary shrink-0">Mã vận đơn GHN</span>
            <span className="font-mono font-bold text-[#E46E2E] text-right">
              {trackingCodeDisplay}
            </span>
          </div>

          <div className="flex justify-between items-start py-1 border-b border-surface-container-high gap-3">
            <span className="text-secondary shrink-0">Kho xuất phát</span>
            <span className="font-medium text-on-surface text-right leading-snug">
              {warehouseDisplay}
            </span>
          </div>

          <div className="flex justify-between items-center py-1 border-b border-surface-container-high gap-3">
            <span className="text-secondary shrink-0">Nhân viên phụ trách</span>
            <span className="font-semibold text-on-surface text-right">
              {driver.name} {driver.badge ? `(${driver.badge})` : ''}
            </span>
          </div>

          <div className="flex justify-between items-center py-1">
            <span className="text-secondary shrink-0">Niêm phong an toàn</span>
            <span className="font-semibold text-emerald-700 flex items-center gap-1">
              <span className="material-symbols-outlined text-sm text-emerald-600">verified</span>
              <span>{driver.tamperSeal}</span>
            </span>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => setIsMapModalOpen(true)}
          className="w-full mt-2 py-2.5 px-4 bg-surface text-xs font-bold text-on-surface flex items-center justify-center gap-2"
        >
          <span className="material-symbols-outlined text-base text-primary">map</span>
          <span>Xem bản đồ hành trình GHN</span>
        </Button>
      </Card>

      <CarrierMapModal
        isOpen={isMapModalOpen}
        onClose={() => setIsMapModalOpen(false)}
        carrier={carrier}
      />
    </>
  );
};
