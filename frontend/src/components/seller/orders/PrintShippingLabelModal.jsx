import Icon from '../../common/Icon';
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../ui';
import { getStoredAuthUser } from '../../../api/user';
import { formatVND } from '../../../utils/currency';

function BarcodeSVG({ code }) {
  const pattern = [
    2, 1, 1, 2, 3, 1, 1, 2, 1, 3, 2, 1, 1, 1, 3, 2, 2, 1, 1, 2, 2, 3, 1, 1,
    1, 3, 2, 1, 2, 1, 1, 1, 2, 3, 2, 1, 2, 2, 1, 1, 1, 3, 1, 2, 3, 1, 2, 1,
    2, 1, 1, 3, 1, 2, 1, 2, 2, 1, 3, 1, 3, 1, 1, 2, 2, 1, 1, 2, 3, 2, 1, 1
  ];
  let x = 10;

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 280 48" className="w-72 h-12 mx-auto" aria-label={`Mã vạch: ${code}`}>
        {pattern.map((width, idx) => {
          const isBar = idx % 2 === 0;
          const currentX = x;
          x += width * 3.2;
          return isBar ? (
            <rect key={idx} x={currentX} y="0" width={width * 3.2} height="48" fill="#000000" />
          ) : null;
        })}
      </svg>
      <span className="font-mono text-xs font-bold tracking-widest text-black mt-1">
        {code}
      </span>
    </div>
  );
}

