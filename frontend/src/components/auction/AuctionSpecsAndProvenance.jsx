import { sanitizeDescriptionHtml } from '../../utils/htmlDescription';

export const AuctionSpecsAndProvenance = ({
  description,
  specifications = [],
  provenance = [],
}) => {
  const hasHtmlTags = typeof description === 'string' && /<[a-z][\s\S]*>/i.test(description);
  const cleanHtml = hasHtmlTags ? sanitizeDescriptionHtml(description) : '';

  return (
    <div className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-5 sm:p-8 space-y-6 shadow-2xs">
      {/* Title & Narrative Description */}
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-on-surface tracking-tight">
          Thông số kỹ thuật &amp; Tổng quan chi tiết
        </h2>
        {hasHtmlTags && cleanHtml ? (
          <div
            className="text-sm sm:text-base text-secondary mt-3 leading-relaxed space-y-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
            dangerouslySetInnerHTML={{ __html: cleanHtml }}
          />
        ) : (
          <p className="text-sm sm:text-base text-secondary mt-3 leading-relaxed whitespace-pre-line">
            {description || 'Chưa có mô tả chi tiết cho lô đấu giá này.'}
          </p>
        )}
      </div>

      {/* Specifications Matrix */}
      {specifications.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 py-2 border-y border-surface-container-high">
          {specifications.map((spec, idx) => (
            <div
              key={idx}
              className="p-3 bg-surface-container-low/70 rounded-lg border border-surface-container-high/60"
            >
              <span className="text-[11px] font-semibold text-secondary tracking-wide block">
                {spec.label}
              </span>
              <span className="text-on-surface font-semibold text-xs sm:text-sm mt-0.5 block truncate">
                {spec.value}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Historical Provenance & Chain of Custody */}
      {provenance.length > 0 && (
        <div className="space-y-3 pt-2">
          <h3 className="text-base sm:text-lg font-bold text-on-surface">
            Nguồn gốc xuất xứ &amp; Chuỗi lưu ký
          </h3>
          <ul className="space-y-2.5 text-xs sm:text-sm text-secondary">
            {provenance.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="text-brand font-bold text-base leading-none mt-0.5">•</span>
                <div>
                  <strong className="text-on-surface font-semibold">{item.period}: </strong>
                  <span>{item.detail}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default AuctionSpecsAndProvenance;
