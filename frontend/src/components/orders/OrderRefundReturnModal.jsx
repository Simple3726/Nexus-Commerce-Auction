import { useState } from 'react';
import { canBuyerRequestRefund, requestOrderRefund } from '../../api/orders';
import { formatVND } from '../../utils/currency';
import { Button, Badge, Input, Select } from '../ui';

const REFUND_REASONS = [
  'Hàng bị hư hỏng / bể vỡ trong quá trình vận chuyển',
  'Sản phẩm nhận được không đúng mô tả / hình ảnh',
  'Giao sai mẫu mã, sai phiên bản hoặc thiếu phụ kiện',
  'Nghi ngờ hàng giả, hàng nhái, không có chứng thư authentic',
  'Sản phẩm bị lỗi kỹ thuật không hoạt động',
  'Khác (Cần nhân viên tư vấn hỗ trợ)',
];

const VIETNAM_BANKS = [
  { code: 'VCB', name: 'Vietcombank - Ngân hàng Ngoại thương Việt Nam' },
  { code: 'MB', name: 'MBBank - Ngân hàng Quân Đội' },
  { code: 'TCB', name: 'Techcombank - Ngân hàng Kỹ thương Việt Nam' },
  { code: 'ACB', name: 'ACB - Ngân hàng Á Châu' },
  { code: 'CTG', name: 'VietinBank - Ngân hàng Công thương Việt Nam' },
  { code: 'BIDV', name: 'BIDV - Ngân hàng Đầu tư và Phát triển' },
  { code: 'TPB', name: 'TPBank - Ngân hàng Tiên Phong' },
  { code: 'VPB', name: 'VPBank - Ngân hàng Việt Nam Thịnh Vượng' },
  { code: 'STB', name: 'Sacombank - Ngân hàng Sài Gòn Thương Tín' },
];

