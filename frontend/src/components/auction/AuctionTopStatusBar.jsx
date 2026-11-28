export const AuctionTopStatusBar = ({ auction }) => {
  return (
    <section className="bg-surface-container-lowest border-b border-surface-container-high py-2.5 px-4 sm:px-6 md:px-10 sticky top-20 z-40">
      <div className="w-full max-w-[1360px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
        {/* Left: Understated live auction badge & room participant count */}
        <div className="flex items-center space-x-2.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200/80 font-semibold text-xs">
            <span aria-hidden="true" className="w-2 h-2 rounded-full bg-rose-600 inline-block animate-pulse motion-reduce:animate-none"></span>
            <span>Đấu giá trực tiếp</span>
          </span>
          <span aria-hidden="true" className="text-secondary">•</span>
          <span className="inline-flex items-center gap-1.5 text-secondary">
            <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-secondary">group</span>
            <span className="text-on-surface font-medium tabular-nums">
              {auction?.liveBiddersCount || 0}
            </span>
            <span>nhà sưu tầm đang theo dõi</span>
          </span>
        </div>

        {/* Right: Lot code, lot name & escrow badge */}
        <div className="flex items-center space-x-2 sm:space-x-3">
          <span className="px-2.5 py-0.5 rounded bg-surface-container-high font-mono text-xs font-bold text-on-surface">
            {auction?.lotCode || 'LÔ ĐẤU GIÁ'}
          </span>
          <span className="text-secondary font-medium hidden md:inline truncate max-w-xs lg:max-w-sm">
            {auction?.title || 'Phiên đấu giá trực tuyến'}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-emerald-800 font-medium bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
            <span aria-hidden="true" className="material-symbols-outlined text-[14px] text-emerald-700">verified</span>
            <span>{auction?.escrowStatus || 'Bảo chứng ký quỹ 100%'}</span>
          </span>
        </div>
      </div>
    </section>
  );
};

export default AuctionTopStatusBar;
