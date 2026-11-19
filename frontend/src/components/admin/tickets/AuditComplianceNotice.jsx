export default function AuditComplianceNotice() {
  const handleAuditLinkClick = (e) => {
    if (window.nexusNavigate) {
      e.preventDefault()
      window.nexusNavigate('/admin/audit-logs')
    }
  }

  return (
    <div className="rounded-xl bg-[#FAF9F5] border border-[#E5E5E0] p-4 sm:p-5 flex items-start gap-4">
      <div className="w-9 h-9 rounded-lg bg-[#222222] text-[#FFFFFF] flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
        <span className="material-symbols-outlined text-[20px]">shield</span>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="text-xs font-bold tracking-wider text-[#222222] uppercase">
            Tuân thủ Nhật ký Kiểm toán Bất biến (RFC-AUD-109)
          </h3>
          <span className="text-[10px] font-mono text-[#E46E2E] bg-[#E46E2E]/10 px-1.5 py-0.5 rounded font-bold">
            SEC-256K1
          </span>
        </div>
        <p className="text-xs text-[#434343] leading-relaxed">
          Mọi phiếu hỗ trợ tạo thủ công và thao tác quản trị đều được ký mật mã và ghi nhận ngay lập tức vào sổ cái{' '}
          <a
            href="/admin/audit-logs"
            onClick={handleAuditLinkClick}
            className="text-[#222222] font-medium underline hover:text-[#E46E2E] transition-colors"
          >
            /admin/audit-logs
          </a>{' '}
          dưới danh tính quản trị viên đã xác thực (
          <strong className="text-[#222222]">
            Quản trị viên hệ thống
          </strong>
          ). Dữ liệu sau khi ghi nhận không thể xóa hoặc chỉnh sửa.
        </p>
      </div>
    </div>
  )
}
