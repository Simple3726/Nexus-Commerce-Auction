import CornerAura from '../common/CornerAura'

function AuthShowcase() {
  return (
    <div className="relative flex flex-col justify-center overflow-hidden border-b border-line bg-surface-container-low p-6 lg:col-span-5 lg:border-r lg:border-b-0 lg:p-8">
      {/* Ambient animated corner glow */}
      <CornerAura />

      <div className="relative z-10 flex h-full flex-col justify-center space-y-6 lg:p-4">
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-line/80 bg-white/80 px-3.5 py-1.5 shadow-xs backdrop-blur-md">
          <span className="size-2 animate-pulse rounded-full bg-brand" />
          <span className="text-xs font-semibold tracking-wide text-ink">
            Sàn Thương Mại Điện Tử &amp; Đấu Giá Trực Tuyến
          </span>
        </div>

        <div className="space-y-4">
          <h2 className="text-2xl leading-tight font-bold tracking-tight text-ink lg:text-[28px]">
            Mua Sắm Hàng Tuyển Chọn &amp; Đấu Giá Trực Tuyến
          </h2>
          <p className="text-sm leading-relaxed text-muted">
            Mua ngay sản phẩm chính hãng đã qua kiểm định, săn ưu đãi độc quyền
            và tham gia trả giá cạnh tranh theo thời gian thực.
          </p>
        </div>
      </div>
    </div>
  )
}

export default AuthShowcase
