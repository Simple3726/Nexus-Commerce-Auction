export default function AuditGovernanceCard() {
  return (
    <section className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#efeeea] flex flex-col md:flex-row items-start gap-4 mb-8">
      <div className="w-12 h-12 rounded-xl bg-[#FAF9F5] border border-[#efeeea] shrink-0 flex items-center justify-center text-black shadow-2xs">
        <span className="material-symbols-outlined text-[28px]">shield</span>
      </div>

      <div className="space-y-2 flex-1 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xs font-bold tracking-wider text-[#1b1c1a] uppercase">
            KIẾN TRÚC NHẬT KÝ KIỂM TOÁN BẤT BIẾN NEXUS (NIST SP 800-92 &amp; RFC-3161)
          </h2>
          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
            TUÂN THỦ SEC 17a-4
          </span>
        </div>

        <p className="text-[13px] leading-relaxed text-[#5f5e5e]">
          Toàn bộ nhật ký kiểm toán trong hệ sinh thái NEXUS được lưu trữ nghiêm ngặt trên phân vùng phần cứng cách ly theo cơ chế ghi một lần, đọc nhiều lần (WORM). Mỗi gói dữ liệu thao tác đều được chuẩn hóa và băm SHA-256 liên kết vào cây Merkle liên tục. Không quản trị viên hay quy trình tự động nào có quyền xóa hoặc sửa đổi bản ghi đã lưu, đảm bảo tính chống chối bỏ toàn vẹn.
        </p>

        <div className="pt-2 flex flex-wrap items-center gap-4 font-mono text-[11px] text-[#1b1c1a]">
          <span className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px] text-emerald-600">
              done_all
            </span>
            Lưu trữ chỉ ghi nối tiếp đã xác minh
          </span>
          <span className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px] text-emerald-600">
              key
            </span>
            Chữ ký số bất đối xứng Ed25519
          </span>
          <span className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px] text-emerald-600">
              public
            </span>
            Đồng bộ dấu thời gian chuẩn quốc tế
          </span>
        </div>
      </div>
    </section>
  )
}
