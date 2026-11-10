import Icon from '../common/Icon'

const TRUST_POINTS = [
  {
    icon: 'gavel',
    title: 'Chống trả giá phút chót',
    desc: 'Đảm bảo đấu giá công bằng, minh bạch tuyệt đối.',
  },
  {
    icon: 'verified_user',
    title: 'Xác thực chính hãng 100%',
    desc: 'Kiểm định nghiêm ngặt nguồn gốc và xuất xứ vật phẩm.',
  },
  {
    icon: 'shield_with_heart',
    title: 'Bảo vệ bởi Ký quỹ NEXUS',
    desc: 'Chỉ giải ngân khi người mua xác nhận hàng đúng mô tả.',
  },
]

function SignUpShowcase() {
  return (
    <div className="relative flex shrink-0 flex-col justify-between overflow-hidden border-b border-[#E5E2DA] bg-[#F4F3EE] p-6 sm:p-8 lg:w-[38%] lg:border-r lg:border-b-0">
      {/* Ambient subtle decorative radial glow */}
      <div className="pointer-events-none absolute -top-24 -left-24 size-48 rounded-full bg-white/60 blur-3xl" />
      <div className="pointer-events-none absolute -right-20 -bottom-20 size-40 rounded-full bg-[#E46E2E]/10 blur-2xl" />

      <div className="relative z-10 flex flex-col">
        {/* Pill Badge */}
        <div className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-[#E5E2DA]/80 bg-white px-3 py-1 shadow-sm">
          <span className="size-2 animate-pulse rounded-full bg-[#E46E2E]" />
          <span className="text-xs font-semibold tracking-wide text-[#222222]">
            Đấu Giá Trực Tuyến &amp; Mua Sắm
          </span>
        </div>

        {/* Headline */}
        <h2 className="text-xl font-bold leading-snug tracking-tight text-[#222222] sm:text-2xl">
          Khám phá ưu đãi độc quyền &amp; phiên đấu giá sôi động
        </h2>

        {/* Subtitle */}
        <p className="mt-2.5 text-xs leading-relaxed text-[#434343] sm:text-sm">
          Tạo tài khoản NEXUS miễn phí để tham gia đấu giá vật phẩm quý hiếm đã kiểm định, mua sắm hàng cao cấp và nhận đặc quyền thành viên.
        </p>

        {/* Trust Points List */}
        <div className="mt-5 flex flex-col gap-2.5">
          {TRUST_POINTS.map((item) => (
            <div
              key={item.title}
              className="flex items-center gap-3 rounded-xl border border-[#E5E2DA]/60 bg-white/90 p-2.5 px-3 shadow-xs backdrop-blur-sm transition-all duration-200 hover:translate-x-1"
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#FAF9F5] text-[#E46E2E]">
                <Icon name={item.icon} className="size-[18px]" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[#222222]">{item.title}</p>
                <p className="truncate text-[11px] text-[#434343]">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Social Proof & Guarantee Footer */}
      <div className="relative z-10 mt-6 flex flex-col gap-3 border-t border-[#E5E2DA]/70 pt-4">
        <div className="flex items-center justify-between rounded-xl border border-[#E5E2DA]/60 bg-white/80 p-2.5 px-3">
          <div className="flex items-center gap-2">
            <div className="flex -space-x-1.5">
              <div className="flex size-6 items-center justify-center rounded-full bg-[#E5E2DA] text-[10px] font-bold text-[#222222] ring-2 ring-white">
                VN
              </div>
              <div className="flex size-6 items-center justify-center rounded-full bg-[#EAE8E2] text-[10px] font-bold text-[#222222] ring-2 ring-white">
                NX
              </div>
              <div className="flex size-6 items-center justify-center rounded-full bg-[#E46E2E] text-[9px] font-bold text-white ring-2 ring-white">
                VIP
              </div>
            </div>
            <div className="text-[11px] font-medium text-[#222222]">Cộng đồng nhà sưu tầm uy tín</div>
          </div>
          <div className="flex items-center text-[#E46E2E]">
            <Icon name="verified_user" className="size-4" />
          </div>
        </div>

        <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#434343]">
          <Icon name="verified" className="size-[15px] text-[#E46E2E]" />
          <span>Cam Kết Bảo Chứng NEXUS</span>
        </div>
      </div>
    </div>
  )
}

export default SignUpShowcase
