export default function TicketPropertiesSidebar({
  ticket,
  onStatusChange,
  onPriorityChange,
  onReassignSpecialist,
  onInspectEscrow,
  onViewLot,
  onViewUserProfile,
}) {
  return (
    <div className="flex flex-col gap-5">
      {/* Card 1: Ticket Properties */}
      <div className="bg-white rounded-xl p-5 shadow-xs border border-[#E5E5E0]">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#efeeea]">
          <h3 className="font-semibold text-[#222222] text-xs uppercase tracking-wider flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
              tune
            </span>
            Ticket Properties
          </h3>
          <span className="text-xs text-[#574239] font-mono">
            {ticket.id}
          </span>
        </div>

        <div className="space-y-3.5 text-xs">
          <div>
            <label className="block text-[#574239] mb-1 font-medium">Status</label>
            <div className="relative">
              <select
                value={ticket.status}
                onChange={(e) => onStatusChange && onStatusChange(e.target.value)}
                className="w-full bg-[#f4f4f0] rounded-lg px-3 py-2 text-[#1b1c1a] font-semibold appearance-none outline-none border border-transparent focus:border-[#E46E2E] cursor-pointer"
              >
                <option value="OPEN">Open (Needs Escrow Sync)</option>
                <option value="PENDING CUSTOMER">Pending Customer Response</option>
                <option value="IN PROGRESS">In Progress</option>
                <option value="RESOLVED">Resolved</option>
                <option value="CLOSED">Closed</option>
              </select>
              <span className="material-symbols-outlined absolute right-2.5 top-2.5 text-[18px] text-[#574239] pointer-events-none">
                expand_more
              </span>
            </div>
          </div>

          <div>
            <label className="block text-[#574239] mb-1 font-medium">Priority</label>
            <div className="relative">
              <select
                value={ticket.priority}
                onChange={(e) => onPriorityChange && onPriorityChange(e.target.value)}
                className="w-full bg-[#f4f4f0] rounded-lg px-3 py-2 text-red-600 font-semibold appearance-none outline-none border border-transparent focus:border-[#E46E2E] cursor-pointer"
              >
                <option value="High Priority">High (Breach Risk)</option>
                <option value="Urgent">Urgent</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
              <span className="material-symbols-outlined absolute right-2.5 top-2.5 text-[18px] text-[#574239] pointer-events-none">
                expand_more
              </span>
            </div>
          </div>

          <div>
            <label className="block text-[#574239] mb-1 font-medium">
              Assigned Specialist
            </label>
            <div className="flex items-center gap-2 p-2 bg-[#f4f4f0] rounded-lg border border-[#E5E5E0]">
              <div className="w-6 h-6 rounded-full bg-[#222222] text-white flex items-center justify-center text-[10px] font-bold">
                {ticket.assignedSpecialist.initials}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-[#1b1c1a] truncate">
                  {ticket.assignedSpecialist.name}
                </div>
                <div className="text-[11px] text-[#574239]">
                  {ticket.assignedSpecialist.role}
                </div>
              </div>
              <button
                type="button"
                onClick={onReassignSpecialist}
                className="p-1 text-[#574239] hover:text-[#1b1c1a] transition-colors cursor-pointer"
                title="Edit Assignee"
              >
                <span className="material-symbols-outlined text-[16px]">edit</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[#574239] mb-1 font-medium">
              Queue &amp; Routing
            </label>
            <div className="px-3 py-2 bg-[#f4f4f0] rounded-lg text-[#1b1c1a] font-medium border border-[#E5E5E0]">
              {ticket.queueRouting}
            </div>
          </div>

          <div>
            <label className="block text-[#574239] mb-1.5 font-medium">Tags</label>
            <div className="flex flex-wrap gap-1.5">
              {ticket.tags.map((tag, idx) => (
                <span
                  key={idx}
                  className="px-2 py-0.5 rounded bg-[#efeeea] text-[#574239] font-mono text-[11px] border border-[#E5E5E0]"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Card 2: Customer 360 Information */}
      <div className="bg-white rounded-xl p-5 shadow-xs border border-[#E5E5E0]">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#efeeea]">
          <h3 className="font-semibold text-[#222222] text-xs uppercase tracking-wider flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
              account_circle
            </span>
            Customer 360
          </h3>
          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
            {ticket.customer360.tier}
          </span>
        </div>

        {/* Customer Identity */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-full overflow-hidden bg-[#efeeea] shrink-0 border border-[#E5E5E0]">
            <img
              src={ticket.customer360.avatar}
              alt={ticket.customer360.name}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="font-semibold text-[#222222] truncate text-sm">
              {ticket.customer360.name}
            </h4>
            <div className="text-xs text-[#574239] truncate">
              {ticket.customer360.email}
            </div>
            <div className="text-[11px] text-[#574239]">
              {ticket.customer360.phone}
            </div>
          </div>
        </div>

        {/* Trust & Verification Metric */}
        <div className="p-3 bg-[#f4f4f0] rounded-lg mb-4 border border-[#E5E5E0]">
          <div className="flex items-center justify-between mb-1.5 text-xs">
            <span className="text-[#574239] font-medium">Escrow Trust Score</span>
            <span className="font-bold text-[#222222]">
              {ticket.customer360.trustScore} / 100
            </span>
          </div>
          <div className="w-full bg-[#e3e2df] rounded-full h-1.5">
            <div
              className="bg-emerald-600 h-1.5 rounded-full"
              style={{ width: `${ticket.customer360.trustScore}%` }}
            ></div>
          </div>
          <div className="flex items-center gap-1.5 mt-2 text-[11px] text-emerald-800 font-medium">
            <span className="material-symbols-outlined text-[14px]">
              check_circle
            </span>
            {ticket.customer360.kycLevel}
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-2.5 mb-4 text-xs">
          {ticket.customer360.stats.map((st, idx) => (
            <div
              key={idx}
              className="p-2.5 bg-[#f4f4f0] rounded-lg border border-[#E5E5E0]"
            >
              <div className="text-[11px] text-[#574239]">{st.label}</div>
              <div className="font-bold text-[#222222] text-sm mt-0.5">
                {st.value}
              </div>
            </div>
          ))}
        </div>

        {/* Quick Links */}
        <div className="space-y-1.5 pt-2 border-t border-[#efeeea] text-xs">
          <button
            type="button"
            onClick={onViewUserProfile}
            className="w-full flex items-center justify-between p-1.5 rounded hover:bg-[#efeeea] text-[#574239] hover:text-[#1b1c1a] transition-colors cursor-pointer text-left"
          >
            <span>View Full User Profile</span>
            <span className="material-symbols-outlined text-[16px]">
              chevron_right
            </span>
          </button>
          <a
            href="#collector-portfolio"
            onClick={(e) => e.preventDefault()}
            className="flex items-center justify-between p-1.5 rounded hover:bg-[#efeeea] text-[#574239] hover:text-[#1b1c1a] transition-colors"
          >
            <span>View Collector Portfolio</span>
            <span className="material-symbols-outlined text-[16px]">
              chevron_right
            </span>
          </a>
        </div>
      </div>

      {/* Card 3: Associated Order & Escrow Details */}
      <div className="bg-white rounded-xl p-5 shadow-xs border border-[#E5E5E0]">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#efeeea]">
          <h3 className="font-semibold text-[#222222] text-xs uppercase tracking-wider flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
              local_mall
            </span>
            Escrow &amp; Lot Context
          </h3>
          <span className="font-mono text-xs text-[#574239]">
            {ticket.lotContext.lotNumber}
          </span>
        </div>

        {/* Product Details Card */}
        <div className="flex items-center gap-3 p-3 bg-[#f4f4f0] rounded-lg mb-3 border border-[#E5E5E0]">
          <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#e3e2df] shrink-0 border border-[#E5E5E0]">
            <img
              src={ticket.lotContext.image}
              alt={ticket.lotContext.itemTitle}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="font-semibold text-[#222222] text-xs truncate">
              {ticket.lotContext.itemTitle}
            </h4>
            <div className="text-[11px] text-[#574239]">
              {ticket.lotContext.itemMeta}
            </div>
            <div className="text-sm font-bold text-[#222222] mt-0.5">
              {ticket.lotContext.price}
            </div>
          </div>
        </div>

        {/* Escrow Vault Breakdown */}
        <div className="space-y-2.5 text-xs mb-4">
          <div className="flex items-center justify-between">
            <span className="text-[#574239]">Escrow Status:</span>
            <span className="inline-flex items-center gap-1 font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full text-[11px] border border-amber-200">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-600"></span>
              {ticket.lotContext.escrowStatus}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#574239]">Seller Entity:</span>
            <span className="font-semibold text-[#222222] truncate max-w-[160px]">
              {ticket.lotContext.sellerEntity}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#574239]">Merchant Status:</span>
            <span className="text-[#1b1c1a] font-mono text-[11px]">
              {ticket.lotContext.merchantStatus}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#efeeea]">
          <button
            type="button"
            onClick={onInspectEscrow}
            className="px-2.5 py-1.5 rounded-lg bg-[#efeeea] hover:bg-[#e3e2df] text-[#1b1c1a] text-xs font-semibold transition-colors text-center border border-[#E5E5E0] cursor-pointer"
          >
            Inspect Escrow
          </button>
          <button
            type="button"
            onClick={onViewLot}
            className="px-2.5 py-1.5 rounded-lg bg-[#efeeea] hover:bg-[#e3e2df] text-[#1b1c1a] text-xs font-semibold transition-colors text-center border border-[#E5E5E0] cursor-pointer"
          >
            View Auction Lot
          </button>
        </div>
      </div>

      {/* Card 4: SLA & Resolution Timeline */}
      <div className="bg-white rounded-xl p-5 shadow-xs border border-[#E5E5E0]">
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#efeeea]">
          <h3 className="font-semibold text-[#222222] text-xs uppercase tracking-wider flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
              schedule
            </span>
            SLA Performance
          </h3>
          <span className="text-emerald-700 text-xs font-semibold">
            {ticket.slaPerformance.overallRate}
          </span>
        </div>

        <div className="space-y-3 text-xs">
          {ticket.slaPerformance.milestones.map((ms, idx) => (
            <div key={idx} className="flex items-start gap-2.5">
              <span
                className={`material-symbols-outlined text-[18px] shrink-0 mt-0.5 ${ms.color}`}
              >
                {ms.icon}
              </span>
              <div>
                <div className="font-semibold text-[#222222]">{ms.label}</div>
                <div className="text-[11px] text-[#574239]">{ms.sub}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
