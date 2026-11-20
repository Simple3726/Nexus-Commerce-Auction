export const HomeEscrowFeaturesSection = () => {
  const DIRECT_STEPS = [
    'Chọn sản phẩm chính hãng & áp voucher ngay tại giỏ hàng',
    'Thanh toán tức thì qua VNPAY / Ví Nexus (tạm giữ ký quỹ)',
    'Giao nhanh qua GHN Express & 7 ngày đồng kiểm trước giải ngân',
  ];

  const AUCTION_STEPS = [
    'Tham gia phiên đấu giá từ Người bán đã xác thực KYC & kiểm định',
    'Hệ thống giữ tiền bảo chứng ký quỹ & tự động gia hạn chống sniping',
    'Hoàn tiền cọc tự động 100% nếu bị vượt giá; tất toán an toàn khi thắng',
  ];

  const PILLARS = [
    {
      icon: 'lock_open_right',
      title: 'Két ký quỹ thông minh',
      subtitle: 'Giữ tiền thanh toán an toàn',
      badge: 'KÝ QUỸ AN TOÀN',
      description:
        'Khoản thanh toán của bạn không chuyển ngay cho người bán. Nexus giữ tiền an toàn cho đến khi bạn nhận được hàng và xác nhận tình trạng vật phẩm.',
    },
    {
      icon: 'verified_user',
      title: 'Kiểm định chính hãng',
      subtitle: 'Cam kết chính hãng 100%',
      badge: 'CHÍNH HÃNG 100%',
      description:
        'Mỗi chiếc đồng hồ, trang sức và vật phẩm cao cấp đều trải qua quy trình kiểm tra số sê-ri và xác minh nguồn gốc xuất xứ trước khi bàn giao.',
    },
    {
      icon: 'local_shipping',
      title: 'Vận chuyển bảo đảm chuyên biệt',
      subtitle: 'Giao hàng tận nơi có bảo hiểm',
      badge: 'BẢO HIỂM TOÀN DIỆN',
      description:
        'Hàng hóa giá trị cao được đóng gói trong hộp an ninh niêm phong, bảo hiểm 100% giá trị trong suốt quá trình vận chuyển và theo dõi thời gian thực.',
    },
    {
      icon: 'event_available',
      title: '7 ngày đồng kiểm thực tế',
      subtitle: '7 ngày dùng thử & kiểm tra',
      badge: '7 NGÀY ĐỔI TRẢ',
      description:
        'Bạn có 7 ngày sau khi nhận hàng để trực tiếp kiểm tra vật phẩm. Tiền chỉ được giải ngân cho người bán khi bạn hoàn toàn hài lòng.',
    },
  ];

  return (
    <section className="py-14 sm:py-16 bg-white border-b border-[#EAEAEA]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto space-y-2.5">
          <span className="text-xs font-bold text-[#E46E2E] tracking-widest uppercase block">
            Cơ chế Sàn Lai An Toàn • Hybrid Marketplace
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#222222] tracking-tight">
            Mua sắm an tâm tuyệt đối: Tiền của bạn được bảo vệ đến khi nhận hàng
          </h2>
        </div>

        {/* Side-by-Side Explainer: Mua Trực Tiếp vs Đấu Giá Minh Bạch */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-[#FAF9F5] border border-[#EAEAEA] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-white border border-[#EAEAEA] text-[#222222] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">shopping_bag</span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#222222]">Mua Trực Tiếp</h3>
                  <p className="text-xs text-[#434343]">Thanh toán tức thì • Giao hàng nhanh</p>
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#EAEAEA] text-[11px] font-bold text-[#222222]">
                GIÁ NIÊM YẾT
              </span>
            </div>
            <ol className="space-y-2.5">
              {DIRECT_STEPS.map((step, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm text-[#434343]">
                  <span className="w-5 h-5 rounded-full bg-[#222222] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    {idx + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="bg-[#FFF8F5] border border-[#FCD9C7] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-white border border-[#FCD9C7] text-[#E46E2E] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">gavel</span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#222222]">Đấu Giá Minh Bạch</h3>
                  <p className="text-xs text-[#434343]">Bảo chứng ký quỹ • Chống sniping cuối giờ</p>
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-[#E46E2E] text-white text-[11px] font-bold">
                LIVE AUCTION
              </span>
            </div>
            <ol className="space-y-2.5">
              {AUCTION_STEPS.map((step, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm text-[#434343]">
                  <span className="w-5 h-5 rounded-full bg-[#E46E2E] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    {idx + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* 4 Pillars Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {PILLARS.map((item, idx) => (
            <div
              key={idx}
              className="bg-white border border-[#EAEAEA] rounded-2xl p-5 space-y-3.5 hover:shadow-md hover:border-[#E46E2E]/40 transition-all duration-300 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-[#FAF9F5] border border-[#EAEAEA] flex items-center justify-center text-[#E46E2E]">
                    <span className="material-symbols-outlined text-2xl">{item.icon}</span>
                  </div>
                  <span className="text-[10px] font-bold text-[#E46E2E] tracking-wider uppercase px-2 py-0.5 rounded bg-[#FFF5EE] border border-[#FCD9C7]">
                    {item.badge}
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="font-bold text-[#222222] text-base tracking-tight">{item.title}</h3>
                  <p className="text-xs font-semibold text-[#E46E2E]">{item.subtitle}</p>
                  <p className="text-xs sm:text-sm text-[#434343] leading-relaxed pt-1">
                    {item.description}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
