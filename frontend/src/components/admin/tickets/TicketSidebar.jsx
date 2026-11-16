const DEFAULT_ROUTING_INFO = {
  lead: {
    initials: 'VH',
    name: 'Vận hành Hỗ trợ',
    role: 'Chuyên viên trực',
    status: 'Trực tuyến',
  },
  escalationTeam: 'Bộ phận Ký quỹ & Tài chính',
}

const DEFAULT_POLICIES = [
  'Khóa tranh chấp sẽ đóng băng giải ngân ký quỹ để chờ trọng tài kiểm tra.',
  'Cả Người mua và Người bán đều nhận được thông báo qua email và trung tâm thông báo.',
  'Cam kết SLA đảm bảo phản hồi lần đầu trong khung thời gian quy định.',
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
          <h3 className="text-sm font-bold text-[#222222]">Điều phối nội bộ</h3>
          <span className="text-[11px] font-mono text-[#434343] bg-[#efeeea] px-2 py-0.5 rounded border border-[#E5E5E0]">
            TỰ ĐỘNG
          </span>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] uppercase tracking-wider font-semibold text-[#434343]">
              Chuyên viên phụ trách chính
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
              Đội ngũ xử lý chuyển cấp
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
            Chính sách xử lý ký quỹ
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
          <h3 className="text-sm font-bold text-[#222222]">Lịch sử phiếu hỗ trợ</h3>
          <span className="text-[11px] text-[#434343]">{userName || 'Chưa chọn người dùng'}</span>
        </div>

        <div className="flex flex-col gap-2">
          {tickets.length === 0 ? (
            <p className="text-xs text-[#737373] italic py-2">Chưa có phiếu hỗ trợ nào trước đây.</p>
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
