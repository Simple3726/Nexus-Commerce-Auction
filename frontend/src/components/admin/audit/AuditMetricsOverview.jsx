import { Badge, Card } from '../../ui'

export default function AuditMetricsOverview({ metrics }) {
  if (!metrics) return null

  const { consensus, overview } = metrics

  return (
    <div className="flex flex-col gap-5 w-full">
      {/* 1. Top Quick Meta */}
      <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
        <div className="flex items-center gap-2 text-[#574239] font-mono text-[11px]">
          <Badge variant="secondary" className="bg-[#e9e8e4] text-[#1b1c1a] font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" aria-hidden="true" />
            ĐỒNG THUẬN SỔ CÁI: {consensus.status}
          </Badge>
          <span className="text-[#cfc4c5]" aria-hidden="true">•</span>
          <span className="font-semibold text-[#1b1c1a] tabular-nums">KHỐI {consensus.blockNumber}</span>
        </div>
      </div>

      {/* 2. Page Header Section */}
      <Card className="p-5 sm:p-6 border-[#E5E5E0] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#1b1c1a] shrink-0 shadow-2xs">
              <span aria-hidden="true" className="material-symbols-outlined text-[22px]">
                verified_user
              </span>
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#1b1c1a] tracking-tight leading-tight">
                Nhật Ký Kiểm Toán
              </h1>
              <p className="text-xs sm:text-sm text-[#434343] mt-0.5">
                Giám sát dấu vết kiểm toán bất biến cho các hoạt động trọng yếu trên sàn bao gồm đăng nhập, xử lý đơn hàng, thanh toán và kết quả đấu giá.
              </p>
            </div>
          </div>
        </div>

        {/* Compliance Badges */}
        <div className="flex flex-wrap items-center gap-2 pt-1 xl:pt-0 shrink-0">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f4f4f0] border border-[#e3e2df] text-[#1b1c1a] text-xs font-medium">
            <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-[#574239]">
              history_toggle_off
            </span>
            <span>Lưu trữ chuẩn 7 năm (WORM)</span>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
            <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-emerald-700">
              shield_lock
            </span>
            <span>Xác thực chuỗi Merkle SHA-256</span>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f4f4f0] border border-[#e3e2df] text-[#1b1c1a] text-xs font-medium">
            <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-[#574239]">
              verified
            </span>
            <span>SOC2 Type II • ISO 27001</span>
          </div>
        </div>
      </Card>

      {/* 3. Summary Metric Cards Row (4 cards) */}
      <section aria-label="Chỉ số tổng quan kiểm toán" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-4 sm:p-5 border-[#E5E5E0] flex flex-col justify-between gap-3 hover:border-[#E46E2E]/50 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#434343] font-semibold">
              Tổng Bản Ghi Kiểm Toán
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#f4f4f0] flex items-center justify-center text-[#1b1c1a]">
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                receipt_long
              </span>
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex items-baseline gap-2">
              <span className="text-[26px] font-bold tracking-tight text-[#1b1c1a] leading-none tabular-nums">
                {overview.totalAuditTrails.count}
              </span>
              <Badge variant="success" className="text-xs px-1.5 py-0.5 rounded tabular-nums">
                {overview.totalAuditTrails.delta}
              </Badge>
            </div>
            <p className="text-xs text-[#434343] flex items-center gap-1 pt-1 border-t border-[#f4f4f0]">
              <span aria-hidden="true" className="material-symbols-outlined text-[14px] text-emerald-600">
                lock
              </span>
              {overview.totalAuditTrails.note}
            </p>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 border-[#E5E5E0] flex flex-col justify-between gap-3 hover:border-[#E46E2E]/50 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#434343] font-semibold">
              Kiểm Toán Bảo Mật &amp; Xác Thực
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#f4f4f0] flex items-center justify-center text-[#1b1c1a]">
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                passkey
              </span>
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex items-baseline gap-2">
              <span className="text-[26px] font-bold tracking-tight text-[#1b1c1a] leading-none tabular-nums">
                {overview.securityAuthAudits.count}
              </span>
              <span className="text-xs text-[#434343]">
                {overview.securityAuthAudits.delta}
              </span>
            </div>
            <p className="text-xs text-[#434343] flex items-center gap-1 pt-1 border-t border-[#f4f4f0]">
              <span aria-hidden="true" className="material-symbols-outlined text-[14px] text-emerald-600">
                fingerprint
              </span>
              {overview.securityAuthAudits.note}
            </p>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 border-[#E5E5E0] flex flex-col justify-between gap-3 hover:border-[#E46E2E]/50 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#434343] font-semibold">
              Tài Chính &amp; Quyết Toán
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#f4f4f0] flex items-center justify-center text-[#1b1c1a]">
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                account_balance
              </span>
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex items-baseline gap-2">
              <span className="text-[26px] font-bold tracking-tight text-[#1b1c1a] leading-none tabular-nums">
                {overview.financialSettlement.count}
              </span>
              <Badge variant="secondary" className="text-xs px-1.5 py-0.5 rounded">
                {overview.financialSettlement.badge}
              </Badge>
            </div>
            <p className="text-xs text-[#434343] flex items-center gap-1 pt-1 border-t border-[#f4f4f0]">
              <span aria-hidden="true" className="material-symbols-outlined text-[14px] text-[#1b1c1a]">
                payments
              </span>
              {overview.financialSettlement.note}
            </p>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 border-[#E5E5E0] flex flex-col justify-between gap-3 hover:border-emerald-600 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#434343] font-semibold">
              Toàn Vẹn &amp; Chống Giả Mạo
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                tap_and_play
              </span>
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex items-baseline gap-2">
              <span className="text-[26px] font-bold tracking-tight text-emerald-800 leading-none tabular-nums">
                {overview.integrityTamper.count}
              </span>
              <Badge variant="success" className="text-xs px-1.5 py-0.5 rounded">
                {overview.integrityTamper.badge}
              </Badge>
            </div>
            <p className="text-xs text-[#434343] flex items-center gap-1 pt-1 border-t border-[#f4f4f0]">
              <span aria-hidden="true" className="material-symbols-outlined text-[14px] text-emerald-600">
                check_circle
              </span>
              {overview.integrityTamper.note}
            </p>
          </div>
        </Card>
      </section>
    </div>
  )
}
