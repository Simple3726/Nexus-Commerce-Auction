import { useState } from 'react';

function formatDate(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Các dòng chi tiết tuỳ chọn: chỉ hiển thị khi server có trả về giá trị. */
const OPTIONAL_DETAIL_FIELDS = [
  { key: 'accuracy', label: 'Sai số vận hành đo đạc' },
  { key: 'amplitude', label: 'Biên độ dao động' },
  { key: 'waterResistanceTested', label: 'Khả năng kháng nước (Đã thử nghiệm)' },
  { key: 'caseCondition', label: 'Tình trạng vỏ & Vành bezel' },
];

/**
 * Hiển thị chứng chỉ kiểm định thật của lô đấu giá.
 * @param {Object} props
 * @param {Object|null} props.certificate - `auction.inspectionCertificate` (đã chuẩn hóa) hoặc null
 */
export const AuctionCertificateCard = ({ certificate }) => {
  const [showModal, setShowModal] = useState(false);

  if (!certificate) {
    return (
      <div className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-5 shadow-2xs flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-lg bg-surface-container border border-surface-container-high flex items-center justify-center text-secondary shrink-0">
          <span className="material-symbols-outlined text-[26px]">pending_actions</span>
        </div>
        <div>
          <h4 className="text-base sm:text-lg font-bold text-on-surface">
            Chưa có chứng chỉ kiểm định
          </h4>
          <p className="text-xs sm:text-sm text-secondary mt-0.5">
            Người bán chưa tải lên báo cáo kiểm định độc lập cho lô đấu giá này.
          </p>
        </div>
      </div>
    );
  }

  const inspectionDate = formatDate(certificate.inspectionDate);
  const detailRows = [
    { label: 'Mã tham chiếu hồ sơ', value: certificate.certificateCode, mono: true },
    { label: 'Ngày kiểm định', value: inspectionDate },
    { label: 'Chuyên gia kiểm định', value: certificate.inspector },
    ...OPTIONAL_DETAIL_FIELDS.map(({ key, label }) => ({ label, value: certificate[key] })),
    ...(certificate.findings || []).map((f) => ({ label: f?.label, value: f?.value })),
  ].filter((row) => row.label && row.value);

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
                {certificate.title || 'Báo cáo kiểm định'}
              </h4>
              {certificate.statusBadge && (
                <span className="px-2 py-0.5 text-[10px] uppercase font-bold tracking-wider bg-emerald-50 text-emerald-800 rounded border border-emerald-200">
                  {certificate.statusBadge}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-secondary mt-0.5">
              {certificate.certificateCode && (
                <>
                  Mã hồ sơ:{' '}
                  <span className="font-mono text-on-surface font-semibold">
                    {certificate.certificateCode}
                  </span>
                </>
              )}
              {certificate.certificateCode && certificate.inspector && ' • '}
              {certificate.inspector && (
                <>
                  Chuyên gia kiểm định:{' '}
                  <strong className="text-on-surface font-medium">{certificate.inspector}</strong>
                  {certificate.inspectorRole && ` (${certificate.inspectorRole})`}
                </>
              )}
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
            role="dialog"
            aria-modal="true"
            aria-label="Báo cáo kiểm định tình trạng"
            onClick={(e) => e.stopPropagation()}
            className="bg-surface-container-lowest border border-surface-container-high rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-xl relative"
          >
            <button
              type="button"
              aria-label="Đóng"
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
                <p className="text-xs text-secondary">
                  {certificate.title || 'Trung tâm giám định & Xác thực độc lập NEXUS'}
                </p>
              </div>
            </div>

            {detailRows.length > 0 && (
              <div className="space-y-3 py-3 border-y border-surface-container-high text-xs sm:text-sm">
                {detailRows.map((row, idx) => (
                  <div
                    key={`${row.label}-${idx}`}
                    className="flex justify-between gap-4 py-1 border-b border-surface-container-high/60 last:border-b-0"
                  >
                    <span className="text-secondary">{row.label}:</span>
                    <span
                      className={`text-right max-w-[260px] font-medium text-on-surface ${
                        row.mono ? 'font-mono font-semibold' : ''
                      }`}
                    >
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {certificate.summary && (
              <p className="mt-4 text-xs sm:text-sm text-on-surface leading-relaxed">
                {certificate.summary}
              </p>
            )}

            {certificate.reportUrl && (
              <a
                href={certificate.reportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-brand hover:text-brand-dark"
              >
                <span className="material-symbols-outlined text-[18px]">description</span>
                <span>Mở báo cáo gốc (PDF)</span>
              </a>
            )}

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
