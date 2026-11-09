
export default function AdminFooter() {
  return (
    <footer className="w-full bg-[#ffffff] border-t border-[#efeeea] py-5 sm:py-6 mt-auto">
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-3 sm:gap-4 text-xs text-[#574239]">
        <div className="flex items-center gap-4 flex-wrap justify-center md:justify-start">
          <span className="font-mono font-medium">v4.18.2-prod</span>
          <span className="text-[#dec0b4]">•</span>
          <a
            className="hover:text-[#1b1c1a] transition-colors"
            href="#compliance-ledger"
            onClick={(e) => e.preventDefault()}
          >
            Sổ cái tuân thủ
          </a>
          <span className="text-[#dec0b4]">•</span>
          <a
            className="hover:text-[#1b1c1a] transition-colors"
            href="#api-docs"
            onClick={(e) => e.preventDefault()}
          >
            Tài liệu API
          </a>
          <span className="text-[#dec0b4]">•</span>
          <a
            className="hover:text-[#1b1c1a] transition-colors"
            href="#status-portal"
            onClick={(e) => e.preventDefault()}
          >
            Trạng thái hệ thống
          </a>
        </div>
        <div className="text-center md:text-right text-[#434343]">
          © 2025 Nền tảng NEXUS. Bảo lưu mọi quyền.
        </div>
      </div>
    </footer>
  )
}
