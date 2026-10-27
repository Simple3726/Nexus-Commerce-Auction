import { useState } from 'react'

export default function EventLogTable({
  logs,
  selectedIds,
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
      case 'SUCCESS':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
            SUCCESS
          </span>
        )
      case 'AUDIT':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-600"></span>
            AUDIT
          </span>
        )
      case 'WARN':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600"></span>
            WARN
          </span>
        )
      case 'INFO':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-500"></span>
            INFO
          </span>
        )
    }
  }

  return (
    <div className="overflow-x-auto w-full rounded-xl bg-white border border-[#efeeea] shadow-xs">
      <table className="w-full text-left border-collapse min-w-[1100px]">
        <thead>
          <tr className="bg-[#f4f4f0] text-[#5f5e5e] text-xs uppercase tracking-wider font-semibold border-b border-[#efeeea]">
            <th className="w-10 px-4 py-3.5 text-center">
              <input
                type="checkbox"
                checked={isAllSelected}
                onChange={onToggleSelectAll}
                aria-label="Select all rows"
                className="rounded cursor-pointer accent-[#E46E2E] h-4 w-4"
              />
            </th>
            <th className="px-4 py-3.5 whitespace-nowrap min-w-[190px]">
              Timestamp (UTC)
            </th>
            <th className="px-4 py-3.5 whitespace-nowrap min-w-[210px]">
              Action / Event ID
            </th>
            <th className="px-4 py-3.5 whitespace-nowrap w-28">Severity</th>
            <th className="px-4 py-3.5 min-w-[340px]">Event Log Message</th>
            <th className="px-4 py-3.5 whitespace-nowrap min-w-[180px]">
              Operator / Source
            </th>
            <th className="w-24 px-4 py-3.5 text-right whitespace-nowrap">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#efeeea] text-xs text-[#222222]">
          {logs.length === 0 ? (
            <tr>
              <td colSpan={7} className="py-12 text-center text-[#5f5e5e]">
                <div className="flex flex-col items-center justify-center gap-2">
                  <span className="material-symbols-outlined text-[36px] text-gray-400">
                    dataset
                  </span>
                  <p className="font-semibold text-[#1b1c1a]">No event logs found</p>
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
                  className={`hover:bg-[#f4f4f0]/60 transition-colors group ${
                    isSelected ? 'bg-[#FFF9F5]' : ''
                  }`}
                >
                  {/* Checkbox */}
                  <td className="px-4 py-3.5 text-center">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelectRow(log.id)}
                      aria-label={`Select event row ${log.id}`}
                      className="row-checkbox rounded accent-[#E46E2E] cursor-pointer h-4 w-4"
                    />
                  </td>

                  {/* Timestamp */}
                  <td className="px-4 py-3.5 font-mono whitespace-nowrap text-[#434343]">
                    <div className="font-semibold text-[#222222]">
                      {log.timestamp}
                    </div>
                    <div className="text-[10px] text-gray-500 font-sans">
                      {log.relativeTime}
                    </div>
                  </td>

                  {/* Action / Event ID */}
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-[#222222]">
                        {log.action}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#efeeea] text-[#434343] font-medium">
                        {log.service}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyTrace(log.id)}
                      className="font-mono text-[10px] text-[#5f5e5e] hover:text-[#E46E2E] transition-colors cursor-pointer flex items-center gap-0.5 mt-0.5 text-left"
                      title="Click to copy Trace ID"
                    >
                      <span>{log.id}</span>
                      <span className="material-symbols-outlined text-[11px]">
                        {copiedTrace === log.id ? 'check' : 'content_copy'}
                      </span>
                    </button>
                  </td>

                  {/* Severity */}
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    {renderSeverityBadge(log.severity)}
                  </td>

                  {/* Event Log Message */}
                  <td className="px-4 py-3.5 text-[#434343] leading-relaxed">
                    {log.message}
                  </td>

                  {/* Operator / Source */}
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="text-[#222222] font-semibold">
                      {log.operator.id}
                    </div>
                    <div className="text-[10px] text-[#5f5e5e]">
                      {log.operator.name} ({log.operator.type})
                    </div>
                  </td>

                  {/* Actions Right */}
                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1 opacity-75 group-hover:opacity-100 transition-opacity">
                      {/* View Payload JSON */}
                      <button
                        type="button"
                        onClick={() => onViewPayload(log)}
                        className="p-1 rounded-lg hover:bg-[#efeeea] text-[#434343] hover:text-[#222222] transition-colors cursor-pointer"
                        title="View Payload JSON"
                        aria-label="View Payload JSON"
                      >
                        <span className="material-symbols-outlined text-[17px]">
                          data_object
                        </span>
                      </button>

                      {/* Copy Event Trace ID */}
                      <button
                        type="button"
                        onClick={() => handleCopyTrace(log.id)}
                        className="p-1 rounded-lg hover:bg-[#efeeea] text-[#434343] hover:text-[#222222] transition-colors cursor-pointer"
                        title="Copy Event Trace ID"
                        aria-label="Copy Event Trace ID"
                      >
                        <span className="material-symbols-outlined text-[17px]">
                          content_copy
                        </span>
                      </button>

                      {/* Filter by Entity */}
                      <button
                        type="button"
                        onClick={() => onFilterEntity(log)}
                        className="p-1 rounded-lg hover:bg-[#efeeea] text-[#434343] hover:text-[#222222] transition-colors cursor-pointer"
                        title="Filter By This Entity"
                        aria-label="Filter By This Entity"
                      >
                        <span className="material-symbols-outlined text-[17px]">
                          filter_alt
                        </span>
                      </button>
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
