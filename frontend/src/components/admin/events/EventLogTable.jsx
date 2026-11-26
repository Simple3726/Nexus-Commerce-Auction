import { useState } from 'react'
import { Badge, Button } from '../../ui'

export default function EventLogTable({
  logs = [],
  selectedIds = [],
  isLoading = false,
  onToggleSelectAll,
  onToggleSelectRow,
  onViewPayload,
  onCopyTraceId,
  onFilterEntity,
}) {
  const [copiedTrace, setCopiedTrace] = useState(null)
  const isAllSelected = logs.length > 0 && selectedIds.length === logs.length

  const handleCopyTrace = (traceId) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(traceId)
    }
    setCopiedTrace(traceId)
    if (onCopyTraceId) onCopyTraceId(traceId)
    setTimeout(() => setCopiedTrace(null), 2000)
  }

  const renderSeverityBadge = (severity) => {
    switch (severity) {
      case 'CRITICAL':
        return (
          <Badge variant="destructive" className="px-2 py-0.5 text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-red-600" aria-hidden="true" />
            NGHIÊM TRỌNG
          </Badge>
        )
      case 'SUCCESS':
        return (
          <Badge variant="success" className="px-2 py-0.5 text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
            THÀNH CÔNG
          </Badge>
        )
      case 'AUDIT':
        return (
          <Badge
            variant="secondary"
            className="px-2 py-0.5 text-[11px] bg-indigo-50 text-indigo-700 border-indigo-200"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" aria-hidden="true" />
            KIỂM TOÁN
          </Badge>
        )
      case 'WARN':
        return (
          <Badge variant="warning" className="px-2 py-0.5 text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600" aria-hidden="true" />
            CẢNH BÁO
          </Badge>
        )
      case 'INFO':
      default:
        return (
          <Badge
            variant="secondary"
            className="px-2 py-0.5 text-[11px] bg-slate-100 text-slate-700 border-slate-200"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-slate-500" aria-hidden="true" />
            THÔNG TIN
          </Badge>
        )
    }
  }

  return (
    <div className="overflow-x-auto w-full max-w-full rounded-2xl bg-white border border-[#E5E5E0] shadow-xs">
      <table className="w-full text-left border-collapse min-w-[1100px]">
        <thead>
          <tr className="bg-[#f4f4f0] text-[#434343] text-xs uppercase tracking-wider font-semibold border-b border-[#E5E5E0]">
            <th scope="col" className="w-10 px-4 py-3.5 text-center">
              <input
                type="checkbox"
                checked={isAllSelected}
                onChange={onToggleSelectAll}
                aria-label="Chọn tất cả dòng"
                className="rounded cursor-pointer accent-[#E46E2E] h-4 w-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
              />
            </th>
            <th scope="col" className="px-4 py-3.5 whitespace-nowrap min-w-[190px]">
              Thời Gian (UTC)
            </th>
            <th scope="col" className="px-4 py-3.5 whitespace-nowrap min-w-[210px]">
              Hành Động / Mã Sự Kiện
            </th>
            <th scope="col" className="px-4 py-3.5 whitespace-nowrap w-28">
              Mức Độ
            </th>
            <th scope="col" className="px-4 py-3.5 min-w-[340px]">
              Thông Điệp Nhật Ký Sự Kiện
            </th>
            <th scope="col" className="px-4 py-3.5 whitespace-nowrap min-w-[180px]">
              Tác Nhân / Nguồn
            </th>
            <th scope="col" className="w-24 px-4 py-3.5 text-right whitespace-nowrap">
              Thao Tác
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#efeeea] text-xs text-[#222222]">
          {isLoading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <tr key={`skeleton-evt-${i}`} className="animate-pulse">
                <td className="px-4 py-3.5 text-center">
                  <div className="h-4 w-4 bg-[#e5e4e0] rounded mx-auto" />
                </td>
                <td className="px-4 py-3.5">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-32 mb-1.5" />
                  <div className="h-2.5 bg-[#f0efe9] rounded w-20" />
                </td>
                <td className="px-4 py-3.5">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-36 mb-1.5" />
                  <div className="h-2.5 bg-[#f0efe9] rounded w-24" />
                </td>
                <td className="px-4 py-3.5">
                  <div className="h-5 bg-[#e5e4e0] rounded-full w-20" />
                </td>
                <td className="px-4 py-3.5">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-64 mb-1.5" />
                  <div className="h-2.5 bg-[#f0efe9] rounded w-40" />
                </td>
                <td className="px-4 py-3.5">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-24 mb-1.5" />
                  <div className="h-2.5 bg-[#f0efe9] rounded w-16" />
                </td>
                <td className="px-4 py-3.5 text-right">
                  <div className="h-7 w-7 bg-[#e5e4e0] rounded-lg ml-auto" />
                </td>
              </tr>
            ))
          ) : logs.length === 0 ? (
            <tr>
              <td colSpan={7} className="py-12 text-center text-[#574239]">
                <div className="flex flex-col items-center justify-center gap-2">
                  <span aria-hidden="true" className="material-symbols-outlined text-[36px] text-[#8b7267]">
                    dataset
                  </span>
                  <p className="font-semibold text-[#1b1c1a]">Chưa có nhật ký sự kiện nào</p>
                  <p className="text-xs text-[#574239]">
                    Các sự kiện vận hành tự động từ hệ thống sẽ hiển thị tại đây khi phát sinh.
                  </p>
                </div>
              </td>
            </tr>
          ) : (
            logs.map((log) => {
              const isSelected = selectedIds.includes(log.id)
              return (
                <tr
                  key={log.id}
                  className={`hover:bg-[#f4f4f0]/60 transition-colors group ${
                    isSelected ? 'bg-[#FFF9F5]' : ''
                  }`}
                >
                  <td className="px-4 py-3.5 text-center">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelectRow(log.id)}
                      aria-label={`Chọn sự kiện ${log.id}`}
                      className="row-checkbox rounded accent-[#E46E2E] cursor-pointer h-4 w-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
                    />
                  </td>

                  <td className="px-4 py-3.5 font-mono whitespace-nowrap text-[#434343] tabular-nums">
                    <div className="font-semibold text-[#222222]">{log.timestamp}</div>
                    <div className="text-[10px] text-[#574239]">{log.relativeTime}</div>
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-[#222222]">{log.action}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#efeeea] text-[#434343] font-medium">
                        {log.service}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyTrace(log.id)}
                      aria-label={`Sao chép mã truy vết ${log.id}`}
                      className="font-mono text-[10px] text-[#574239] hover:text-[#E46E2E] transition-colors cursor-pointer flex items-center gap-0.5 mt-0.5 text-left rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
                      title="Nhấn để sao chép mã truy vết"
                    >
                      <span>{log.id}</span>
                      <span aria-hidden="true" className="material-symbols-outlined text-[11px]">
                        {copiedTrace === log.id ? 'check' : 'content_copy'}
                      </span>
                    </button>
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    {renderSeverityBadge(log.severity)}
                  </td>

                  <td className="px-4 py-3.5 text-[#434343] leading-relaxed">
                    {log.message}
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="text-[#222222] font-semibold">{log.operator.id}</div>
                    <div className="text-[10px] text-[#574239]">
                      {log.operator.name} ({log.operator.type})
                    </div>
                  </td>

                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() => onViewPayload(log)}
                        title="Xem dữ liệu JSON"
                        aria-label="Xem dữ liệu JSON"
                      >
                        <span
                          aria-hidden="true"
                          className="material-symbols-outlined text-[15px] text-[#E46E2E]"
                        >
                          code
                        </span>
                        <span>Payload</span>
                      </Button>

                      <Button
                        type="button"
                        variant="secondary"
                        size="icon-xs"
                        onClick={() => onFilterEntity(log)}
                        title="Lọc theo tác nhân này"
                        aria-label="Lọc theo tác nhân này"
                      >
                        <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                          filter_alt
                        </span>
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
