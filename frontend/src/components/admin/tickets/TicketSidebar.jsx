const DEFAULT_ROUTING_INFO = {
  lead: {
    initials: 'SO',
    name: 'Support Operations',
    role: 'Duty Officer',
    status: 'Online',
  },
  escalationTeam: 'Escrow & Treasury Operations',
}

const DEFAULT_POLICIES = [
  'Dispute locks freeze escrow disbursement pending arbitration review.',
  'All parties receive cryptographically stamped notifications via email and portal push.',
  'SLA target guarantees first response within designated timeframe.',
]

export default function TicketSidebar({
  userName = '',
  routingInfo = DEFAULT_ROUTING_INFO,
  policies = DEFAULT_POLICIES,
  tickets = [],
  onTicketClick,
}) {
  return (
    <aside className="lg:col-span-4 flex flex-col gap-4">
      {/* Quick Assignee & Routing Card */}
      <div className="bg-[#FFFFFF] border border-[#E5E5E0] rounded-xl p-5 shadow-xs flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#222222]">Internal Routing</h3>
          <span className="text-[11px] font-mono text-[#434343] bg-[#efeeea] px-2 py-0.5 rounded border border-[#E5E5E0]">
            AUTO-ROUTE
          </span>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] uppercase tracking-wider font-semibold text-[#434343]">
              Designated Tier Lead
            </label>
            <div className="flex items-center justify-between p-2 rounded-lg bg-[#efeeea] border border-[#E5E5E0]">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-[#E46E2E] text-[#FFFFFF] text-[11px] font-bold flex items-center justify-center">
                  {routingInfo.lead.initials}
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-semibold text-[#222222]">
                    {routingInfo.lead.name}
                  </span>
                  <span className="text-[10px] text-[#434343]">
                    {routingInfo.lead.role}
                  </span>
                </div>
              </div>
              <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                {routingInfo.lead.status}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] uppercase tracking-wider font-semibold text-[#434343]">
              Escalation Team
            </label>
            <div className="p-2.5 rounded-lg bg-[#FFFFFF] border border-[#E5E5E0] text-xs text-[#222222] flex items-center justify-between">
              <span>{routingInfo.escalationTeam}</span>
              <span className="material-symbols-outlined text-[16px] text-[#434343]">
                groups
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* System Policy Guidelines */}
      <div className="bg-[#FFFFFF] border border-[#E5E5E0] rounded-xl p-5 shadow-xs flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[#E46E2E] text-[20px]">
            policy
          </span>
          <h3 className="text-sm font-bold text-[#222222]">
            Escrow Dispute Protocol
          </h3>
        </div>

        <div className="flex flex-col gap-3 text-xs text-[#434343] leading-relaxed">
          {policies.map((policy, idx) => (
            <div key={idx} className="flex items-start gap-2.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#E46E2E] mt-1.5 shrink-0"></span>
              <p>{policy}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Related Tickets */}
      <div className="bg-[#FFFFFF] border border-[#E5E5E0] rounded-xl p-5 shadow-xs flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#222222]">User Ticket History</h3>
          <span className="text-[11px] text-[#434343]">{userName || 'No user selected'}</span>
        </div>

        <div className="flex flex-col gap-2">
          {tickets.length === 0 ? (
            <p className="text-xs text-[#737373] italic py-2">No prior ticket history recorded.</p>
          ) : (
            tickets.map((t) => (
              <div
                key={t.id}
                onClick={() => onTicketClick && onTicketClick(t)}
                className="p-2.5 rounded-lg bg-[#efeeea]/60 hover:bg-[#efeeea] border border-[#E5E5E0] transition-colors flex flex-col gap-1 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono font-bold text-[#222222]">
                    {t.id}
                  </span>
                  <span className="text-[10px] text-emerald-700 font-medium">
                    {t.status}
                  </span>
                </div>
                <span className="text-xs text-[#434343] line-clamp-1 font-medium">
                  {t.title}
                </span>
                <span className="text-[10px] text-[#434343]/80">{t.meta}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </aside>
  )
}
