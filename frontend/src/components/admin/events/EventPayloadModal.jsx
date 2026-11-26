import { useState } from 'react'
import { Button, Dialog, DialogContent } from '../../ui'

export default function EventPayloadModal({ isOpen, onClose, log, onCopyPayload }) {
  const [copied, setCopied] = useState(false)

  if (!isOpen || !log) return null

  const handleCopy = () => {
    const jsonStr = JSON.stringify(log.payload, null, 2)
    if (navigator.clipboard) {
      navigator.clipboard.writeText(jsonStr)
    }
    setCopied(true)
    if (onCopyPayload) onCopyPayload()
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <Dialog open={Boolean(isOpen && log)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        size="lg"
        hideCloseButton
        aria-labelledby="event-payload-modal-title"
        className="p-0 overflow-hidden flex flex-col max-h-[85vh] max-w-2xl font-nimbus admin-system-nimbus"
      >
        <div className="px-6 py-4 bg-[#f4f4f0] border-b border-[#efeeea] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#E46E2E] text-white flex items-center justify-center shadow-xs">
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                code
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 id="event-payload-modal-title" className="font-bold text-[#222222] text-sm">
                Chi Tiết Gói Dữ Liệu Sự Kiện
              </h3>
              <span className="font-mono text-xs text-[#434343] px-2 py-0.5 bg-[#e9e8e4] rounded font-semibold">
                {log.id}
              </span>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
              close
            </span>
          </Button>
        </div>

        <div className="p-6 overflow-y-auto font-mono text-xs bg-[#1B1B1B] text-[#E2E2E2] leading-relaxed">
          <pre className="overflow-x-auto break-all">{JSON.stringify(log.payload, null, 2)}</pre>
        </div>

        <div className="px-6 py-3.5 bg-[#f4f4f0] border-t border-[#efeeea] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-[#434343]">
            Định dạng hợp lệ theo tiêu chuẩn <span className="font-mono font-semibold">RFC-LOG-902</span>
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Đóng
            </Button>
            <Button type="button" variant="brand" size="sm" onClick={handleCopy}>
              <span aria-hidden="true" className="material-symbols-outlined text-[14px]">
                {copied ? 'check' : 'content_copy'}
              </span>
              <span>{copied ? 'Đã sao chép' : 'Sao chép toàn bộ JSON'}</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
