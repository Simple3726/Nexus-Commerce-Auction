export const CarrierMapModal = ({ isOpen, onClose, carrier = {} }) => {
  if (!isOpen) return null;

  const driver = carrier.driver || {
    name: 'Nhân viên giao nhận đối tác',
    badge: 'NEXUS Courier',
    phone: '1900 6092',
    vehicle: 'Xe giao nhận chuyên dụng',
    tamperSeal: 'Niêm phong NEXUS Authentic',
  };

  const trackingCode = carrier.trackingCode || 'TRK-NEXUS';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white border border-line rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-5 border-b border-line flex items-center justify-between bg-surface">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-brand/10 text-brand flex items-center justify-center">
              <span className="material-symbols-outlined text-lg">local_shipping</span>
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-ink">
                Live Delivery Route & Tracking
              </h3>
              <p className="text-[11px] text-muted">
                Tracking Code: <span className="font-mono font-bold text-ink">{trackingCode}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-secondary hover:text-ink hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">close</span>
          </button>
        </div>

        {/* Modal Map Simulation View */}
        <div className="relative bg-[#1f2421] text-white p-6 overflow-hidden h-72 sm:h-80 flex flex-col justify-between">
          {/* Subtle grid pattern background */}
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, #ffdbcc 1px, transparent 0)',
              backgroundSize: '24px 24px',
            }}
          ></div>

          {/* Map Road SVG Simulation */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            preserveAspectRatio="none"
            viewBox="0 0 600 300"
          >
            {/* Route path glow */}
            <path
              d="M 60 240 Q 200 180 320 140 T 540 60"
              fill="none"
              stroke="#e46e2e"
              strokeWidth="4"
              strokeDasharray="8 6"
              className="animate-pulse"
            />
            {/* Waypoint 1 */}
            <circle cx="60" cy="240" r="8" fill="#e46e2e" />
            <circle cx="60" cy="240" r="14" fill="#e46e2e" opacity="0.25" />
            {/* Waypoint 2 */}
            <circle cx="320" cy="140" r="10" fill="#ffffff" />
            <circle cx="320" cy="140" r="18" fill="#ffffff" opacity="0.2" />
            {/* Destination Waypoint */}
            <circle cx="540" cy="60" r="8" fill="#8b7267" />
          </svg>

          {/* Top Status Overlay */}
          <div className="relative z-10 flex items-center justify-between gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/60 border border-white/10 text-emerald-400 font-semibold backdrop-blur-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
              Live GPS Tracking Active
            </span>
            <span className="px-3 py-1 rounded-full bg-black/60 border border-white/10 text-white/80 tabular-nums font-mono text-[11px] backdrop-blur-xs">
              Lat: 21.0285° N, Lng: 105.8542° E
            </span>
          </div>

          {/* Van Position Marker */}
          <div className="relative z-10 self-center text-center space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-brand text-white shadow-lg text-xs font-bold active-beacon">
              <span className="material-symbols-outlined text-sm">local_shipping</span>
              <span>Courier Van #VN-098 (En Route)</span>
            </div>
            <p className="text-[11px] text-white/70">Speed: 52 km/h • Hanoi Highway Route</p>
          </div>

          {/* Bottom Location Indicators */}
          <div className="relative z-10 flex items-center justify-between text-xs text-white/90 bg-black/60 p-3 rounded-xl border border-white/10 backdrop-blur-xs">
            <div>
              <p className="text-[10px] text-white/60 uppercase tracking-wider">Origin</p>
              <p className="font-semibold">Hanoi Sorting Center</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-white/60 uppercase tracking-wider">Next Stop</p>
              <p className="font-semibold text-brand-light">Regional Distribution Center</p>
            </div>
          </div>
        </div>

        {/* Driver & Courier Card in Modal */}
        <div className="p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-ink font-bold border border-line">
                VM
              </div>
              <div>
                <p className="font-bold text-ink text-sm">{driver.name}</p>
                <p className="text-muted text-[11px]">Courier Driver ({driver.badge})</p>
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
              <span className="text-[10px] uppercase font-bold text-secondary block">Assigned Vehicle</span>
              <span className="font-semibold text-ink">{driver.vehicle}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-secondary block">Package Security Seal</span>
              <span className="font-semibold text-primary">{driver.tamperSeal}</span>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-line bg-surface flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-ink hover:bg-black text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
          >
            Close Map View
          </button>
        </div>
      </div>
    </div>
  );
};
