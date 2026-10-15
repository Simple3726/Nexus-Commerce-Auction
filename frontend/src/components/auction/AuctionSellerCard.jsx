import { useState } from 'react';

export const AuctionSellerCard = ({ seller }) => {
  const [showInquiryModal, setShowInquiryModal] = useState(false);
  const [inquiryText, setInquiryText] = useState('');
  const [isSent, setIsSent] = useState(false);

  const quickPrompts = [
    'Request additional timegrapher test data',
    'Inquire about custom leather strap sizing',
    'Clarify insured courier delivery protocol',
  ];

  const handleSendInquiry = (e) => {
    e.preventDefault();
    if (!inquiryText.trim()) return;
    setIsSent(true);
    setTimeout(() => {
      setIsSent(false);
      setShowInquiryModal(false);
      setInquiryText('');
    }, 2000);
  };

  return (
    <>
      <div className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-5 sm:p-6 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-surface-container-high gap-4">
          {/* Seller Info */}
          <div className="flex items-center space-x-3.5 sm:space-x-4">
            <div className="relative shrink-0">
              <img
                src={
                  seller?.avatar ||
                  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80'
                }
                alt={seller?.name || 'Seller'}
                className="w-13 h-13 sm:w-14 sm:h-14 rounded-full object-cover border border-surface-container-high"
              />
              <span
                className="absolute bottom-0 right-0 w-4 h-4 bg-emerald-600 border-2 border-white rounded-full flex items-center justify-center text-white text-[9px] font-bold"
                title="Identity Verified"
              >
                ✓
              </span>
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-bold text-on-surface">
                  {seller?.name || 'Chronos Atelier Studio'}
                </h3>
                <span className="bg-surface-container-high text-on-surface text-[11px] font-semibold px-2 py-0.5 rounded border border-surface-container-highest">
                  {seller?.badge || 'Verified Independent Watchmaker'}
                </span>
              </div>
              <div className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm text-secondary mt-1 flex-wrap">
                <span className="flex items-center gap-1 text-on-surface font-medium">
                  <span className="material-symbols-outlined text-[16px] text-amber-500 fill">star</span>
                  <span className="font-bold">{seller?.rating || '4.95'}</span>
                  <span className="text-secondary">({seller?.reviewCount || 142} reviews)</span>
                </span>
                <span>•</span>
                <span>{seller?.location || 'Geneva, Switzerland & Ho Chi Minh City'}</span>
              </div>
            </div>
          </div>

          {/* Action Button */}
          <div>
            <button
              type="button"
              onClick={() => setShowInquiryModal(true)}
              className="self-start sm:self-center px-4 py-2 border border-surface-container-high hover:bg-surface-container-low text-on-surface rounded-lg text-xs sm:text-sm font-semibold transition-colors flex items-center gap-1.5 cursor-pointer group"
            >
              <span className="material-symbols-outlined text-[18px] text-brand group-hover:scale-110 transition-transform">chat</span>
              <span>Inquire About This Lot</span>
            </button>
          </div>
        </div>

        {/* Trust Metrics Subgrid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 text-xs sm:text-sm">
          <div className="flex items-start gap-2.5">
            <span className="material-symbols-outlined text-brand text-[20px] shrink-0 mt-0.5">
              inventory_2
            </span>
            <div>
              <strong className="text-on-surface block font-semibold">
                {seller?.completedAuctions || 86} Completed Auctions
              </strong>
              <span className="text-secondary text-xs">
                Dispute rate: {seller?.disputeRate || '0.0%'} • 100% secure settlements
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <span className="material-symbols-outlined text-brand text-[20px] shrink-0 mt-0.5">
              local_shipping
            </span>
            <div>
              <strong className="text-on-surface block font-semibold">
                Dispatch Time: Within {seller?.avgShippingHours || 24}h
              </strong>
              <span className="text-secondary text-xs">
                {seller?.shippingMethod || 'Insured express courier via GHN / GHTK Dedicated'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Specialist Inquiry Dialog Modal */}
      {showInquiryModal && (
        <div
          onClick={() => setShowInquiryModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-surface-container-lowest border border-surface-container-high rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-xl relative"
          >
            <button
              type="button"
              onClick={() => setShowInquiryModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-surface-container text-secondary hover:text-on-surface flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[24px]">support_agent</span>
              </div>
              <div>
                <h3 className="text-lg font-bold text-on-surface">Inquire with Watchmaker</h3>
                <p className="text-xs text-secondary">
                  Direct inquiry to {seller?.name || 'Chronos Atelier Studio'}
                </p>
              </div>
            </div>

            {isSent ? (
              <div className="py-8 text-center space-y-2 animate-fade-in">
                <div className="w-12 h-12 bg-emerald-100 text-emerald-800 rounded-full flex items-center justify-center mx-auto">
                  <span className="material-symbols-outlined text-[28px]">check_circle</span>
                </div>
                <h4 className="text-base font-bold text-on-surface">Inquiry Dispatched</h4>
                <p className="text-xs text-secondary max-w-xs mx-auto">
                  The atelier specialist has received your inquiry for Lot #4092. You will receive an encrypted notification shortly.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSendInquiry} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1.5">
                    Quick Topic Suggestions:
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {quickPrompts.map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setInquiryText(p)}
                        className="text-[11px] bg-surface-container hover:bg-surface-container-high text-on-surface px-2.5 py-1 rounded-full border border-surface-container-highest transition-colors cursor-pointer text-left"
                      >
                        + {p}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">
                    Your Question or Condition Request:
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={inquiryText}
                    onChange={(e) => setInquiryText(e.target.value)}
                    placeholder="Enter your specific question regarding provenance, case condition, timegrapher test, or logistics..."
                    className="w-full p-3 bg-surface-container-low border border-surface-container-high rounded-xl text-xs sm:text-sm text-on-surface placeholder:text-secondary/70 focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowInquiryModal(false)}
                    className="px-4 py-2 text-xs sm:text-sm text-secondary hover:text-on-surface transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-brand hover:bg-brand-hover text-white text-xs sm:text-sm font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Send Inquiry</span>
                    <span className="material-symbols-outlined text-[16px]">send</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default AuctionSellerCard;
