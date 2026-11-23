import { navigate } from '../../utils/navigation';

export const CheckoutTopNav = ({ currentStep = 1 }) => {
  const steps = [
    { number: 1, label: 'Thông tin đặt hàng' },
    { number: 2, label: 'Thanh toán' },
    { number: 3, label: 'Hoàn tất đơn hàng' },
  ];

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-[#E5E5E0] shadow-xs font-sans">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 h-14 sm:h-20 flex items-center justify-between gap-2">
        {/* Left: Brand Logo & Back to Cart */}
        <div className="flex items-center gap-2.5 sm:gap-6 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2 group text-left cursor-pointer shrink-0"
            aria-label="Trang chủ NEXUS"
          >
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-[#222222] text-white flex items-center justify-center font-bold text-sm sm:text-lg tracking-wider group-hover:bg-[#E46E2E] transition-colors shadow-xs">
              N
            </div>
            <div className="hidden sm:block">
              <span className="font-extrabold text-base tracking-widest text-[#222222] block font-sans leading-none">
                NEXUS
              </span>
              <span className="text-[10px] uppercase tracking-wider text-[#71717A] font-medium block mt-0.5">
                Thương mại & Ký quỹ
              </span>
            </div>
          </button>

          <div className="h-5 sm:h-6 w-px bg-[#E5E5E0]" />

          <button
            type="button"
            onClick={() => navigate('/cart')}
            className="flex items-center gap-1 sm:gap-1.5 text-xs sm:text-sm font-semibold sm:font-medium text-[#222222] sm:text-[#71717A] hover:text-[#E46E2E] transition-colors cursor-pointer group py-1 px-1.5 sm:px-2 rounded-lg hover:bg-[#FFF8F5] truncate"
          >
            <span className="material-symbols-outlined text-[16px] sm:text-[18px] group-hover:-translate-x-0.5 transition-transform shrink-0">
              arrow_back
            </span>
            <span className="truncate">Quay lại giỏ hàng</span>
          </button>
        </div>

        {/* Center: 3-Step Progress Indicator */}
        <nav aria-label="Tiến trình thanh toán" className="hidden md:flex items-center gap-2 lg:gap-3">
          {steps.map((step, idx) => {
            const isCompleted = step.number < currentStep;
            const isActive = step.number === currentStep;

            return (
              <div key={step.number} className="flex items-center">
                <div
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-[#FFF8F5] text-[#E46E2E] border border-[#E46E2E]/40 shadow-xs ring-1 ring-[#E46E2E]/20'
                      : isCompleted
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'text-[#71717A] hover:text-[#222222]'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                      isActive
                        ? 'bg-[#E46E2E] text-white shadow-xs'
                        : isCompleted
                        ? 'bg-emerald-600 text-white'
                        : 'bg-neutral-200 text-neutral-600'
                    }`}
                  >
                    {isCompleted ? (
                      <span className="material-symbols-outlined text-[14px]">check</span>
                    ) : (
                      step.number
                    )}
                  </span>
                  <span>{step.label}</span>
                </div>

                {idx < steps.length - 1 && (
                  <div
                    className={`w-6 lg:w-8 h-[2px] mx-1 rounded-full transition-colors ${
                      step.number < currentStep ? 'bg-emerald-500' : 'bg-[#E5E5E0]'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </nav>

        {/* Right: Security Badge */}
        <div className="flex items-center gap-1.5 sm:gap-2 bg-[#FAF9F5] border border-[#E5E5E0] px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-xs font-medium text-[#71717A] shrink-0">
          <span className="material-symbols-outlined text-[15px] sm:text-[16px] text-emerald-600">
            lock
          </span>
          <span className="hidden sm:inline">Thanh toán bảo mật 100%</span>
        </div>
      </div>
    </header>
  );
};

export default CheckoutTopNav;
