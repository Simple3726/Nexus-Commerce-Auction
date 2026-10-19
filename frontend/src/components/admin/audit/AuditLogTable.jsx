import { useState } from 'react'

export default function AuditLogTable({
  logs,
  selectedIds,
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
    <div className="overflow-x-auto rounded-xl border border-[#efeeea] bg-white shadow-xs">
      <table className="w-full text-left border-collapse min-w-[1100px]">
        <thead>
          <tr className="bg-[#f4f4f0] text-[#5f5e5e] text-xs uppercase tracking-wider font-semibold border-b border-[#efeeea]">
            <th className="py-3 px-3.5 w-10 text-center">
              <input
                type="checkbox"
                aria-label="Select all rows"
                checked={isAllSelected}
                onChange={onToggleSelectAll}
                className="rounded cursor-pointer accent-[#E46E2E] h-4 w-4"
              />
            </th>
            <th className="py-3 px-3.5 min-w-[200px]">Timestamp (UTC)</th>
            <th className="py-3 px-3.5 min-w-[220px]">Action / Activity Type</th>
            <th className="py-3 px-3.5 min-w-[200px]">Actor / User</th>
            <th className="py-3 px-3.5 min-w-[180px]">IP Address / Source</th>
            <th className="py-3 px-3.5 min-w-[160px]">Cryptographic Hash / Ref</th>
            <th className="py-3 px-3.5 w-32">Immutability</th>
            <th className="py-3 px-3.5 w-20 text-right">Inspect</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#efeeea] text-[#1b1c1a] text-xs">
          {logs.length === 0 ? (
            <tr>
              <td colSpan={8} className="py-12 text-center text-[#5f5e5e]">
                <div className="flex flex-col items-center justify-center gap-2">
                  <span className="material-symbols-outlined text-[36px] text-gray-400">
                    receipt_long
                  </span>
                  <p className="font-semibold text-[#1b1c1a]">No audit logs found</p>
                  <p className="text-xs text-[#5f5e5e]">
                    Try adjusting your search criteria or resetting filters.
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
                  {/* Select Checkbox */}
                  <td className="py-3.5 px-3.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`Select audit row ${log.id}`}
                      checked={isSelected}
                      onChange={() => onToggleSelectRow(log.id)}
                      className="rounded cursor-pointer accent-[#E46E2E] h-4 w-4"
                    />
                  </td>

                  {/* Timestamp */}
                  <td className="py-3.5 px-3.5 whitespace-nowrap">
                    <div className="font-semibold text-[#1b1c1a]">
                      {log.timestamp}
                    </div>
                    <div className="text-[11px] text-[#5f5e5e]">
                      {log.relativeTime}
                    </div>
                  </td>

                  {/* Action / Activity Type */}
                  <td className="py-3.5 px-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded font-mono font-bold text-[11px] bg-[#efeeea] text-[#1b1c1a] tracking-tight">
                        {log.action}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] bg-[#e9e8e4] text-[#474746] font-medium font-mono">
                        {log.service}
                      </span>
                    </div>
                  </td>

                  {/* Actor / User */}
                  <td className="py-3.5 px-3.5">
                    <div className="font-semibold text-[#1b1c1a] leading-tight">
                      {log.actor.name}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#5f5e5e] mt-0.5">
                      <span className="font-mono">{log.actor.id}</span>
                      <span>•</span>
                      <span className="px-1.5 py-0.2 rounded bg-[#efeeea] text-[#1b1c1a] text-[10px] font-medium">
                        {log.actor.role}
                      </span>
                    </div>
                  </td>

                  {/* IP Address / Source */}
                  <td className="py-3.5 px-3.5 font-mono text-xs whitespace-nowrap text-[#474746]">
                    {log.ip}{' '}
                    <span className="text-[11px] font-sans text-[#5f5e5e]">
                      ({log.location})
                    </span>
                  </td>

                  {/* Cryptographic Hash */}
                  <td className="py-3.5 px-3.5 font-mono text-[11px] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleCopy(log.id, log.hashFull)}
                      className="inline-flex items-center gap-1 bg-[#f4f4f0] px-2 py-0.5 rounded text-[#1b1c1a] hover:bg-[#efeeea] transition-colors cursor-pointer"
                      title="Click to copy full SHA-256 hash"
                    >
                      <span>{log.hashShort}</span>
                      <span className="material-symbols-outlined text-[13px] text-[#5f5e5e]">
                        {copiedId === log.id ? 'check' : 'content_copy'}
                      </span>
                    </button>
                  </td>

                  {/* Immutability */}
                  <td className="py-3.5 px-3.5 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      <span className="material-symbols-outlined text-[12px]">
                        lock
                      </span>
                      Immutable
                    </span>
                  </td>

                  {/* Inspect */}
                  <td className="py-3.5 px-3.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onInspect(log)}
                      className="p-1.5 rounded-lg hover:bg-[#efeeea] text-[#5f5e5e] hover:text-[#1b1c1a] transition-colors cursor-pointer"
                      title="View Payload & State Diff"
                      aria-label="Inspect Record"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        find_in_page
                      </span>
                    </button>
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
