export default function DisputeGovernanceCard({ onOpenPolicy, onOpenAuditLog }) {
  return (
    <div className="bg-[#FFFFFF] p-6 rounded-lg border border-[#E5E5E0] shadow-sm mb-12">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-lg bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#222222] shrink-0">
            <span className="material-symbols-outlined text-[24px]">verified</span>
          </div>
          <div className="flex flex-col gap-1 max-w-3xl">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#222222]">
                NEXUS ARBITRATION &amp; TRANSACTIONAL ESCROW GOVERNANCE
              </span>
              <span className="text-[10px] font-mono font-semibold bg-[#FAF9F5] border border-[#E5E5E0] text-[#434343] px-1.5 py-0.5 rounded">
                DISP-SLA-V3
              </span>
            </div>
            <p className="text-xs text-[#434343] leading-relaxed">
              All active buyer-seller disputes initiate automatic multi-party escrow
              locking. Both parties retain a 48-hour evidentiary window to upload
              certified inspection manifests, tracking verification logs, or
              counter-claims. Nexus Trust &amp; Safety holds ultimate administrative
              discretion for fund releases or chargeback settlements under
              cryptographic audit standards.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenPolicy}
            className="px-3.5 py-2 border border-[#E5E5E0] text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] text-xs font-medium rounded-lg transition-colors cursor-pointer"
          >
            View Escalation SLA Policy
          </button>
          <button
            type="button"
            onClick={onOpenAuditLog}
            className="px-3.5 py-2 bg-[#222222] text-[#FFFFFF] hover:bg-[#333333] text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">
              security_update_good
            </span>
            <span>Escrow Audit Log</span>
          </button>
        </div>
      </div>
    </div>
  )
}
