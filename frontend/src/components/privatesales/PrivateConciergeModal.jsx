import { useState } from 'react';

export const PrivateConciergeModal = ({ isOpen, onClose, selectedLot = null }) => {
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    budgetRange: '1 tỷ - 5 tỷ VNĐ',
    message: '',
    ndaAccepted: true,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [inquiryRef, setInquiryRef] = useState(null);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    setTimeout(() => {
      setIsSubmitting(false);
      setIsSubmitted(true);
      setInquiryRef(`PRV-INQ-${Math.floor(100000 + Math.random() * 900000)}`);
    }, 900);
  };

  const handleClose = () => {
    setIsSubmitted(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div
        className="relative w-full max-w-xl bg-ink text-white border border-stone-800 rounded-3xl p-6 sm:p-8 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle Luxury Radial Glow */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button
          type="button"
          onClick={handleClose}
          className="absolute top-5 right-5 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-stone-300 hover:text-white transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-lg">close</span>
        </button>

        {!isSubmitted ? (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Modal Header */}
            <div className="space-y-1.5 pr-8">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[11px] font-bold uppercase tracking-wider">
                <span className="material-symbols-outlined text-xs">lock</span>
                <span>YÊU CẦU TƯ VẤN GIAO DỊCH KÍN BẢO MẬT</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                Dịch Vụ Tư Vấn Khách Hàng Cao Cấp NEXUS
              </h3>
              <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
                Kết nối trực tiếp với giám đốc chuyên môn về tài sản quý hiếm dưới thỏa thuận bảo mật nghiêm ngặt.
              </p>
            </div>

            {/* Target Lot Banner (if inquiry is for a specific lot) */}
            {selectedLot && (
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 flex items-center gap-3">
                <img
                  src={selectedLot.image}
                  alt={selectedLot.title}
                  className="w-12 h-12 rounded-lg object-cover bg-stone-900 border border-white/10 shrink-0"
                  loading="lazy"
                  decoding="async"
                />
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold text-amber-400 uppercase tracking-widest block">
                    Vật phẩm quan tâm
                  </span>
                  <p className="text-xs font-bold text-white truncate">{selectedLot.title}</p>
                  <p className="text-[11px] text-stone-400 font-mono font-medium">
                    {selectedLot.priceFormatted || 'Giá thỏa thuận'}
                  </p>
                </div>
              </div>
            )}

            {/* Form Fields */}
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-stone-300">
                    Họ và tên hợp pháp / Danh xưng <span className="text-amber-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    placeholder="Ví dụ: Nguyễn Văn A"
                    className="w-full bg-stone-900 border border-stone-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-stone-500 focus:outline-none focus:border-amber-400 transition-colors"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-stone-300">
                    Email bảo mật <span className="text-amber-400">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="client@familyoffice.com"
                    className="w-full bg-stone-900 border border-stone-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-stone-500 focus:outline-none focus:border-amber-400 transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-stone-300">
                    Số điện thoại VIP / Zalo / Signal <span className="text-amber-400">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="090 123 4567"
                    className="w-full bg-stone-900 border border-stone-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-stone-500 focus:outline-none focus:border-amber-400 transition-colors"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-stone-300">
                    Ngân sách dự kiến
                  </label>
                  <select
                    value={formData.budgetRange}
                    onChange={(e) => setFormData({ ...formData, budgetRange: e.target.value })}
                    className="w-full bg-stone-900 border border-stone-700 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 transition-colors cursor-pointer"
                  >
                    <option value="Dưới 1 tỷ VNĐ">Dưới 1.000.000.000 ₫</option>
                    <option value="1 tỷ - 5 tỷ VNĐ">1.000.000.000 ₫ - 5.000.000.000 ₫</option>
                    <option value="5 tỷ - 20 tỷ VNĐ">5.000.000.000 ₫ - 20.000.000.000 ₫</option>
                    <option value="Trên 20 tỷ VNĐ">Trên 20.000.000.000 ₫ (Hạng mục độc bản)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-stone-300">
                  Yêu cầu hoặc tiêu chí tìm kiếm cụ thể
                </label>
                <textarea
                  rows={3}
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  placeholder="Mô tả tiêu chuẩn nguồn gốc, phương thức đồng kiểm hoặc thời hạn giao dịch mong muốn..."
                  className="w-full bg-stone-900 border border-stone-700 rounded-xl p-3 text-xs text-white placeholder:text-stone-500 focus:outline-none focus:border-amber-400 transition-colors resize-none"
                />
              </div>

              {/* NDA Checkbox */}
              <label className="flex items-start gap-2.5 cursor-pointer text-[11px] text-stone-300">
                <input
                  type="checkbox"
                  required
                  checked={formData.ndaAccepted}
                  onChange={(e) => setFormData({ ...formData, ndaAccepted: e.target.checked })}
                  className="mt-0.5 rounded border-stone-700 bg-stone-900 text-amber-500 focus:ring-0"
                />
                <span>
                  Tôi yêu cầu toàn bộ trao đổi, biểu phí và hồ sơ kiểm định được bảo vệ theo tiêu chuẩn{' '}
                  <strong className="text-white underline">Thỏa thuận Bảo mật Thông tin Song phương (NDA) của NEXUS</strong>.
                </span>
              </label>
            </div>

            {/* Actions */}
            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={handleClose}
                className="px-5 py-2.5 rounded-xl border border-stone-700 hover:border-stone-500 text-xs font-semibold text-stone-300 transition-colors cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-ink font-bold text-xs transition-all shadow-md cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-ink border-t-transparent rounded-full animate-spin"></span>
                    <span>Đang mã hóa kênh bảo mật...</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[16px]">lock</span>
                    <span>Gửi yêu cầu bảo mật</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          /* Submission Feedback State */
          <div className="text-center py-6 space-y-5 animate-fadeIn">
            <div className="w-16 h-16 rounded-full bg-amber-400/20 text-amber-400 flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-3xl">verified_user</span>
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-stone-300 text-xs font-mono">
                <span>Mã hồ sơ:</span>
                <strong className="text-amber-400 font-bold">{inquiryRef}</strong>
              </div>
              <h3 className="text-2xl font-bold text-white">
                Yêu Cầu Giao Dịch Đã Được Ghi Nhận
              </h3>
              <p className="text-xs sm:text-sm text-stone-300 max-w-md mx-auto leading-relaxed">
                Hồ sơ ủy thác của quý khách đã được chuyển tới Giám đốc Khách hàng Doanh nghiệp & Cá nhân cao cấp. Chúng tôi sẽ liên hệ bảo mật qua kênh quý khách đã chọn trong vòng 2 giờ làm việc.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white/5 border border-white/10 text-left text-xs space-y-2 text-stone-300 max-w-sm mx-auto">
              <div className="flex justify-between">
                <span>Đơn vị tiếp nhận:</span>
                <strong className="text-white">Phòng Giao dịch Kín NEXUS TP.HCM</strong>
              </div>
              <div className="flex justify-between">
                <span>Giao thức:</span>
                <span className="text-emerald-400 font-semibold">Ký quỹ Bảo chứng NEXUS</span>
              </div>
              <div className="flex justify-between">
                <span>Hạng mục:</span>
                <span className="text-amber-300 truncate max-w-[180px]">
                  {selectedLot ? selectedLot.title : 'Tư vấn danh mục tổng thể'}
                </span>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={handleClose}
                className="px-8 py-2.5 rounded-xl bg-white text-ink text-xs font-bold hover:bg-stone-200 transition-colors cursor-pointer"
              >
                Đóng & Quay lại Bộ sưu tập
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PrivateConciergeModal;
