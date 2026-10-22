export default function AuditGovernanceCard() {
  return (
    <section className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#efeeea] flex flex-col md:flex-row items-start gap-4 mb-8">
      <div className="w-12 h-12 rounded-xl bg-[#FAF9F5] border border-[#efeeea] shrink-0 flex items-center justify-center text-black shadow-2xs">
        <span className="material-symbols-outlined text-[28px]">shield</span>
      </div>

      <div className="space-y-2 flex-1 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xs font-bold tracking-wider text-[#1b1c1a] uppercase">
            NEXUS IMMUTABLE AUDIT TRAIL ARCHITECTURE (NIST SP 800-92 &amp; RFC-3161)
          </h2>
          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
            SEC 17a-4 COMPLIANT
          </span>
        </div>

        <p className="text-[13px] leading-relaxed text-[#5f5e5e]">
          Audit trails in the NEXUS ecosystem are strictly stored in
          write-once-read-many (WORM) hardware-isolated volumes. Each action payload
          is serialized, canonicalized, and hashed using SHA-256 into a
          continuously linked Merkle root. No administrator, platform superuser,
          or automated workflow maintains deletion or mutation privileges over
          stored records. Cross-anchored hourly notary pulses ensure mathematically
          verifiable non-repudiation across public time-stamping authorities.
        </p>

        <div className="pt-2 flex flex-wrap items-center gap-4 font-mono text-[11px] text-[#1b1c1a]">
          <span className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px] text-emerald-600">
              done_all
            </span>
            Append-Only Storage Verified
          </span>
          <span className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px] text-emerald-600">
              key
            </span>
            Asymmetric Ed25519 Platform Signatures
          </span>
          <span className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px] text-emerald-600">
              public
            </span>
            Global Timestamp Quorum Sync
          </span>
        </div>
      </div>
    </section>
  )
}
