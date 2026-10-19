import Icon from '../../common/Icon';

export function PrintShippingLabelModal({ order, isOpen, onClose }) {
  if (!isOpen || !order) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-[#DDD8CE] overflow-hidden flex flex-col my-8 animate-fadeIn">
        {/* Modal Toolbar Header */}
        <div className="bg-[#FAF9F5] px-6 py-3.5 border-b border-[#E5E2DA] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icon name="print" className="size-5 text-[#E46E2E]" />
            <h3 className="text-sm font-bold text-[#222222]">
              Phiếu gửi hàng & Vận đơn (Shipping Label)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#737373] hover:text-[#222222] rounded-md transition-colors cursor-pointer"
          >
            <Icon name="close" className="size-5" />
          </button>
        </div>

        {/* Printable Label Canvas */}
        <div className="p-6 overflow-y-auto max-h-[75vh]">
          <div
            id="printable-shipping-label"
            className="border-2 border-black rounded-lg p-5 font-sans text-black space-y-4 bg-white"
          >
            {/* Header / Brand & Hub routing */}
            <div className="border-b-2 border-black pb-3 flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="w-6 h-6 rounded bg-black text-white flex items-center justify-center font-black text-xs">
                    N
                  </span>
                  <span className="font-black text-base tracking-tight">NEXUS LOGISTICS</span>
                </div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-600 mt-0.5">
                  Air Waybill (AWB) • {order.fulfillment.carrier}
                </div>
              </div>

              <div className="text-right">
                <span className="border-2 border-black px-2 py-0.5 font-mono font-black text-sm uppercase">
                  SGN-HUB-08
                </span>
                <div className="text-[10px] font-bold text-neutral-600 mt-0.5">
                  Phân vùng: TP.HCM
                </div>
              </div>
            </div>

            {/* Tracking Barcode simulation */}
            <div className="py-2 text-center border-b-2 border-black space-y-1">
              <div className="h-14 bg-[repeating-linear-gradient(90deg,#000_0px,#000_2px,#fff_2px,#fff_5px,#000_5px,#000_8px,#fff_8px,#fff_10px,#000_10px,#000_13px,#fff_13px,#fff_15px,#000_15px,#000_19px,#fff_19px,#fff_21px)] w-4/5 mx-auto"></div>
              <div className="font-mono font-black text-base tracking-widest">
                {order.fulfillment.trackingNumber}
              </div>
              <div className="text-[10px] text-neutral-600 font-mono">
                Mã đơn hàng: {order.orderNumber} ({order.typeLabel})
              </div>
            </div>

            {/* Sender & Recipient addresses */}
            <div className="grid grid-cols-2 gap-4 border-b-2 border-black pb-3 text-xs">
              {/* Sender */}
              <div className="border-r border-black pr-3 space-y-1">
                <span className="font-black uppercase text-[10px] tracking-wider block bg-black text-white px-1 py-0.2 w-max">
                  NGƯỜI GỬI (FROM)
                </span>
                <div className="font-bold">Aura Tech Official Store</div>
                <div>SĐT: 028 7300 8899</div>
                <div className="text-[11px] text-neutral-700">
                  Kho tổng Nexus Hub, 102 Xa Lộ Hà Nội, P.Hiệp Phú, TP.Thủ Đức, TP.HCM
                </div>
              </div>

              {/* Recipient */}
              <div className="space-y-1">
                <span className="font-black uppercase text-[10px] tracking-wider block bg-black text-white px-1 py-0.2 w-max">
                  NGƯỜI NHẬN (TO)
                </span>
                <div className="font-bold text-sm">{order.buyer.name}</div>
                <div className="font-mono font-bold text-xs">{order.buyer.phone}</div>
                <div className="text-[11px] text-neutral-800 leading-snug">
                  {order.buyer.address}
                </div>
              </div>
            </div>

            {/* Package Contents Checklist */}
            <div className="border-b-2 border-black pb-3 space-y-2 text-xs">
              <div className="flex justify-between items-center font-bold text-[11px] uppercase">
                <span>Nội dung hàng hoá ({order.items.length} món)</span>
                <span>SL</span>
              </div>
              <div className="divide-y divide-neutral-200">
                {order.items.map((item, idx) => (
                  <div key={idx} className="py-1 flex justify-between items-center text-[11px]">
                    <span className="line-clamp-1 max-w-[360px]">
                      {item.title} ({item.variant})
                    </span>
                    <span className="font-bold font-mono">× {item.quantity}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Payment & COD Section */}
            <div className="flex items-center justify-between pt-1">
              <div className="space-y-0.5">
                <span className="text-[10px] uppercase font-bold text-neutral-600 block">
                  TIỀN THU HỘ (COD):
                </span>
                <span className="font-black text-xl font-mono">0 VNĐ</span>
                <span className="text-[10px] text-neutral-600 block">
                  (Đã thanh toán 100% qua Nexus Escrow Vault)
                </span>
              </div>

              <div className="text-right border-2 border-dashed border-black p-2 rounded">
                <span className="text-[10px] font-bold block uppercase">Chữ ký người nhận</span>
                <div className="h-10 w-28"></div>
                <span className="text-[9px] text-neutral-500 block">Xác nhận hàng nguyên vẹn</span>
              </div>
            </div>

            {/* Note & Inspection Warning */}
            <div className="border-t border-black pt-2 text-[10px] text-neutral-700 leading-tight">
              <strong>LƯU Ý GIAO HÀNG:</strong> Cho khách hàng đồng kiểm tra ngoại quan. Quay video mở gói hàng làm bằng chứng nếu phát sinh khiếu nại.
            </div>
          </div>
        </div>

        {/* Modal Action Controls */}
        <div className="bg-[#FAF9F5] px-6 py-3.5 border-t border-[#E5E2DA] flex items-center justify-between">
          <span className="text-xs text-[#737373]">
            Khổ in khuyến nghị: Decal A6 hoặc A5 nhiệt
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-[#737373] hover:text-[#222222] transition-colors cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#222222] hover:bg-neutral-800 rounded-lg transition-all cursor-pointer shadow-sm"
            >
              <Icon name="print" className="size-4" />
              <span>In ngay (Print)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
