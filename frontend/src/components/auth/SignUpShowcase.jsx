import Icon from '../common/Icon'

const TRUST_POINTS = [
  {
    icon: 'gavel',
    title: 'Anti-Sniping Technology',
    desc: 'Ensures fair, transparent bidding.',
  },
  {
    icon: 'verified_user',
    title: '100% Verified Authenticity',
    desc: 'Strict provenance and origin inspection.',
  },
  {
    icon: 'shield_with_heart',
    title: 'NEXUS Escrow Protection',
    desc: 'Secure fund release upon verified delivery.',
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
            Live Auction &amp; Marketplace
          </span>
        </div>

        {/* Headline */}
        <h2 className="text-xl font-bold leading-snug tracking-tight text-[#222222] sm:text-2xl">
          Discover exclusive deals &amp; live auctions
        </h2>

        {/* Subtitle */}
        <p className="mt-2.5 text-xs leading-relaxed text-[#434343] sm:text-sm">
          Create your free NEXUS account to bid on authenticated rare collectibles, premium items, and access exclusive member privileges.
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
                JD
              </div>
              <div className="flex size-6 items-center justify-center rounded-full bg-[#EAE8E2] text-[10px] font-bold text-[#222222] ring-2 ring-white">
                MC
              </div>
              <div className="flex size-6 items-center justify-center rounded-full bg-[#E46E2E] text-[10px] font-bold text-white ring-2 ring-white">
                +5k
              </div>
            </div>
            <div className="text-[11px] font-medium text-[#222222]">5,000+ collectors</div>
          </div>
          <div className="flex items-center text-[#E46E2E]">
            <Icon name="star" className="size-4" />
            <span className="ml-1 text-xs font-bold text-[#222222]">4.9</span>
          </div>
        </div>

        <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#434343]">
          <Icon name="verified" className="size-[15px] text-[#E46E2E]" />
          <span>NEXUS Live Guarantee</span>
        </div>
      </div>
    </div>
  )
}

export default SignUpShowcase
