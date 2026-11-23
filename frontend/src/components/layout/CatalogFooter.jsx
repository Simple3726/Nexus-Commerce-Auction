export const CatalogFooter = () => {
  const navigate = (path, e) => {
    if (e && window.nexusNavigate) {
      e.preventDefault();
      window.nexusNavigate(path);
    }
  };

  return (
    <footer className="hidden sm:block w-full bg-white border-t border-[#EAEAEA] px-4 sm:px-6 lg:px-8 pt-12 pb-10 mt-16">
      <div className="max-w-[1360px] mx-auto space-y-10">
        {/* Platform Trust Guarantees Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-5 rounded-2xl bg-[#FAF9F5] border border-[#EAEAEA]">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#EAEAEA] text-[#E46E2E] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">verified_user</span>
            </div>
            <div>
              <p className="text-sm font-bold text-[#222222]">Bảo vệ người mua 100%</p>
              <p className="text-xs text-[#434343]">Tạm giữ ký quỹ Escrow tới khi đồng kiểm</p>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#EAEAEA] text-emerald-700 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">workspace_premium</span>
            </div>
            <div>
              <p className="text-sm font-bold text-[#222222]">Thẩm định nguồn gốc 100%</p>
              <p className="text-xs text-[#434343]">Kiểm tra số sê-ri &amp; niêm phong tiêu chuẩn</p>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#EAEAEA] text-[#222222] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">support_agent</span>
            </div>
            <div>
              <p className="text-sm font-bold text-[#222222]">Hỗ trợ &amp; Trọng tài 24/7</p>
              <p className="text-xs text-[#434343]">Xử lý khiếu nại và hoàn tiền tự động</p>
            </div>
          </div>
        </div>

        {/* Main Footer Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
          {/* Col 1-2: Brand Summary */}
          <div className="lg:col-span-2 space-y-4">
            <div className="text-2xl font-bold text-[#222222] flex items-center gap-1">
              <span>NEXUS</span>
              <span className="w-2 h-2 rounded-full bg-[#E46E2E] inline-block mb-1" />
            </div>
            <p className="text-sm text-[#434343] max-w-sm leading-relaxed">
              Sàn thương mại điện tử kết hợp đấu giá trực tuyến hàng đầu dành cho thiết bị công nghệ, đồng hồ chế tác, vật phẩm sưu tầm và tài sản giá trị cao với cơ chế ký quỹ minh bạch.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="px-2.5 py-1 rounded-md bg-[#FAF9F5] border border-[#EAEAEA] text-[11px] font-semibold text-[#434343]">
                Hotline: 1900 8868
              </span>
              <span className="px-2.5 py-1 rounded-md bg-[#FAF9F5] border border-[#EAEAEA] text-[11px] font-semibold text-[#434343]">
                support@nexus.vn
              </span>
            </div>
          </div>

          {/* Col 3: Dành cho Người mua */}
          <div className="space-y-3">
            <span className="text-xs font-bold text-[#222222] uppercase tracking-wider block">
              Dành cho Người mua
            </span>
            <ul className="space-y-2 text-sm text-[#434343]">
              <li>
                <a className="hover:text-[#E46E2E] transition-colors" href="/products" onClick={(e) => navigate('/products', e)}>
                  Sản phẩm mua ngay
                </a>
              </li>
              <li>
                <a className="hover:text-[#E46E2E] transition-colors" href="/auctions" onClick={(e) => navigate('/auctions', e)}>
                  Phòng đấu giá trực tiếp
                </a>
              </li>
              <li>
                <a className="hover:text-[#E46E2E] transition-colors" href="/orders" onClick={(e) => navigate('/orders', e)}>
                  Theo dõi đơn hàng
                </a>
              </li>
              <li>
                <a className="hover:text-[#E46E2E] transition-colors" href="/wallet" onClick={(e) => navigate('/wallet', e)}>
                  Ví cá nhân &amp; Ký quỹ
                </a>
              </li>
              <li>
                <a className="hover:text-[#E46E2E] transition-colors" href="/support" onClick={(e) => navigate('/support', e)}>
                  Trung tâm trợ giúp
                </a>
              </li>
            </ul>
          </div>

          {/* Col 4: Dành cho Người bán */}
          <div className="space-y-3">
            <span className="text-xs font-bold text-[#222222] uppercase tracking-wider block">
              Dành cho Người bán
            </span>
            <ul className="space-y-2 text-sm text-[#434343]">
              <li>
                <a className="hover:text-[#E46E2E] transition-colors" href="/seller/register" onClick={(e) => navigate('/seller/register', e)}>
                  Đăng ký mở gian hàng
                </a>
              </li>
              <li>
                <a className="hover:text-[#E46E2E] transition-colors" href="/seller/products/create" onClick={(e) => navigate('/seller/products/create', e)}>
                  Đăng bán &amp; Tạo phiên đấu giá
                </a>
              </li>
              <li>
                <a className="hover:text-[#E46E2E] transition-colors" href="/seller/dashboard" onClick={(e) => navigate('/seller/dashboard', e)}>
                  Kênh Người bán
                </a>
              </li>
              <li>
                <a className="hover:text-[#E46E2E] transition-colors" href="/seller/wallet" onClick={(e) => navigate('/seller/wallet', e)}>
                  Ví doanh thu &amp; Đối soát
                </a>
              </li>
            </ul>
          </div>

          {/* Col 5: Quy chế Đấu giá & Pháp lý */}
          <div className="space-y-3">
            <span className="text-xs font-bold text-[#222222] uppercase tracking-wider block">
              Quy chế &amp; Chính sách
            </span>
            <ul className="space-y-2 text-sm text-[#434343]">
              <li>
                <a className="hover:text-[#E46E2E] transition-colors" href="#auction-rules">
                  Quy chế đấu giá trực tuyến
                </a>
              </li>
              <li>
                <a className="hover:text-[#E46E2E] transition-colors" href="#escrow-policy">
                  Cơ chế bảo vệ Ký quỹ
                </a>
              </li>
              <li>
                <a className="hover:text-[#E46E2E] transition-colors" href="#guarantee">
                  Cam kết kiểm định chính hãng
                </a>
              </li>
              <li>
                <a className="hover:text-[#E46E2E] transition-colors" href="#terms">
                  Điều khoản &amp; Bảo mật
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Payment Gateways & Shipping Partners */}
        <div className="pt-8 border-t border-[#EAEAEA] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-[#434343]">
              Thanh toán:
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-[#FAF9F5] border border-[#EAEAEA] text-xs font-extrabold text-blue-700">
              VNPAY
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-[#FAF9F5] border border-[#EAEAEA] text-xs font-extrabold text-[#1A1F71]">
              VISA
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-[#FAF9F5] border border-[#EAEAEA] text-xs font-bold text-[#EB001B]">
              Mastercard
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-[#FAF9F5] border border-[#EAEAEA] text-xs font-semibold text-[#222222]">
              ATM Nội địa &amp; QR
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-[#434343]">
              Vận chuyển:
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-[#FAF9F5] border border-[#EAEAEA] text-xs font-extrabold text-[#E46E2E]">
              GHN Express
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-[#FAF9F5] border border-[#EAEAEA] text-xs font-extrabold text-emerald-700">
              GHTK
            </span>
          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="pt-4 border-t border-[#EAEAEA]/60 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#434343]">
          <p>© {new Date().getFullYear()} NEXUS — Sàn Thương Mại &amp; Đấu Giá Trực Tuyến. Bảo lưu mọi quyền.</p>
          <p>Bảo chứng giao dịch qua hệ thống Nexus Smart Escrow</p>
        </div>
      </div>
    </footer>
  );
};
