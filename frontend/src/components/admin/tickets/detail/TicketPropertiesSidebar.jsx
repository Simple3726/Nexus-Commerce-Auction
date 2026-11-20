export default function TicketPropertiesSidebar({
  ticket,
  onStatusChange,
  onPriorityChange,
  onReassignSpecialist,
  onInspectEscrow,
  onViewLot,
  onViewUserProfile,
}) {
  const rawStatus = String(ticket.status || 'OPEN').toUpperCase()
  const normalizedStatusVal =
    rawStatus === 'IN PROGRESS'
      ? 'IN_PROGRESS'
      : rawStatus === 'PENDING CUSTOMER'
      ? 'PENDING_CUSTOMER'
      : rawStatus === 'ESCALATED TIER 2'
      ? 'ESCALATED'
      : rawStatus

  const rawPriority = String(ticket.priority || 'MEDIUM').toUpperCase()
  const normalizedPriorityVal = rawPriority.includes('URGENT')
    ? 'URGENT'
    : rawPriority.includes('CRITICAL')
    ? 'CRITICAL'
    : rawPriority.includes('HIGH')
    ? 'HIGH'
    : rawPriority.includes('LOW')
    ? 'LOW'
    : 'MEDIUM'

  const customerName = ticket.customer360?.name || 'Khách hàng'
  const customerInitials = customerName
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'KH'

  return (
    <div className="flex flex-col gap-5">
      {/* Card 1: Ticket Properties */}
      <div className="bg-white rounded-xl p-5 shadow-xs border border-[#E5E5E0]">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#efeeea]">
          <h3 className="font-semibold text-[#222222] text-xs uppercase tracking-wider flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
              tune
            </span>
            Thuộc tính phiếu hỗ trợ
          </h3>
          <span className="text-xs text-[#574239] font-mono">
            {ticket.id}
          </span>
        </div>

        <div className="space-y-3.5 text-xs">
          <div>
            <label className="block text-[#574239] mb-1 font-medium">Trạng thái</label>
            <div className="relative">
              <select
                aria-label="Trạng thái phiếu"
                value={normalizedStatusVal}
                onChange={(e) => onStatusChange && onStatusChange(e.target.value)}
                className="w-full bg-[#f4f4f0] rounded-lg px-3 py-2 text-[#1b1c1a] font-semibold appearance-none outline-none border border-transparent focus:border-[#E46E2E] cursor-pointer"
              >
                <option value="OPEN">Đang mở (OPEN)</option>
                <option value="IN_PROGRESS">Đang xử lý (IN_PROGRESS)</option>
                <option value="PENDING_CUSTOMER">Chờ khách hàng (PENDING_CUSTOMER)</option>
                <option value="ESCALATED">Đã chuyển cấp (ESCALATED)</option>
                <option value="RESOLVED">Đã giải quyết (RESOLVED)</option>
                <option value="CLOSED">Đã đóng (CLOSED)</option>
              </select>
              <span className="material-symbols-outlined absolute right-2.5 top-2.5 text-[18px] text-[#574239] pointer-events-none">
                expand_more
              </span>
            </div>
          </div>

          <div>
            <label className="block text-[#574239] mb-1 font-medium">Mức độ ưu tiên</label>
            <div className="relative">
              <select
                aria-label="Mức độ ưu tiên"
                value={normalizedPriorityVal}
                onChange={(e) => onPriorityChange && onPriorityChange(e.target.value)}
                className="w-full bg-[#f4f4f0] rounded-lg px-3 py-2 text-red-600 font-semibold appearance-none outline-none border border-transparent focus:border-[#E46E2E] cursor-pointer"
              >
                <option value="HIGH">Ưu tiên cao</option>
                <option value="URGENT">Khẩn cấp</option>
                <option value="CRITICAL">Đặc biệt nghiêm trọng</option>
                <option value="MEDIUM">Trung bình</option>
                <option value="LOW">Thấp</option>
              </select>
              <span className="material-symbols-outlined absolute right-2.5 top-2.5 text-[18px] text-[#574239] pointer-events-none">
                expand_more
              </span>
            </div>
          </div>

          <div>
            <label className="block text-[#574239] mb-1 font-medium">
              Chuyên viên phụ trách
            </label>
            <div className="flex items-center gap-2 p-2 bg-[#f4f4f0] rounded-lg border border-[#E5E5E0]">
              <div className="w-6 h-6 rounded-full bg-[#222222] text-white flex items-center justify-center text-[10px] font-bold">
                {ticket.assignedSpecialist?.initials || 'UN'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-[#1b1c1a] truncate">
                  {ticket.assignedSpecialist?.name || 'Chưa phân công'}
                </div>
                <div className="text-[11px] text-[#574239]">
                  {ticket.assignedSpecialist?.role || 'Chuyên viên hỗ trợ'}
                </div>
              </div>
              <button
                type="button"
                onClick={onReassignSpecialist}
                className="p-1 text-[#574239] hover:text-[#1b1c1a] transition-colors cursor-pointer"
                title="Đổi chuyên viên phụ trách"
              >
                <span className="material-symbols-outlined text-[16px]">edit</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[#574239] mb-1 font-medium">
              Hàng đợi &amp; Điều phối
            </label>
            <div className="px-3 py-2 bg-[#f4f4f0] rounded-lg text-[#1b1c1a] font-medium border border-[#E5E5E0]">
              {ticket.queueRouting}
            </div>
          </div>

          <div>
            <label className="block text-[#574239] mb-1.5 font-medium">Nhãn phân loại</label>
            <div className="flex flex-wrap gap-1.5">
              {(ticket.tags || []).map((tag, idx) => (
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
            Hồ sơ khách hàng 360
          </h3>
          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
            {ticket.customer360?.tier || 'THÀNH VIÊN'}
          </span>
        </div>

        {/* Customer Identity */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-full overflow-hidden bg-[#222222] text-white flex items-center justify-center font-bold text-sm shrink-0 border border-[#E5E5E0]">
            {ticket.customer360?.avatar ? (
              <img
                src={ticket.customer360.avatar}
                alt={customerName}
                className="w-full h-full object-cover"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <span>{customerInitials}</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="font-semibold text-[#222222] truncate text-sm">
              {customerName}
            </h4>
            <div className="text-xs text-[#574239] truncate">
              {ticket.customer360?.email || 'Chưa cung cấp'}
            </div>
            <div className="text-[11px] text-[#574239]">
              {ticket.customer360?.phone || 'Chưa cung cấp'}
            </div>
          </div>
        </div>

        {/* Trust & Verification Metric */}
        <div className="p-3 bg-[#f4f4f0] rounded-lg mb-4 border border-[#E5E5E0]">
          <div className="flex items-center justify-between mb-1.5 text-xs">
            <span className="text-[#574239] font-medium">Điểm tin cậy ký quỹ</span>
            <span className="font-bold text-[#222222]">
              {ticket.customer360?.trustScore ?? 100} / 100
            </span>
          </div>
          <div className="w-full bg-[#e3e2df] rounded-full h-1.5">
            <div
              className="bg-emerald-600 h-1.5 rounded-full"
              style={{ width: `${ticket.customer360?.trustScore ?? 100}%` }}
            ></div>
          </div>
          <div className="flex items-center gap-1.5 mt-2 text-[11px] text-emerald-800 font-medium">
            <span className="material-symbols-outlined text-[14px]">
              check_circle
            </span>
            {ticket.customer360?.kycLevel || 'Tài khoản đã xác thực'}
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-2.5 mb-4 text-xs">
          {(ticket.customer360?.stats || []).map((st, idx) => (
            <div
              key={idx}
              className="p-2.5 bg-[#f4f4f0] rounded-lg border border-[#E5E5E0]"
            >
              <div className="text-[11px] text-[#574239]">{st.label}</div>
              <div className="font-bold text-[#222222] text-sm mt-0.5 truncate">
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
            <span>Xem toàn bộ hồ sơ người dùng</span>
            <span className="material-symbols-outlined text-[16px]">
              chevron_right
            </span>
          </button>
        </div>
      </div>

      {/* Card 3: Associated Order & Escrow Details */}
      <div className="bg-white rounded-xl p-5 shadow-xs border border-[#E5E5E0]">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#efeeea]">
          <h3 className="font-semibold text-[#222222] text-xs uppercase tracking-wider flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
              local_mall
            </span>
            Thông tin giao dịch &amp; Ký quỹ
          </h3>
          <span className="font-mono text-xs text-[#574239]">
            {ticket.lotContext?.lotNumber || 'Không có'}
          </span>
        </div>

        {/* Product Details Card */}
        <div className="flex items-center gap-3 p-3 bg-[#f4f4f0] rounded-lg mb-3 border border-[#E5E5E0]">
          <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#e3e2df] flex items-center justify-center shrink-0 border border-[#E5E5E0]">
            {ticket.lotContext?.image ? (
              <img
                src={ticket.lotContext.image}
                alt={ticket.lotContext.itemTitle}
                className="w-full h-full object-cover"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <span className="material-symbols-outlined text-2xl text-[#574239]">
                receipt_long
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="font-semibold text-[#222222] text-xs truncate">
              {ticket.lotContext?.itemTitle || 'Không có đối tượng đính kèm'}
            </h4>
            <div className="text-[11px] text-[#574239]">
              {ticket.lotContext?.itemMeta || 'Hỗ trợ khách hàng'}
            </div>
            <div className="text-sm font-bold text-[#222222] mt-0.5">
              {ticket.lotContext?.price || 'Theo hồ sơ'}
            </div>
          </div>
        </div>

        {/* Escrow Vault Breakdown */}
        <div className="space-y-2.5 text-xs mb-4">
          <div className="flex items-center justify-between">
            <span className="text-[#574239]">Trạng thái ký quỹ:</span>
            <span className="inline-flex items-center gap-1 font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full text-[11px] border border-amber-200">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-600"></span>
              {ticket.lotContext?.escrowStatus || 'Đang kiểm tra'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#574239]">Đơn vị bán / Đối tác:</span>
            <span className="font-semibold text-[#222222] truncate max-w-[160px]">
              {ticket.lotContext?.sellerEntity || 'Theo giao dịch'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#574239]">Mã định danh:</span>
            <span className="text-[#1b1c1a] font-mono text-[11px]">
              {ticket.lotContext?.merchantStatus || 'Không có'}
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
            Đối soát ký quỹ
          </button>
          <button
            type="button"
            onClick={onViewLot}
            className="px-2.5 py-1.5 rounded-lg bg-[#efeeea] hover:bg-[#e3e2df] text-[#1b1c1a] text-xs font-semibold transition-colors text-center border border-[#E5E5E0] cursor-pointer"
          >
            Xem phiên đấu giá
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
            Hiệu suất cam kết SLA
          </h3>
          <span className="text-emerald-700 text-xs font-semibold">
            {ticket.slaPerformance?.overallRate || 'Đang theo dõi'}
          </span>
        </div>

        <div className="space-y-3 text-xs">
          {(ticket.slaPerformance?.milestones || []).map((ms, idx) => (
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
