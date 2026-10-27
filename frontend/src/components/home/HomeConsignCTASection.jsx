export const HomeConsignCTASection = () => {
  const navigate = (path) => {
    if (window.nexusNavigate) {
      window.nexusNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <section className="py-16 sm:py-20 bg-background">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-ink via-stone-900 to-neutral-900 border border-line p-8 sm:p-12 lg:p-16 text-white shadow-xl">
          {/* Subtle background glow */}
          <div className="absolute top-0 right-0 w-80 h-80 bg-primary/20 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 max-w-2xl space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-amber-300 text-xs font-bold uppercase tracking-wider">
              <span className="material-symbols-outlined text-sm">handshake</span>
              <span>HỢP TÁC KÝ GỬI & BÁN HÀNG CÙNG NEXUS</span>
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight">
              Consign Your Collector Assets (Ký gửi tài sản giá trị cao).
            </h2>

            <p className="text-sm sm:text-base text-stone-300 leading-relaxed font-normal">
              Tiếp cận hơn 120.000+ nhà sưu tầm và khách hàng tiềm năng trên toàn cầu. Hưởng lợi từ hệ thống thanh toán an toàn Escrow, vận chuyển bảo hiểm tận tay và biểu phí hoa hồng minh bạch.
            </p>

            <div className="pt-2 flex flex-col sm:flex-row items-center gap-4">
              <button
                type="button"
                onClick={() => navigate('/seller/products/create')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-primary hover:bg-primary-hover text-white text-sm font-bold transition-all shadow-md cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">add_circle</span>
                <span>List / Consign an Item</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/seller/dashboard')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-semibold transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">storefront</span>
                <span>Tổng quan kênh người bán (Seller Portal)</span>
              </button>
            </div>

            <div className="pt-6 border-t border-white/10 flex flex-wrap items-center gap-6 text-xs text-stone-400">
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-emerald-400 text-sm">check</span>
                0% Phí ẩn khi đăng bán sản phẩm
              </span>
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-emerald-400 text-sm">check</span>
                Bảo hiểm vận chuyển chuyên nghiệp 100%
              </span>
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-emerald-400 text-sm">check</span>
                Thanh toán trực tiếp về tài khoản ngân hàng
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
