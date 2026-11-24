const ERROR_MESSAGES_VI = {
  USR_ADDRESS_SUGGESTION_REQUIRED:
    'Vui lòng nhập đầy đủ số nhà, tên đường hoặc chọn một địa chỉ gợi ý từ danh sách.',
  USR_ADDRESS_PIN_CONFIRMATION_REQUIRED:
    'Vui lòng xác nhận hoặc kéo ghim đúng vị trí giao/nhận hàng trên bản đồ.',
  USR_ADDRESS_PLACE_NOT_FOUND:
    'Không tìm thấy địa điểm đã chọn trên bản đồ. Vui lòng kiểm tra lại địa chỉ hoặc chọn gợi ý khác.',
  USR_ADDRESS_PRECISION_TOO_LOW:
    'Địa chỉ chưa đủ độ chính xác giao hàng. Vui lòng nhập chi tiết hơn (tên đường/ngõ) hoặc chọn lại.',
  USR_ADDRESS_OUT_OF_WARD_BOUNDARY:
    'Địa chỉ hoặc vị trí ghim không nằm trong Phường / Xã bạn đã chọn.',
  USR_ADDRESS_PROVINCE_MISMATCH:
    'Địa chỉ hoặc vị trí ghim không nằm trong Tỉnh / Thành phố bạn đã chọn.',
  USR_ADDRESS_PROVIDER_UNAVAILABLE:
    'Nhà cung cấp xác minh địa chỉ hiện chưa khả dụng (chưa cấu hình API key / mạng lỗi).',
  USR_ADDRESS_VERIFICATION_TAMPERED:
    'Phiên xác minh địa chỉ không hợp lệ hoặc đã hết hạn. Vui lòng xác nhận lại.',
  USR_ADDRESS_RATE_LIMITED:
    'Bạn thao tác quá nhanh. Vui lòng đợi giây lát rồi thử lại.',
};

export function formatAddressVerificationError(errOrCode) {
  if (!errOrCode) return '';
  if (typeof errOrCode === 'string') {
    return ERROR_MESSAGES_VI[errOrCode] || errOrCode;
  }
  const code = errOrCode.code || errOrCode?.error?.code;
  if (code && ERROR_MESSAGES_VI[code]) {
    return ERROR_MESSAGES_VI[code];
  }
  return errOrCode.message || '';
}
