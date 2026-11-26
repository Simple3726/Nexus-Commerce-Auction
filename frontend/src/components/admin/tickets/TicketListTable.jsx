import { Badge, Button } from '../../ui'

export default function TicketListTable({
  tickets = [],
  isLoading = false,
  selectedIds = [],
  onToggleSelectAll,
  onToggleSelectRow,
  onViewTicket,
  onQuickReply,
  onReassign,
}) {
  const isAllSelected =
    tickets.length > 0 && selectedIds.length === tickets.length
  const isIndeterminate =
    selectedIds.length > 0 && selectedIds.length < tickets.length

  return (
    <div className="bg-white rounded-xl shadow-xs border border-[#E5E5E0] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[1080px]">
          <thead>
            <tr className="bg-[#f4f4f0] text-xs text-[#434343] select-none border-b border-[#E5E5E0]">
              <th scope="col" className="py-3 px-4 w-12 text-center">
                <input
                  id="select-all-tickets"
                  type="checkbox"
                  aria-label="Chọn tất cả phiếu hỗ trợ"
                  checked={isAllSelected}
                  ref={(input) => {
                    if (input) input.indeterminate = isIndeterminate
                  }}
                  onChange={onToggleSelectAll}
                  className="w-4 h-4 rounded text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer accent-[#E46E2E]"
                />
              </th>
              <th scope="col" className="py-3 px-4 font-semibold text-[#434343] w-44">
                MÃ PHIẾU / NGÀY TẠO
              </th>
              <th scope="col" className="py-3 px-4 font-semibold text-[#434343]">
                TIÊU ĐỀ &amp; NỘI DUNG TÓM TẮT
              </th>
              <th scope="col" className="py-3 px-4 font-semibold text-[#434343] w-52">
                KHÁCH HÀNG / NGƯỜI DÙNG
              </th>
              <th scope="col" className="py-3 px-4 font-semibold text-[#434343] w-32">
                MỨC ĐỘ ƯU TIÊN
              </th>
              <th scope="col" className="py-3 px-4 font-semibold text-[#434343] w-36">
                TRẠNG THÁI
              </th>
              <th scope="col" className="py-3 px-4 font-semibold text-[#434343] w-48">
                CHUYÊN VIÊN PHỤ TRÁCH
              </th>
              <th scope="col" className="py-3 px-4 font-semibold text-[#434343] text-right w-28">
                THAO TÁC
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#efeeea] text-xs">
            {isLoading && tickets.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#434343]">
                  <div className="flex flex-col items-center justify-center gap-2.5">
                    <div className="w-10 h-10 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E]">
                      <span className="material-symbols-outlined text-[22px] animate-spin">
                        sync
                      </span>
                    </div>
                    <span className="font-semibold text-sm text-[#1b1c1a]">
                      Đang tải danh sách phiếu hỗ trợ...
                    </span>
                    <span className="text-xs text-[#737373]">
                      Hệ thống đang đồng bộ dữ liệu ticket, vui lòng chờ giây lát.
                    </span>
                  </div>
                </td>
              </tr>
            ) : tickets.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#434343]">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-4xl text-[#8b7267]/60">
                      inbox
                    </span>
                    <span className="font-medium text-sm">
                      Không tìm thấy phiếu hỗ trợ nào
                    </span>
                    <span className="text-xs text-[#574239]">
                      Vui lòng thử thay đổi từ khóa tìm kiếm hoặc bộ lọc.
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              tickets.map((t) => {
                const isSelected = selectedIds.includes(t.id)
                return (
                  <tr
                    key={t.id}
                    className={`hover:bg-[#f4f4f0]/70 transition-colors group ${
                      isSelected ? 'bg-amber-50/40' : ''
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="py-3.5 px-4 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Chọn phiếu ${t.id}`}
                        checked={isSelected}
                        onChange={() => onToggleSelectRow(t.id)}
                        className="ticket-row-cb w-4 h-4 rounded text-[#E46E2E] cursor-pointer accent-[#E46E2E]"
                      />
                    </td>

                    {/* Ticket ID & Date */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex flex-col">
                        <button
                          type="button"
                          onClick={() => {
                            if (window.nexusNavigate) {
                              window.nexusNavigate(
                                `/admin/tickets/${t.id.replace('#', '')}`
                              )
                            } else if (onViewTicket) {
                              onViewTicket(t)
                            }
                          }}
                          className="font-bold text-[#222222] group-hover:text-[#E46E2E] transition-colors text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40 rounded"
                        >
                          {t.id}
                        </button>
                        <span className="text-[#434343] text-[11px] tabular-nums">
                          {t.timeAgo} • {t.date}
                        </span>
                      </div>
                    </td>

                    {/* Subject & Summary */}
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col gap-1 max-w-[420px]">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="neutral"
                            size="sm"
                            className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#efeeea] text-[#222222] tracking-wide uppercase border-0"
                          >
                            {t.categoryLabel || t.category}
                          </Badge>
                          {t.urgencyDot && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626]"></span>
                          )}
                        </div>
                        <span
                          className="font-semibold text-[#222222] truncate hover:text-[#E46E2E] transition-colors cursor-pointer"
                          title={t.subject}
                          onClick={() => {
                            if (window.nexusNavigate) {
                              window.nexusNavigate(
                                `/admin/tickets/${t.id.replace('#', '')}`
                              )
                            } else if (onViewTicket) {
                              onViewTicket(t)
                            }
                          }}
                        >
                          {t.subject}
                        </span>
                        <span className="text-[#434343] text-[11px] truncate">
                          {t.summary}
                        </span>
                      </div>
                    </td>

                    {/* Customer Account */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-[#222222]">
                            {t.customer?.name || t.user?.name || 'Khách hàng'}
                          </span>
                          <span
                            className={`px-1.5 py-0.2 text-[10px] font-bold rounded ${
                              t.customer?.roleColor || 'bg-[#efeeea] text-[#434343]'
                            }`}
                          >
                            {t.customer?.roleBadge || 'Người dùng'}
                          </span>
                        </div>
                        <span className="text-[#434343] text-[11px]">
                          {t.customer?.id || t.id} •{' '}
                          {t.customer?.email || t.user?.email || 'Chưa cung cấp'}
                        </span>
                      </div>
                    </td>

                    {/* Priority */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                          t.priorityClass || 'bg-[#FFF7ED] text-[#EA580C]'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            t.dotColor || 'bg-[#EA580C]'
                          }`}
                        ></span>
                        {t.priorityLabel || t.priority || 'Trung bình'}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider ${
                          t.statusClass || 'bg-[#efeeea] text-[#434343]'
                        }`}
                      >
                        {t.statusLabel || t.status || 'Đang mở'}
                      </span>
                    </td>

                    {/* Assigned Agent */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {!t.assignedAgent || t.assignedAgent.isUnassigned ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#efeeea] text-[#434343] text-[11px] font-medium">
                          <span className="material-symbols-outlined text-[14px]">
                            person_off
                          </span>
                          Chưa phân công
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-[#e3e2df] flex items-center justify-center font-bold text-[10px] text-[#222222]">
                            {t.assignedAgent?.initials || 'AG'}
                          </div>
                          <span className="text-[#222222] font-medium">
                            {t.assignedAgent?.name || t.assignedTo || 'Đã phân công'}
                          </span>
                        </div>
                      )}
                    </td>

                    {/* Action Icons */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1 text-[#434343]">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => onViewTicket && onViewTicket(t)}
                          className="p-1 hover:text-[#222222] hover:bg-[#efeeea] rounded transition-colors cursor-pointer"
                          title="Xem nhanh phiếu"
                          aria-label={`Xem nhanh phiếu ${t.id}`}
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            visibility
                          </span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => onQuickReply && onQuickReply(t)}
                          className="p-1 hover:text-[#E46E2E] hover:bg-[#efeeea] rounded transition-colors cursor-pointer"
                          title="Phản hồi nhanh"
                          aria-label={`Phản hồi nhanh ${t.id}`}
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            chat_bubble_outline
                          </span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => onReassign && onReassign(t)}
                          className="p-1 hover:text-[#222222] hover:bg-[#efeeea] rounded transition-colors cursor-pointer"
                          title="Tiếp nhận / Phân công"
                          aria-label={`Tiếp nhận hoặc phân công ${t.id}`}
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            how_to_reg
                          </span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
