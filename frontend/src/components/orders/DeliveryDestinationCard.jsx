export const DeliveryDestinationCard = ({ destination = {} }) => {
  const addressLines = Array.isArray(destination.addressLines) && destination.addressLines.length > 0
    ? destination.addressLines
    : [destination.address || 'Địa chỉ giao hàng tiêu chuẩn'].filter(Boolean);

  return (
    <div className="bg-white border border-line rounded-xl p-6 shadow-xs space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-line">
        <h3 className="text-base font-bold text-ink flex items-center gap-2">
          <span className="material-symbols-outlined text-brand">location_on</span>
          <span>Địa chỉ nhận hàng</span>
        </h3>
        <span className="text-[11px] text-primary font-semibold bg-surface-container px-2 py-0.5 rounded">
          {destination.verifiedBadge || 'Địa chỉ xác thực'}
        </span>
      </div>

      <div className="space-y-1.5 text-xs sm:text-sm text-muted">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-ink text-sm sm:text-base">
            {destination.recipientName || 'Khách hàng'}
          </span>
          <span className="text-[11px] text-on-surface-variant font-medium shrink-0">
            {destination.collectorTier || 'Người mua xác thực'}
          </span>
        </div>

        {destination.phone && (
          <p className="text-ink font-medium tabular-nums flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[15px] text-muted">call</span>
            <span>{destination.phone}</span>
          </p>
        )}

        <div className="leading-relaxed text-ink pt-0.5 space-y-0.5">
          {addressLines.map((line, idx) => (
            <p key={idx}>{line}</p>
          ))}
        </div>

        {(destination.specialInstruction || destination.deliveryNotes) && (
          <div className="pt-2">
            <div className="p-3 bg-surface border border-line rounded text-xs text-muted space-y-1">
              <span className="font-semibold text-ink flex items-center gap-1">
                <span className="material-symbols-outlined text-xs text-brand">shield</span>
                Ghi chú giao hàng:
              </span>
              <p className="leading-relaxed">{destination.specialInstruction || destination.deliveryNotes}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
