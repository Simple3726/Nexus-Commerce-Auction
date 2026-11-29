/**
 * Registry of Admin Portal features that are currently under development
 * or awaiting dedicated backend API endpoints.
 */
export const ADMIN_COMING_SOON_FEATURES = {
  settlements: {
    id: 'settlements',
    title: 'Thanh Toán & Quyết Toán',
    group: 'Thương Mại & Dòng Tiền',
    icon: 'account_balance',
    description:
      'Phân hệ đối soát dòng tiền theo chu kỳ, quản lý lệnh rút tiền người bán và giải ngân tự động đang trong giai đoạn hoàn thiện kết nối API.',
    relatedRoute: '/admin/transactions',
    relatedLabel: 'Lịch Sử Giao Dịch',
  },
  'auction-history': {
    id: 'auction-history',
    title: 'Lịch Sử Đặt Giá & Thắng Lô',
    group: 'Đấu Giá Trực Tiếp',
    icon: 'history',
    description:
      'Báo cáo lịch sử đấu giá chuyên sâu, nhật ký đặt giá tổng hợp toàn sàn và thống kê tỷ lệ thắng lô đang được hoàn thiện.',
    relatedRoute: '/admin/auctions',
    relatedLabel: 'Phiên Đấu Giá Live',
  },
  'promotion-gmv-report': {
    id: 'promotion-gmv-report',
    title: 'Báo Cáo Tác Động GMV',
    group: 'Khuyến Mãi & Tiếp Thị',
    icon: 'monitoring',
    description:
      'Phân tích hiệu quả chiến dịch khuyến mãi, biên lợi nhuận GMV và kiểm soát trục lợi mã giảm giá đang trong giai đoạn phát triển.',
    relatedRoute: '/admin/promotions',
    relatedLabel: 'Voucher & Mã Giảm Giá',
  },
  'kyc-verification': {
    id: 'kyc-verification',
    title: 'Xác Thực Định Danh (KYC)',
    group: 'Người Dùng & Định Danh',
    icon: 'id_card',
    description:
      'Quy trình duyệt giấy tờ tùy thân eKYC chuyên biệt cho tài khoản người dùng đang được xây dựng. Hiện tại bạn có thể duyệt hồ sơ đăng ký cửa hàng.',
    relatedRoute: '/admin/store-approvals',
    relatedLabel: 'Duyệt Cửa Hàng',
  },
  'role-assignment': {
    id: 'role-assignment',
    title: 'Phân Bổ Quyền Quản Trị',
    group: 'Phân Quyền RBAC',
    icon: 'key',
    description:
      'Giao diện gán vai trò hàng loạt và quản lý phân quyền chi tiết cho từng nhân sự hệ thống đang trong giai đoạn hoàn thiện.',
    relatedRoute: '/admin/roles',
    relatedLabel: 'Quản Lý Vai Trò',
  },
  'dispute-refunds': {
    id: 'dispute-refunds',
    title: 'Bồi Hoàn & Đền Bù',
    group: 'Tranh Chấp & Khiếu Nại',
    icon: 'currency_exchange',
    description:
      'Sổ cái theo dõi lịch sử bồi hoàn, đối chiếu chứng từ đền bù và tự động hóa quyết toán tranh chấp đang được phát triển.',
    relatedRoute: '/admin/disputes',
    relatedLabel: 'Trọng Tài Tranh Chấp',
  },
  'ticket-sla': {
    id: 'ticket-sla',
    title: 'Báo Cáo Cam Kết SLA',
    group: 'Dịch Vụ CSKH',
    icon: 'schedule',
    description:
      'Thống kê thời gian phản hồi trung bình (FRT), tỷ lệ đạt SLA theo chuyên viên và cảnh báo vi phạm hạn xử lý đang được hoàn thiện.',
    relatedRoute: '/admin/tickets',
    relatedLabel: 'Phiếu Hỗ Trợ',
  },
  'security-alerts': {
    id: 'security-alerts',
    title: 'Cảnh Báo An Ninh & Bất Thường',
    group: 'Giám Sát & Kiểm Toán',
    icon: 'notification_important',
    description:
      'Hệ thống phát hiện bất thường tự động và cảnh báo rủi ro bảo mật theo thời gian thực đang trong giai đoạn phát triển.',
    relatedRoute: '/admin/event-logs',
    relatedLabel: 'Dòng Sự Kiện Hệ Thống',
  },
  'payment-gateways': {
    id: 'payment-gateways',
    title: 'Cổng Thanh Toán & Webhooks',
    group: 'Vận Hành & Kết Nối',
    icon: 'webhook',
    description:
      'Trung tâm cấu hình cổng thanh toán (VNPAY, VietQR, ví Escrow) và giám sát trạng thái Webhook IPN đang được phát triển.',
    relatedRoute: '/admin/commerce',
    relatedLabel: 'Tổng Quan Thương Mại',
  },
  'platform-settings': {
    id: 'platform-settings',
    title: 'Cấu Hình Tham Số Sàn',
    group: 'Vận Hành & Kết Nối',
    icon: 'tune',
    description:
      'Trang quản trị tham số vận hành sàn (phí sàn, thời gian chống bắn tỉa, hạn thanh toán đấu giá) đang trong giai đoạn hoàn thiện.',
    relatedRoute: '/admin/dashboard',
    relatedLabel: 'Bảng Điều Khiển',
  },
}

export const DEFAULT_COMING_SOON_FEATURE = {
  id: 'coming-soon',
  title: 'Tính Năng Đang Phát Triển',
  group: 'Trung Tâm Quản Trị',
  icon: 'construction',
  description:
    'Phân hệ này đang trong giai đoạn hoàn thiện và kết nối API với hệ thống. Dữ liệu thực sẽ tự động hiển thị ngay khi tính năng hoàn tất.',
  relatedRoute: '/admin/dashboard',
  relatedLabel: 'Bảng Điều Khiển',
}
