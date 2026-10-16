export const CheckoutStepper = ({ currentStep = 2 }) => {
  const steps = [
    { number: 1, label: 'Cart Review' },
    { number: 2, label: 'Shipping Details' },
    { number: 3, label: 'Payment & Escrow' },
  ];

  return (
    <section className="w-full bg-surface border-b border-line/70 py-6">
      <div className="max-w-[1360px] mx-auto px-6 sm:px-10">
        <div className="flex items-center justify-center max-w-2xl mx-auto">
          {steps.map((step, index) => {
            const isCompleted = step.number < currentStep;
            const isActive = step.number === currentStep;

            return (
              <div key={step.number} className="flex items-center flex-1 last:flex-initial">
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all shadow-xs shrink-0 ${
                      isCompleted
                        ? 'bg-primary text-white'
                        : isActive
                        ? 'bg-white border-2 border-primary text-primary ring-2 ring-primary/20'
                        : 'bg-white border border-line text-secondary'
                    }`}
                  >
                    {isCompleted ? (
                      <span className="material-symbols-outlined text-[18px]">check</span>
                    ) : (
                      step.number
                    )}
                  </div>
                  <span
                    className={`text-xs sm:text-sm whitespace-nowrap ${
                      isActive
                        ? 'font-bold text-ink'
                        : isCompleted
                        ? 'font-semibold text-ink'
                        : 'font-medium text-secondary'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>

                {index < steps.length - 1 && (
                  <div
                    className={`flex-1 mx-3 sm:mx-6 h-[1.5px] transition-colors ${
                      step.number < currentStep ? 'bg-primary' : 'bg-line'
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
