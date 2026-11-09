import { useState } from 'react';

export const ShipmentTrackingHero = ({ order = {} }) => {
  const [copied, setCopied] = useState(false);
  const [isLogOpen, setIsLogOpen] = useState(true);

  const carrier = order.carrier || {
    fullName: 'Đơn vị vận chuyển đối tác',
    trackingCode: `TRK-${order.orderNumber || order.id || 'NEXUS'}`,
    telemetrySensor: 'Giám sát lộ trình GPS 24/7',
  };

  const milestones = Array.isArray(order.milestones) ? order.milestones : [];
  const checkpoints = Array.isArray(order.checkpoints) ? order.checkpoints : [];

  const handleCopyCode = () => {
    if (!carrier.trackingCode) return;
    navigator.clipboard.writeText(carrier.trackingCode);
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
    }, 2500);
  };

  const completedCount = milestones.filter((m) => m.isCompleted).length;
  const progressPercent = milestones.length > 1
    ? Math.min(100, Math.round((completedCount / (milestones.length - 1)) * 100))
    : 0;

  return (
    <section className="bg-white border border-[#E5E5E0] rounded-2xl p-6 lg:p-8 shadow-xs space-y-8">
      {/* Stepper Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#E5E5E0]">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="px-2.5 py-1 text-xs font-semibold text-[#222222] bg-[#FAF9F5] border border-[#E5E5E0] rounded-md flex items-center gap-1.5">
              <span className="material-symbols-outlined text-sm text-[#E46E2E]">local_shipping</span>
              {carrier.fullName}
            </span>
            <span className="text-xs text-[#71717A]">Mã vận đơn:</span>
            <span className="font-mono font-bold text-base text-[#222222] tracking-wide">
              {carrier.trackingCode}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#E46E2E] hover:text-[#d05c1e] transition-colors pl-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">
                {copied ? 'check' : 'content_copy'}
              </span>
              <span>{copied ? 'Đã sao chép!' : 'Sao chép mã'}</span>
            </button>
          </div>

          <p className="text-xs text-[#71717A] flex items-center gap-1.5 pt-0.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Định vị hành trình trực tuyến</span>
            <span className="text-neutral-300">•</span>
            <span className="font-medium text-[#222222]">{carrier.telemetrySensor}</span>
          </p>
        </div>

        {/* Estimated Arrival Banner */}
        <div className="lg:text-right bg-[#FAF9F5] p-3.5 rounded-xl border border-[#E5E5E0]">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[#71717A]">
            Dự kiến giao hàng
          </div>
          <div className="text-base sm:text-lg font-bold text-[#222222] tabular-nums">
            {order.estimatedArrival || '2-3 ngày làm việc'}{' '}
            <span className="font-normal text-xs text-[#71717A]">({order.estimatedTime || '08:00 - 18:00'})</span>
          </div>
          <div className="text-xs text-[#E46E2E] font-medium mt-0.5 flex items-center lg:justify-end gap-1">
            <span className="material-symbols-outlined text-sm">hub</span>
            <span>{order.currentHub || 'Trung tâm Logistics NEXUS'}</span>
          </div>
        </div>
      </div>

      {/* Milestone Progress Bar */}
      <div className="relative pt-2 pb-2">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-6 md:gap-2 relative">
          {/* Connector Line behind steps (Visible on desktop) */}
          <div className="hidden md:block absolute top-5 left-[10%] right-[10%] h-0.5 -z-0 bg-[#E5E5E0]">
            <div
              className="h-full bg-[#E46E2E] transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Render Milestones */}
          {milestones.map((step) => {
            if (step.isCompleted) {
              return (
                <div
                  key={step.id}
                  className="flex flex-row md:flex-col items-start md:items-center text-left md:text-center gap-3 md:gap-2 relative z-10"
                >
                  <div className="w-10 h-10 rounded-full bg-[#E46E2E] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <span className="material-symbols-outlined text-lg font-bold">check</span>
                  </div>
                  <div className="space-y-0.5">
                    <h4 className="text-xs font-semibold text-[#222222]">{step.title}</h4>
                    <p className="text-[11px] text-[#71717A] tabular-nums">{step.timestamp}</p>
                    <span className="inline-block text-[10px] text-emerald-600 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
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
                  <div className="w-10 h-10 rounded-full bg-[#E46E2E] text-white flex items-center justify-center shrink-0 border-2 border-white shadow-md ring-4 ring-[#E46E2E]/20">
                    <span className="material-symbols-outlined text-lg">local_shipping</span>
                  </div>
                  <div className="space-y-0.5">
                    <div className="inline-flex items-center gap-1">
                      <h4 className="text-xs font-bold text-[#E46E2E]">{step.title}</h4>
                      <span className="w-1.5 h-1.5 rounded-full bg-[#E46E2E]"></span>
                    </div>
                    <p className="text-[11px] font-semibold text-[#222222] tabular-nums">{step.timestamp}</p>
                    <span className="inline-block text-[10px] text-[#E46E2E] font-semibold bg-orange-50 px-2 py-0.5 rounded-full border border-orange-200">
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
                <div className="w-10 h-10 rounded-full bg-[#F4F4F5] border border-[#E5E5E0] text-[#71717A] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-lg">inventory_2</span>
                </div>
                <div className="space-y-0.5">
                  <h4 className="text-xs font-medium text-[#71717A]">{step.title}</h4>
                  <p className="text-[11px] text-[#A1A1AA]">{step.timestamp}</p>
                  <span className="inline-block text-[10px] text-[#71717A]">
                    {step.badge}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Checkpoint Telemetry Scan Log */}
      <div className="bg-[#FAF9F5] border border-[#E5E5E0] rounded-xl overflow-hidden transition-all duration-200">
        <button
          type="button"
          onClick={() => setIsLogOpen(!isLogOpen)}
          className="w-full flex items-center justify-between p-4 cursor-pointer select-none font-semibold text-xs text-[#222222] hover:bg-neutral-100 transition-colors"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[#E46E2E] text-base">route</span>
            <span>Chi tiết lộ trình vận chuyển & điểm quét checkpoint ({checkpoints.length} bản ghi)</span>
          </div>
          <span
            className={`material-symbols-outlined text-[#71717A] transition-transform duration-200 ${
              isLogOpen ? 'rotate-180' : ''
            }`}
          >
            expand_more
          </span>
        </button>

        {isLogOpen && (
          <div className="p-4 pt-0 divide-y divide-[#E5E5E0] text-xs">
            {checkpoints.map((chk) => (
              <div key={chk.id} className="py-3 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span
                    className={`w-2.5 h-2.5 rounded-full mt-1 shrink-0 ${
                      chk.status === 'active'
                        ? 'bg-[#E46E2E] ring-4 ring-[#E46E2E]/20'
                        : chk.status === 'failed'
                        ? 'bg-rose-500'
                        : 'bg-emerald-500'
                    }`}
                  ></span>
                  <div>
                    <p className="font-bold text-[#222222]">{chk.title}</p>
                    <p className="text-[#71717A] text-[11px] mt-0.5 leading-relaxed">{chk.description}</p>
                  </div>
                </div>
                <div className="text-right text-[11px] text-[#71717A] tabular-nums whitespace-nowrap">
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
