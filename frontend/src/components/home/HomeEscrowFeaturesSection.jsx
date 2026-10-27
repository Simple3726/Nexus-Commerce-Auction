export const HomeEscrowFeaturesSection = () => {
  const PILLARS = [
    {
      icon: 'lock_open_right',
      title: 'Smart Escrow Vault',
      badge: 'CRYPTOGRAPHIC LOCK',
      description:
        'Buyer funds are never remitted directly to the seller upon checkout. Money is held in multi-signature escrow vaults until physical delivery is validated.',
    },
    {
      icon: 'verified_user',
      title: 'Certified Authenticity',
      badge: '100% GUARANTEED',
      description:
        'Every timepiece, piece of fine jewelry, and collector optic is cataloged with verified serial registry, horological specs, and high-resolution macro records.',
    },
    {
      icon: 'local_shipping',
      title: 'Armored White-Glove Transit',
      badge: 'FULLY INSURED',
      description:
        'End-to-end telemetry and insured courier transit. High-value lots are dispatched in armored custody with real-time tracking.',
    },
    {
      icon: 'event_available',
      title: '7-Day Inspection Window',
      badge: 'BUYER REASSURANCE',
      description:
        'Take up to 7 business days post-delivery to inspect your lot in person. Release payment when fully satisfied or initiate zero-friction returns.',
    },
  ];

  return (
    <section className="py-16 sm:py-20 bg-background border-b border-line">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="text-xs font-bold text-primary tracking-widest uppercase block">
            The Nexus Protocol
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
            How Escrow Replaces Blind Trust With Certainty
          </h2>
          <p className="text-sm text-secondary leading-relaxed">
            Unlike standard marketplaces where buyers risk counterfeit goods or non-delivery, Nexus guarantees complete settlement security at every step.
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
                  <span className="text-[10px] font-bold text-secondary tracking-wider uppercase px-2 py-0.5 rounded bg-surface border border-line">
                    {item.badge}
                  </span>
                </div>

                <div className="space-y-2">
                  <h3 className="font-bold text-ink text-base tracking-tight">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-secondary leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-line flex items-center gap-1.5 text-xs font-semibold text-primary">
                <span>Learn Protocol</span>
                <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
