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
    <div className="bg-white border border-[#E5E5E0] rounded-2xl p-6 sm:p-7 shadow-xs space-y-6 font-sans">
      {/* Header */}
      <div className="pb-4 border-b border-[#E5E5E0]">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center text-xs font-bold border border-[#E46E2E]/20">
            3
          </span>
          <h2 className="text-base sm:text-lg font-bold text-[#222222]">Delivery & Armored Transport</h2>
        </div>
        <p className="text-xs text-[#71717A] mt-1 leading-relaxed">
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
                  ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                  : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-[#E46E2E] text-white shadow-xs'
                          : 'bg-[#FAF9F5] text-[#71717A] border border-[#E5E5E0]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]">{carrier.icon}</span>
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-[#222222]">{carrier.name}</h4>
                      <p className="text-xs font-semibold text-emerald-700">{carrier.deliveryTime}</p>
                    </div>
                  </div>

                  <span
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-1 ${
                      isSelected ? 'border-[#E46E2E] bg-[#E46E2E]' : 'border-[#E5E5E0]'
                    }`}
                  >
                    {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </span>
                </div>

                <p className="text-xs text-[#71717A] leading-relaxed mt-2">{carrier.description}</p>
              </div>

              <div className="mt-4 pt-3 border-t border-[#E5E5E0] flex items-center justify-between">
                {carrier.badge ? (
                  <span className="text-[10px] font-bold text-[#E46E2E] bg-[#FFF8F5] px-2 py-0.5 rounded-full border border-[#E46E2E]/30">
                    {carrier.badge}
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-[#71717A] bg-[#FAF9F5] px-2 py-0.5 rounded-full border border-[#E5E5E0]">
                    STANDARD SECURE
                  </span>
                )}
                <span className="text-sm font-bold text-[#222222] tabular-nums">
                  ${carrier.price.toFixed(2)} USD
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Special Delivery Instructions */}
      <div className="space-y-2 pt-2">
        <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider block">
          White-Glove Delivery Instructions (Optional)
        </label>
        <textarea
          rows={2}
          value={deliveryNotes}
          onChange={(e) => onChangeDeliveryNotes?.(e.target.value)}
          placeholder="e.g., Deliver to front concierge desk, require 2-person courier handling..."
          className="w-full p-3 text-xs rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all placeholder:text-neutral-400"
        />
      </div>
    </div>
  );
};

export default CarrierSelection;
