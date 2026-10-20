export default function TicketSlaComplianceBanner({ onProtocolSpecsClick }) {
  return (
    <div className="bg-white rounded-xl p-4 shadow-xs border border-[#E5E5E0] flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-[#E46E2E]/10 flex items-center justify-center text-[#E46E2E] shrink-0">
          <span className="material-symbols-outlined text-[24px]">verified_user</span>
        </div>
        <div className="flex flex-col">
          <span className="font-semibold text-[#222222] text-xs">
            High Priority VIP Escalation Active
          </span>
          <span className="text-xs text-[#434343] mt-0.5 leading-relaxed">
            Tickets originating from Collector VIP and Merchant accounts automatically bypass Level 1 triage under a mandatory 15-minute response SLA. Automated escrow hold protections apply.
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 self-end md:self-center shrink-0">
        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#efeeea] text-xs font-semibold text-[#222222] border border-[#E5E5E0]">
          <span className="material-symbols-outlined text-[16px] text-[#16A34A]">
            shield
          </span>
          SLA Guaranteed
        </span>
        <button
          type="button"
          onClick={onProtocolSpecsClick}
          className="px-3 py-1.5 rounded-lg bg-[#efeeea] hover:bg-[#e3e2df] transition-colors text-xs font-semibold text-[#222222] border border-[#E5E5E0] cursor-pointer"
        >
          Protocol Specs
        </button>
      </div>
    </div>
  )
}
