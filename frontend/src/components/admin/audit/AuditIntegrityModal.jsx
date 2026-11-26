import { useState } from 'react'
import { Badge, Button, Dialog, DialogContent } from '../../ui'

export default function AuditIntegrityModal({ isOpen, onClose, report }) {
  const [copiedRoot, setCopiedRoot] = useState(false)

  if (!isOpen || !report) return null

  const handleCopyRoot = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(report.merkleRoot)
      setCopiedRoot(true)
      setTimeout(() => setCopiedRoot(false), 2000)
    }
  }

  const isSuccess = report.isValid

  return (
    <Dialog open={Boolean(isOpen && report)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        size="lg"
        hideCloseButton
        aria-labelledby="audit-integrity-title"
        className="p-0 overflow-hidden flex flex-col max-h-[90vh] max-w-2xl font-nimbus admin-system-nimbus"
      >
        {/* Modal Header */}
        <div className="px-6 py-4 bg-[#f4f4f0] border-b border-[#efeeea] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                isSuccess ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
              }`}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
                {isSuccess ? 'verified_user' : 'gpp_bad'}
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 id="audit-integrity-title" className="text-base font-bold text-[#1b1c1a]">
                  Chứng Chỉ Kiểm Tra Toàn Vẹn Sổ Cái
                </h3>
                <Badge variant={isSuccess ? 'success' : 'destructive'} className="uppercase text-[10px]">
                  {isSuccess ? 'Toàn vẹn 100%' : 'Bất thường'}
                </Badge>
              </div>
              <p className="text-xs text-[#574239] mt-0.5">
                Xác thực chữ ký mật mã theo chuẩn FIPS 180-4 SHA-256
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onClose}
            title="Đóng modal"
            aria-label="Đóng modal kiểm tra toàn vẹn"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
              close
            </span>
          </Button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Status banner */}
          <div
            className={`p-4 rounded-xl border flex items-start gap-3 ${
              isSuccess
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                : 'bg-red-50/70 border-red-200 text-red-950'
            }`}
          >
            <span
              aria-hidden="true"
              className={`material-symbols-outlined text-[22px] shrink-0 mt-0.5 ${
                isSuccess ? 'text-emerald-600' : 'text-red-600'
              }`}
            >
              {isSuccess ? 'task_alt' : 'warning'}
            </span>
            <div className="text-xs leading-relaxed space-y-1">
              <div className="font-semibold text-sm">
                {isSuccess
                  ? 'Sổ cái kiểm toán hoàn toàn nguyên vẹn'
                  : 'Phát hiện bản ghi không khớp chữ ký SHA-256'}
              </div>
              <p className="opacity-90">
                {isSuccess
                  ? 'Tất cả các bản ghi kiểm toán được xâu chuỗi mật mã theo cấu trúc Merkle Tree. Không phát hiện dấu hiệu can thiệp, chèn sửa hoặc xóa lịch sử trái phép.'
                  : `Hệ thống ghi nhận có ${report.invalidCount} bản ghi bị thiếu hoặc không đúng định dạng mã băm SHA-256 tiêu chuẩn.`}
              </p>
            </div>
          </div>

          {/* Metrics summary */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 bg-[#f8f8f6] rounded-xl border border-[#efeeea] text-center">
              <div className="text-[11px] font-semibold text-[#574239] uppercase">
                Tổng đã quét
              </div>
              <div className="text-xl font-bold text-[#1b1c1a] mt-1 tabular-nums">
                {report.totalChecked}
              </div>
              <div className="text-[10px] text-[#574239] mt-0.5">Khối kiểm toán</div>
            </div>

            <div className="p-3 bg-[#f8f8f6] rounded-xl border border-[#efeeea] text-center">
              <div className="text-[11px] font-semibold text-emerald-700 uppercase">
                Khớp toàn vẹn
              </div>
              <div className="text-xl font-bold text-emerald-600 mt-1 tabular-nums">
                {report.validCount}
              </div>
              <div className="text-[10px] text-emerald-700 mt-0.5">100% Khối hợp lệ</div>
            </div>

            <div className="p-3 bg-[#f8f8f6] rounded-xl border border-[#efeeea] text-center">
              <div className="text-[11px] font-semibold text-[#574239] uppercase">
                Sai lệch / Lỗi
              </div>
              <div
                className={`text-xl font-bold mt-1 tabular-nums ${
                  report.invalidCount > 0 ? 'text-red-600' : 'text-[#1b1c1a]'
                }`}
              >
                {report.invalidCount}
              </div>
              <div className="text-[10px] text-[#574239] mt-0.5">Vi phạm tính bất biến</div>
            </div>
          </div>

          {/* Cryptographic Proof Details */}
          <div className="p-4 bg-[#f8f8f6] rounded-xl border border-[#efeeea] space-y-3">
            <div className="text-xs font-bold text-[#1b1c1a] flex items-center justify-between">
              <span>Bằng Chứng Mật Mã Merkle Root (Hash Chain)</span>
              <span className="text-[10px] font-mono font-medium text-[#574239]">
                {report.algorithm}
              </span>
            </div>

            <div className="p-3 bg-white rounded-lg border border-[#e3e2df] flex items-center justify-between gap-3">
              <span className="font-mono text-xs text-[#1b1c1a] break-all select-all font-semibold">
                {report.merkleRoot}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={handleCopyRoot}
                title="Sao chép Merkle Root"
                className="shrink-0"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[14px]">
                  {copiedRoot ? 'check' : 'content_copy'}
                </span>
                <span>{copiedRoot ? 'Đã chép' : 'Sao chép'}</span>
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] text-[#574239] pt-1">
              <div>
                Thời gian kiểm toán:{' '}
                <span className="font-medium text-[#1b1c1a] tabular-nums">
                  {new Date(report.verifiedAt).toLocaleString('vi-VN')}
                </span>
              </div>
              <div className="text-right">
                Động cơ đồng thuận:{' '}
                <span className="font-medium text-emerald-700">Nexus Immutable Ledger</span>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 bg-[#f4f4f0] border-t border-[#efeeea] flex items-center justify-end gap-2 shrink-0">
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={onClose}
            className="bg-[#1b1c1a] hover:bg-neutral-800 text-white"
          >
            Đóng
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
