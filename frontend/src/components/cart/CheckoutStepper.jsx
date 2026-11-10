export const CheckoutStepper = ({ currentStep = 2 }) => {
  const steps = [
    { number: 1, label: 'Kiểm tra giỏ hàng' },
    { number: 2, label: 'Thông tin giao hàng' },
    { number: 3, label: 'Thanh toán & Ký quỹ' },
  ];

  return (
    <section className="w-full bg-[#FAF9F5] border-b border-[#E5E5E0] py-6 font-sans">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-8">
        <div className="flex items-center justify-center max-w-2xl mx-auto">
          {steps.map((step, index) => {
            const isCompleted = step.number < currentStep;
            const isActive = step.number === currentStep;

            return (
              <div key={step.number} className="flex items-center flex-1 last:flex-initial">
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all shadow-xs shrink-0 ${
                      isActive
                        ? 'bg-[#FFF8F5] border-2 border-[#E46E2E] text-[#E46E2E] ring-2 ring-[#E46E2E]/20'
                        : isCompleted
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white border border-[#E5E5E0] text-[#71717A]'
                    }`}
                  >
                    {isCompleted ? (
                      <span className="material-symbols-outlined text-[16px]">check</span>
                    ) : (
                      step.number
                    )}
                  </div>
                  <span
                    className={`text-xs sm:text-sm whitespace-nowrap ${
                      isActive
                        ? 'font-bold text-[#E46E2E]'
                        : isCompleted
                        ? 'font-semibold text-[#222222]'
                        : 'font-medium text-[#71717A]'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>

                {index < steps.length - 1 && (
                  <div
                    className={`flex-1 mx-3 sm:mx-6 h-[2px] rounded-full transition-colors ${
                      step.number < currentStep ? 'bg-emerald-500' : 'bg-[#E5E5E0]'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default CheckoutStepper;
