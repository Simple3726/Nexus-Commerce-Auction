import { Button } from '../ui';
import { CENTRAL_WAREHOUSE } from '../../api/shipping';

export const CarrierMapModal = ({ isOpen, onClose, carrier = {} }) => {
  if (!isOpen) return null;

  const driver = carrier.driver || {
    name: 'Bưu tá Giao Hàng Nhanh',
    badge: 'GHN Express',
    phone: '1900 636677',
    vehicle: 'Xe giao nhận chuyên dụng GHN',
    tamperSeal: 'Niêm phong bảo chứng NEXUS',
  };

  const trackingCode = carrier.trackingCode || 'Chưa tạo vận đơn';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn font-sans">
      <div className="bg-white border border-line rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-5 border-b border-line flex items-center justify-between bg-surface">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-brand/10 text-brand flex items-center justify-center">
              <span className="material-symbols-outlined text-lg">local_shipping</span>
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-ink">
                Bản đồ hành trình vận chuyển GHN Express
              </h3>
              <p className="text-[11px] text-muted">
                Mã vận đơn GHN: <span className="font-mono font-bold text-ink">{trackingCode}</span>
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="w-8 h-8 rounded-full text-secondary hover:text-ink"
          >
            <span className="material-symbols-outlined text-base">close</span>
          </Button>
        </div>

        {/* Modal Map Simulation View */}
        <div className="relative bg-[#1f2421] text-white p-6 overflow-hidden h-72 sm:h-80 flex flex-col justify-between">
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, #ffdbcc 1px, transparent 0)',
              backgroundSize: '24px 24px',
            }}
          />

          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            preserveAspectRatio="none"
            viewBox="0 0 600 300"
          >
            <path
              d="M 60 240 Q 200 180 320 140 T 540 60"
              fill="none"
              stroke="#e46e2e"
              strokeWidth="4"
              strokeDasharray="8 6"
              className="animate-pulse"
            />
            <circle cx="60" cy="240" r="8" fill="#e46e2e" />
            <circle cx="60" cy="240" r="14" fill="#e46e2e" opacity="0.25" />
            <circle cx="320" cy="140" r="10" fill="#ffffff" />
            <circle cx="320" cy="140" r="18" fill="#ffffff" opacity="0.2" />
            <circle cx="540" cy="60" r="8" fill="#8b7267" />
          </svg>

          <div className="relative z-10 flex items-center justify-between gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/60 border border-white/10 text-emerald-400 font-semibold backdrop-blur-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              Đồng bộ định vị GHN Express
            </span>
            <span className="px-3 py-1 rounded-full bg-black/60 border border-white/10 text-white/80 tabular-nums font-mono text-[11px] backdrop-blur-xs">
              10.7769° N, 106.7009° E (TP.HCM)
            </span>
          </div>

          <div className="relative z-10 self-center text-center space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-brand text-white shadow-lg text-xs font-bold active-beacon">
              <span className="material-symbols-outlined text-sm">local_shipping</span>
              <span>Tuyến điều phối Giao Hàng Nhanh (GHN)</span>
            </div>
            <p className="text-[11px] text-white/70">
              {carrier.serviceLabel || 'Giao hàng tiêu chuẩn GHN'} • Bảo chứng ký quỹ NEXUS
            </p>
          </div>

          <div className="relative z-10 flex items-center justify-between text-xs text-white/90 bg-black/60 p-3 rounded-xl border border-white/10 backdrop-blur-xs gap-4">
            <div>
              <p className="text-[10px] text-white/60 uppercase tracking-wider">Kho xuất phát ({CENTRAL_WAREHOUSE.code})</p>
              <p className="font-semibold">{CENTRAL_WAREHOUSE.fullDisplay}</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-white/60 uppercase tracking-wider">Trạm điều phối</p>
              <p className="font-semibold text-brand-light">Hub Phân loại Khu vực GHN</p>
            </div>
          </div>
        </div>

        {/* Driver & Courier Card in Modal */}
        <div className="p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center text-[#E46E2E] font-bold border border-orange-200">
                GHN
              </div>
              <div>
                <p className="font-bold text-ink text-sm">{driver.name}</p>
                <p className="text-muted text-[11px]">Đối tác vận chuyển ({driver.badge})</p>
              </div>
            </div>
            <a
              href={`tel:${driver.phone}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface hover:bg-surface-container text-ink font-semibold border border-line transition-colors"
            >
              <span className="material-symbols-outlined text-sm text-brand">call</span>
              <span>{driver.phone}</span>
            </a>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-line text-muted">
            <div>
              <span className="text-[10px] uppercase font-bold text-secondary block">Phương tiện điều phối</span>
              <span className="font-semibold text-ink">{driver.vehicle}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-secondary block">Niêm phong kiện hàng</span>
              <span className="font-semibold text-primary">{driver.tamperSeal}</span>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-line bg-surface flex justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold"
          >
            Đóng bản đồ
          </Button>
        </div>
      </div>
    </div>
  );
};
