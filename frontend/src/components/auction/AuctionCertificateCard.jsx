import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui';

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
      <Card className="bg-surface-container-lowest border-surface-container-high rounded-2xl shadow-2xs">
        <CardContent className="p-5 flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-surface-container border border-surface-container-high flex items-center justify-center text-secondary shrink-0">
            <span aria-hidden="true" className="material-symbols-outlined text-[26px]">pending_actions</span>
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-on-surface">
              Chưa có chứng chỉ kiểm định
            </h3>
            <p className="text-xs sm:text-sm text-secondary mt-0.5">
              Người bán chưa tải lên báo cáo kiểm định độc lập cho lô đấu giá này.
            </p>
          </div>
        </CardContent>
      </Card>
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
      <Card className="bg-surface-container-lowest border-surface-container-high rounded-2xl shadow-2xs">
        <CardContent className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center space-x-3.5">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-800 shrink-0">
              <span aria-hidden="true" className="material-symbols-outlined text-[26px]">verified</span>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-bold text-on-surface">
                  {certificate.title || 'Báo cáo kiểm định'}
                </h3>
                {certificate.statusBadge && (
                  <Badge variant="success" className="text-[10px] uppercase font-bold tracking-wider">
                    {certificate.statusBadge}
                  </Badge>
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

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowModal(true)}
            className="text-xs sm:text-sm text-[#C2410C] hover:text-[#9A3412] hover:bg-brand-light font-semibold gap-1 shrink-0 group"
          >
            <span>Xem báo cáo kiểm định</span>
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[16px] group-hover:translate-x-0.5 transition-transform"
            >
              arrow_forward
            </span>
          </Button>
        </CardContent>
      </Card>

      {/* Inspection Report Modal */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent
          size="sm"
          onClose={() => setShowModal(false)}
          aria-label="Báo cáo kiểm định tình trạng"
          className="font-nimbus max-w-lg rounded-2xl p-6 sm:p-7"
        >
          <DialogHeader className="flex flex-row items-center gap-3 pb-4 border-b border-line/80 space-y-0">
            <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <span aria-hidden="true" className="material-symbols-outlined text-[24px]">verified</span>
            </div>
            <div>
              <DialogTitle>Báo cáo kiểm định tình trạng</DialogTitle>
              <DialogDescription>
                {certificate.title || 'Trung tâm giám định & Xác thực độc lập NEXUS'}
              </DialogDescription>
            </div>
          </DialogHeader>

          {detailRows.length > 0 && (
            <div className="space-y-3 py-3 border-b border-line/80 text-xs sm:text-sm">
              {detailRows.map((row, idx) => (
                <div
                  key={`${row.label}-${idx}`}
                  className="flex justify-between gap-4 py-1 border-b border-line/50 last:border-b-0"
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
              className="mt-4 inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#C2410C] hover:text-[#9A3412] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 rounded"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">description</span>
              <span>Mở báo cáo gốc (PDF)</span>
            </a>
          )}

          <div className="mt-4 p-3 bg-surface-container-low rounded-xl text-xs text-secondary flex items-start gap-2">
            <span aria-hidden="true" className="material-symbols-outlined text-[#C2410C] text-[18px] shrink-0 mt-0.5">
              shield
            </span>
            <span>
              <strong>Bảo vệ ký quỹ 100%:</strong> Khoản tiền đấu giá được giữ an toàn trong tài khoản ký quỹ. Người trúng thầu có 48 giờ sau khi nhận vật phẩm thực tế để xác minh tính chính hãng trước khi giải ngân.
            </span>
          </div>

          <DialogFooter>
            <Button type="button" variant="brand" onClick={() => setShowModal(false)}>
              Đóng báo cáo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default AuctionCertificateCard;
