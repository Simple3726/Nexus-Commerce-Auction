export const TICKET_CATEGORIES = [
  { value: 'escrow', label: 'Thanh toán & Đối soát ký quỹ (Escrow)' },
  { value: 'auction', label: 'Khiếu nại đấu giá trực tiếp / Chống trả giá phút chót' },
  { value: 'logistics', label: 'Vận chuyển & Giao nhận bảo đảm' },
  { value: 'authenticity', label: 'Kiểm định hàng chính hãng & Phân hạng' },
  { value: 'vault', label: 'Lưu kho ký quỹ & Giải ngân' },
  { value: 'kyc', label: 'Bảo mật, Phòng chống rửa tiền & Xác minh KYC' },
]

export const TICKET_CHANNELS = [
  { value: 'web', label: 'Cổng hỗ trợ trực tuyến (Web Portal)' },
  { value: 'phone', label: 'Tổng đài ưu tiên VIP' },
  { value: 'webhook', label: 'Cảnh báo tự động Webhook ký quỹ' },
  { value: 'concierge', label: 'Bàn hỗ trợ khách hàng cao cấp' },
  { value: 'audit', label: 'Hệ thống giám sát tuân thủ tự động' },
]

export const PRIORITY_CONFIG = {
  urgent: {
    label: 'SLA Khẩn cấp',
    timeText: 'Mục tiêu phản hồi đầu tiên ≤ 15 phút',
    tierText: 'Chuyển cấp xử lý Cấp 1',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    dotClass: 'bg-red-600 animate-ping',
  },
  high: {
    label: 'SLA Cao',
    timeText: 'Mục tiêu phản hồi đầu tiên ≤ 1 giờ',
    tierText: 'Chuyển cấp xử lý Cấp 1',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  medium: {
    label: 'SLA Trung bình',
    timeText: 'Mục tiêu phản hồi đầu tiên ≤ 4 giờ',
    tierText: 'Chuyển cấp xử lý Cấp 2',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    dotClass: 'bg-blue-500',
  },
  low: {
    label: 'SLA Tiêu chuẩn',
    timeText: 'Mục tiêu phản hồi đầu tiên ≤ 24 giờ',
    tierText: 'Chuyển cấp xử lý Cấp 3',
    badgeClass: 'bg-gray-100 text-gray-800 border-gray-300',
    dotClass: 'bg-gray-400',
  },
}

export const INITIAL_TICKET_STATE = {
  category: 'escrow',
  priority: 'high',
  channel: 'web',
  userSearch: '',
  associatedUser: null,
  entitySku: '',
  associatedEntity: null,
  escrowHoldToggle: false,
  subject: '',
  description: '',
  attachments: [],
}

export const TICKET_FILTER_OPTIONS = {
  statuses: [
    'Tất cả trạng thái',
    'Đang mở',
    'Đang xử lý',
    'Chờ khách hàng',
    'Đã giải quyết',
    'Đã đóng',
  ],
  priorities: [
    'Tất cả mức ưu tiên',
    'Khẩn cấp',
    'Ưu tiên cao',
    'Trung bình',
    'Thấp',
  ],
  categories: [
    'Tất cả danh mục',
    'Nạp / Rút ví',
    'Bảo mật tài khoản',
    'Khiếu nại & Ký quỹ',
    'Thanh toán & Ký quỹ',
    'Sự cố đấu giá',
    'Giao hàng & Vận chuyển',
    'Bảo mật & Xác minh KYC',
    'Hỗ trợ chung',
  ],
  agents: [
    'Tất cả chuyên viên',
    'Chưa phân công',
  ],
  timeframes: ['30 ngày qua', 'Hôm nay', '7 ngày qua', 'Quý hiện tại'],
}

