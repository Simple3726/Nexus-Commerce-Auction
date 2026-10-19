import { useState, useRef, useEffect } from 'react'

export default function TicketDetailHeader({
  ticket,
  onBack,
  onAssignToMe,
  onEscalate,
  onResolve,
  onActionSelect,
}) {
  const [isMoreOpen, setIsMoreOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsMoreOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <div className="flex flex-col gap-4 mb-6">
      {/* Top Bar: Navigation, Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Breadcrumb & Back Action */}
        <div className="flex items-center gap-2 text-xs font-medium flex-wrap">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[#574239] hover:text-[#1b1c1a] hover:bg-[#efeeea] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">arrow_back</span>
            Back to Tickets
          </button>
          <span className="text-[#8b7267]/40">/</span>
          <span className="text-[#574239]">Support Portal</span>
          <span className="text-[#8b7267]/40">/</span>
          <span className="text-[#574239]">Support Tickets</span>
          <span className="text-[#8b7267]/40">/</span>
          <span className="text-[#1b1c1a] font-semibold">
            Ticket {ticket.id}
          </span>
        </div>

        {/* Quick Top Action Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onAssignToMe}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#efeeea] hover:bg-[#e3e2df] text-[#1b1c1a] text-xs font-semibold transition-colors shadow-2xs border border-[#E5E5E0] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">person_add</span>
            Assign to Me
          </button>

          <button
            type="button"
            onClick={onEscalate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#efeeea] hover:bg-[#e3e2df] text-[#1b1c1a] text-xs font-semibold transition-colors shadow-2xs border border-[#E5E5E0] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">
              keyboard_double_arrow_up
            </span>
            Escalate Tier 2
          </button>

          <button
            type="button"
            onClick={onResolve}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#E46E2E] hover:bg-[#D25E1F] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">
              check_circle
            </span>
            Mark as Resolved
          </button>

          {/* More actions dropdown */}
          <div className="relative inline-block text-left" ref={menuRef}>
            <button
              type="button"
              onClick={() => setIsMoreOpen((prev) => !prev)}
              className="p-1.5 rounded-lg bg-[#efeeea] hover:bg-[#e3e2df] text-[#574239] hover:text-[#1b1c1a] transition-colors shadow-2xs border border-[#E5E5E0] cursor-pointer"
              title="More actions"
            >
              <span className="material-symbols-outlined text-[18px]">
                more_vert
              </span>
            </button>

            {isMoreOpen && (
              <div className="absolute right-0 mt-1.5 w-48 rounded-lg bg-white shadow-xl border border-[#E5E5E0] py-1 z-30 text-xs font-medium animate-in fade-in zoom-in-95 duration-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsMoreOpen(false)
                    onActionSelect && onActionSelect('merge')
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-[#1b1c1a] hover:bg-[#f4f4f0] transition-colors text-left cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    merge
                  </span>
                  Merge Ticket
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMoreOpen(false)
                    onActionSelect && onActionSelect('export')
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-[#1b1c1a] hover:bg-[#f4f4f0] transition-colors text-left cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    download
                  </span>
                  Export Transcript
                </button>
                <div className="h-px bg-[#efeeea] my-1"></div>
                <button
                  type="button"
                  onClick={() => {
                    setIsMoreOpen(false)
                    onActionSelect && onActionSelect('spam')
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-red-600 hover:bg-red-50 transition-colors text-left cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">block</span>
                  Mark as Spam
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Ticket Title & SLA Bar */}
      <div className="bg-white rounded-xl p-5 shadow-xs border border-[#E5E5E0] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FEF2F2] text-[#DC2626] tracking-wide uppercase">
              {ticket.status}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#FEF2F2]/80 text-[#DC2626]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626] animate-pulse"></span>
              {ticket.priority}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs bg-[#efeeea] text-[#434343] font-medium border border-[#E5E5E0]">
              {ticket.category}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs bg-[#FFF4ED] text-[#E46E2E] font-medium border border-[#E46E2E]/20">
              <span className="material-symbols-outlined text-[14px]">timer</span>
              {ticket.breachCountdown}
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-bold text-[#222222] tracking-tight leading-snug">
            {ticket.title}
          </h1>
        </div>

        {/* SLA Progress Ring Widget */}
        <div className="flex items-center gap-3.5 self-start md:self-auto bg-[#f4f4f0] px-4 py-2.5 rounded-lg shrink-0 border border-[#E5E5E0]">
          <div className="relative w-10 h-10 flex items-center justify-center">
            <svg className="w-10 h-10 -rotate-90" viewBox="0 0 36 36">
              <path
                className="text-[#e3e2df] stroke-current"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                fill="none"
                strokeWidth="3"
              ></path>
              <path
                className="text-[#E46E2E] stroke-current"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                fill="none"
                strokeDasharray={`${ticket.slaPercentage}, 100`}
                strokeLinecap="round"
                strokeWidth="3"
              ></path>
            </svg>
            <span className="absolute text-[11px] font-bold text-[#222222]">
              {ticket.slaPercentage}%
            </span>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[#574239] font-semibold">
              {ticket.slaEscalationTier}
            </div>
            <div className="text-xs font-semibold text-red-600">
              {ticket.slaWindowText}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
