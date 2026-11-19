/**
 * Cấu hình tài khoản nhận thanh toán VietQR ký quỹ của Sàn NEXUS.
 * Biểu phí và phương thức vận chuyển được lấy trực tiếp từ Backend API (Commerce & Fulfillment Service),
 * không lưu mock data hay phương thức vận chuyển cố định tại Frontend.
 */

export const DELIVERY_OPTIONS = [];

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

