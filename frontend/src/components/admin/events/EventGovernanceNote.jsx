export default function EventGovernanceNote() {
  return (
    <div className="p-4 rounded-xl bg-white border border-[#efeeea] shadow-xs text-[#434343] text-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3 mb-6">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-[#FAF9F5] border border-[#efeeea] flex items-center justify-center text-[#222222] shrink-0">
          <span className="material-symbols-outlined text-[18px]">policy</span>
        </div>
        <div>
          <span className="font-bold text-[#222222] uppercase tracking-wider text-[11px]">
            NEXUS EVENT SOURCING &amp; IMMUTABLE LOG GOVERNANCE (RFC-LOG-902)
          </span>
          <p className="text-[11px] text-[#434343] mt-0.5">
            All records appended to cryptographically verifiable, write-once-read-many (WORM) event streams. Guaranteed zero data loss across distributed replicas.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#5f5e5e] bg-[#f4f4f0] px-2 py-0.5 rounded border border-[#e3e2df]">
          <span className="material-symbols-outlined text-[13px] text-emerald-600">
            key
          </span>
          SHA-256 Chained
        </span>
        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#5f5e5e] bg-[#f4f4f0] px-2 py-0.5 rounded border border-[#e3e2df]">
          <span className="material-symbols-outlined text-[13px] text-emerald-600">
            lock
          </span>
          TLS 1.3 In-Flight
        </span>
      </div>
    </div>
  )
}
