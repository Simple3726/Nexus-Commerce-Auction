export default function EventGovernanceNote() {
  return (
    <div className="p-4 rounded-xl bg-white border border-[#efeeea] shadow-xs text-[#434343] text-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3 mb-6">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-[#FAF9F5] border border-[#efeeea] flex items-center justify-center text-[#222222] shrink-0">
          <span className="material-symbols-outlined text-[18px]">policy</span>
        </div>
        <div>
          <span className="font-bold text-[#222222] uppercase tracking-wider text-[11px]">
            QUẢN TRỊ LUỒNG SỰ KIỆN &amp; NHẬT KÝ BẤT BIẾN NEXUS (RFC-LOG-902)
          </span>
          <p className="text-[11px] text-[#434343] mt-0.5">
            Toàn bộ bản ghi được nối tiếp vào luồng sự kiện chỉ đọc (WORM) xác thực bằng mật mã, cam kết không thất thoát dữ liệu trên các bản sao phân tán.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#5f5e5e] bg-[#f4f4f0] px-2 py-0.5 rounded border border-[#e3e2df]">
          <span className="material-symbols-outlined text-[13px] text-emerald-600">
            key
          </span>
          Liên kết chuỗi SHA-256
        </span>
        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#5f5e5e] bg-[#f4f4f0] px-2 py-0.5 rounded border border-[#e3e2df]">
          <span className="material-symbols-outlined text-[13px] text-emerald-600">
            lock
          </span>
          Mã hóa đường truyền TLS 1.3
        </span>
      </div>
    </div>
  )
}
