import { useState } from 'react'
import { Button, Dialog, DialogContent } from '../../ui'

export default function AuditPayloadInspectorModal({
  isOpen,
  onClose,
  log,
  onDownloadCertificate,
}) {
  const [copiedHash, setCopiedHash] = useState(false)

  if (!isOpen || !log) return null

  const handleCopyHash = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(log.hashFull)
      setCopiedHash(true)
      setTimeout(() => setCopiedHash(false), 2000)
    }
  }

  return (
    <Dialog open={Boolean(isOpen && log)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        size="lg"
        hideCloseButton
        aria-labelledby="audit-inspector-title"
        className="p-0 overflow-hidden flex flex-col max-h-[90vh] font-nimbus admin-system-nimbus"
      >
        <div className="px-6 py-4 bg-[#f4f4f0] border-b border-[#efeeea] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#1b1c1a] text-white flex items-center justify-center">
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                policy
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 id="audit-inspector-title" className="text-base font-bold text-[#1b1c1a]">
                Trình Kiểm Tra Dữ Liệu Bản Ghi Kiểm Toán
              </h3>
              <span className="px-2 py-0.5 rounded font-mono text-[11px] bg-[#e9e8e4] text-[#1b1c1a] font-bold">
                {log.id}
              </span>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onClose}
            aria-label="Đóng trình kiểm tra"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
              close
            </span>
          </Button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 bg-[#f4f4f0] p-3.5 rounded-xl border border-[#efeeea]">
            <div className="min-w-0">
              <div className="text-[10px] text-[#574239] uppercase font-bold tracking-wider">
                Hành động
              </div>
              <div
                className="font-mono font-bold text-[#1b1c1a] mt-0.5 text-[11px] break-all leading-snug"
                title={log.action}
              >
                {log.action}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] text-[#574239] uppercase font-bold tracking-wider">
                Tác nhân
              </div>
              <div
                className="font-semibold text-[#1b1c1a] truncate mt-0.5 text-xs"
                title={log.actor?.name || 'N/A'}
              >
                {log.actor?.name || 'N/A'}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] text-[#574239] uppercase font-bold tracking-wider">
                Nguồn mạng (IP)
              </div>
              <div
                className="font-mono text-[#1b1c1a] mt-0.5 truncate text-xs tabular-nums"
                title={log.ip}
              >
                {log.ip}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] text-[#574239] uppercase font-bold tracking-wider">
                Chế độ lưu trữ
              </div>
              <div className="text-emerald-700 font-bold flex items-center gap-1.5 mt-0.5 text-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" aria-hidden="true" />
                Niêm phong WORM
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[#434343] font-semibold text-[11px]">
              <span>Mã băm mật mã &amp; Chữ ký số (SHA-256 / Ed25519)</span>
              <button
                type="button"
                onClick={handleCopyHash}
                aria-label="Sao chép mã băm SHA-256"
                className="hover:text-[#1b1c1a] transition-colors flex items-center gap-1 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[14px]">
                  {copiedHash ? 'check' : 'content_copy'}
                </span>
                <span>{copiedHash ? 'Đã sao chép' : 'Sao chép'}</span>
              </button>
            </div>
            <div className="p-3 bg-[#efeeea] font-mono text-[11px] break-all rounded-lg text-[#1b1c1a] select-all border border-[#e3e2df]">
              {log.hashFull}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[#434343] font-semibold text-[11px]">
                Gói Dữ Liệu Sự Kiện Bất Biến (Chuẩn RFC-3339)
              </span>
              <span className="text-[10px] font-mono text-[#574239] bg-[#f4f4f0] px-2 py-0.5 rounded border border-[#efeeea]">
                application/schema+json
              </span>
            </div>
            <pre className="bg-[#1b1c1a] text-emerald-400 p-4 rounded-xl font-mono text-[11px] overflow-x-auto break-all leading-relaxed border border-gray-800 shadow-inner max-h-80">
              {JSON.stringify(log.payload, null, 2)}
            </pre>
          </div>
        </div>

        <div className="px-6 py-3.5 bg-[#f4f4f0] border-t border-[#efeeea] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-[#574239] font-mono">
            Đã đối chiếu toàn vẹn trên Sổ cái Đồng thuận NEXUS
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Đóng
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => onDownloadCertificate && onDownloadCertificate(log)}
              className="bg-[#1b1c1a] hover:bg-neutral-800 text-white"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                file_download
              </span>
              <span>Tải Chứng Chỉ Công Chứng Số</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
