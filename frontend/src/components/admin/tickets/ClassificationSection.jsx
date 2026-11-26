import {
  TICKET_CATEGORIES,
  TICKET_CHANNELS,
  PRIORITY_CONFIG,
} from '../../../constants/supportTickets'
import { Select } from '../../ui'

const PRIORITY_OPTIONS = [
  { value: 'low', label: 'Thấp (Phản hồi ≤ 24 giờ)' },
  { value: 'medium', label: 'Trung bình (Phản hồi ≤ 4 giờ)' },
  { value: 'high', label: 'Cao (Phản hồi ≤ 1 giờ)' },
  { value: 'urgent', label: 'Khẩn cấp / Nghiêm trọng (Phản hồi ≤ 15 phút)' },
]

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
          <Select
            id="ticketCategory"
            ariaLabel="Danh mục phiếu"
            value={category}
            onValueChange={onCategoryChange}
            placeholder="Chọn danh mục phân loại..."
            options={TICKET_CATEGORIES}
            searchable={false}
            triggerClassName="h-11 bg-[#FFFFFF] border-[#E5E5E0] text-sm text-[#222222]"
          />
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
          <Select
            id="priorityLevel"
            ariaLabel="Mức độ ưu tiên"
            value={priority}
            onValueChange={onPriorityChange}
            options={PRIORITY_OPTIONS}
            searchable={false}
            triggerClassName="h-11 bg-[#FFFFFF] border-[#E5E5E0] text-sm text-[#222222]"
          />
        </div>

        {/* Ingestion Channel */}
        <div className="flex flex-col gap-1.5">
          <label
            className="text-xs font-semibold text-[#222222]"
            htmlFor="channelSource"
          >
            Kênh tiếp nhận / Nguồn
          </label>
          <Select
            id="channelSource"
            ariaLabel="Kênh tiếp nhận / Nguồn"
            value={channel}
            onValueChange={onChannelChange}
            options={TICKET_CHANNELS}
            searchable={false}
            triggerClassName="h-11 bg-[#FFFFFF] border-[#E5E5E0] text-sm text-[#222222]"
          />
        </div>

        {/* Target SLA Indicator */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-[#222222]">
            Cam kết SLA dự kiến
          </span>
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
