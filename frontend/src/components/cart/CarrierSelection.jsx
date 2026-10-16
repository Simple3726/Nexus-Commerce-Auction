export const CarrierSelection = ({
  carriers = [
    {
      id: 'ghtk-priority',
      name: 'GHTK Express Priority Air',
      badge: 'RECOMMENDED FOR VALUABLES',
      deliveryTime: '24 – 48 Hours Guaranteed',
      price: 25.0,
      description: 'Armored air transit, live GPS telemetry, consignee PIN verification upon physical transfer.',
      icon: 'flight_takeoff',
    },
    {
      id: 'ghn-standard',
      name: 'GHN Secured Standard Freight',
      badge: null,
      deliveryTime: '3 – 5 Business Days',
      price: 12.0,
      description: 'Climate-controlled ground courier, tamper-evident sealed packaging, standard tracking.',
      icon: 'local_shipping',
    },
  ],
  selectedCarrierId = 'ghtk-priority',
  onSelectCarrier,
  deliveryNotes = '',
  onChangeDeliveryNotes,
}) => {
  return (
    <div className="bg-white border border-line rounded-xl p-6 sm:p-7 shadow-xs space-y-6">
      {/* Header */}
      <div className="pb-4 border-b border-line">
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-primary-fixed/50 text-primary flex items-center justify-center text-xs font-bold">
            3
          </span>
          <h2 className="text-lg font-bold text-ink">Delivery & Armored Transport</h2>
        </div>
        <p className="text-xs text-muted mt-1 leading-relaxed">
          Select carrier logistics tier. All shipments include full Lloyd's transit insurance and tamper-evident custody seals.
        </p>
      </div>

      {/* Carrier Options */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {carriers.map((carrier) => {
          const isSelected = selectedCarrierId === carrier.id;
          return (
            <div
              key={carrier.id}
              onClick={() => onSelectCarrier?.(carrier.id)}
              className={`p-5 rounded-xl border cursor-pointer transition-all flex flex-col justify-between relative ${
                isSelected
                  ? 'border-primary bg-primary-container/20 ring-1 ring-primary/40'
                  : 'border-line hover:border-outline-variant bg-surface'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected ? 'bg-primary text-white' : 'bg-surface-container text-ink'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {carrier.icon}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-xs sm:text-sm font-bold text-ink leading-tight">
                        {carrier.name}
                      </h3>
                      <p className="text-[11px] font-semibold text-primary mt-0.5">
                        {carrier.deliveryTime}
                      </p>
                    </div>
                  </div>

                  <span className="text-sm font-bold text-ink tabular-nums">
                    ${carrier.price.toFixed(2)}
                  </span>
                </div>

                {carrier.badge && (
                  <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded bg-primary-fixed/60 text-primary border border-outline-variant mb-2">
                    {carrier.badge}
                  </span>
                )}

                <p className="text-xs text-muted leading-relaxed">
                  {carrier.description}
                </p>
              </div>

              <div className="pt-4 mt-4 border-t border-line/60 flex items-center justify-between text-xs">
                <span className="text-secondary font-medium flex items-center gap-1">
                  <span className="material-symbols-outlined text-[15px] text-emerald-600">
                    verified_user
                  </span>
                  Full Transit Insurance
                </span>
                <span
                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                    isSelected ? 'border-primary bg-primary' : 'border-line'
                  }`}
                >
                  {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Special Transit Instructions */}
      <div className="space-y-2 pt-2">
        <label className="text-xs font-bold text-secondary uppercase tracking-wider block">
          Special Delivery Instructions / Gate Code (Optional)
        </label>
        <div className="relative">
          <input
            type="text"
            value={deliveryNotes}
            onChange={(e) => onChangeDeliveryNotes?.(e.target.value)}
            placeholder="e.g. Ring Apt 4B buzzer or request reception sign-off"
            className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-ink text-sm focus:outline-hidden focus:border-primary focus:bg-white transition-colors pl-9"
          />
          <span className="material-symbols-outlined absolute left-3 top-3 text-[18px] text-secondary">
            description
          </span>
        </div>
      </div>
    </div>
  );
};
