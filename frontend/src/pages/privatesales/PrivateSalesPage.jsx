import { useState } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { PrivateConciergeModal } from '../../components/privatesales/PrivateConciergeModal';

const PRIVATE_TREATY_LOTS = [
  {
    id: 'prv-bds-thao-dien',
    title: 'Thao Dien Riverside Luxury Villa Compound',
    category: 'Trophy Real Estate',
    price: 3500000,
    priceFormatted: '$3,500,000.00 USD',
    image: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1200&q=80',
    provenance: 'Direct from Original Estate Developer • Riverfront Dock Rights Included',
    curatorNotes: 'Over 1,200m² private grounds with deep-water yacht slipway and smart surveillance.',
    badge: 'EXCLUSIVE PRIVATE TREATY',
    location: 'District 2, Ho Chi Minh City',
  },
  {
    id: 'prv-hor-patek-5270p',
    title: 'Patek Philippe Grand Complications 5270P Perpetual Chrono',
    category: 'Haute Horology',
    price: 2150000,
    priceFormatted: '$215,000.00 USD',
    image: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=1200&q=80',
    provenance: 'Single Owner Collector • Double Factory Sealed Box & Papers (2022)',
    curatorNotes: 'Solid 950 Platinum case with natural diamond nestled between lugs at 6 o’clock.',
    badge: 'UNTOUCHED PROVENANCE',
    location: 'Geneva FreePort Vault',
  },
  {
    id: 'prv-jew-diamond-5ct',
    title: '5.20ct VVS1 D-Flawless Cushion Diamond Ring',
    category: 'High Jewelry & Gemstones',
    price: 145000,
    priceFormatted: '$145,000.00 USD',
    image: 'https://images.unsplash.com/photo-1605100804763-247f67b3557e?auto=format&fit=crop&w=1200&q=80',
    provenance: 'GIA Dual-Laser Inscribed • Type IIa Chemical Purity Certified',
    curatorNotes: 'Zero fluorescence with exceptional fire and bilateral symmetry mounted in platinum.',
    badge: 'GIA DUAL-CERTIFIED',
    location: 'Zurich Vault Registry',
  },
  {
    id: 'prv-opt-leica-mp',
    title: 'Leica MP 0.72 Anthracite Special Edition (1 of 50 Global)',
    category: 'Rare Collector Optics',
    price: 38500,
    priceFormatted: '$38,500.00 USD',
    image: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1200&q=80',
    provenance: 'Factory Archival Provenance • Unfired Shutter in Original Presentation Cask',
    curatorNotes: 'Fitted with matched Summicron-M 35mm f/2 ASPH in matching matte anthracite.',
    badge: 'ARCHIVAL GRADE',
    location: 'Wetzlar Private Reserve',
  },
  {
    id: 'prv-hor-valjoux-proto',
    title: '1970s Valjoux 72 Mechanical Chronograph Prototype',
    category: 'Independent Horology',
    price: 18500,
    priceFormatted: '$18,500.00 USD',
    image: 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1200&q=80',
    provenance: 'Acquired from Master Watchmaker Estate • Original Unpolished Bezel',
    curatorNotes: 'Pristine column-wheel engagement with all original tritium patina.',
    badge: 'HISTORIC SPECIMEN',
    location: 'HCMC Certified Atelier',
  },
  {
    id: 'prv-job-architect-retainer',
    title: 'Senior Fintech & Escrow Microservices Architect Advisory',
    category: 'Executive Talent Advisory',
    price: 54000,
    priceFormatted: '$54,000.00 USD / Annual Retainer',
    image: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80',
    provenance: '12+ Years High-Concurrency Architecture • Verified Clean Security Clearance',
    curatorNotes: 'Exclusive advisory retainer for private banks, exchanges, and high-frequency platforms.',
    badge: 'VERIFIED CREDENTIALS',
    location: 'Global Remote & Onsite',
  },
];

