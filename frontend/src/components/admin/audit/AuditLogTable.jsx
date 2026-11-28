import { useState } from 'react'
import { Badge, Button } from '../../ui'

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
    if (navigator.clipboard) {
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
      <table className="w-full text-left border-collapse min-w-[1100px]">
        <thead>
          <tr className="bg-[#f4f4f0] text-[#434343] text-xs uppercase tracking-wider font-semibold border-b border-[#E5E5E0]">
            <th scope="col" className="py-3 px-3.5 w-10 text-center">
              <input
                type="checkbox"
                aria-label="Chọn tất cả dòng"
                checked={isAllSelected}
                onChange={onToggleSelectAll}
                className="rounded cursor-pointer accent-[#E46E2E] h-4 w-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
              />
            </th>
            <th scope="col" className="py-3 px-3.5 min-w-[200px]">
              Thời Gian (UTC)
            </th>
            <th scope="col" className="py-3 px-3.5 min-w-[220px]">
              Hành Động / Phân Hệ
            </th>
            <th scope="col" className="py-3 px-3.5 min-w-[200px]">
              Tác Nhân / Người Dùng
            </th>
            <th scope="col" className="py-3 px-3.5 min-w-[180px]">
              Địa Chỉ IP / Nguồn
            </th>
            <th scope="col" className="py-3 px-3.5 min-w-[160px]">
              Mã Băm Mật Mã
            </th>
            <th scope="col" className="py-3 px-3.5 w-32">
              Tính Bất Biến
            </th>
            <th scope="col" className="py-3 px-3.5 w-20 text-right">
              Kiểm Tra
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#efeeea] text-[#1b1c1a] text-xs">
          {isLoading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <tr key={`skeleton-${i}`} className="animate-pulse">
                <td className="py-3.5 px-3.5 text-center">
                  <div className="h-4 w-4 bg-[#e5e4e0] rounded mx-auto" />
                </td>
                <td className="py-3.5 px-3.5">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-32 mb-1.5" />
                  <div className="h-2.5 bg-[#f0efe9] rounded w-20" />
                </td>
                <td className="py-3.5 px-3.5">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-36 mb-1.5" />
                  <div className="h-2.5 bg-[#f0efe9] rounded w-24" />
                </td>
                <td className="py-3.5 px-3.5">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-28 mb-1.5" />
                  <div className="h-2.5 bg-[#f0efe9] rounded w-16" />
                </td>
                <td className="py-3.5 px-3.5">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-24 mb-1.5" />
                  <div className="h-2.5 bg-[#f0efe9] rounded w-16" />
                </td>
                <td className="py-3.5 px-3.5">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-24" />
                </td>
                <td className="py-3.5 px-3.5">
                  <div className="h-5 bg-[#e5e4e0] rounded-full w-20" />
                </td>
                <td className="py-3.5 px-3.5 text-right">
                  <div className="h-7 w-7 bg-[#e5e4e0] rounded-lg ml-auto" />
                </td>
              </tr>
            ))
          ) : logs.length === 0 ? (
            <tr>
              <td colSpan={8} className="py-12 text-center text-[#574239]">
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
              return (
                <tr
                  key={log.id}
                  className={`hover:bg-[#f4f4f0]/70 transition-colors ${
                    isSelected ? 'bg-[#FFF9F5]' : ''
                  }`}
                >
                  <td className="py-3.5 px-3.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`Chọn bản ghi kiểm toán ${log.id}`}
                      checked={isSelected}
                      onChange={() => onToggleSelectRow(log.id)}
                      className="rounded cursor-pointer accent-[#E46E2E] h-4 w-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
                    />
                  </td>

                  <td className="py-3.5 px-3.5 whitespace-nowrap tabular-nums">
                    <div className="font-semibold text-[#1b1c1a]">{log.timestamp}</div>
                    <div className="text-[11px] text-[#574239]">{log.relativeTime}</div>
                  </td>

                  <td className="py-3.5 px-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 max-w-[280px]">
                      <span
                        className="px-2 py-0.5 rounded font-mono font-bold text-[11px] bg-[#efeeea] text-[#1b1c1a] tracking-tight truncate"
                        title={log.action}
                      >
                        {log.action}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] bg-[#e9e8e4] text-[#434343] font-medium font-mono shrink-0">
                        {log.service}
                      </span>
                    </div>
                  </td>

                  <td className="py-3.5 px-3.5">
                    <div className="font-semibold text-[#1b1c1a] leading-tight">
                      {log.actor.name}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#574239] mt-0.5">
                      <span className="font-mono">{log.actor.id}</span>
                      <span aria-hidden="true">•</span>
                      <span className="px-1.5 py-0.2 rounded bg-[#efeeea] text-[#1b1c1a] text-[10px] font-medium">
                        {log.actor.role}
                      </span>
                    </div>
                  </td>

                  <td className="py-3.5 px-3.5 font-mono text-xs whitespace-nowrap text-[#434343] tabular-nums">
                    {log.ip}{' '}
                    <span className="text-[11px] text-[#574239]">({log.location})</span>
                  </td>

                  <td className="py-3.5 px-3.5 font-mono text-[11px] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleCopy(log.id, log.hashFull)}
                      aria-label={`Sao chép mã băm SHA-256 của bản ghi ${log.id}`}
                      className="inline-flex items-center gap-1 bg-[#f4f4f0] px-2 py-0.5 rounded text-[#1b1c1a] hover:bg-[#efeeea] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
                      title="Nhấn để sao chép toàn bộ mã băm SHA-256"
                    >
                      <span>{log.hashShort}</span>
                      <span aria-hidden="true" className="material-symbols-outlined text-[13px] text-[#574239]">
                        {copiedId === log.id ? 'check' : 'content_copy'}
                      </span>
                    </button>
                  </td>

                  <td className="py-3.5 px-3.5 whitespace-nowrap">
                    <Badge variant="success" className="px-2.5 py-0.5 text-[11px]">
                      <span aria-hidden="true" className="material-symbols-outlined text-[12px]">
                        lock
                      </span>
                      Bất biến
                    </Badge>
                  </td>

                  <td className="py-3.5 px-3.5 text-right whitespace-nowrap">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => onInspect(log)}
                      title="Xem gói dữ liệu và đối chiếu trạng thái"
                      aria-label="Kiểm tra bản ghi"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                        find_in_page
                      </span>
                    </Button>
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
