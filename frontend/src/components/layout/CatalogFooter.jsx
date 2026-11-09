export const CatalogFooter = () => {
  return (
    <footer className="w-full bg-surface-container-lowest border-t border-surface-container-high px-4 sm:px-6 lg:px-8 py-12 mt-16">
      <div className="max-w-[1360px] mx-auto space-y-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
          {/* Col 1: Brand & Editorial Telemetry */}
          <div className="lg:col-span-2 space-y-4">
            <div className="text-2xl font-bold text-on-surface flex items-center gap-1">
              <span>NEXUS</span>
              <span className="w-2 h-2 rounded-full bg-primary inline-block mb-1"></span>
            </div>
            <p className="text-sm text-secondary max-w-sm leading-relaxed">
              Sàn thương mại điện tử tuyển chọn và nhà đấu giá uy tín dành cho đồng hồ chế tác, thiết bị âm thanh tham chiếu, kỷ vật kỹ thuật và tài sản sưu tầm độc bản.
            </p>
            <div className="pt-2 text-xs text-secondary space-y-1">
              <p className="flex items-center gap-1.5 font-medium text-emerald-700">
                <span className="w-2 h-2 rounded-full bg-emerald-600 inline-block"></span>
                Mọi vật phẩm đều được bảo chứng bởi Cam kết Chính hãng NEXUS
              </p>
              <p>Thẩm định chuẩn mực quốc tế • Ký quỹ mã hóa SSL 256-bit</p>
            </div>
          </div>

          {/* Col 2: Catalogues & Sales */}
          <div className="space-y-3">
            <span className="text-xs font-bold text-on-surface uppercase tracking-wider block">
              Sàn giao dịch
            </span>
            <ul className="space-y-2 text-sm text-secondary">
              <li><a className="hover:text-on-surface transition-colors" href="/auctions">Đấu giá trực tuyến</a></li>
              <li><a className="hover:text-on-surface transition-colors font-medium text-primary" href="/products">Sản phẩm mua ngay</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="/private-sales">Giao dịch kín VIP</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#past-lots">Kết quả phiên đã đóng</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#catalogues">Danh mục sắp lên sàn</a></li>
            </ul>
          </div>

          {/* Col 3: Governance & Rules */}
          <div className="space-y-3">
            <span className="text-xs font-bold text-on-surface uppercase tracking-wider block">
              Chính sách &amp; Quy định
            </span>
            <ul className="space-y-2 text-sm text-secondary">
              <li><a className="hover:text-on-surface transition-colors" href="#terms">Điều khoản &amp; Điều kiện</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#privacy">Chính sách bảo mật</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#auction-rules">Quy chế đấu giá</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#guarantee">Cam kết chính hãng</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#aml">Chống rửa tiền (AML)</a></li>
            </ul>
          </div>

          {/* Col 4: Atelier & Support */}
          <div className="space-y-3">
            <span className="text-xs font-bold text-on-surface uppercase tracking-wider block">
              Dịch vụ &amp; Hỗ trợ
            </span>
            <ul className="space-y-2 text-sm text-secondary">
              <li><a className="hover:text-on-surface transition-colors" href="#advisory">Tư vấn ký gửi tài sản</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#editorial">Báo chí &amp; Ấn phẩm</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#concierge">Liên hệ chuyên viên VIP</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#warehouse">Kho ngoại quan bảo mật WH_001</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#valuation">Quy trình thẩm định giá</a></li>
            </ul>
          </div>
        </div>

        {/* Bottom Separator & Copyright */}
        <div className="pt-8 border-t border-surface-container-high flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-secondary">
          <p>© {new Date().getFullYear()} NEXUS — Nhà Đấu Giá &amp; Sàn Thương Mại Tuyển Chọn. Bảo lưu mọi quyền.</p>
          <div className="flex items-center gap-6">
            <a className="hover:text-on-surface transition-colors" href="#audit">Kiểm toán bảo mật</a>
            <a className="hover:text-on-surface transition-colors" href="#escrow">Sổ cái ký quỹ</a>
            <span className="flex items-center gap-1.5 text-emerald-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
              Trạng thái hệ thống: Hoạt động ổn định
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
};
