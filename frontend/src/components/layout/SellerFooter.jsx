function SellerFooter() {
  return (
    <footer className="mt-8 border-t border-[#E5E2DA] bg-white py-6">
      <div className="w-full max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between text-xs text-[#737373] gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <span>© 2025 Sàn giao dịch NEXUS. Bảo lưu mọi quyền.</span>
          <span>•</span>
          <a className="hover:text-[#222222] transition" href="#help">
            Chính sách người bán
          </a>
          <a className="hover:text-[#222222] transition" href="#sla">
            Cam kết chất lượng phục vụ (SLA)
          </a>
          <a className="hover:text-[#222222] transition" href="#api">
            Tài liệu API
          </a>
        </div>
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            Hệ thống hoạt động ổn định
          </span>
          <span className="font-mono text-[11px]">Máy chủ: vn-prod-01</span>
        </div>
      </div>
    </footer>
  )
}

export default SellerFooter