export const PrivateSalesPage = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeLot, setActiveLot] = useState(null);

  const handleOpenGeneralInquiry = () => {
    setActiveLot(null);
    setIsModalOpen(true);
  };

  const handleOpenLotInquiry = (lot) => {
    setActiveLot(lot);
    setIsModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-background text-on-surface antialiased flex flex-col selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* Top Navigation */}
      <CatalogHeader />

      <main className="flex-1">
        {/* VIP Hero Banner */}
        <section className="relative overflow-hidden bg-gradient-to-b from-stone-950 via-ink to-neutral-900 text-white pt-16 pb-20 sm:pt-24 sm:pb-28 border-b border-stone-800">
          <div className="absolute top-0 right-1/4 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-10 w-72 h-72 bg-primary/10 rounded-full blur-3xl pointer-events-none" />

          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-8 text-center max-w-4xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-amber-300 text-xs font-bold tracking-widest uppercase">
              <span className="material-symbols-outlined text-sm">lock</span>
              <span>NEXUS PRIVATE TREATY • STRICT CONFIDENTIALITY</span>
            </div>

            <div className="space-y-4">
              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.12]">
                Off-Market Masterpieces &{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-400 to-amber-100">
                  Discreet Acquisitions.
                </span>
              </h1>
              <p className="text-sm sm:text-base lg:text-lg text-stone-300 max-w-2xl mx-auto leading-relaxed font-normal">
                Curated for family offices, verified collectors, and private estates. Every transaction is conducted under strict mutual non-disclosure and settled via institutional multi-signature cryptographic escrow.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
              <button
                type="button"
                onClick={handleOpenGeneralInquiry}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-ink font-bold text-sm transition-all shadow-lg hover:shadow-xl cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">support_agent</span>
                <span>Inquire with a Private Client Specialist</span>
              </button>

              <a
                href="#curated-lots"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-sm transition-all cursor-pointer"
              >
                <span>Explore Off-Market Collection</span>
                <span className="material-symbols-outlined text-[18px]">arrow_downward</span>
              </a>
            </div>

            {/* 4 Pillars of Discretion */}
            <div className="pt-8 border-t border-white/10 grid grid-cols-2 md:grid-cols-4 gap-6 text-left">
              <div className="space-y-1">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5 uppercase">
                  <span className="material-symbols-outlined text-sm">visibility_off</span>
                  Total Anonymity
                </span>
                <p className="text-[11px] text-stone-400">
                  Buyer and consignor identities shielded under strict non-disclosure.
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5 uppercase">
                  <span className="material-symbols-outlined text-sm">encrypted</span>
                  Multi-Sig Escrow
                </span>
                <p className="text-[11px] text-stone-400">
                  Cryptographic treasury locking with no unilateral fund movement.
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5 uppercase">
                  <span className="material-symbols-outlined text-sm">domain_verification</span>
                  In-Vault Inspection
                </span>
                <p className="text-[11px] text-stone-400">
                  Private viewing suites in Geneva, Zurich, Tokyo, and Saigon.
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5 uppercase">
                  <span className="material-symbols-outlined text-sm">verified</span>
                  Dedicated Director
                </span>
                <p className="text-[11px] text-stone-400">
                  Single-point advisor liaison throughout negotiation and transit.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Curated Private Treaty Collection */}
        <section id="curated-lots" className="py-16 sm:py-24 bg-background">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface border border-line text-xs font-bold text-secondary uppercase tracking-wider">
                  <span className="w-2 h-2 rounded-full bg-amber-600"></span>
                  <span>CURRENT PRIVATE INVENTORY</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
                  Trophy Assets Available via Private Treaty
                </h2>
                <p className="text-sm text-secondary max-w-xl">
                  These lots are not accessible through public open auctions. To request private inspection dossiers or submit purchase offers, contact our private client desk.
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenGeneralInquiry}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-primary hover:text-primary-hover transition-colors cursor-pointer self-start md:self-auto"
              >
                <span>Request Custom Sourcing Brief →</span>
              </button>
            </div>

            {/* Grid of 6 Private Treaty Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {PRIVATE_TREATY_LOTS.map((lot) => (
                <div
                  key={lot.id}
                  className="bg-white border border-line rounded-2xl overflow-hidden shadow-xs hover:shadow-xl transition-all duration-300 flex flex-col justify-between group"
                >
                  {/* Image */}
                  <div className="relative aspect-[4/3] bg-surface-container-low overflow-hidden">
                    <img
                      src={lot.image}
                      alt={lot.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute top-3 left-3">
                      <span className="px-2.5 py-1 rounded-md bg-black/85 backdrop-blur-md text-amber-300 text-[10px] font-bold tracking-wider uppercase">
                        {lot.badge}
                      </span>
                    </div>
                    <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-md bg-white/90 backdrop-blur-md text-ink text-[11px] font-semibold flex items-center gap-1 shadow-2xs">
                      <span className="material-symbols-outlined text-[14px] text-secondary">
                        location_on
                      </span>
                      <span>{lot.location}</span>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                    <div className="space-y-2">
                      <span className="text-[11px] font-bold text-primary uppercase tracking-wider block">
                        {lot.category}
                      </span>
                      <h3 className="font-bold text-ink text-lg leading-snug line-clamp-2 group-hover:text-primary transition-colors">
                        {lot.title}
                      </h3>
                      <p className="text-xs text-secondary leading-relaxed line-clamp-2">
                        {lot.curatorNotes}
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-surface border border-line text-xs space-y-1.5 text-secondary">
                      <div className="flex items-center gap-1 font-semibold text-ink">
                        <span className="material-symbols-outlined text-sm text-emerald-700">
                          verified
                        </span>
                        <span>Provenance Status</span>
                      </div>
                      <p className="text-[11px] leading-tight text-muted line-clamp-2">
                        {lot.provenance}
                      </p>
                    </div>

                    {/* Pricing & Inquiry Action */}
                    <div className="pt-2 border-t border-line flex items-center justify-between gap-4">
                      <div>
                        <span className="text-[11px] text-secondary font-medium block">
                          Private Treaty Asking
                        </span>
                        <span className="text-lg font-extrabold text-ink font-mono">
                          {lot.priceFormatted}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenLotInquiry(lot)}
                        className="px-4 py-2.5 rounded-xl bg-ink hover:bg-black text-white text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5 shrink-0"
                      >
                        <span className="material-symbols-outlined text-[15px]">lock</span>
                        <span>Inquire Privately</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Advisory Consultation Banner */}
        <section className="py-14 bg-surface-container-low border-t border-line">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="bg-white border border-line rounded-2xl p-8 sm:p-12 flex flex-col md:flex-row items-center justify-between gap-8 shadow-xs">
              <div className="space-y-2 max-w-xl text-center md:text-left">
                <span className="text-xs font-bold text-primary uppercase tracking-widest block">
                  Private Sourcing Mandates
                </span>
                <h3 className="text-2xl font-bold text-ink tracking-tight">
                  Seeking a Specific Rare Reference or Architectural Holding?
                </h3>
                <p className="text-sm text-secondary leading-relaxed">
                  Our private client directors execute confidential buy-side mandates for verified collectors worldwide with zero public disclosure.
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenGeneralInquiry}
                className="px-8 py-3.5 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs sm:text-sm font-bold transition-all shadow-md cursor-pointer shrink-0"
              >
                Schedule Private Consultation
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Global Footer */}
      <CatalogFooter />

      {/* Interactive Concierge Modal */}
      <PrivateConciergeModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        selectedLot={activeLot}
      />
    </div>
  );
};

export default PrivateSalesPage;
