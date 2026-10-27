export const HomeEscrowFeaturesSection = () => {
  const PILLARS = [
    {
      icon: 'lock_open_right',
      title: 'Smart Escrow Vault',
      subtitle: 'Két bảo chứng thanh toán an toàn',
      badge: 'BẢO CHỨNG ESCROW',
      description:
        'Tiền của bạn không chuyển ngay cho người bán khi đặt hàng. Tiền được giữ an toàn tuyệt đối trong két Escrow cho đến khi bạn nhận và kiểm tra hàng thành công.',
    },
    {
      icon: 'verified_user',
      title: 'Certified Authenticity',
      subtitle: 'Cam kết 100% chính hãng',
      badge: '100% CHÍNH HÃNG',
      description:
        'Mọi chiếc đồng hồ, trang sức và thiết bị đều được đối chiếu số sê-ri, kiểm định nguồn gốc và có hồ sơ xác thực rõ ràng trước khi bàn giao.',
    },
    {
      icon: 'local_shipping',
      title: 'Armored White-Glove Transit',
      subtitle: 'Vận chuyển bảo hiểm tận tay',
      badge: 'BẢO HIỂM 100%',
      description:
        'Vận chuyển chuyên dụng có bảo hiểm toàn diện và định vị hành trình thời gian thực. Hàng giá trị cao được đóng gói niêm phong an toàn tuyệt đối.',
    },
    {
      icon: 'event_available',
      title: '7-Day Inspection Window',
      subtitle: '7 ngày kiểm tra thực tế',
      badge: '7 NGÀY TRẢ HÀNG',
      description:
        'Bạn có 7 ngày sau khi nhận hàng để trực tiếp trải nghiệm và kiểm tra. Chỉ giải ngân tiền khi bạn hoàn toàn hài lòng, hỗ trợ đổi trả nếu không đúng mô tả.',
    },
  ];

  return (
    <section className="py-16 sm:py-20 bg-background border-b border-line">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="text-xs font-bold text-primary tracking-widest uppercase block">
            Cơ chế bảo vệ người mua
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
            Giao dịch an tâm với két bảo chứng Escrow thay vì niềm tin mơ hồ
          </h2>
          <p className="text-sm text-secondary leading-relaxed">
            Không như các sàn mua bán thông thường nơi người mua chịu rủi ro hàng giả hay không nhận được hàng, Nexus bảo vệ an toàn 100% tiền của bạn ở từng bước giao dịch.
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
                <span>Tìm hiểu thêm về Escrow</span>
                <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
