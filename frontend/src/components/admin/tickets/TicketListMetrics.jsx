export default function TicketListMetrics({ metrics = [] }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {metrics.map((metric) => (
        <div
          key={metric.id}
          className="bg-white rounded-xl p-4 shadow-xs border border-[#E5E5E0] flex flex-col justify-between relative overflow-hidden group hover:shadow-sm transition-all"
        >
          <div className="flex items-start justify-between">
            <div className="flex flex-col">
              <span className="text-xs font-medium text-[#434343]">
                {metric.title}
              </span>
              <div className="flex items-baseline gap-2 mt-2">
                <span
                  className={`text-[28px] font-semibold leading-none ${
                    metric.isUrgent ? 'text-[#DC2626]' : 'text-[#222222]'
                  }`}
                >
                  {metric.value}
                </span>
                <span
                  className={`text-xs font-medium px-1.5 py-0.5 rounded ${
                    metric.badgeType === 'negative'
                      ? 'text-[#DC2626] bg-[#FEF2F2]'
                      : 'text-[#16A34A] bg-[#F0FDF4]'
                  }`}
                >
                  {metric.badge}
                </span>
              </div>
            </div>
            <div
              className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                metric.isUrgent
                  ? 'bg-[#FEF2F2] text-[#DC2626]'
                  : 'bg-[#efeeea] text-[#222222]'
              }`}
            >
              <span className="material-symbols-outlined text-[22px]">
                {metric.icon}
              </span>
            </div>
          </div>

          <div className="mt-3 pt-3 flex items-center justify-between text-xs text-[#434343] bg-[#f4f4f0] px-2.5 py-1.5 rounded-lg border border-[#E5E5E0]/60">
            <span>{metric.subtext}</span>
            <span
              className={`font-semibold ${
                metric.isUrgent ? 'text-[#DC2626]' : 'text-[#222222]'
              }`}
            >
              {metric.subvalue}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}
