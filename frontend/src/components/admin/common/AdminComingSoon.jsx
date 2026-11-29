import { Badge, Card } from '../../ui'

export function AdminComingSoonBadge({
  label = 'Đang phát triển',
  className = '',
}) {
  return (
    <Badge
      variant="neutral"
      size="sm"
      className={`inline-flex items-center gap-1 bg-[#F4F1EA] text-[#7A6F66] border border-[#E5E2DA] text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${className}`}
    >
      <span className="material-symbols-outlined text-[12px] text-[#8C847C]" aria-hidden="true">
        schedule
      </span>
      <span>{label}</span>
    </Badge>
  )
}

export function AdminComingSoonSection({
  title,
  description = 'Tính năng đang trong giai đoạn hoàn thiện và kết nối API.',
  icon = 'construction',
  badgeLabel = 'Đang phát triển',
  compact = false,
  className = '',
}) {
  return (
    <Card
      className={`border border-dashed border-[#D8D3C8] bg-[#FAF9F5]/80 opacity-85 rounded-2xl shadow-none font-nimbus ${
        compact ? 'p-4' : 'p-5'
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#EFECE4] border border-[#E5E2DA] flex items-center justify-center text-[#8C847C] shrink-0">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {icon}
            </span>
          </div>
          <div className="min-w-0">
            {title && (
              <p className="text-xs font-semibold text-[#574239] leading-snug">
                {title}
              </p>
            )}
            <p className="text-[11px] text-[#7A6F66] mt-1 leading-relaxed">
              {description}
            </p>
          </div>
        </div>
        <AdminComingSoonBadge label={badgeLabel} className="shrink-0" />
      </div>
    </Card>
  )
}

export function AdminComingSoonButton({
  children,
  className = '',
  title = 'Chức năng đang trong giai đoạn phát triển',
  showBadge = false,
  badgeLabel = 'Đang phát triển',
  ...props
}) {
  return (
    <button
      type="button"
      disabled
      aria-disabled="true"
      title={title}
      className={`inline-flex items-center gap-1.5 opacity-55 cursor-not-allowed select-none transition-none ${className}`}
      {...props}
    >
      {children}
      {showBadge && <AdminComingSoonBadge label={badgeLabel} />}
    </button>
  )
}
