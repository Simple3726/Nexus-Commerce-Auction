export const HomeEscrowFeaturesSection = () => {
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
    <section className="py-16 sm:py-20 bg-background border-b border-line">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="text-xs font-bold text-primary tracking-widest uppercase block">
            Cam kết bảo vệ người mua
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
            Mua sắm an tâm tuyệt đối: Tiền của bạn được bảo vệ đến khi nhận hàng
          </h2>
          <p className="text-sm text-secondary leading-relaxed">
            Khác biệt với các sàn thông thường nơi người mua chịu rủi ro hàng giả hoặc thất lạc kiện hàng, NEXUS bảo vệ 100% dòng tiền của bạn trong từng bước giao dịch.
          </p>
        </div>

        {/* 4 Pillars Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {PILLARS.map((item, idx) => (
            <div
              key={idx}
              className="bg-white border border-line rounded-2xl p-6 space-y-4 hover:shadow-md hover:border-primary/40 transition-all duration-300 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-xl bg-surface border border-line flex items-center justify-center text-primary">
                    <span className="material-symbols-outlined text-2xl">{item.icon}</span>
                  </div>
                  <span className="text-[10px] font-bold text-primary tracking-wider uppercase px-2 py-0.5 rounded bg-primary/10 border border-primary/20">
                    {item.badge}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h3 className="font-bold text-ink text-base tracking-tight">{item.title}</h3>
                  <p className="text-xs font-semibold text-primary">{item.subtitle}</p>
                  <p className="text-xs sm:text-sm text-secondary leading-relaxed pt-1">
                    {item.description}
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-line flex items-center gap-1.5 text-xs font-semibold text-primary">
                <span>Learn more about Escrow Protection</span>
                <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
