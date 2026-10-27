export const HomeEscrowFeaturesSection = () => {
  const PILLARS = [
    {
      icon: 'lock_open_right',
      title: 'Smart Escrow Vault',
      subtitle: 'Safe Payment Holding',
      badge: 'ESCROW SAFE',
      description:
        'Your money is not released to the seller right away. Nexus holds funds safely until you receive your order and verify its condition.',
    },
    {
      icon: 'verified_user',
      title: 'Certified Authenticity',
      subtitle: '100% Genuine Guaranteed',
      badge: '100% AUTHENTIC',
      description:
        'Every watch, jewelry piece, and luxury item undergoes serial number checks and provenance verification before handover.',
    },
    {
      icon: 'local_shipping',
      title: 'Armored White-Glove Transit',
      subtitle: 'Insured Doorstep Delivery',
      badge: 'FULLY INSURED',
      description:
        'High-value items are packaged in tamper-evident security boxes, fully insured in transit, and tracked in real time to your door.',
    },
    {
      icon: 'event_available',
      title: '7-Day Inspection Window',
      subtitle: '7 Days to Test & Review',
      badge: '7-DAY RETURNS',
      description:
        'You have 7 days after delivery to physically inspect your item. Payment is only released when you are satisfied, with easy returns.',
    },
  ];

  return (
    <section className="py-16 sm:py-20 bg-background border-b border-line">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="text-xs font-bold text-primary tracking-widest uppercase block">
            Buyer Protection Guarantee
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
            Shop with Confidence: Your Funds Stay Protected Until Delivery
          </h2>
          <p className="text-sm text-secondary leading-relaxed">
            Unlike ordinary classifieds where buyers bear the risk of counterfeit goods or missing shipments, Nexus protects 100% of your funds at every step.
          </p>
        </div>

        {/* 4 Pillars Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {PILLARS.map((item, idx) => (
            <div
              key={idx}
              className="bg-white border border-line rounded-2xl p-6 space-y-4 hover:shadow-md hover:border-primary/40 transition-all duration-300 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-xl bg-surface border border-line flex items-center justify-center text-primary">
                    <span className="material-symbols-outlined text-2xl">{item.icon}</span>
                  </div>
                  <span className="text-[10px] font-bold text-primary tracking-wider uppercase px-2 py-0.5 rounded bg-primary/10 border border-primary/20">
                    {item.badge}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h3 className="font-bold text-ink text-base tracking-tight">{item.title}</h3>
                  <p className="text-xs font-semibold text-primary">{item.subtitle}</p>
                  <p className="text-xs sm:text-sm text-secondary leading-relaxed pt-1">
                    {item.description}
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-line flex items-center gap-1.5 text-xs font-semibold text-primary">
                <span>Learn more about Escrow Protection</span>
                <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