export function PrintShippingLabelModal({ order, isOpen, onClose }) {
  if (!isOpen || !order) return null;

  const currentUser = getStoredAuthUser();
  const senderName =
    order.sellerName ||
    currentUser?.storeName ||
    currentUser?.name ||
    'Đối tác Bán hàng NEXUS';
  const senderPhone = order.sellerPhone || currentUser?.phone || '1900 636 888';
  const senderAddress =
    order.sellerAddress ||
    'Trung tâm Hoàn tất Đơn hàng NEXUS, 72 Lê Thánh Tôn, Phường Bến Nghé, TP. Hồ Chí Minh';

  const paymentMethod = String(order.paymentMethod || order.payment?.method || '').toUpperCase();
  const isCodOrder = paymentMethod === 'COD' && order.status !== 'PAID';
  const codDisplayAmount = isCodOrder
    ? Number(order.financials?.escrowTotal ?? order.totalAmount ?? 0)
    : 0;

  const handlePrint = () => {
    window.print();
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose?.();
      }}
    >
      <DialogContent
        onClose={onClose}
        aria-label="Phiếu gửi hàng vận chuyển"
        className="seller-orders-nimbus bg-white rounded-xl max-w-lg w-full shadow-xl border border-[#DDD8CE] overflow-hidden flex flex-col p-0 max-h-[85vh]"
      >
        {/* Modal Toolbar Header */}
        <DialogHeader className="bg-[#FAF9F5] px-5 py-3.5 border-b border-[#E5E2DA] shrink-0">
          <DialogTitle className="flex items-center gap-2 text-sm font-semibold text-[#1A1A1A]">
            <Icon name="print" aria-hidden="true" className="size-4 text-[#E46E2E]" />
            <span>Phiếu gửi hàng vận chuyển</span>
          </DialogTitle>
        </DialogHeader>

        {/* Printable Label Canvas */}
        <div className="p-5 overflow-y-auto flex-1 custom-scrollbar">
          <div
            id="printable-shipping-label"
            className="border border-black rounded p-4 text-black space-y-3 bg-white text-xs"
          >
            {/* Header: Carrier & Hub */}
            <div className="border-b border-black pb-2.5 flex items-start justify-between">
              <div>
                <div className="font-bold text-sm text-black tracking-tight">
                  GIAO NHẬN NEXUS
                </div>
                <div className="text-[11px] text-[#52525B] mt-0.5">
                  Đơn vị vận chuyển: {order.fulfillment?.carrier || 'Giao Hàng Nhanh (GHN)'}
                </div>
              </div>

              <div className="text-right">
                <span className="border border-black px-1.5 py-0.5 font-mono font-bold text-xs">
                  KHO-SGN
                </span>
                <div className="text-[10px] text-[#52525B] mt-0.5">
                  Mã đơn: {order.orderNumber}
                </div>
              </div>
            </div>

            {/* Tracking Barcode */}
            <div className="py-1 text-center border-b border-black">
              <BarcodeSVG code={order.fulfillment?.trackingNumber || 'CHUA-CAP-MA'} />
            </div>

            {/* Sender & Recipient addresses */}
            <div className="grid grid-cols-2 gap-3 border-b border-black pb-2.5">
              {/* Sender */}
              <div className="border-r border-black pr-2.5 space-y-0.5">
                <span className="font-bold text-[10px] uppercase text-[#52525B] block">
                  Người gửi:
                </span>
                <div className="font-semibold text-xs">{senderName}</div>
                <div className="text-[11px] text-[#3F3F46]">{senderPhone}</div>
                <div className="text-[10px] text-[#52525B] leading-tight">
                  {senderAddress}
                </div>
              </div>

              {/* Recipient */}
              <div className="space-y-0.5">
                <span className="font-bold text-[10px] uppercase text-[#52525B] block">
                  Người nhận:
                </span>
                <div className="font-semibold text-xs">{order.buyer?.name}</div>
                <div className="font-mono text-[11px] text-[#3F3F46]">{order.buyer?.phone}</div>
                <div className="text-[10px] text-[#27272A] leading-tight">
                  {order.buyer?.address}
                </div>
              </div>
            </div>

            {/* Package Contents Checklist */}
            <div className="border-b border-black pb-2 space-y-1">
              <div className="flex justify-between items-center text-[10px] font-bold uppercase text-[#52525B]">
                <span>Danh sách sản phẩm trong kiện</span>
                <span>SL</span>
              </div>
              <div className="divide-y divide-neutral-100">
                {(order.items || []).map((item, idx) => (
                  <div key={idx} className="py-1 flex justify-between items-center text-[11px]">
                    <span className="line-clamp-1 max-w-[320px] text-[#27272A]">
                      {item.title}{item.variant ? ` (${item.variant})` : ''}
                    </span>
                    <span className="font-mono font-medium">×{item.quantity}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* COD & Signature */}
            <div className="flex items-center justify-between pt-0.5">
              <div>
                <span className="text-[10px] text-[#52525B] block">Tiền thu hộ (COD):</span>
                <span className="font-bold text-base font-mono">{formatVND(codDisplayAmount)}</span>
                <span className={`text-[10px] block ${isCodOrder ? 'text-amber-700' : 'text-emerald-700'}`}>
                  {isCodOrder ? '(Thanh toán khi nhận hàng - COD)' : '(Đã thanh toán ký quỹ trực tuyến)'}
                </span>
              </div>

              <div className="text-right">
                <span className="text-[10px] text-[#52525B] block">Chữ ký người nhận:</span>
                <div className="h-7 w-24 border-b border-dashed border-neutral-400 mt-1"></div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Action Controls */}
        <DialogFooter className="bg-[#FAF9F5] px-5 py-3 mt-0 border-t border-[#E5E2DA] shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={onClose}
            className="h-8 px-3 text-xs font-medium text-[#52525B] hover:text-[#1A1A1A]"
          >
            Đóng
          </Button>
          <Button
            type="button"
            size="xs"
            onClick={handlePrint}
            className="h-8 gap-1.5 px-3.5 text-xs font-semibold text-white bg-[#1A1A1A] hover:bg-black border-transparent rounded-lg shadow-xs"
          >
            <Icon name="print" aria-hidden="true" className="size-4" />
            <span>In phiếu gửi hàng</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
