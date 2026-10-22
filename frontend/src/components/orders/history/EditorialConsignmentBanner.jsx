import { useState } from 'react';

/**
 * EditorialConsignmentBanner Component
 * Matches Section 6 of Stitch Nexus Orders & Bids History
 */

export const EditorialConsignmentBanner = () => {
  const [toast, setToast] = useState('');

  const triggerAction = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  return (
    <section className="bg-inverse-surface rounded-2xl p-8 lg:p-12 text-surface mb-12 relative overflow-hidden shadow-md">
      {toast && (
        <div className="absolute top-4 right-4 z-20 bg-primary text-white text-xs px-3.5 py-1.5 rounded-full font-semibold shadow-lg animate-in fade-in">
          {toast}
        </div>
      )}

      <div className="relative z-10 max-w-2xl">
        <span className="px-3 py-1 rounded-full bg-white/10 text-primary-fixed text-xs font-semibold uppercase tracking-wider mb-4 inline-block">
          Consignment &amp; Private Treaty
        </span>

        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white mb-3 tracking-tight">
          Looking to consign rare artifacts or liquidate pieces from your private collection?
        </h2>

        <p className="text-sm sm:text-base text-surface-container-highest/80 mb-6 leading-relaxed">
          Nexus provides institutional provenance authentication, bonded global logistics, and
          zero-fee escrow settlements for verified collectors.
        </p>

        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => triggerAction('Opening Consignor Application Form...')}
            className="px-6 py-3 bg-primary hover:bg-brand-dark text-white text-xs sm:text-sm font-semibold rounded-lg flex items-center gap-2 transition-all shadow-sm cursor-pointer active:scale-[0.98]"
          >
            <span>Apply as Consignor</span>
            <span className="material-symbols-outlined text-base">arrow_forward</span>
          </button>

          <button
            type="button"
            onClick={() => triggerAction('Opening Private Appraisal Scheduling...')}
            className="px-6 py-3 bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-medium rounded-lg transition-all cursor-pointer active:scale-[0.98]"
          >
            Schedule Private Appraisal
          </button>
        </div>
      </div>

      {/* Decorative subtle background icon */}
      <div className="absolute right-0 top-0 bottom-0 w-1/3 opacity-5 pointer-events-none flex items-center justify-center">
        <span className="material-symbols-outlined text-[240px]">token</span>
      </div>
    </section>
  );
};
