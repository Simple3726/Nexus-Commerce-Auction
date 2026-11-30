import { useState } from 'react'
import { Badge, Button } from '../../ui'
import {
  formatAuditTimestamp,
  getAuditActionLabel,
  getAuditCategoryMeta,
  getAuditRoleMeta,
  isValidSha256Hash,
  localizeAuditLocation,
  resolveAuditActorName,
  summarizeAuditPayload,
} from '../../../utils/auditFormatters'

export default function AuditLogTable({
  logs = [],
  selectedIds = [],
  isLoading = false,
  onToggleSelectAll,
  onToggleSelectRow,
  onInspect,
  onCopyHash,
}) {
  const [copiedId, setCopiedId] = useState(null)
  const isAllSelected = logs.length > 0 && selectedIds.length === logs.length

  const handleCopy = (id, hash) => {
    if (navigator.clipboard && hash) {
      navigator.clipboard.writeText(hash)
    }
    setCopiedId(id)
    if (onCopyHash) onCopyHash(hash)
    setTimeout(() => {
      setCopiedId(null)
    }, 2000)
  }

  return (
    <div className="w-full max-w-full overflow-x-auto rounded-2xl border border-[#E5E5E0] bg-white shadow-xs">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="bg-[#f4f4f0] text-[#434343] text-[11px] uppercase tracking-wider font-semibold border-b border-[#E5E5E0]">
            <th scope="col" className="py-3 px-3 w-10 text-center">
              <input
                type="checkbox"
                aria-label="Chọn tất cả dòng"
                checked={isAllSelected}
                onChange={onToggleSelectAll}
                className="rounded cursor-pointer accent-[#E46E2E] h-4 w-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
              />
            </th>
            <th scope="col" className="py-3 px-3 w-40 whitespace-nowrap">
              Thời Gian
            </th>
            <th scope="col" className="py-3 px-3 min-w-[240px]">
              Hoạt Động &amp; Nội Dung
            </th>
            <th scope="col" className="py-3 px-3 w-48">
              Người Thực Hiện
            </th>
            <th scope="col" className="py-3 px-3 w-44 whitespace-nowrap">
              Địa Chỉ IP / Vị Trí
            </th>
            <th scope="col" className="py-3 px-3 w-44 text-right whitespace-nowrap">
              Mã Băm &amp; Chi Tiết
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#efeeea] text-[#1b1c1a] text-xs">
          {isLoading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <tr key={`skeleton-${i}`} className="animate-pulse">
                <td className="py-3.5 px-3 text-center">
                  <div className="h-4 w-4 bg-[#e5e4e0] rounded mx-auto" />
                </td>
                <td className="py-3.5 px-3">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-28 mb-1.5" />
                  <div className="h-2.5 bg-[#f0efe9] rounded w-20" />
                </td>
                <td className="py-3.5 px-3">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-44 mb-1.5" />
                  <div className="h-2.5 bg-[#f0efe9] rounded w-32" />
                </td>
                <td className="py-3.5 px-3">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-28 mb-1.5" />
                  <div className="h-2.5 bg-[#f0efe9] rounded w-20" />
                </td>
                <td className="py-3.5 px-3">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-24 mb-1.5" />
                  <div className="h-2.5 bg-[#f0efe9] rounded w-28" />
                </td>
                <td className="py-3.5 px-3 text-right">
                  <div className="h-7 w-24 bg-[#e5e4e0] rounded-lg ml-auto" />
                </td>
              </tr>
            ))
          ) : logs.length === 0 ? (
            <tr>
              <td colSpan={6} className="py-12 text-center text-[#574239]">
                <div className="flex flex-col items-center justify-center gap-2">
                  <span aria-hidden="true" className="material-symbols-outlined text-[36px] text-[#8b7267]">
                    receipt_long
                  </span>
                  <p className="font-semibold text-[#1b1c1a]">Chưa có nhật ký kiểm toán nào</p>
                  <p className="text-xs text-[#574239]">
                    Thử điều chỉnh từ khóa tìm kiếm hoặc đặt lại bộ lọc để xem dữ liệu.
                  </p>
                </div>
              </td>
            </tr>
          ) : (
            logs.map((log) => {
              const isSelected = selectedIds.includes(log.id)
              const { dateTime, relative } = formatAuditTimestamp(log.timestamp)
              const actionTitle = getAuditActionLabel(log.action)
              const categoryMeta = getAuditCategoryMeta(log.category)
              const roleMeta = getAuditRoleMeta(log.actor?.role)
              const actorName = resolveAuditActorName(log.actor)
              const location = localizeAuditLocation(log.location)
              const summary = summarizeAuditPayload(log)
              const hashValid = isValidSha256Hash(log.hashFull)

              return (
                <tr
                  key={log.id}
                  className={`hover:bg-[#f4f4f0]/60 transition-colors ${
                    isSelected ? 'bg-[#FFF9F5]' : ''
                  }`}
                >
                  <td className="py-3 px-3 text-center align-top">
                    <input
                      type="checkbox"
                      aria-label={`Chọn bản ghi kiểm toán ${log.id}`}
                      checked={isSelected}
                      onChange={() => onToggleSelectRow(log.id)}
                      className="rounded cursor-pointer accent-[#E46E2E] h-4 w-4 mt-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
                    />
                  </td>

                  <td className="py-3 px-3 whitespace-nowrap tabular-nums align-top">
                    <div className="font-semibold text-[#1b1c1a]">{dateTime}</div>
                    {relative && (
                      <div className="text-[11px] text-[#574239] mt-0.5">{relative}</div>
                    )}
                  </td>

                  <td className="py-3 px-3 align-top">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[#1b1c1a] leading-snug">
                        {actionTitle}
                      </span>
                      <Badge variant={categoryMeta.variant} className="text-[10px] px-2 py-0">
                        {categoryMeta.label}
                      </Badge>
                    </div>
                    {summary && (
                      <div className="text-[11px] text-[#434343] mt-1 line-clamp-1">
                        {summary}
                      </div>
                    )}
                    <div className="text-[10px] font-mono text-[#7a6b63] mt-0.5" title={log.action}>
                      {log.action}
                    </div>
                  </td>

                  <td className="py-3 px-3 align-top">
                    <div className="font-semibold text-[#1b1c1a] leading-snug">
                      {actorName}
                    </div>
                    <div className="mt-1">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${roleMeta.className}`}
                      >
                        {roleMeta.label}
                      </span>
                    </div>
                  </td>

                  <td className="py-3 px-3 whitespace-nowrap align-top">
                    <div className="font-mono text-xs text-[#1b1c1a] tabular-nums">
                      {log.ip || '—'}
                    </div>
                    <div className="text-[11px] text-[#574239] mt-0.5">{location}</div>
                  </td>

                  <td className="py-3 px-3 text-right whitespace-nowrap align-top">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopy(log.id, log.hashFull)}
                        aria-label={`Sao chép mã băm SHA-256 của bản ghi ${log.id}`}
                        className="inline-flex items-center gap-1 bg-[#f4f4f0] px-2 py-1 rounded-lg text-[11px] font-mono text-[#1b1c1a] hover:bg-[#efeeea] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
                        title={
                          hashValid
                            ? 'Mã băm SHA-256 hợp lệ — Nhấn để sao chép'
                            : 'Mã băm chưa đạt chuẩn SHA-256 — Nhấn để sao chép'
                        }
                      >
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full ${
                            hashValid ? 'bg-emerald-600' : 'bg-amber-500'
                          }`}
                        />
                        <span>{log.hashShort || '—'}</span>
                        <span aria-hidden="true" className="material-symbols-outlined text-[13px] text-[#574239]">
                          {copiedId === log.id ? 'check' : 'content_copy'}
                        </span>
                      </button>

                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => onInspect(log)}
                        title="Xem chi tiết bản ghi kiểm toán"
                        aria-label="Kiểm tra bản ghi"
                        className="gap-1"
                      >
                        <span aria-hidden="true" className="material-symbols-outlined text-[14px]">
                          visibility
                        </span>
                        <span>Chi tiết</span>
                      </Button>
                    </div>
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
