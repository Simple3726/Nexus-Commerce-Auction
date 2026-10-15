import { useState } from 'react';

export const AuctionCertificateCard = ({ certificate }) => {
  const [showModal, setShowModal] = useState(false);

  return (
    <>
      <div className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-5 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-lg bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-800 shrink-0">
            <span className="material-symbols-outlined text-[26px]">verified</span>
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-base sm:text-lg font-bold text-on-surface">
                {certificate?.title || 'Independent Horological Condition Report'}
              </h4>
              <span className="px-2 py-0.5 text-[10px] uppercase font-bold tracking-wider bg-emerald-50 text-emerald-800 rounded border border-emerald-200">
                {certificate?.statusBadge || 'Inspection Passed'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-secondary mt-0.5">
              Report Ref:{' '}
              <span className="font-mono text-on-surface font-semibold">
                {certificate?.certificateCode || 'NX-HORO-4092B'}
              </span>{' '}
              • Inspected by:{' '}
              <strong className="text-on-surface font-medium">
                {certificate?.inspector || 'Marcus Thorne'}
              </strong>{' '}
              ({certificate?.inspectorRole || 'WOSTEP Swiss Certified'})
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="text-xs sm:text-sm text-brand hover:text-brand-dark font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer group"
        >
          <span>View Condition Report</span>
          <span className="material-symbols-outlined text-[16px] group-hover:translate-x-0.5 transition-transform">
            arrow_forward
          </span>
        </button>
      </div>

      {/* Realistic Inspection Report Modal */}
      {showModal && (
        <div
          onClick={() => setShowModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-surface-container-lowest border border-surface-container-high rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-xl relative"
          >
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-surface-container text-secondary hover:text-on-surface flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center">
                <span className="material-symbols-outlined text-[24px]">verified</span>
              </div>
              <div>
                <h3 className="text-lg font-bold text-on-surface">Horological Condition Report</h3>
                <p className="text-xs text-secondary">NEXUS Precision Horology Verification Chamber</p>
              </div>
            </div>

            <div className="space-y-3 py-3 border-y border-surface-container-high text-xs sm:text-sm">
              <div className="flex justify-between py-1 border-b border-surface-container-high/60">
                <span className="text-secondary">Report Reference:</span>
                <span className="font-mono font-semibold text-on-surface">
                  {certificate?.certificateCode || 'NX-HORO-4092B'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-surface-container-high/60">
                <span className="text-secondary">Inspection Date:</span>
                <span className="font-medium text-on-surface">{certificate?.inspectionDate || 'October 12, 2026'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-surface-container-high/60">
                <span className="text-secondary">Timegrapher Accuracy Rate:</span>
                <span className="font-semibold text-emerald-700">{certificate?.accuracy || '+2.4 sec/day'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-surface-container-high/60">
                <span className="text-secondary">Balance Amplitude:</span>
                <span className="font-medium text-on-surface">{certificate?.amplitude || '292° (Optimal)'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-surface-container-high/60">
                <span className="text-secondary">Water Resistance (Tested):</span>
                <span className="font-medium text-on-surface">{certificate?.waterResistanceTested || '10 ATM (100m)'}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-secondary">Casing & Bezel Finish:</span>
                <span className="font-medium text-on-surface text-right max-w-[240px]">
                  {certificate?.caseCondition || 'Original factory finish, unpolished, zero dents'}
                </span>
              </div>
            </div>

            <div className="mt-4 p-3 bg-surface-container-low rounded-lg text-xs text-secondary flex items-start gap-2">
              <span className="material-symbols-outlined text-brand text-[18px] shrink-0 mt-0.5">
                shield
              </span>
              <span>
                <strong>100% Escrow Protection:</strong> Bidding funds are securely held in escrow. Winning bidders receive 48 hours upon physical receipt to verify authenticity before settlement release.
              </span>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-5 py-2.5 bg-primary hover:bg-primary-container text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Close Report
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default AuctionCertificateCard;
