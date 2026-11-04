/**
 * Mock Notification Seed Data for Nexus Platform
 * Aligned with SRS v1.0 Section 2.8 (Notification & Event Stream)
 */

export const MOCK_NOTIFICATIONS = [
  {
    id: 'notif-01',
    type: 'OUTBID',
    category: 'AUCTIONS',
    title: 'Bạn đã bị trả giá cao hơn!',
    content: 'Giá thầu của bạn tại phiên đấu giá #AUC-9941 (Leica M3 Rangefinder) đã bị vượt qua bởi @Collector_VN88. Mức giá mới: 48,500,000 đ.',
    isRead: false,
    createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(), // 5 mins ago
    targetUrl: '/auctions/auc-01',
    targetLabel: 'Vào phòng đấu giá →',
    meta: {
      auctionId: 'auc-01',
      lotNumber: 'LOT #9941',
      newPrice: 48500000,
    },
  },
  {
    id: 'notif-02',
    type: 'AUCTION_WON',
    category: 'AUCTIONS',
    title: 'Chúc mừng! Bạn đã trúng đấu giá',
    content: 'Bạn đã trúng phiên đấu giá #AUC-4412 (Đồng hồ cơ Vintage Chronograph 1970s) với mức giá gõ búa 285,000,000 đ. Vui lòng thanh toán ký quỹ trong 24h.',
    isRead: false,
    createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(), // 45 mins ago
    targetUrl: '/checkout',
    targetLabel: 'Thanh toán ký quỹ ngay →',
    meta: {
      auctionId: 'auc-02',
      lotNumber: 'LOT #4412',
      hammerPrice: 285000000,
    },
  },
  {
    id: 'notif-03',
    type: 'ESCROW_LOCKED',
    category: 'ESCROW',
    title: 'Ký quỹ thành công vào Vault',
    content: 'Khoản tiền ký quỹ 25,000,000 đ cho giao dịch #NX-10492 đã được khóa bảo chứng an toàn qua Vietcombank Escrow Vault.',
    isRead: false,
    createdAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(), // 3 hours ago
    targetUrl: '/orders/NX-10492',
    targetLabel: 'Xem hợp đồng ký quỹ →',
    meta: {
      orderId: 'NX-10492',
      amount: 25000000,
    },
  },
  {
    id: 'notif-04',
    type: 'ORDER_SHIPPED',
    category: 'ORDERS',
    title: 'Đơn hàng đang trên đường giao',
    content: 'Đơn hàng #NX-10488 (Bàn phím cơ Custom Keychron Q1 Pro) đã được bàn giao cho Giao Hàng Tiết Kiệm (Mã vận đơn: GHTK-VN884210).',
    isRead: true,
    createdAt: new Date(Date.now() - 12 * 3600 * 1000).toISOString(), // 12 hours ago
    targetUrl: '/orders/NX-10488',
    targetLabel: 'Theo dõi vận đơn →',
    meta: {
      orderId: 'NX-10488',
      trackingCode: 'GHTK-VN884210',
      carrier: 'GHTK',
    },
  },
  {
    id: 'notif-05',
    type: 'ESCROW_RELEASED',
    category: 'ESCROW',
    title: 'Giải ngân tiền ký quỹ Escrow',
    content: 'Người mua đã xác nhận nhận hàng cho đơn hàng #NX-10475. Số tiền 18,200,000 đ đã được giải ngân về ví Người bán thành công.',
    isRead: true,
    createdAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(), // 1 day ago
    targetUrl: '/seller/orders',
    targetLabel: 'Xem sao kê ví →',
    meta: {
      orderId: 'NX-10475',
      amount: 18200000,
    },
  },
  {
    id: 'notif-06',
    type: 'KYC_VERIFIED',
    category: 'SYSTEM',
    title: 'Định danh KYC thành công',
    content: 'Hồ sơ thẩm định danh tính CCCD Level 2 của bạn đã được kiểm duyệt hợp lệ. Hạn mức giao dịch và đấu giá hiện tại: Không giới hạn.',
    isRead: true,
    createdAt: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(), // 2 days ago
    targetUrl: '/profile',
    targetLabel: 'Xem hồ sơ uy tín →',
    meta: {
      kycLevel: 2,
    },
  },
  {
    id: 'notif-07',
    type: 'REPUTATION_UPDATE',
    category: 'SYSTEM',
    title: 'Điểm uy tín được nâng cấp',
    content: 'Chúc mừng bạn được cộng +5 điểm uy tín (Reputation Score đạt 99/100) nhờ hoàn thành thanh toán đấu giá đúng hẹn trong SLA 30 phút.',
    isRead: true,
    createdAt: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(), // 3 days ago
    targetUrl: '/profile',
    targetLabel: 'Chi tiết điểm tín nhiệm →',
    meta: {
      scoreChange: 5,
      currentScore: 99,
    },
  },
  {
    id: 'notif-08',
    type: 'PASSWORD_CHANGED',
    category: 'SYSTEM',
    title: 'Cảnh báo bảo mật tài khoản',
    content: 'Mật khẩu tài khoản của bạn vừa được thay đổi. Nếu bạn không thực hiện hành động này, vui lòng khóa tài khoản và liên hệ CSKH ngay.',
    isRead: true,
    createdAt: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(), // 5 days ago
    targetUrl: '/support/create',
    targetLabel: 'Báo cáo hỗ trợ khẩn cấp →',
    meta: {
      ipAddress: '113.161.42.18',
    },
  },
]