export const OrderRefundReturnModal = ({
  isOpen,
  onClose,
  order,
  onSubmitSuccess,
}) => {
  const items = Array.isArray(order?.items) ? order.items : [];
  const daysRemaining = order?.daysRemaining ?? 7;

  const [selectedItemIds, setSelectedItemIds] = useState(
    items.map((i) => i.id || i.productId)
  );
  const [reason, setReason] = useState(REFUND_REASONS[0]);
  const [description, setDescription] = useState('');
  const [refundMethod, setRefundMethod] = useState('NEXUS_ESCROW_WALLET');
  const [bankCode, setBankCode] = useState('VCB');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [proofPhotos, setProofPhotos] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successTicket, setSuccessTicket] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  if (!isOpen) return null;

  const handleToggleItem = (itemId) => {
    setSelectedItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const handleAddPhotos = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const urls = files.map((f) => URL.createObjectURL(f));
    setProofPhotos((prev) => [...prev, ...urls].slice(0, 4));
  };

  const handleRemovePhoto = (index) => {
    setProofPhotos((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canBuyerRequestRefund(order)) {
      setErrorMessage('Chỉ có thể yêu cầu đổi trả / hoàn tiền sau khi đơn hàng đã giao thành công.');
      return;
    }
    if (selectedItemIds.length === 0) {
      setErrorMessage('Vui lòng chọn ít nhất 1 sản phẩm muốn hoàn tiền / đổi trả.');
      return;
    }
    if (!description.trim()) {
      setErrorMessage('Vui lòng nhập mô tả chi tiết tình trạng sản phẩm và lý do yêu cầu.');
      return;
    }
    if (refundMethod === 'BANK_TRANSFER') {
      if (!accountNumber.trim() || !accountName.trim()) {
        setErrorMessage('Vui lòng điền đầy đủ số tài khoản và tên chủ tài khoản ngân hàng nhận tiền.');
        return;
      }
    }

    setIsSubmitting(true);
    setErrorMessage('');

    try {
      const selectedItems = items.filter((i) => selectedItemIds.includes(i.id || i.productId));
      const payload = {
        reason,
        description: description.trim(),
        refundMethod,
        items: selectedItems,
        bankDetails:
          refundMethod === 'BANK_TRANSFER'
            ? {
                bankCode,
                bankName: VIETNAM_BANKS.find((b) => b.code === bankCode)?.name || bankCode,
                accountNumber: accountNumber.trim(),
                accountName: accountName.trim().toUpperCase(),
              }
            : null,
        proofPhotos,
      };

      const result = await requestOrderRefund(order.id || order.orderNumber, payload);
      setSuccessTicket(result);
      if (onSubmitSuccess) {
        onSubmitSuccess(result);
      }
    } catch (err) {
      setErrorMessage(err?.message || 'Không thể tạo yêu cầu hoàn tiền. Vui lòng thử lại sau.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="refund-modal-title"
      className="font-nimbus fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-[#E5E5E0] p-6 sm:p-8 space-y-6 relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng hộp thoại hoàn tiền"
          className="absolute top-5 right-5 w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 text-[#71717A] flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">close</span>
        </button>

        {successTicket ? (
          <div className="py-8 text-center space-y-5">
            <div className="w-16 h-16 rounded-full bg-emerald-50 border-2 border-emerald-500 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
              <span className="material-symbols-outlined text-[36px] font-bold">published_with_changes</span>
            </div>
            <div className="space-y-1">
              <h3 className="text-xl font-bold text-[#222222]">
                Yêu cầu hoàn tiền đã được tiếp nhận
              </h3>
              <p className="text-xs font-mono font-bold text-[#E46E2E]">
                Mã hồ sơ: #{successTicket.ticketId || 'REF-NEXUS'}
              </p>
            </div>
            <p className="text-xs text-[#71717A] max-w-md mx-auto leading-relaxed">
              {successTicket.message ||
                'Hồ sơ của bạn đã được chuyển tới Ban Trọng tài NEXUS Escrow. Chúng tôi sẽ thẩm định và hoàn tất hoàn tiền trong vòng 24 giờ.'}
            </p>
            <div className="p-4 bg-[#FAF9F5] rounded-2xl border border-[#E5E5E0] text-left text-xs space-y-1.5 max-w-md mx-auto">
              <div className="flex justify-between">
                <span className="text-[#71717A]">Đơn hàng:</span>
                <span className="font-mono font-bold text-[#222222]">#{order.orderNumber || order.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A]">Phương thức hoàn:</span>
                <span className="font-semibold text-[#222222]">
                  {refundMethod === 'NEXUS_ESCROW_WALLET'
                    ? 'Ví số dư NEXUS Escrow (Tức thì)'
                    : `Chuyển khoản ${bankCode} (${accountNumber})`}
                </span>
              </div>
            </div>
            <div className="pt-2">
              <Button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 text-xs font-bold rounded-xl"
              >
                Đóng
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Header */}
            <div>
              <Badge variant="warning" className="gap-1.5 px-3 py-1 mb-2">
                <span className="material-symbols-outlined text-[15px]">verified_user</span>
                <span>
                  Chính sách đổi trả trong 7 ngày (Còn <strong>{daysRemaining} ngày</strong>)
                </span>
              </Badge>
              <h2 id="refund-modal-title" className="text-lg font-bold text-[#222222]">Yêu cầu hoàn tiền / Đổi trả sản phẩm</h2>
              <p className="text-xs text-[#71717A] mt-0.5">
                Bảo vệ 100% giá trị giao dịch qua cổng ký quỹ NEXUS Escrow.
              </p>
            </div>

            {/* Select Items */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-[#222222]">
                Chọn sản phẩm yêu cầu đổi trả / hoàn tiền:
              </label>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {items.map((item) => {
                  const itemId = item.id || item.productId;
                  const isChecked = selectedItemIds.includes(itemId);
                  return (
                    <div
                      key={itemId}
                      onClick={() => handleToggleItem(itemId)}
                      className={`flex items-center gap-3 p-3 rounded-2xl border transition-colors cursor-pointer ${
                        isChecked
                          ? 'border-[#E46E2E] bg-orange-50/40 ring-1 ring-[#E46E2E]/20'
                          : 'border-[#E5E5E0] bg-white hover:bg-neutral-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}}
                        className="w-4 h-4 rounded text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer"
                      />
                      <img
                        src={item.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=150&q=80'}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        className="w-12 h-12 rounded-xl object-cover border border-[#E5E5E0] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-[#222222] truncate">{item.title}</h4>
                        <p className="text-[11px] text-[#71717A] truncate">
                          Số lượng: x{item.quantity} • {formatVND(item.unitPrice)}
                        </p>
                      </div>
                      <div className="text-xs font-bold text-[#E46E2E] shrink-0">
                        {formatVND(item.subtotal)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Select Reason */}
            <div className="space-y-2">
              <label htmlFor="refund-reason" className="text-xs font-bold text-[#222222]">
                Lý do yêu cầu đổi trả / hoàn tiền:
              </label>
              <Select
                id="refund-reason"
                value={reason}
                onValueChange={setReason}
                ariaLabel="Lý do yêu cầu đổi trả / hoàn tiền"
                searchable={false}
                options={REFUND_REASONS.map((r) => ({ value: r, label: r }))}
              />
            </div>

            {/* Detailed Description */}
            <div className="space-y-1.5">
              <label htmlFor="refund-desc" className="text-xs font-bold text-[#222222]">
                Mô tả chi tiết tình trạng hàng:
              </label>
              <textarea
                id="refund-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mô tả cụ thể lỗi, vết trầy xước, thiếu phụ kiện hoặc lý do không hài lòng..."
                className="w-full p-3 text-xs bg-white border border-[#E5E5E0] rounded-xl focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] text-[#222222] placeholder:text-[#A1A1AA]"
              />
            </div>

            {/* Refund Destination Method */}
            <div className="space-y-3 p-4 bg-[#FAF9F5] rounded-2xl border border-[#E5E5E0]">
              <label className="text-xs font-bold text-[#222222] block">
                Phương thức nhận tiền hoàn:
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label
                  className={`flex items-center gap-2 p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                    refundMethod === 'NEXUS_ESCROW_WALLET'
                      ? 'border-[#E46E2E] bg-white font-bold text-[#E46E2E] ring-1 ring-[#E46E2E]/20'
                      : 'border-[#E5E5E0] bg-white text-[#71717A] hover:bg-neutral-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="refundMethod"
                    value="NEXUS_ESCROW_WALLET"
                    checked={refundMethod === 'NEXUS_ESCROW_WALLET'}
                    onChange={() => setRefundMethod('NEXUS_ESCROW_WALLET')}
                    className="text-[#E46E2E] focus:ring-[#E46E2E]"
                  />
                  <span>Ví NEXUS Escrow (Tức thì)</span>
                </label>

                <label
                  className={`flex items-center gap-2 p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                    refundMethod === 'BANK_TRANSFER'
                      ? 'border-[#E46E2E] bg-white font-bold text-[#E46E2E] ring-1 ring-[#E46E2E]/20'
                      : 'border-[#E5E5E0] bg-white text-[#71717A] hover:bg-neutral-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="refundMethod"
                    value="BANK_TRANSFER"
                    checked={refundMethod === 'BANK_TRANSFER'}
                    onChange={() => setRefundMethod('BANK_TRANSFER')}
                    className="text-[#E46E2E] focus:ring-[#E46E2E]"
                  />
                  <span>Tài khoản Ngân hàng (1-2 ngày)</span>
                </label>
              </div>

              {/* Bank Details Inputs */}
              {refundMethod === 'BANK_TRANSFER' && (
                <div className="pt-3 border-t border-[#E5E5E0] space-y-3">
                  <div className="space-y-1">
                    <label htmlFor="refund-bank" className="text-[11px] font-semibold text-[#71717A]">Chọn Ngân hàng:</label>
                    <Select
                      id="refund-bank"
                      value={bankCode}
                      onValueChange={setBankCode}
                      ariaLabel="Chọn Ngân hàng"
                      searchable
                      options={VIETNAM_BANKS.map((b) => ({
                        value: b.code,
                        label: b.name,
                        badge: b.code,
                      }))}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#71717A]">Số tài khoản:</label>
                      <Input
                        type="text"
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        placeholder="VD: 0011001234567"
                        className="w-full p-2.5 text-xs bg-white rounded-xl font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#71717A]">Tên chủ tài khoản (Viết in hoa):</label>
                      <Input
                        type="text"
                        value={accountName}
                        onChange={(e) => setAccountName(e.target.value.toUpperCase())}
                        placeholder="VD: NGUYEN VAN A"
                        className="w-full p-2.5 text-xs bg-white rounded-xl uppercase font-semibold"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Proof Photos */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#222222]">Hình ảnh bằng chứng (tối đa 4 ảnh)</span>
                <span className="text-[#71717A]">{proofPhotos.length}/4</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {proofPhotos.map((url, idx) => (
                  <div key={idx} className="relative w-16 h-16 rounded-xl border border-[#E5E5E0] overflow-hidden group">
                    <img src={url} alt={`Ảnh bằng chứng ${idx + 1}`} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(idx)}
                      aria-label={`Xóa ảnh bằng chứng ${idx + 1}`}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[14px]">close</span>
                    </button>
                  </div>
                ))}
                {proofPhotos.length < 4 && (
                  <label className="w-16 h-16 rounded-xl border border-dashed border-[#E5E5E0] hover:border-[#E46E2E] flex flex-col items-center justify-center text-[#71717A] hover:text-[#E46E2E] cursor-pointer transition-colors bg-neutral-50/50">
                    <span className="material-symbols-outlined text-[20px]">add_photo_alternate</span>
                    <span className="text-[10px] mt-0.5">Tải ảnh</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleAddPhotos}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div role="alert" aria-live="assertive" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {errorMessage}
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E5E5E0]">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-secondary"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={isSubmitting}
                className="px-6 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                {isSubmitting ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>Đang gửi hồ sơ...</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[16px]">verified</span>
                    <span>Xác nhận gửi yêu cầu</span>
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default OrderRefundReturnModal;

