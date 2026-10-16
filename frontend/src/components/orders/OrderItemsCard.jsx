export const OrderItemsCard = ({ items }) => {
  return (
    <div className="bg-white border border-line rounded-xl p-6 shadow-xs space-y-6">
      <div className="flex items-center justify-between pb-3 border-b border-line">
        <h2 className="text-base sm:text-lg font-bold text-ink flex items-center gap-2">
          <span className="material-symbols-outlined text-brand">inventory</span>
          <span>Purchased Lots & Items ({items.length})</span>
        </h2>
        <span className="text-xs text-muted">Direct Settlement</span>
      </div>

      <div className="space-y-6">
        {items.map((item, index) => (
          <div
            key={item.id}
            className={`flex flex-col sm:flex-row gap-5 ${
              index !== items.length - 1 ? 'pb-6 border-b border-line' : ''
            }`}
          >
            {/* Thumbnail */}
            <div className="w-full sm:w-32 sm:h-32 bg-surface border border-line rounded-lg overflow-hidden shrink-0 flex items-center justify-center p-2 group">
              <img
                src={item.image}
                alt={item.title}
                className="w-full h-full object-cover object-center rounded transition-transform duration-200 group-hover:scale-105"
                loading="lazy"
              />
            </div>

            {/* Item Details */}
            <div className="flex-grow space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-block text-[11px] font-bold text-primary uppercase tracking-wider bg-surface-container px-2 py-0.5 rounded mb-1">
                    Lot #{item.lotNumber}
                  </span>
                  <h3 className="text-sm sm:text-base font-bold text-ink leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-xs text-muted mt-0.5">{item.subtitle}</p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm sm:text-base font-bold text-ink tabular-nums">
                    ${item.price.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </div>
                  <div className="text-[11px] text-muted">{item.priceLabel}</div>
                </div>
              </div>

              {/* Consignor & Attributes */}
              {item.consignor && (
                <div className="pt-1 flex flex-wrap items-center gap-y-1 gap-x-3 text-xs text-muted">
                  <span>
                    Consigned by: <strong className="text-ink">{item.consignor}</strong>
                  </span>
                  {item.consignorScore && (
                    <span className="inline-flex items-center text-[10px] font-semibold text-primary bg-surface-container px-1.5 py-0.5 rounded">
                      Score: {item.consignorScore}
                    </span>
                  )}
                  <span>• Qty: {item.quantity}</span>
                </div>
              )}

              {/* Trust Badges */}
              <div className="pt-2 flex flex-wrap items-center gap-2">
                {(item.sealNumber || item.vaultSeal) && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink bg-surface border border-outline-variant px-2.5 py-1 rounded">
                    <span className="material-symbols-outlined text-xs text-brand">lock</span>
                    Security Seal: #{item.sealNumber || item.vaultSeal}
                  </span>
                )}
                {item.provenanceCard && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink bg-surface border border-line px-2.5 py-1 rounded">
                    <span className="material-symbols-outlined text-xs text-primary">verified</span>
                    NFC Authenticity Card Included
                  </span>
                )}
                {item.packagingNote && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-on-surface-variant bg-surface px-2.5 py-1 rounded border border-line">
                    <span className="material-symbols-outlined text-xs">inventory_2</span>
                    {item.packagingNote}
                  </span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
