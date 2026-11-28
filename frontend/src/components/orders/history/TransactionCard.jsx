/**
 * TransactionCard Component
 * Implements the 4 distinct editorial card patterns from Stitch
 */

export const TransactionCard = ({
  transaction,
  onAction,
}) => {
  const isWinning = transaction.statusType === 'winning';
  const isOutbid = transaction.statusType === 'outbid';
  const isInTransit = transaction.statusType === 'in_transit';
  const isDelivered = transaction.statusType === 'delivered';

  // Dynamic card border styling based on status
  let cardBorderClass = 'border border-surface-container-high';
  if (isWinning) cardBorderClass = 'border-2 border-emerald-600/35';
  if (isOutbid) cardBorderClass = 'border-2 border-rose-500/35';

  // Header ribbon background styling
  let ribbonBgClass = 'bg-surface border-surface-container-high';
  if (isWinning) ribbonBgClass = 'bg-emerald-50/60 border-emerald-100';
  if (isOutbid) ribbonBgClass = 'bg-rose-50/60 border-rose-100';

  return (
    <article
      className={`bg-surface-container-lowest rounded-xl overflow-hidden shadow-2xs hover:shadow-md transition-shadow duration-200 ${cardBorderClass}`}
    >
      {/* 1. Header Ribbon */}
      <div
        className={`px-6 py-3.5 border-b flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm ${ribbonBgClass}`}
      >
        {/* Left: ID & Context Telemetry */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-secondary">
          {transaction.id && (
            <span className="font-bold text-on-surface tabular-nums">
              {transaction.lotNumber ? transaction.lotNumber : `Đơn hàng #${transaction.id}`}
            </span>
          )}

          {transaction.lotNumber && !transaction.id?.startsWith('LOT') && (
            <>
              <span>•</span>
              <span className="font-medium tabular-nums text-secondary">
                Lô #{transaction.lotNumber}
              </span>
            </>
          )}

          {transaction.auctionName && (
            <>
              <span>•</span>
              <span className="font-medium text-secondary">{transaction.auctionName}</span>
            </>
          )}

          {transaction.placedDate && (
            <>
              <span>•</span>
              <span className="text-secondary">Đặt lúc {transaction.placedDate}</span>
            </>
          )}

          {/* Time Remaining Countdown for Active Bids */}
          {transaction.timeRemaining && (
            <>
              <span>•</span>
              <span
                className={`flex items-center gap-1 font-semibold tabular-nums ${
                  isOutbid ? 'text-rose-700' : 'text-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">
                  {isOutbid ? 'timer' : 'alarm'}
                </span>
                <span>
                  Kết thúc sau: <strong className="font-bold">{transaction.timeRemaining}</strong>
                </span>
              </span>
            </>
          )}
        </div>

        {/* Right: Status Pill & Escrow Security Badge */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          {/* Status Badge */}
          {isInTransit && (
            <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 text-xs font-semibold flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-primary-container"></span>
              <span>{transaction.statusBadge}</span>
            </span>
          )}

          {isDelivered && (
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold flex items-center gap-1.5">
              <span
                className="material-symbols-outlined text-xs text-emerald-700 fill"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                check_circle
              </span>
              <span>{transaction.statusBadge}</span>
            </span>
          )}

          {isWinning && (
            <span className="px-3 py-0.5 rounded-full bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
              <span>{transaction.statusBadge}</span>
            </span>
          )}

          {isOutbid && (
            <span className="px-3 py-0.5 rounded-full bg-rose-600 text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs">
              <span className="material-symbols-outlined text-xs">warning</span>
              <span>{transaction.statusBadge}</span>
            </span>
          )}

          {/* Escrow Guarantee Pill */}
          {transaction.escrowStatus && (
            <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-secondary text-xs font-medium border border-surface-container-high hidden sm:inline-block">
              {transaction.escrowStatus}
            </span>
          )}
        </div>
      </div>

      {/* 2. Body Item Info & Price/Actions */}
      <div className="p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        {/* Left Column: Product Thumbnail + Details */}
        <div className="flex items-start gap-4 sm:gap-5 flex-1 w-full lg:w-auto">
          <img
            loading="lazy"
decoding="async"
src={transaction.image}
            alt={transaction.title}
            className="w-20 h-20 sm:w-24 sm:h-24 rounded-lg object-cover bg-surface border border-surface-container-high shrink-0"
            onError={(e) => {
              e.target.onerror = null;
              e.target.src = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=300&q=80';
            }}
          />

          <div className="flex-1 min-w-0">
            {/* Lot / Acquisition Taxonomy Pill */}
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-semibold tracking-wide uppercase ${
                  isWinning
                    ? 'bg-emerald-100 text-emerald-900'
                    : isOutbid
                    ? 'bg-rose-100 text-rose-900'
                    : 'bg-surface-container text-on-surface'
                }`}
              >
                {transaction.typeLabel}
              </span>
              <span className="text-secondary text-xs">{transaction.subCategory}</span>
            </div>

            {/* Product Title */}
            <h3 className="text-base sm:text-lg font-bold text-on-surface mb-1 leading-snug">
              {transaction.title}
            </h3>

            {/* Seller / Consignor Metadata */}
            <p className="text-xs sm:text-sm text-secondary mb-2 line-clamp-1">
              {transaction.sellerInfo}
            </p>

            {/* Telemetry Footer Meta */}
            <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs text-secondary">
              {/* In Transit Meta */}
              {transaction.trackingNumber && (
                <span className="flex items-center gap-1">
                  <span className="material-symbols-outlined text-[15px] text-secondary">
                    local_shipping
                  </span>
                  <span>
                    Mã vận đơn:{' '}
                    <strong className="text-on-surface tabular-nums font-semibold">
                      {transaction.trackingNumber}
                    </strong>
                  </span>
                </span>
              )}

              {transaction.eta && (
                <>
                  <span className="text-secondary/40">•</span>
                  <span className="flex items-center gap-1 text-emerald-800">
                    <span className="material-symbols-outlined text-[15px] text-emerald-700">
                      schedule
                    </span>
                    <span className="font-medium">{transaction.eta}</span>
                  </span>
                </>
              )}

              {/* Delivered Meta */}
              {transaction.deliveryDate && (
                <span className="flex items-center gap-1">
                  <span className="material-symbols-outlined text-[15px] text-emerald-700">
                    inventory_2
                  </span>
                  <span>
                    Đã giao ngày{' '}
                    <strong className="text-on-surface font-semibold">
                      {transaction.deliveryDate}
                    </strong>
                  </span>
                </span>
              )}

              {transaction.returnWindow && (
                <>
                  <span className="text-secondary/40">•</span>
                  <span>{transaction.returnWindow}</span>
                </>
              )}

              {/* Winning / Outbid Meta */}
              {transaction.metaText && (
                <span>{transaction.metaText}</span>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Price & Action Buttons */}
        <div className="flex flex-col lg:items-end justify-between self-stretch lg:self-auto gap-4 border-t lg:border-t-0 pt-4 lg:pt-0 border-surface-container-high w-full lg:w-auto shrink-0">
          {/* Price block */}
          <div className="lg:text-right">
            <p
              className={`text-xs font-semibold ${
                isOutbid
                  ? 'text-rose-700'
                  : isWinning
                  ? 'text-emerald-800'
                  : 'text-secondary'
              }`}
            >
              {transaction.priceLabel}
            </p>
            <p
              className={`text-xl sm:text-2xl font-bold tabular-nums tracking-tight ${
                isWinning ? 'text-emerald-900' : 'text-on-surface'
              }`}
            >
              {Number(transaction.price || 0).toLocaleString('vi-VN')} ₫
            </p>
            <p
              className={`text-[11px] ${
                isDelivered ? 'text-emerald-800 font-medium' : 'text-secondary'
              }`}
            >
              {transaction.priceNote}
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2.5 flex-wrap">
            {transaction.actions.map((act) => {
              if (act.iconOnly) {
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => onAction(act.id, transaction)}
                    className="p-2 text-secondary hover:text-on-surface rounded-lg hover:bg-surface-container transition-all border border-surface-container-high cursor-pointer"
                    title={act.label}
                  >
                    <span className="material-symbols-outlined text-[1.2rem]">
                      {act.icon}
                    </span>
                  </button>
                );
              }

              if (act.primary) {
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => onAction(act.id, transaction)}
                    className="px-4 py-2 bg-primary hover:bg-brand-dark text-white text-xs sm:text-sm font-semibold rounded-lg flex items-center gap-1.5 transition-all shadow-xs cursor-pointer active:scale-[0.98]"
                  >
                    {act.icon && (
                      <span className="material-symbols-outlined text-base">
                        {act.icon}
                      </span>
                    )}
                    <span>{act.label}</span>
                  </button>
                );
              }

              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => onAction(act.id, transaction)}
                  className="px-3.5 py-2 bg-surface-container-lowest hover:bg-surface-container text-on-surface border border-surface-container-high text-xs sm:text-sm font-medium rounded-lg transition-all flex items-center gap-1.5 cursor-pointer active:scale-[0.98]"
                >
                  {act.icon && (
                    <span className="material-symbols-outlined text-base text-secondary">
                      {act.icon}
                    </span>
                  )}
                  <span>{act.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </article>
  );
};
