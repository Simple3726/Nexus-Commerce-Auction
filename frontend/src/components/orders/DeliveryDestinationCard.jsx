export const DeliveryDestinationCard = ({ destination }) => {
  return (
    <div className="bg-white border border-line rounded-xl p-6 shadow-xs space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-line">
        <h3 className="text-base font-bold text-ink flex items-center gap-2">
          <span className="material-symbols-outlined text-brand">location_on</span>
          <span>Delivery Destination</span>
        </h3>
        <span className="text-[11px] text-primary font-semibold bg-surface-container px-2 py-0.5 rounded">
          {destination.verifiedBadge}
        </span>
      </div>

      <div className="space-y-2 text-xs sm:text-sm text-muted">
        <div className="flex items-center justify-between">
          <span className="font-bold text-ink text-sm sm:text-base">
            {destination.recipientName}
          </span>
          <span className="text-[11px] text-on-surface-variant font-medium">
            {destination.collectorTier}
          </span>
        </div>

        <p className="text-ink font-medium tabular-nums">{destination.phone}</p>

        <p className="leading-relaxed text-ink">
          {destination.addressLines.map((line, idx) => (
            <span key={idx} className="block">
              {line}
            </span>
          ))}
        </p>

        {destination.specialInstruction && (
          <div className="pt-2">
            <div className="p-3 bg-surface border border-line rounded text-xs text-muted space-y-1">
              <span className="font-semibold text-ink flex items-center gap-1">
                <span className="material-symbols-outlined text-xs text-brand">shield</span>
                Special Delivery Instruction:
              </span>
              <p className="leading-relaxed">{destination.specialInstruction}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
