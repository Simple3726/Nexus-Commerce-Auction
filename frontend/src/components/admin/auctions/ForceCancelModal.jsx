import { useState } from 'react'

export default function ForceCancelModal({ auction, isOpen, onClose, onConfirm }) {
  const [reason, setReason] = useState('Nguồn gốc xuất xứ không minh bạch')
  const [notes, setNotes] = useState('')

  if (!isOpen || !auction) return null

  const handleConfirm = (e) => {
    e.preventDefault()
    onConfirm({ auctionId: auction.id, reason, notes }, reason, notes)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
    >
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-red-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-4 border-b border-red-100 flex items-center justify-between bg-red-50/50">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[22px] text-[#ba1a1a]">
              gpp_maybe
            </span>
            <h2 className="text-base font-bold text-[#ba1a1a]">
              Cưỡng Chế Hủy Phiên Đấu Giá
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

        <form onSubmit={handleConfirm} className="p-6 space-y-4">
          <div className="p-3 bg-[#FAF9F5] rounded-xl border border-[#E5E5E0] text-xs">
            <span className="text-[#434343] block">Lô đấu giá chỉ định:</span>
            <strong className="text-[#222222] block mt-0.5 font-medium truncate">
              {auction.title}
            </strong>
            <div className="flex items-center gap-2 font-mono text-[11px] text-[#434343] mt-1">
              <span>{auction.code}</span>
              <span>•</span>
              <span>{auction.currentBidFormatted}</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1">
              Lý do hủy theo quy chế quản trị *
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#ba1a1a] text-[#222222] cursor-pointer"
            >
              <option>Nguồn gốc xuất xứ không minh bạch</option>
              <option>Phát hiện hành vi trả giá ảo nâng khống</option>
              <option>Tài khoản người bán bị chế tài định danh</option>
              <option>Vi phạm quy tắc can thiệp giá sàn bảo lưu</option>
              <option>Yêu cầu tuân thủ pháp lý từ cơ quan chức năng</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1">
              Biên bản kiểm toán giám sát
            </label>
            <textarea
              rows={2}
              required
              placeholder="Ghi rõ căn cứ can thiệp hủy phiên để lưu vào sổ cái kiểm toán bất biến..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#ba1a1a] text-[#222222] resize-none"
            />
          </div>

          <div className="p-3 bg-red-50/70 border border-red-200 rounded-xl text-[11px] text-[#93000a] leading-relaxed">
            <strong>Cảnh báo:</strong> Cưỡng chế hủy phiên đấu giá sẽ ghi nhận bản ghi kiểm toán không thể thu hồi. Toàn bộ người đặt giá sẽ được thông báo và hoàn trả tiền đặt cọc ngay lập tức.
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
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#ba1a1a] hover:bg-[#93000a] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">cancel</span>
              Ký Số &amp; Cưỡng Chế Hủy
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
