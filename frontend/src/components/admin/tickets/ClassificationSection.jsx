import { TICKET_CATEGORIES, TICKET_CHANNELS, PRIORITY_CONFIG } from '../../../constants/supportTickets'

export default function ClassificationSection({
  category,
  onCategoryChange,
  priority,
  onPriorityChange,
  channel,
  onChannelChange,
}) {
  const currentPriorityConfig = PRIORITY_CONFIG[priority] || PRIORITY_CONFIG.high

  return (
    <div className="flex flex-col gap-4">
      {/* Section Header */}
      <div className="flex items-center justify-between border-b border-[#E5E5E0] pb-2">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-md bg-[#222222] text-[#FFFFFF] flex items-center justify-center text-[12px] font-bold">
            1
          </span>
          <h2 className="text-base font-bold text-[#222222]">
            Phân loại phiếu &amp; Danh mục
          </h2>
        </div>
        <span className="text-xs text-[#434343]">Thông tin phân luồng bắt buộc</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Category */}
        <div className="flex flex-col gap-1.5">
          <label
            className="text-xs font-semibold text-[#222222] flex items-center justify-between"
            htmlFor="ticketCategory"
          >
            <span>
              Danh mục phiếu <span className="text-red-500">*</span>
            </span>
            <span className="text-[11px] font-normal text-[#434343]">
              Phân nhóm Cấp 1
            </span>
          </label>
          <div className="relative">
            <select
              id="ticketCategory"
              value={category}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="w-full h-11 px-3.5 pr-10 text-sm text-[#222222] bg-[#FFFFFF] border border-[#E5E5E0] rounded-lg appearance-none focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition-all cursor-pointer"
            >
              <option disabled value="">
                Chọn danh mục phân loại...
              </option>
              {TICKET_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
            <span className="material-symbols-outlined absolute right-3 top-3 text-[20px] pointer-events-none text-[#434343]">
              expand_more
            </span>
          </div>
        </div>

        {/* Priority Level */}
        <div className="flex flex-col gap-1.5">
          <label
            className="text-xs font-semibold text-[#222222] flex items-center justify-between"
            htmlFor="priorityLevel"
          >
            <span>
              Mức độ ưu tiên <span className="text-red-500">*</span>
            </span>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border transition-all ${currentPriorityConfig.badgeClass}`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${currentPriorityConfig.dotClass}`}
              ></span>
              {currentPriorityConfig.label}
            </span>
          </label>
          <div className="relative">
            <select
              id="priorityLevel"
              value={priority}
              onChange={(e) => onPriorityChange(e.target.value)}
              className="w-full h-11 px-3.5 pr-10 text-sm text-[#222222] bg-[#FFFFFF] border border-[#E5E5E0] rounded-lg appearance-none focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition-all cursor-pointer"
            >
              <option value="low">Thấp (Phản hồi ≤ 24 giờ)</option>
              <option value="medium">Trung bình (Phản hồi ≤ 4 giờ)</option>
              <option value="high">Cao (Phản hồi ≤ 1 giờ)</option>
              <option value="urgent">Khẩn cấp / Nghiêm trọng (Phản hồi ≤ 15 phút)</option>
            </select>
            <span className="material-symbols-outlined absolute right-3 top-3 text-[20px] pointer-events-none text-[#434343]">
              expand_more
            </span>
          </div>
        </div>

        {/* Ingestion Channel */}
        <div className="flex flex-col gap-1.5">
          <label
            className="text-xs font-semibold text-[#222222]"
            htmlFor="channelSource"
          >
            Kênh tiếp nhận / Nguồn
          </label>
          <div className="relative">
            <select
              id="channelSource"
              value={channel}
              onChange={(e) => onChannelChange(e.target.value)}
              className="w-full h-11 px-3.5 pr-10 text-sm text-[#222222] bg-[#FFFFFF] border border-[#E5E5E0] rounded-lg appearance-none focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition-all cursor-pointer"
            >
              {TICKET_CHANNELS.map((ch) => (
                <option key={ch.value} value={ch.value}>
                  {ch.label}
                </option>
              ))}
            </select>
            <span className="material-symbols-outlined absolute right-3 top-3 text-[20px] pointer-events-none text-[#434343]">
              expand_more
            </span>
          </div>
        </div>

        {/* Target SLA Indicator */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-[#222222]">
            Cam kết SLA dự kiến
          </label>
          <div className="h-11 px-3.5 flex items-center justify-between rounded-lg bg-[#efeeea] border border-[#E5E5E0]">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[#E46E2E] text-[18px]">
                timer
              </span>
              <span className="text-xs font-semibold text-[#222222]">
                {currentPriorityConfig.timeText}
              </span>
            </div>
            <span className="text-[11px] text-[#434343] font-medium bg-[#FFFFFF] px-2 py-0.5 rounded border border-[#E5E5E0]">
              {currentPriorityConfig.tierText}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
