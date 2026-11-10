/**
 * Cấu hình phương thức vận chuyển mặc định & tài khoản nhận thanh toán VietQR ký quỹ của Sàn NEXUS
 */

export const DELIVERY_OPTIONS = [
  {
    id: 'standard',
    name: 'Giao hàng tiêu chuẩn có bảo hiểm',
    estimate: '3–5 ngày làm việc',
    price: 25000,
    carrier: 'Giao Hàng Nhanh (GHN Express)',
    description: 'Xuất kho Trung tâm Nexus (WH_001) với niêm phong bảo hiểm & bảo vệ ký quỹ (Escrow) 100%.',
  },
  {
    id: 'express',
    name: 'Giao hàng hỏa tốc ưu tiên',
    estimate: '1–2 ngày làm việc',
    price: 65000,
    carrier: 'Giao Hàng Nhanh (GHN Express)',
    description: 'Vận chuyển nhanh GHN ưu tiên từ Kho Trung Tâm Nexus tới tận tay người nhận.',
  },
]

export const ESCROW_BANK_CONFIG = {
  bankName: 'Techcombank',
  bankFullName: 'Ngân hàng TMCP Kỹ Thương Việt Nam',
  accountNumber: '19038472910028',
  accountHolder: 'CÔNG TY CP THƯƠNG MẠI NEXUS',
  transferMemo: 'NEXUS DONHANG',
  qrCodeUrl:
    'https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=2|99|0912345678|NEXUS%20COMMERCE|nexus@nexus.vn|0|0|NEXUS%20DONHANG',
  branch: 'Chi nhánh Doanh nghiệp Sài Gòn',
}

