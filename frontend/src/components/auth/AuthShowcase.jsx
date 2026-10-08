function AuthShowcase() {
  return (
    <div className="relative flex flex-col justify-between overflow-hidden border-b border-line bg-surface-container-low p-6 lg:col-span-5 lg:border-r lg:border-b-0 lg:p-8">
      {/* Ambient accent blobs */}
      <div className="pointer-events-none absolute -top-24 -left-24 size-72 rounded-full bg-brand/5 blur-3xl" />
      <div className="pointer-events-none absolute right-0 bottom-0 size-60 rounded-full bg-primary/5 blur-3xl" />

      <div className="relative z-10 flex h-full flex-col justify-center space-y-6 lg:p-4">
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-line bg-white px-3 py-1 shadow-sm">
          <span className="size-2 animate-pulse rounded-full bg-brand" />
          <span className="text-xs font-medium text-muted">
            E-Commerce &amp; Live Auction Platform
          </span>
        </div>

        <div className="space-y-4">
          <h2 className="text-2xl leading-tight font-bold tracking-tight text-ink lg:text-[26px]">
            Shop Curated Products &amp; Bid in Live Auctions
          </h2>
          <p className="text-sm leading-relaxed text-muted">
            Directly shop authenticated marketplace goods, discover exclusive
            deals, and participate in real-time competitive bidding.
          </p>
        </div>
      </div>
    </div>
  )
}

export default AuthShowcase
