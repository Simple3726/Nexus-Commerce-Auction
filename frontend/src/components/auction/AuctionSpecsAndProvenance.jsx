export const AuctionSpecsAndProvenance = ({
  description,
  specifications = [],
  provenance = [],
}) => {
  return (
    <div className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-5 sm:p-8 space-y-6 shadow-2xs">
      {/* Title & Narrative Description */}
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-on-surface tracking-tight">
          Detailed Specifications &amp; Narrative Overview
        </h2>
        <p className="text-sm sm:text-base text-secondary mt-3 leading-relaxed">
          {description ||
            'The Aether Chrono-01 Flying Tourbillon is an exclusive single-piece prototype handcrafted by Chronos Atelier with a Grade 5 Titanium chassis and a 60-second flying tourbillon cage.'}
        </p>
      </div>

      {/* Specifications Matrix */}
      {specifications.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 py-2 border-y border-surface-container-high">
          {specifications.map((spec, idx) => (
            <div
              key={idx}
              className="p-3 bg-surface-container-low/70 rounded-lg border border-surface-container-high/60"
            >
              <span className="text-[11px] font-semibold text-secondary tracking-wide block">
                {spec.label}
              </span>
              <span className="text-on-surface font-semibold text-xs sm:text-sm mt-0.5 block truncate">
                {spec.value}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Historical Provenance & Chain of Custody */}
      {provenance.length > 0 && (
        <div className="space-y-3 pt-2">
          <h3 className="text-base sm:text-lg font-bold text-on-surface">
            Provenance &amp; Chain of Custody
          </h3>
          <ul className="space-y-2.5 text-xs sm:text-sm text-secondary">
            {provenance.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="text-brand font-bold text-base leading-none mt-0.5">•</span>
                <div>
                  <strong className="text-on-surface font-semibold">{item.period}: </strong>
                  <span>{item.detail}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default AuctionSpecsAndProvenance;
