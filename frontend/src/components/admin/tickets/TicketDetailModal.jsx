export default function TicketDetailModal({
  ticket,
  onClose,
  onQuickReply,
  onReassign,
}) {
  if (!ticket) return null

  return (
    <div className="fixed inset-0 z-50 bg-[#1b1c1a]/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="p-5 border-b border-[#E5E5E0] bg-[#FAF9F5] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#222222] text-white flex items-center justify-center font-mono font-bold text-sm shadow-xs">
              #
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="text-base font-bold text-[#222222]">
                  {ticket.id}
                </span>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${ticket.statusClass || 'bg-[#efeeea] text-[#434343]'}`}
                >
                  {ticket.status || 'OPEN'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full ${ticket.priorityClass || 'bg-[#FFF7ED] text-[#EA580C]'}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${ticket.dotColor || 'bg-[#EA580C]'}`}
                  ></span>
                  {ticket.priority || 'Medium'} Priority
                </span>
              </div>
              <span className="text-xs text-[#434343] mt-0.5">
                Logged {ticket.timeAgo || 'Recently'} • {ticket.date || 'Recent'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#434343] hover:text-[#222222] hover:bg-[#efeeea] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 flex flex-col gap-5 max-h-[75vh] overflow-y-auto">
          {/* Subject & Category */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#efeeea] text-[#222222] uppercase tracking-wider border border-[#E5E5E0]">
                {ticket.category || 'General Inquiry'}
              </span>
            </div>
            <h3 className="text-lg font-bold text-[#222222] leading-snug">
              {ticket.subject || 'Support Ticket'}
            </h3>
            <p className="text-xs text-[#434343] leading-relaxed bg-[#f4f4f0] p-3 rounded-lg border border-[#E5E5E0]">
              {ticket.summary || ticket.description || 'No additional summary provided.'}
            </p>
          </div>

          {/* Customer & Agent Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Customer Box */}
            <div className="p-3.5 rounded-xl border border-[#E5E5E0] bg-white flex flex-col gap-1.5">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-[#434343]">
                Customer Account
              </span>
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#222222]">
                  {ticket.customer?.name || ticket.user?.name || 'Customer User'}
                </span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${ticket.customer?.roleColor || 'bg-[#efeeea] text-[#434343]'}`}
                >
                  {ticket.customer?.roleBadge || 'User'}
                </span>
              </div>
              <span className="text-xs text-[#434343]">
                {ticket.customer?.id || ticket.id} • {ticket.customer?.email || ticket.user?.email || 'N/A'}
              </span>
            </div>

            {/* Agent Box */}
            <div className="p-3.5 rounded-xl border border-[#E5E5E0] bg-white flex flex-col gap-1.5">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-[#434343]">
                Assigned Agent
              </span>
              <div className="flex items-center gap-2 mt-1">
                {(!ticket.assignedAgent || ticket.assignedAgent.isUnassigned) ? (
                  <span className="inline-flex items-center gap-1 text-xs text-[#DC2626] font-medium bg-[#FEF2F2] px-2.5 py-1 rounded-md">
                    <span className="material-symbols-outlined text-[16px]">
                      person_off
                    </span>
                    Unassigned (Pool Queue)
                  </span>
                ) : (
                  <>
                    <div className="w-7 h-7 rounded-full bg-[#222222] text-white flex items-center justify-center font-bold text-xs">
                      {ticket.assignedAgent?.initials || 'AG'}
                    </div>
                    <span className="text-xs font-semibold text-[#222222]">
                      {ticket.assignedAgent?.name || ticket.assignedTo || 'Assigned'}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* SLA & Security Ledger note */}
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-[#434343]">
            <span className="material-symbols-outlined text-amber-700 text-[20px] shrink-0 mt-0.5">
              lock
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="font-semibold text-[#222222]">
                Audit Trail Notice
              </span>
              <span>
                All messages and resolution notes logged for this ticket are
                notarized in RFC-842 administrative compliance record.
              </span>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-[#E5E5E0] bg-[#FAF9F5] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white border border-[#E5E5E0] text-xs font-semibold text-[#434343] hover:text-[#222222] hover:bg-[#efeeea] transition-colors cursor-pointer"
          >
            Close
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onReassign && onReassign(ticket)}
              className="px-3.5 py-2 rounded-lg bg-white border border-[#E5E5E0] text-xs font-semibold text-[#222222] hover:bg-[#efeeea] transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">how_to_reg</span>
              Reassign
            </button>
            <button
              type="button"
              onClick={() => onQuickReply && onQuickReply(ticket)}
              className="px-4 py-2 rounded-lg bg-[#E46E2E] hover:bg-[#D25E1F] text-white text-xs font-semibold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">
                chat_bubble_outline
              </span>
              Quick Reply
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
