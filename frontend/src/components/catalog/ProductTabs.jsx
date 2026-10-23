import { useState } from 'react';

export const ProductTabs = ({ product }) => {
  const [activeTab, setActiveTab] = useState('specs'); // 'specs' | 'desc' | 'reviews'

  const defaultSpecs = [
    { label: 'Transducer Type', value: 'Planar Magnetic (50mm Ultra-thin Diaphragm with Neodymium Array)' },
    { label: 'Frequency Response', value: '10 Hz – 50,000 Hz (Extended Ultrasonic Range)' },
    { label: 'Impedance', value: '32 Ohms @ 1kHz (High Efficiency, Mobile Amp Friendly)' },
    { label: 'Sensitivity', value: '98 dB / 1mW' },
    { label: 'Total Harmonic Distortion (THD)', value: '< 0.1% (100 dB SPL @ 1kHz)' },
    { label: 'Weight', value: '390g (excluding cable)' },
    { label: 'Earcups', value: 'CNC Solid American Walnut with Acoustically Tuned Open Grille' },
    { label: 'Headband Construction', value: 'Aerospace-grade Aluminium with Genuine Lambskin Suspension Strap' },
    { label: 'Cable Assembly', value: '2.0m High-Purity Oxygen-Free Copper (OFC) with Braided Nylon Sleeve' },
    {
      label: "What's in the Box",
      value:
        'Reference Headphones, 2m OFC Cable, 6.35mm Gold-plated Adapter, Hard-shell Carrying Case, Authenticity Card with NFC Provenance Chip.',
    },
  ];

  const specs = product?.specs && product.specs.length > 0 ? product.specs : defaultSpecs;

  return (
    <section className="mt-16 bg-white border border-line rounded-xl p-6 lg:p-8 shadow-sm">
      {/* Tab Headers */}
      <div className="border-b border-line flex items-center gap-8 text-sm">
        <button
          type="button"
          onClick={() => setActiveTab('specs')}
          className={`pb-3 px-1 transition-all cursor-pointer font-bold ${
            activeTab === 'specs'
              ? 'text-ink border-b-2 border-primary'
              : 'text-secondary hover:text-ink'
          }`}
        >
          Specifications
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('desc')}
          className={`pb-3 px-1 transition-all cursor-pointer font-medium ${
            activeTab === 'desc'
              ? 'text-ink border-b-2 border-primary'
              : 'text-secondary hover:text-ink'
          }`}
        >
          Description & Engineering
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('reviews')}
          className={`pb-3 px-1 transition-all cursor-pointer font-medium flex items-center gap-1.5 ${
            activeTab === 'reviews'
              ? 'text-ink border-b-2 border-primary'
              : 'text-secondary hover:text-ink'
          }`}
        >
          <span>Buyer Reviews</span>
          <span className="bg-surface border border-line text-secondary text-[11px] px-2 py-0.5 rounded-full font-semibold">
            {product?.review_count || 148}
          </span>
        </button>
      </div>

      {/* Tab 1: Specifications */}
      {activeTab === 'specs' && (
        <div className="pt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* Key-Value Specs Table (8 cols) */}
          <div className="lg:col-span-8 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-ink">
                {product?.category?.name
                  ? `${product.category.name.toLowerCase().includes('tai nghe') ? 'Planar Magnetic Headphones' : product.category.name} Specifications`
                  : 'Acoustic & Mechanical Blueprint'}
              </h2>
              <span className="text-xs text-secondary hidden sm:inline">
                Verified Certified Nexus Lot
              </span>
            </div>

            <div className="border border-line rounded-lg overflow-hidden divide-y divide-line text-xs">
              {specs.map((item, idx) => (
                <div
                  key={item.label}
                  className={`grid grid-cols-1 md:grid-cols-3 p-3.5 ${
                    idx % 2 === 0 ? 'bg-surface/50' : 'bg-white'
                  }`}
                >
                  <span className="font-semibold text-ink">{item.label}</span>
                  <span className="md:col-span-2 text-secondary tabular-nums mt-0.5 md:mt-0">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Verification & Featured Review Quote (4 cols) */}
          <div className="lg:col-span-4 flex flex-col justify-between gap-6 bg-surface border border-line rounded-xl p-6 shadow-2xs">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <span className="text-[11px] uppercase tracking-wider text-primary font-bold">
                  Collector Endorsement
                </span>
                <span className="text-[11px] text-secondary">Verified Lot Inspection</span>
              </div>

              <div className="flex items-center gap-1 text-primary">
                {[...Array(5)].map((_, i) => (
                  <span key={i} className="material-symbols-outlined text-[16px] fill">
                    star
                  </span>
                ))}
              </div>

              <blockquote className="text-ink italic text-sm leading-relaxed">
                "Exceptional build quality and flawless provenance authentication. The finish matches the specifications with absolute fidelity."
              </blockquote>

              <div className="flex items-center gap-3 pt-2">
                <div className="w-10 h-10 rounded-full bg-white border border-line overflow-hidden shrink-0">
                  <img
                    src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80"
                    alt="Alex Vance"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div>
                  <p className="text-xs font-bold text-ink">Alex Vance</p>
                  <div className="flex items-center gap-1 text-[11px] text-emerald-600 font-medium">
                    <span className="material-symbols-outlined text-[13px] fill">verified</span>
                    <span>Verified Buyer • London Vault Transfer</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white border border-line rounded-lg p-3 text-center">
              <p className="text-[11px] text-secondary">
                Need bespoke lot inspection or vault delivery options?
              </p>
              <button
                type="button"
                className="mt-1 text-xs font-bold text-primary hover:underline cursor-pointer"
              >
                Contact Nexus Authentication Specialist
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Description & Engineering */}
      {activeTab === 'desc' && (
        <div className="pt-8 space-y-6 text-sm text-muted leading-relaxed max-w-4xl">
          <p className="text-base text-ink font-medium leading-relaxed">
            {product?.long_description || product?.description ||
              'The Studio Reference Planar Magnetic Gen-2 represents the pinnacle of high-fidelity acoustic craftsmanship.'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
            <div className="p-4 bg-surface rounded-lg border border-line space-y-2">
              <h3 className="font-bold text-ink text-sm">Escrow Provenance Guarantee</h3>
              <p className="text-xs text-secondary">
                Each unit undergoes rigorous bench testing and multi-point physical inspection before release from the secure regional vault.
              </p>
            </div>
            <div className="p-4 bg-surface rounded-lg border border-line space-y-2">
              <h3 className="font-bold text-ink text-sm">Insured Direct Logistics</h3>
              <p className="text-xs text-secondary">
                Dispatched with tamper-evident serial security seals and encrypted NFC verification certificates in temperature-monitored transit.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Reviews */}
      {activeTab === 'reviews' && (
        <div className="pt-8 space-y-4 max-w-4xl">
          <div className="flex items-center justify-between pb-4 border-b border-line">
            <div>
              <span className="text-2xl font-bold text-ink">4.9 / 5.0</span>
              <p className="text-xs text-secondary mt-0.5">Based on 148 verified collector reviews</p>
            </div>
            <button
              type="button"
              className="px-4 py-2 bg-primary text-white text-xs font-semibold rounded-lg hover:bg-primary-container transition-colors cursor-pointer"
            >
              Write a Review
            </button>
          </div>

          {[
            {
              author: 'Michael R.',
              role: 'Mastering Engineer',
              date: '2 days ago',
              rating: 5,
              comment: 'Unmatched acoustic fidelity at this price point. Sealed and verified provenance from Nexus Vault WH_001.',
            },
            {
              author: 'Elena Rostova',
              role: 'Audiophile Collector',
              date: '1 week ago',
              rating: 5,
              comment: 'Exquisite walnut grain and pristine OFC cabling. Flawless escrow settlement and insured delivery.',
            },
          ].map((rev, i) => (
            <div key={i} className="p-4 rounded-lg bg-surface border border-line space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-xs text-ink">{rev.author}</span>
                  <span className="text-[11px] text-secondary">• {rev.role}</span>
                </div>
                <span className="text-[11px] text-secondary">{rev.date}</span>
              </div>
              <div className="flex text-primary text-xs">
                {[...Array(rev.rating)].map((_, idx) => (
                  <span key={idx} className="material-symbols-outlined text-[14px] fill">
                    star
                  </span>
                ))}
              </div>
              <p className="text-xs text-muted">{rev.comment}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
