import { useState } from 'react';
import { CarrierMapModal } from './CarrierMapModal';
import { CENTRAL_WAREHOUSE } from '../../api/shipping';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardFooter,
  Badge,
  Button,
  Separator,
} from '../ui';

export const OrderInvoiceCard = ({ order = {} }) => {
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);

  const destination = order.destination || {};
  const carrier = order.carrier || {};

  const addressLines =
    Array.isArray(destination.addressLines) && destination.addressLines.length > 0
      ? destination.addressLines
      : [destination.address || 'Địa chỉ giao hàng tiêu chuẩn'].filter(Boolean);

  const warehouseDisplay = carrier.warehouse || CENTRAL_WAREHOUSE.fullDisplay;
  const trackingCodeDisplay = carrier.trackingCode || 'Chưa tạo vận đơn';
  const carrierName = carrier.fullName || 'Giao Hàng Nhanh (GHN Express)';
  const canViewJourney =
    order.status !== 'PENDING_PAYMENT' && order.status !== 'CANCELLED';

  return (
    <>
      <Card className="font-sans overflow-hidden border-line shadow-sm bg-white">
        <CardHeader className="bg-[#E46E2E] text-white rounded-b-2xl border-b-0 py-4 px-5 md:px-6">
          <CardTitle className="flex items-center gap-2 text-base font-bold text-white">
            <span className="material-symbols-outlined text-white text-[20px]">
              local_shipping
            </span>
            <span>Giao nhận &amp; Địa chỉ nhận hàng</span>
          </CardTitle>
          <Badge
            variant="outline"
            className="w-fit bg-white/15 text-white border-white/25"
          >
            {carrier.provider || 'GHN Express'}
          </Badge>
        </CardHeader>

        <CardContent className="space-y-5 text-xs sm:text-sm">
          {/* Địa chỉ nhận hàng */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[#E46E2E] text-[18px]">
                  location_on
                </span>
                <span>Địa chỉ nhận hàng</span>
              </span>
              <Badge
                variant="warm"
                className="text-[11px]"
              >
                {destination.verifiedBadge || 'Địa chỉ xác thực'}
              </Badge>
            </div>

            <div className="rounded-xl bg-brand-light/60 border border-outline-variant/60 p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-on-surface text-sm">
                  {destination.recipientName || 'Khách hàng'}
                </span>
                {destination.collectorTier && (
                  <span className="text-[11px] text-[#E46E2E] font-medium shrink-0">
                    {destination.collectorTier}
                  </span>
                )}
              </div>

              {destination.phone && (
                <p className="text-on-surface font-medium tabular-nums flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px] text-[#E46E2E]">
                    call
                  </span>
                  <span>{destination.phone}</span>
                </p>
              )}

              <div className="leading-relaxed text-secondary space-y-0.5 pt-0.5">
                {addressLines.map((line, idx) => (
                  <p key={idx}>{line}</p>
                ))}
              </div>
            </div>
          </div>

          <Separator className="bg-line" />

          {/* Thông tin đơn vị giao nhận */}
          <div className="space-y-2.5 text-xs sm:text-sm">
            <p className="font-bold text-[#E46E2E] text-xs uppercase tracking-wide">
              Đơn vị giao nhận
            </p>

            <div className="flex justify-between items-center py-1 gap-3">
              <span className="text-secondary shrink-0">Đơn vị vận chuyển</span>
              <span className="font-semibold text-on-surface text-right">{carrierName}</span>
            </div>

            <Separator className="bg-line/60" />

            <div className="flex justify-between items-center py-1 gap-3">
              <span className="text-secondary shrink-0">Mã vận đơn GHN</span>
              <span className="font-bold text-[#E46E2E] text-right tabular-nums">
                {trackingCodeDisplay}
              </span>
            </div>

            <Separator className="bg-line/60" />

            <div className="flex justify-between items-start py-1 gap-3">
              <span className="text-secondary shrink-0">Kho xuất phát</span>
              <span className="font-medium text-on-surface text-right leading-snug">
                {warehouseDisplay}
              </span>
            </div>
          </div>
        </CardContent>

        {canViewJourney && (
          <CardFooter className="bg-white border-t border-line/80 justify-center">
            <Button
              type="button"
              variant="brand"
              size="sm"
              onClick={() => setIsMapModalOpen(true)}
              className="w-full sm:w-auto px-7 gap-2 font-semibold"
            >
              <span className="material-symbols-outlined text-base text-white">map</span>
              <span>Xem hành trình GHN</span>
            </Button>
          </CardFooter>
        )}
      </Card>

      <CarrierMapModal
        isOpen={isMapModalOpen}
        onClose={() => setIsMapModalOpen(false)}
        carrier={carrier}
      />
    </>
  );
};
