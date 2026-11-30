import { useState } from 'react'
import { Badge, Button, Dialog, DialogContent } from '../../ui'
import {
  formatAuditTimestamp,
  getAuditActionLabel,
  getAuditCategoryMeta,
  getAuditPayloadFields,
  getAuditRoleMeta,
  getAuditServiceLabel,
  isValidSha256Hash,
  localizeAuditLocation,
  resolveAuditActorName,
} from '../../../utils/auditFormatters'

export default function AuditPayloadInspectorModal({
  isOpen,
  onClose,
  log,
  onDownloadCertificate,
}) {
  const [copiedHash, setCopiedHash] = useState(false)
  const [showRawJson, setShowRawJson] = useState(false)

  if (!isOpen || !log) return null

  const handleCopyHash = () => {
    if (navigator.clipboard && log.hashFull) {
      navigator.clipboard.writeText(log.hashFull)
      setCopiedHash(true)
      setTimeout(() => setCopiedHash(false), 2000)
    }
  }

  const actionLabel = getAuditActionLabel(log.action)
  const categoryMeta = getAuditCategoryMeta(log.category)
  const serviceLabel = getAuditServiceLabel(log.service)
  const actorName = resolveAuditActorName(log.actor)
  const roleMeta = getAuditRoleMeta(log.actor?.role)
  const { dateTime } = formatAuditTimestamp(log.timestamp)
  const location = localizeAuditLocation(log.location)
  const payloadFields = getAuditPayloadFields(log)
  const hashValid = isValidSha256Hash(log.hashFull)

  return (
    <Dialog open={Boolean(isOpen && log)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        size="lg"
        hideCloseButton
        aria-labelledby="audit-inspector-title"
        className="p-0 overflow-hidden flex flex-col max-h-[90vh] font-nimbus admin-system-nimbus"
      >
        <div className="px-6 py-4 bg-[#f4f4f0] border-b border-[#efeeea] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#1b1c1a] text-white flex items-center justify-center shrink-0">
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                policy
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 id="audit-inspector-title" className="text-base font-bold text-[#1b1c1a]">
                  Chi Tiết Bản Ghi Kiểm Toán
                </h3>
                <Badge variant={categoryMeta.variant} className="text-[10px]">
                  {categoryMeta.label}
                </Badge>
              </div>
              <p className="text-xs text-[#574239] mt-0.5 truncate">
                {actionLabel} • {dateTime}
              </p>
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

        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          {/* Summary Info Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 bg-[#FAF9F5] p-4 rounded-xl border border-[#E5E5E0]">
            <div className="min-w-0">
              <div className="text-[10px] text-[#574239] uppercase font-bold tracking-wider">
                Hoạt động
              </div>
              <div className="font-semibold text-[#1b1c1a] mt-1 leading-snug">
                {actionLabel}
              </div>
              <div className="font-mono text-[10px] text-[#7a6b63] mt-0.5 break-all">
                {log.action}
              </div>
            </div>

            <div className="min-w-0">
              <div className="text-[10px] text-[#574239] uppercase font-bold tracking-wider">
                Người thực hiện
              </div>
              <div className="font-semibold text-[#1b1c1a] mt-1 truncate" title={actorName}>
                {actorName}
              </div>
              <div className="mt-1">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${roleMeta.className}`}
                >
                  {roleMeta.label}
                </span>
              </div>
            </div>

            <div className="min-w-0">
              <div className="text-[10px] text-[#574239] uppercase font-bold tracking-wider">
                Nguồn truy cập
              </div>
              <div className="font-mono text-[#1b1c1a] mt-1 tabular-nums">
                {log.ip || '—'}
              </div>
              <div className="text-[11px] text-[#574239] mt-0.5">{location}</div>
            </div>

            <div className="min-w-0">
              <div className="text-[10px] text-[#574239] uppercase font-bold tracking-wider">
                Phân hệ &amp; Toàn vẹn
              </div>
              <div className="font-medium text-[#1b1c1a] mt-1">{serviceLabel}</div>
              <div
                className={`font-semibold flex items-center gap-1.5 mt-0.5 ${
                  hashValid ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full ${
                    hashValid ? 'bg-emerald-600' : 'bg-amber-500'
                  }`}
                />
                {hashValid ? 'Mã băm SHA-256 hợp lệ' : 'Chưa đủ chuẩn SHA-256'}
              </div>
            </div>
          </div>

          {/* Human-readable Payload Details */}
          {payloadFields.length > 0 && (
            <div className="space-y-2">
              <div className="text-[#434343] font-semibold text-[11px] uppercase tracking-wider">
                Thông tin nghiệp vụ ghi nhận
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-white p-3.5 rounded-xl border border-[#E5E5E0]">
                {payloadFields.map((field) => (
                  <div
                    key={field.key}
                    className="flex flex-col gap-0.5 p-2 rounded-lg bg-[#FAF9F5] border border-[#efeeea]"
                  >
                    <span className="text-[10px] font-semibold text-[#574239] uppercase tracking-wider">
                      {field.label}
                    </span>
                    <span className="text-xs font-medium text-[#1b1c1a] break-words">
                      {field.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SHA-256 Hash */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[#434343] font-semibold text-[11px]">
              <span>Mã băm xác thực (SHA-256)</span>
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
              {log.hashFull || 'Không có mã băm'}
            </div>
          </div>

          {/* Raw Technical JSON */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[#434343] font-semibold text-[11px]">
                Dữ liệu kỹ thuật chi tiết (JSON)
              </span>
              <button
                type="button"
                onClick={() => setShowRawJson((prev) => !prev)}
                className="text-[11px] font-medium text-[#574239] hover:text-[#1b1c1a] cursor-pointer"
              >
                {showRawJson ? 'Ẩn JSON gốc' : 'Xem JSON gốc'}
              </button>
            </div>
            {showRawJson && (
              <pre className="bg-[#1b1c1a] text-emerald-400 p-4 rounded-xl font-mono text-[11px] overflow-x-auto break-all leading-relaxed border border-gray-800 shadow-inner max-h-64">
                {JSON.stringify(log.payload, null, 2)}
              </pre>
            )}
          </div>
        </div>

        <div className="px-6 py-3.5 bg-[#f4f4f0] border-t border-[#efeeea] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-[#574239] font-mono truncate max-w-full">
            Mã bản ghi: {log.id}
          </span>
          <div className="flex items-center gap-2 shrink-0">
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
              <span>Tải Bản Sao Kiểm Toán (JSON)</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
