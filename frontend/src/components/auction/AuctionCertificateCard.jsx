import { useState } from 'react';

export const AuctionCertificateCard = ({ certificate }) => {
  const [showModal, setShowModal] = useState(false);

  return (
    <>
      <div className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-5 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-lg bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-800 shrink-0">
            <span className="material-symbols-outlined text-[26px]">verified</span>
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-base sm:text-lg font-bold text-on-surface">
                {certificate?.title || 'Báo cáo kiểm định tình trạng độc lập'}
              </h4>
              <span className="px-2 py-0.5 text-[10px] uppercase font-bold tracking-wider bg-emerald-50 text-emerald-800 rounded border border-emerald-200">
                {certificate?.statusBadge || 'Đạt chuẩn kiểm định'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-secondary mt-0.5">
              Mã hồ sơ:{' '}
              <span className="font-mono text-on-surface font-semibold">
                {certificate?.certificateCode || 'NX-CERT'}
              </span>{' '}
              • Chuyên gia kiểm định:{' '}
              <strong className="text-on-surface font-medium">
                {certificate?.inspector || 'Hội đồng giám định NEXUS'}
              </strong>{' '}
              ({certificate?.inspectorRole || 'Chứng nhận quốc tế'})
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="text-xs sm:text-sm text-brand hover:text-brand-dark font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer group"
        >
          <span>Xem báo cáo kiểm định</span>
          <span className="material-symbols-outlined text-[16px] group-hover:translate-x-0.5 transition-transform">
            arrow_forward
          </span>
        </button>
      </div>

      {/* Inspection Report Modal */}
      {showModal && (
        <div
          onClick={() => setShowModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-surface-container-lowest border border-surface-container-high rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-xl relative"
          >
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-surface-container text-secondary hover:text-on-surface flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center">
                <span className="material-symbols-outlined text-[24px]">verified</span>
              </div>
              <div>
                <h3 className="text-lg font-bold text-on-surface">Báo cáo kiểm định tình trạng</h3>
                <p className="text-xs text-secondary">Trung tâm giám định &amp; Xác thực độc lập NEXUS</p>
              </div>
            </div>

            <div className="space-y-3 py-3 border-y border-surface-container-high text-xs sm:text-sm">
              <div className="flex justify-between py-1 border-b border-surface-container-high/60">
                <span className="text-secondary">Mã tham chiếu hồ sơ:</span>
                <span className="font-mono font-semibold text-on-surface">
                  {certificate?.certificateCode || 'NX-CERT'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-surface-container-high/60">
                <span className="text-secondary">Ngày kiểm định:</span>
                <span className="font-medium text-on-surface">{certificate?.inspectionDate || 'Đang cập nhật'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-surface-container-high/60">
                <span className="text-secondary">Sai số vận hành đo đạc:</span>
                <span className="font-semibold text-emerald-700">{certificate?.accuracy || 'Đạt chuẩn nhà sản xuất'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-surface-container-high/60">
                <span className="text-secondary">Biên độ dao động:</span>
                <span className="font-medium text-on-surface">{certificate?.amplitude || 'Tối ưu'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-surface-container-high/60">
                <span className="text-secondary">Khả năng kháng nước (Đã thử nghiệm):</span>
                <span className="font-medium text-on-surface">{certificate?.waterResistanceTested || 'Đạt chuẩn'}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-secondary">Tình trạng vỏ &amp; Vành bezel:</span>
                <span className="font-medium text-on-surface text-right max-w-[240px]">
                  {certificate?.caseCondition || 'Nguyên bản nhà sản xuất, chưa qua đánh bóng, không cấn móp'}
                </span>
              </div>
            </div>

            <div className="mt-4 p-3 bg-surface-container-low rounded-lg text-xs text-secondary flex items-start gap-2">
              <span className="material-symbols-outlined text-brand text-[18px] shrink-0 mt-0.5">
                shield
              </span>
              <span>
                <strong>Bảo vệ ký quỹ 100%:</strong> Khoản tiền đấu giá được giữ an toàn trong tài khoản ký quỹ. Người trúng thầu có 48 giờ sau khi nhận vật phẩm thực tế để xác minh tính chính hãng trước khi giải ngân.
              </span>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-5 py-2.5 bg-primary hover:bg-primary-container text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Đóng báo cáo
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default AuctionCertificateCard;
