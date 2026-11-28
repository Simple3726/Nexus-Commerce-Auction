import { formatVND } from '../../../utils/currency'
import { Badge, Card, Skeleton } from '../../ui'

export default function DashboardSidePanels({ liveAuctions = [], isLoading = false, onNavigate }) {
  return (
    <div className="lg:col-span-4 flex flex-col gap-6">
      {/* Quick Actions Panel */}
      <Card className="bg-white border-[#E5E5E0] rounded-2xl p-5 shadow-2xs">
        <h2 className="text-base font-bold text-[#18181B] mb-1">Thao Tác Nhanh Quản Trị</h2>
        <p className="text-[13px] text-[#71717A] mb-3.5">Truy cập nhanh các phân hệ nghiệp vụ chính</p>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('/admin/promotions')}
            className="flex flex-col items-start p-3 rounded-xl border border-[#E5E5E0] hover:border-[#E46E2E] hover:bg-[#FFF8F5] transition-all text-left cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E] mb-1" aria-hidden="true">sell</span>
            <span className="text-[13px] font-bold text-[#18181B]">Tạo Voucher</span>
            <span className="text-xs text-[#71717A]">Khuyến mãi toàn sàn</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/admin/disputes')}
            className="flex flex-col items-start p-3 rounded-xl border border-[#E5E5E0] hover:border-rose-400 hover:bg-rose-50/50 transition-all text-left cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px] text-rose-600 mb-1" aria-hidden="true">gavel</span>
            <span className="text-[13px] font-bold text-[#18181B]">Xử Lý Tranh Chấp</span>
            <span className="text-xs text-[#71717A]">Trọng tài hòa giải</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/admin/auctions')}
            className="flex flex-col items-start p-3 rounded-xl border border-[#E5E5E0] hover:border-purple-400 hover:bg-purple-50/50 transition-all text-left cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px] text-purple-600 mb-1" aria-hidden="true">local_fire_department</span>
            <span className="text-[13px] font-bold text-[#18181B]">Phiên Đấu Giá</span>
            <span className="text-xs text-[#71717A]">Duyệt &amp; giám sát</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/admin/users')}
            className="flex flex-col items-start p-3 rounded-xl border border-[#E5E5E0] hover:border-blue-400 hover:bg-blue-50/50 transition-all text-left cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px] text-blue-600 mb-1" aria-hidden="true">badge</span>
            <span className="text-[13px] font-bold text-[#18181B]">Duyệt Người Dùng</span>
            <span className="text-xs text-[#71717A]">Xác thực KYC &amp; Role</span>
          </button>
        </div>
      </Card>

      {/* Hot Live Auctions Widget */}
      <Card className="bg-white border-[#E5E5E0] rounded-2xl p-5 shadow-2xs">
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-purple-600" aria-hidden="true">gavel</span>
            <h2 className="text-sm sm:text-base font-bold text-[#18181B]">Đấu Giá Đang Mở</h2>
          </div>
          <Badge className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
            {liveAuctions.length} Phiên
          </Badge>
        </div>

        {isLoading ? (
          <div className="flex flex-col gap-3" aria-busy="true" aria-label="Đang tải phiên đấu giá đang mở">
            {[...Array(3)].map((_, idx) => (
              <div key={idx} className="p-3 rounded-xl bg-[#FBFBFA] border border-[#E5E5E0] space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <div className="flex justify-between">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-4 w-20" />
                </div>
              </div>
            ))}
          </div>
        ) : liveAuctions.length > 0 ? (
          <div className="flex flex-col gap-3">
            {liveAuctions.map((auc) => (
              <div key={auc.id} className="p-3 rounded-xl bg-[#FBFBFA] border border-[#E5E5E0]">
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <span className="text-xs font-bold text-[#18181B] line-clamp-1" title={auc.title}>
                    {auc.title}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" aria-hidden="true" />
                    {auc.timeLeft}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs mt-2">
                  <div>
                    <span className="text-[10px] text-[#71717A] block">Giá thầu cao nhất</span>
                    <span className="font-bold text-[#E46E2E] tabular-nums">{formatVND(auc.currentBid)}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-[#71717A] block">Lượt đặt giá</span>
                    <span className="font-semibold text-[#18181B] tabular-nums">{auc.totalBids} lượt đặt giá</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-8 flex flex-col items-center justify-center text-center border border-dashed border-[#E5E5E0] rounded-xl bg-[#FAFAFA]">
            <div className="w-10 h-10 rounded-xl bg-slate-100/80 border border-slate-200 flex items-center justify-center text-slate-400 mb-2">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">gavel</span>
            </div>
            <h3 className="text-xs font-bold text-[#18181B] mb-0.5">Không có phiên đấu giá nào</h3>
            <p className="text-[11px] text-[#71717A]">
              Các phiên đấu giá trực tiếp đang mở sẽ xuất hiện tự động tại đây.
            </p>
          </div>
        )}
      </Card>
    </div>
  )
}
