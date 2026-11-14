import Icon from '../../common/Icon'

function RecentActivityFeed() {
  return (
    <div
      className="bg-white border border-[#E5E2DA] rounded-lg p-5 shadow-sm"
      data-purpose="recent-store-activity"
    >
      <div className="flex items-center justify-between pb-3 border-b border-[#FAF9F5]">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <h2 className="text-sm font-bold text-[#222222]">Hoạt động cửa hàng gần đây</h2>
        </div>
        <span className="text-[11px] text-[#737373]">Trực tiếp</span>
      </div>

      {/* Feed timeline list / empty state */}
      <div className="py-8 px-4 text-center">
        <div className="w-8 h-8 rounded-full bg-neutral-100 text-[#737373] flex items-center justify-center mx-auto mb-1.5 border border-neutral-200">
          <Icon name="history" className="size-4" />
        </div>
        <p className="text-xs font-semibold text-[#222222]">Chưa có hoạt động gần đây</p>
        <p className="text-[11px] text-[#737373] mt-0.5">
          Lượt trả giá mới, đơn đặt hàng và đánh giá xác thực sẽ hiển thị trực tiếp tại đây.
        </p>
      </div>
    </div>
  )
}

export default RecentActivityFeed
