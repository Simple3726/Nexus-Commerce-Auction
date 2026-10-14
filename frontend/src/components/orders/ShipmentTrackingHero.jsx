import { useState } from 'react';

export const ShipmentTrackingHero = ({ order }) => {
  const [copied, setCopied] = useState(false);
  const [isLogOpen, setIsLogOpen] = useState(true);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(order.carrier.trackingCode);
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
    }, 2500);
  };

  return (
    <section className="bg-white border border-line rounded-xl p-6 lg:p-8 shadow-xs space-y-8">
      {/* Stepper Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-line">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="px-2.5 py-1 text-xs font-semibold text-ink bg-surface border border-line rounded-md flex items-center gap-1.5">
              <span className="material-symbols-outlined text-sm text-brand">flight_takeoff</span>
              {order.carrier.fullName}
            </span>
            <span className="text-xs text-muted">Tracking Code:</span>
            <span className="font-mono font-bold text-base text-ink tracking-wide">
              {order.carrier.trackingCode}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-brand-dark transition-colors pl-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">
                {copied ? 'check' : 'content_copy'}
              </span>
              <span>{copied ? 'Copied!' : 'Copy Code'}</span>
            </button>
          </div>

          <p className="text-xs text-muted flex items-center gap-1.5 pt-0.5">
            <span className="w-2 h-2 rounded-full bg-brand"></span>
            <span>Real-time GPS Tracking</span>
            <span className="text-outline-variant">•</span>
            <span className="font-medium text-ink">{order.carrier.telemetrySensor}</span>
          </p>
        </div>

        {/* Estimated Arrival Banner */}
        <div className="lg:text-right bg-surface p-3.5 rounded-lg border border-line">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-muted">
            Estimated Arrival
          </div>
          <div className="text-base sm:text-lg font-bold text-ink tabular-nums">
            {order.estimatedArrival}{' '}
            <span className="font-normal text-xs text-muted">({order.estimatedTime})</span>
          </div>
          <div className="text-xs text-primary font-medium mt-0.5 flex items-center lg:justify-end gap-1">
            <span className="material-symbols-outlined text-sm">schedule</span>
            <span>On schedule • {order.currentHub}</span>
          </div>
        </div>
      </div>

      {/* 5-Step Milestone Progress Bar */}
      <div className="relative pt-2 pb-2">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-6 md:gap-2 relative">
          {/* Connector Line behind steps (Visible on desktop) */}
          <div className="hidden md:block absolute top-5 left-[10%] right-[10%] h-0.5 -z-0">
            <div className="w-full h-full flex">
              <div className="w-1/4 h-full bg-brand"></div>
              <div className="w-1/4 h-full bg-brand"></div>
              <div className="w-1/4 h-full bg-brand"></div>
              <div className="w-1/4 h-full bg-surface-container-high border-t-2 border-dashed border-outline-variant"></div>
            </div>
          </div>

          {/* Render 5 Milestones */}
          {order.milestones.map((step) => {
            if (step.isCompleted) {
              return (
                <div
                  key={step.id}
                  className="flex flex-row md:flex-col items-start md:items-center text-left md:text-center gap-3 md:gap-2 relative z-10"
                >
                  <div className="w-10 h-10 rounded-full bg-brand text-white flex items-center justify-center shrink-0 shadow-xs">
                    <span className="material-symbols-outlined text-lg font-bold">check</span>
                  </div>
                  <div className="space-y-0.5">
                    <h4 className="text-xs font-semibold text-ink">{step.title}</h4>
                    <p className="text-[11px] text-muted tabular-nums">{step.timestamp}</p>
                    <span className="inline-block text-[10px] text-on-surface-variant font-medium">
                      {step.badge}
                    </span>
                  </div>
                </div>
              );
            }

            if (step.isActive) {
              return (
                <div
                  key={step.id}
                  className="flex flex-row md:flex-col items-start md:items-center text-left md:text-center gap-3 md:gap-2 relative z-10"
                >
                  <div className="w-10 h-10 rounded-full bg-brand text-white flex items-center justify-center shrink-0 active-beacon border-2 border-surface">
                    <span className="material-symbols-outlined text-lg">local_shipping</span>
                  </div>
                  <div className="space-y-0.5">
                    <div className="inline-flex items-center gap-1">
                      <h4 className="text-xs font-bold text-brand">{step.title}</h4>
                      <span className="w-1.5 h-1.5 rounded-full bg-brand"></span>
                    </div>
                    <p className="text-[11px] font-semibold text-ink tabular-nums">{step.timestamp}</p>
                    <span className="inline-block text-[10px] text-primary font-medium">
                      {step.badge}
                    </span>
                  </div>
                </div>
              );
            }

            // Pending Step
            return (
              <div
                key={step.id}
                className="flex flex-row md:flex-col items-start md:items-center text-left md:text-center gap-3 md:gap-2 relative z-10 opacity-70"
              >
                <div className="w-10 h-10 rounded-full bg-surface-container-high border border-line text-secondary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-lg">inventory_2</span>
                </div>
                <div className="space-y-0.5">
                  <h4 className="text-xs font-medium text-secondary">{step.title}</h4>
                  <p className="text-[11px] text-secondary">{step.timestamp}</p>
                  <span className="inline-block text-[10px] text-on-surface-variant">
                    {step.badge}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Checkpoint Telemetry Scan Log */}
      <div className="bg-surface border border-line rounded-lg overflow-hidden transition-all duration-200">
        <button
          type="button"
          onClick={() => setIsLogOpen(!isLogOpen)}
          className="w-full flex items-center justify-between p-4 cursor-pointer select-none font-semibold text-xs text-ink hover:bg-surface-container-low transition-colors"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary-container text-base">local_shipping</span>
            <span>Courier Checkpoint Updates & Scans ({order.checkpoints.length} logged)</span>
          </div>
          <span
            className={`material-symbols-outlined text-secondary transition-transform duration-200 ${
              isLogOpen ? 'rotate-180' : ''
            }`}
          >
            expand_more
          </span>
        </button>

        {isLogOpen && (
          <div className="p-4 pt-0 divide-y divide-line text-xs">
            {order.checkpoints.map((chk) => (
              <div key={chk.id} className="py-3 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span
                    className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                      chk.status === 'active' ? 'bg-brand' : 'bg-outline'
                    }`}
                  ></span>
                  <div>
                    <p className="font-semibold text-ink">{chk.title}</p>
                    <p className="text-muted text-[11px] mt-0.5">{chk.description}</p>
                  </div>
                </div>
                <div className="text-right text-[11px] text-muted tabular-nums whitespace-nowrap">
                  {chk.timestamp}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
