import { formatVND } from '../../../utils/currency'
import { Card, Skeleton } from '../../ui'

export default function DashboardAnalyticsPanels({
  categoryRevenue = [],
  recentOrders = [],
  isLoading = false,
  onNavigate,
}) {
  return (
    <div className="lg:col-span-8 flex flex-col gap-6">
      {/* Revenue Composition by Category */}
      <Card className="bg-white border-[#E5E5E0] rounded-2xl p-5 shadow-2xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#18181B]">
              Cơ Cấu Doanh Thu Sàn Theo Danh Mục
            </h2>
            <p className="text-xs text-[#71717A]">
              Tỷ trọng đóng góp GMV từ các ngành hàng chủ lực
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/admin/categories')}
            className="text-xs font-semibold text-[#E46E2E] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>Xem Danh Mục</span>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_forward</span>
          </button>
        </div>

        {isLoading ? (
          <div className="space-y-4" aria-busy="true" aria-label="Đang tải cơ cấu doanh thu">
            <Skeleton className="h-3.5 w-full rounded-full" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <Skeleton className="h-14 w-full rounded-xl" />
              <Skeleton className="h-14 w-full rounded-xl" />
            </div>
          </div>
        ) : categoryRevenue.length > 0 ? (
          <>
            <div className="h-3.5 w-full bg-slate-100 rounded-full overflow-hidden flex mb-4">
              {categoryRevenue.map((cat) => (
                <div
                  key={cat.name}
                  style={{ width: `${cat.percentage}%` }}
                  className={`${cat.color} h-full transition-all duration-300`}
                  title={`${cat.name}: ${cat.percentage}%`}
                />
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {categoryRevenue.map((cat) => (
                <div
                  key={cat.name}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-[#FBFBFA] border border-[#F4F4F5]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-3 h-3 rounded-full shrink-0 ${cat.color}`} aria-hidden="true" />
                    <span className="text-xs font-medium text-[#27272A] truncate">{cat.name}</span>
                  </div>
                  <div className="text-right shrink-0 ml-2">
                    <span className="text-xs font-bold text-[#18181B] block tabular-nums">
                      {formatVND(cat.revenue)}
                    </span>
                    <span className="text-[10px] text-[#71717A] font-semibold tabular-nums">
                      {cat.percentage}% GMV
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="py-8 flex flex-col items-center justify-center text-center border border-dashed border-[#E5E5E0] rounded-xl bg-[#FAFAFA]">
            <span className="material-symbols-outlined text-[28px] text-[#A1A1AA] mb-1.5" aria-hidden="true">
              pie_chart
            </span>
            <p className="text-xs font-semibold text-[#3F3F46]">Chưa có dữ liệu phân bổ doanh thu</p>
            <p className="text-[11px] text-[#71717A] mt-0.5">
              Biểu đồ cơ cấu sẽ xuất hiện tự động khi có giao dịch đơn hàng phát sinh.
            </p>
          </div>
        )}
      </Card>

      {/* Recent Orders & Transactions Table */}
      <Card className="bg-white border-[#E5E5E0] rounded-2xl p-5 shadow-2xs">
        <div className="flex items-center justify-between mb-4 gap-3">
          <div>
            <h2 className="text-base font-bold text-[#18181B]">Giao Dịch Mới Nhất</h2>
            <p className="text-[13px] text-[#71717A]">
              Các đơn hàng vừa phát sinh trên toàn sàn thương mại
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/admin/transactions')}
            className="text-xs font-semibold text-[#E46E2E] hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Toàn Bộ Giao Dịch</span>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_forward</span>
          </button>
        </div>

        {isLoading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Đang tải giao dịch mới nhất">
            {[...Array(4)].map((_, idx) => (
              <Skeleton key={idx} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        ) : recentOrders.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5E0] text-[11px] font-bold uppercase tracking-wider text-[#574239] bg-[#FAF9F5]">
                  <th scope="col" className="py-3 pl-3 pr-2.5 rounded-l-lg whitespace-nowrap">MÃ ĐƠN HÀNG</th>
                  <th scope="col" className="py-3 px-2.5 whitespace-nowrap">KHÁCH HÀNG</th>
                  <th scope="col" className="py-3 px-2.5 whitespace-nowrap">SẢN PHẨM</th>
                  <th scope="col" className="py-3 px-2.5 text-right whitespace-nowrap">SỐ TIỀN</th>
                  <th scope="col" className="py-3 pl-2.5 pr-3 text-center rounded-r-lg whitespace-nowrap">TRẠNG THÁI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F4F5] text-[13px]">
                {recentOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#FAF9F5]/80 transition-colors">
                    <td className="py-3.5 pl-3 pr-2.5">
                      <span
                        className="block font-bold text-[13px] text-[#18181B] tabular-nums truncate max-w-[160px]"
                        title={order.id}
                      >
                        {order.id}
                      </span>
                      <span className="block text-xs text-[#71717A] tabular-nums whitespace-nowrap mt-0.5">
                        {order.date}
                      </span>
                    </td>
                    <td className="py-3.5 px-2.5">
                      <span
                        className="font-semibold text-[13px] text-[#18181B] block truncate max-w-[130px]"
                        title={order.customer}
                      >
                        {order.customer}
                      </span>
                      <span
                        className="text-xs text-[#666666] block truncate max-w-[130px]"
                        title={order.email}
                      >
                        {order.email}
                      </span>
                    </td>
                    <td className="py-3.5 px-2.5">
                      <span
                        className="block text-[13px] font-medium text-[#27272A] truncate max-w-[165px]"
                        title={order.product}
                      >
                        {order.product}
                      </span>
                    </td>
                    <td className="py-3.5 px-2.5 text-right font-bold text-sm text-[#18181B] tabular-nums whitespace-nowrap">
                      {formatVND(order.amount)}
                    </td>
                    <td className="py-3.5 pl-2.5 pr-3 text-center whitespace-nowrap">
                      <span
                        className="inline-block px-2.5 py-1 rounded-full text-xs font-semibold border border-slate-200 bg-slate-100 text-slate-700 max-w-[185px] truncate align-middle"
                        title={order.statusLabel}
                      >
                        {order.statusLabel}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-12 flex flex-col items-center justify-center text-center border border-dashed border-[#E5E5E0] rounded-xl bg-[#FAFAFA]">
            <div className="w-12 h-12 rounded-2xl bg-slate-100/80 border border-slate-200 flex items-center justify-center text-slate-400 mb-2.5">
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">receipt_long</span>
            </div>
            <h3 className="text-xs font-bold text-[#18181B] mb-0.5">Chưa có giao dịch phát sinh</h3>
            <p className="text-[11px] text-[#71717A] max-w-sm">
              Dữ liệu đơn hàng và giao dịch tài chính sẽ tự động hiển thị tại đây khi người mua thực hiện đặt hàng trên sàn.
            </p>
          </div>
        )}
      </Card>
    </div>
  )
}
