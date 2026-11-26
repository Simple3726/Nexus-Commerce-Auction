import { useState } from 'react'
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  Select,
  Textarea,
} from '../../ui'

const CANCEL_REASON_OPTIONS = [
  { value: 'Nguồn gốc xuất xứ không minh bạch', label: 'Nguồn gốc xuất xứ không minh bạch' },
  { value: 'Phát hiện hành vi trả giá ảo nâng khống', label: 'Phát hiện hành vi trả giá ảo nâng khống' },
  { value: 'Tài khoản người bán bị chế tài định danh', label: 'Tài khoản người bán bị chế tài định danh' },
  { value: 'Vi phạm quy tắc can thiệp giá sàn bảo lưu', label: 'Vi phạm quy tắc can thiệp giá sàn bảo lưu' },
  { value: 'Yêu cầu tuân thủ pháp lý từ cơ quan chức năng', label: 'Yêu cầu tuân thủ pháp lý từ cơ quan chức năng' },
]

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
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="font-nimbus max-w-md bg-white rounded-2xl border-red-200 p-0 overflow-hidden gap-0">
        <DialogHeader className="px-6 py-4 border-b border-red-100 bg-red-50/50">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[22px] text-[#ba1a1a]" aria-hidden="true">
              gpp_maybe
            </span>
            <DialogTitle className="text-base font-bold text-[#ba1a1a]">
              Cưỡng Chế Hủy Phiên Đấu Giá
            </DialogTitle>
          </div>
        </DialogHeader>

        <form onSubmit={handleConfirm} className="p-6 space-y-4">
          <div className="p-3 bg-[#FAF9F5] rounded-xl border border-[#E5E5E0] text-xs">
            <span className="text-[#434343] block">Lô đấu giá chỉ định:</span>
            <strong className="text-[#222222] block mt-0.5 font-medium truncate">
              {auction.title}
            </strong>
            <div className="flex items-center gap-2 font-mono text-[11px] text-[#434343] mt-1">
              <span>{auction.code}</span>
              <span aria-hidden="true">•</span>
              <span>{auction.currentBidFormatted}</span>
            </div>
          </div>

          <div>
            <Label className="block text-xs font-semibold text-[#222222] mb-1">
              Lý do hủy theo quy chế quản trị *
            </Label>
            <Select
              value={reason}
              onValueChange={setReason}
              searchable={false}
              size="sm"
              ariaLabel="Lý do hủy theo quy chế quản trị"
              options={CANCEL_REASON_OPTIONS}
              className="w-full bg-[#FAF9F5] border-[#E5E5E0] rounded-lg text-xs text-[#222222]"
            />
          </div>

          <div>
            <Label htmlFor="force-cancel-notes" className="block text-xs font-semibold text-[#222222] mb-1">
              Biên bản kiểm toán giám sát
            </Label>
            <Textarea
              id="force-cancel-notes"
              rows={2}
              required
              placeholder="Ghi rõ căn cứ can thiệp hủy phiên để lưu vào sổ cái kiểm toán bất biến..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border-[#E5E5E0] rounded-lg focus-visible:border-[#ba1a1a] text-[#222222] resize-none"
            />
          </div>

          <div className="p-3 bg-red-50/70 border border-red-200 rounded-xl text-[11px] text-[#93000a] leading-relaxed">
            <strong>Cảnh báo:</strong> Cưỡng chế hủy phiên đấu giá sẽ ghi nhận bản ghi kiểm toán không thể thu hồi. Toàn bộ người đặt giá sẽ được thông báo và hoàn trả tiền đặt cọc ngay lập tức.
          </div>

          <DialogFooter className="pt-2 border-t border-[#E5E5E0]">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="text-xs font-medium text-[#434343] hover:text-[#222222]"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="destructive"
              size="sm"
              className="gap-1.5 bg-[#ba1a1a] hover:bg-[#93000a] text-white text-xs font-semibold shadow-xs"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">cancel</span>
              <span>Ký Số &amp; Cưỡng Chế Hủy</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
