import { useState } from 'react';
import { CarrierMapModal } from './CarrierMapModal';
import { Card, Badge, Button } from '../ui';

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
      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-surface-container-high">
          <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-primary">local_shipping</span>
            <span>Đơn vị & Nhân viên giao hàng</span>
          </h3>
          <Badge variant="outline" className="text-xs font-semibold">
            {carrier.provider || 'GHTK / Viettel Post'}
          </Badge>
        </div>

        <div className="space-y-3 text-xs sm:text-sm">
          <div className="flex justify-between items-center py-1 border-b border-surface-container-high">
            <span className="text-secondary">Dịch vụ giao vận</span>
            <span className="font-semibold text-on-surface">{carrier.fullName || 'Giao hàng tiêu chuẩn'}</span>
          </div>

          <div className="flex justify-between items-center py-1 border-b border-surface-container-high">
            <span className="text-secondary">Nhân viên phụ trách</span>
            <span className="font-semibold text-on-surface">
              {driver.name} {driver.badge ? `(${driver.badge})` : ''}
            </span>
          </div>

          <div className="flex justify-between items-center py-1 border-b border-surface-container-high">
            <span className="text-secondary">Phương tiện di chuyển</span>
            <span className="font-semibold text-on-surface tabular-nums">
              {driver.vehicle || 'Xe chuyên dụng'}
            </span>
          </div>

          <div className="flex justify-between items-center py-1">
            <span className="text-secondary">Niêm phong an toàn</span>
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
          <span>Xem bản đồ hành trình giao vận</span>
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
