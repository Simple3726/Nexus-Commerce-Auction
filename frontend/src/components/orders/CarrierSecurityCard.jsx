import { useState } from 'react';
import { CarrierMapModal } from './CarrierMapModal';

export const CarrierSecurityCard = ({ carrier }) => {
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);

  return (
    <>
      <div className="bg-white border border-line rounded-xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-line">
          <h3 className="text-base font-bold text-ink flex items-center gap-2">
            <span className="material-symbols-outlined text-brand">local_shipping</span>
            <span>Courier & Delivery Details</span>
          </h3>
          <span className="text-xs text-secondary font-medium">
            {carrier.provider}
          </span>
        </div>

        <div className="space-y-3 text-xs sm:text-sm">
          <div className="flex justify-between items-center py-1 border-b border-line">
            <span className="text-muted">Courier Service</span>
            <span className="font-semibold text-ink">{carrier.fullName}</span>
          </div>

          <div className="flex justify-between items-center py-1 border-b border-line">
            <span className="text-muted">Delivery Driver</span>
            <span className="font-semibold text-ink">
              {carrier.driver.name} ({carrier.driver.badge})
            </span>
          </div>

          <div className="flex justify-between items-center py-1 border-b border-line">
            <span className="text-muted">Delivery Vehicle</span>
            <span className="font-semibold text-ink tabular-nums">
              {carrier.driver.vehicle}
            </span>
          </div>

          <div className="flex justify-between items-center py-1">
            <span className="text-muted">Package Security Seal</span>
            <span className="font-semibold text-primary flex items-center gap-1">
              <span className="material-symbols-outlined text-sm">qr_code_2</span>
              <span>{carrier.driver.tamperSeal}</span>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsMapModalOpen(true)}
          className="w-full mt-2 py-2.5 px-4 bg-surface border border-line hover:border-gray-400 rounded-lg text-xs font-semibold text-ink hover:bg-surface-container transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs active:scale-[0.99]"
        >
          <span className="material-symbols-outlined text-base text-brand">map</span>
          <span>View Live Delivery Route</span>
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
