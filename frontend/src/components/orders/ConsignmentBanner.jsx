import { useState } from 'react';

export const ConsignmentBanner = () => {
  const [modalFeedback, setModalFeedback] = useState('');

  const handleApply = () => {
    setModalFeedback('Opening Consignor Application Form...');
    setTimeout(() => setModalFeedback(''), 3000);
  };

  const handleAppraisal = () => {
    setModalFeedback('Scheduling Private Appraisal Session...');
    setTimeout(() => setModalFeedback(''), 3000);
  };

  return (
    <section className="bg-ink text-surface rounded-xl p-8 md:p-12 shadow-md relative overflow-hidden my-8">
      {modalFeedback && (
        <div className="absolute top-4 right-4 z-20 bg-brand text-white text-xs px-3.5 py-1.5 rounded-full font-semibold shadow-lg">
          {modalFeedback}
        </div>
      )}

      <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl text-center md:text-left">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary-fixed-dim bg-white/10 px-3 py-1 rounded-full">
            <span className="material-symbols-outlined text-xs">gavel</span>
            <span>Curated Consignment Portal</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Looking to consign rare artifacts or liquidate pieces from your private collection?
          </h2>

          <p className="text-xs sm:text-sm text-gray-300 leading-relaxed">
            Our specialist advisory board provides complimentary provenance verification, insured custody vaults, and direct access to global Tier-1 collectors.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleApply}
            className="w-full sm:w-auto px-6 py-3 bg-brand hover:bg-brand-hover text-white text-xs font-bold rounded-lg transition-colors shadow-sm active:scale-[0.99] cursor-pointer"
          >
            Apply as Consignor
          </button>
          <button
            type="button"
            onClick={handleAppraisal}
            className="w-full sm:w-auto px-6 py-3 bg-transparent border border-gray-500 hover:border-white text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Schedule Private Appraisal
          </button>
        </div>
      </div>

      {/* Subtle warm ambient geometric accent */}
      <div className="absolute -right-24 -bottom-24 w-96 h-96 rounded-full bg-primary-container opacity-20 blur-3xl pointer-events-none"></div>
    </section>
  );
};
