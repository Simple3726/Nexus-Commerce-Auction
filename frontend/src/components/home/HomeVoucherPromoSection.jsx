import { useState } from 'react';

export const HomeVoucherPromoSection = () => {
  const [copiedCode, setCopiedCode] = useState(null);

  const copyToClipboard = (code) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => {
      setCopiedCode(null);
    }, 2500);
  };

  const navigate = (path) => {
    if (window.nexusNavigate) {
      window.nexusNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <section className="py-14 sm:py-18 bg-gradient-to-r from-ink via-stone-900 to-neutral-950 text-white relative overflow-hidden border-b border-stone-800">
      {/* Decorative Gold Radial Accent */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-brand/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-72 h-72 bg-primary/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Text */}
          <div className="lg:col-span-6 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-amber-300 text-xs font-bold tracking-widest uppercase">
              <span className="material-symbols-outlined text-sm">loyalty</span>
              <span>COLLECTOR PRIVILEGE & DISCOUNTS</span>
            </div>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-tight">
              Exclusive Escrow Credits & Auction Fee Waivers
            </h2>
            <p className="text-sm sm:text-base text-stone-300 max-w-lg leading-relaxed">
              Elevate your collector acquisitions. Apply verified promotional codes at checkout for instant credit reductions and reduced premium rates.
            </p>
          </div>

          {/* Right Vouchers Grid */}
          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Voucher 1: NEXUSVIP */}
            <div className="bg-white/5 backdrop-blur-md border border-white/10 hover:border-amber-400/40 rounded-2xl p-5 space-y-4 transition-all">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[11px] font-bold text-amber-400 uppercase tracking-widest block">
                    Escrow Direct Buy
                  </span>
                  <span className="text-2xl font-extrabold text-white font-mono">$100 OFF</span>
                </div>
                <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[10px] font-bold">
                  ACTIVE
                </span>
              </div>
              <p className="text-xs text-stone-300 leading-relaxed">
                Applies instantly to any order above $1,000 funded via Nexus Smart Escrow.
              </p>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                <span className="font-mono font-bold text-sm tracking-wider text-amber-300">
                  NEXUSVIP
                </span>
                <button
                  type="button"
                  onClick={() => copyToClipboard('NEXUSVIP')}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[14px]">
                    {copiedCode === 'NEXUSVIP' ? 'check' : 'content_copy'}
                  </span>
                  <span>{copiedCode === 'NEXUSVIP' ? 'Copied!' : 'Copy Code'}</span>
                </button>
              </div>
            </div>

            {/* Voucher 2: FIRSTBID10 */}
            <div className="bg-white/5 backdrop-blur-md border border-white/10 hover:border-emerald-400/40 rounded-2xl p-5 space-y-4 transition-all">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-widest block">
                    Live Auction Room
                  </span>
                  <span className="text-2xl font-extrabold text-white font-mono">10% WAIVER</span>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-400/20 text-emerald-300 text-[10px] font-bold">
                  NEW BIDDERS
                </span>
              </div>
              <p className="text-xs text-stone-300 leading-relaxed">
                Save 10% on buyer premium settlement for your first winning auction hammer.
              </p>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                <span className="font-mono font-bold text-sm tracking-wider text-emerald-300">
                  FIRSTBID10
                </span>
                <button
                  type="button"
                  onClick={() => copyToClipboard('FIRSTBID10')}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[14px]">
                    {copiedCode === 'FIRSTBID10' ? 'check' : 'content_copy'}
                  </span>
                  <span>{copiedCode === 'FIRSTBID10' ? 'Copied!' : 'Copy Code'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* CTA banner below */}
        <div className="mt-8 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-400">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-amber-400 text-sm">verified</span>
            <span>Promotional credits auto-deducted at Escrow checkout. Backed by Nexus Treasury.</span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/products')}
            className="text-white hover:text-amber-300 font-semibold underline underline-offset-4 cursor-pointer"
          >
            Redeem now on Direct Buy Lots →
          </button>
        </div>
      </div>
    </section>
  );
};
