import { useState } from 'react'
import { formatVND } from '../../../utils/currency'

export default function CreateAuctionModal({
  isOpen,
  onClose,
  onSave,
  onSaveAuction,
  isSubmitting = false,
}) {
  const [formData, setFormData] = useState({
    title: '',
    sku: '',
    category: 'Đồng hồ sưu tầm',
    startPrice: '',
    reservePrice: '',
    durationHours: '48',
    sellerName: '',
    sellerId: '',
    sellerBadge: 'Đã xác minh',
    image:
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=400&q=80',
  })

  if (!isOpen) return null

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!formData.title.trim()) return

    const startNum = parseFloat(formData.startPrice) || 0
    const reserveNum = parseFloat(formData.reservePrice) || 0

    const newAuction = {
      id: `auc-${Date.now()}`,
      code: `#AUC-${Math.floor(1000 + Math.random() * 9000)}`,
      sku: formData.sku || `SKU-${Date.now().toString().slice(-5)}`,
      title: formData.title,
      image: formData.image,
      category: formData.category,
      seller: {
        name: formData.sellerName || 'Gian hàng trên sàn',
        id: formData.sellerId || '#USR-0000',
        badge: formData.sellerBadge,
        score: '100%',
      },
      currentBid: startNum,
      currentBidFormatted: formatVND(startNum),
      bidCount: 0,
      startPriceFormatted: formatVND(startNum),
      reserveStatus:
        reserveNum > 0 ? `Giá sàn: ${formatVND(reserveNum)}` : 'Không đặt giá sàn',
      reserveMet: false,
      timeStatus: `Kết thúc sau ${formData.durationHours} giờ`,
      timeIcon: 'timer',
      timeIconColor: 'text-amber-600',
      dateRange: 'Bắt đầu hôm nay',
      status: 'LIVE',
      statusLabel: 'ĐANG DIỄN RA',
      bidHistory: [],
    }

    const saveFn = onSaveAuction || onSave
    if (saveFn) saveFn(newAuction)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E]">
              gavel
            </span>
            <h2 className="text-base font-bold text-[#222222]">
              Tạo Lô Đấu Giá Mới
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1">
              Tên lô đấu giá *
            </label>
            <input
              type="text"
              required
              placeholder="VD: Đồng hồ cơ Chronograph cổ điển năm 1968"
              value={formData.title}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, title: e.target.value }))
              }
              className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Mã định danh SKU
              </label>
              <input
                type="text"
                placeholder="VD: SKU-10025"
                value={formData.sku}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, sku: e.target.value }))
                }
                className="w-full px-3.5 py-2 text-xs font-mono bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Danh mục
              </label>
              <select
                value={formData.category}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, category: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              >
                <option>Đồng hồ sưu tầm</option>
                <option>Máy ảnh &amp; Ống kính cổ điển</option>
                <option>Bàn phím cơ &amp; Thiết bị tính toán</option>
                <option>Thời trang &amp; Phụ kiện giới hạn</option>
                <option>Ấn phẩm &amp; Sưu tầm quý hiếm</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Giá khởi điểm (VNĐ) *
              </label>
              <input
                type="number"
                step="1000"
                required
                placeholder="5000000"
                value={formData.startPrice}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, startPrice: e.target.value }))
                }
                className="w-full px-3.5 py-2 text-xs font-mono bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Giá sàn bảo lưu (VNĐ)
              </label>
              <input
                type="number"
                step="1000"
                placeholder="12000000"
                value={formData.reservePrice}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    reservePrice: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 text-xs font-mono bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Thời lượng phiên
              </label>
              <select
                value={formData.durationHours}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    durationHours: e.target.value,
                  }))
                }
                className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              >
                <option value="24">24 giờ</option>
                <option value="48">48 giờ</option>
                <option value="72">72 giờ</option>
                <option value="168">7 ngày</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Tên người bán / Ký gửi
              </label>
              <input
                type="text"
                placeholder="Nhập tên gian hàng ký gửi"
                value={formData.sellerName}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    sellerName: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Mã người ký gửi
              </label>
              <input
                type="text"
                placeholder="VD: #USR-1001"
                value={formData.sellerId}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    sellerId: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 text-xs font-mono bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              />
            </div>
          </div>

          <div className="p-3 bg-[#FAF9F5] border border-[#E5E5E0] rounded-xl text-xs text-[#434343] flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
              timelapse
            </span>
            <span>
              Tự động kích hoạt cơ chế chống săn phút chót (gia hạn thêm 2 phút khi có lượt trả giá sát giờ đóng phiên).
            </span>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E5E5E0]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-[#434343] hover:text-[#222222] transition-colors cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#E46E2E] hover:bg-[#d46123] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">{isSubmitting ? 'sync' : 'add_circle'}</span>
              {isSubmitting ? 'Đang phát hành...' : 'Phát Hành Phiên Đấu Giá'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
