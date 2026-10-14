import Icon from '../../common/Icon'
import { RECENT_ACTIVITIES_DATA } from '../../../api/seller/dashboard.mock'

function getActivityIcon(iconType) {
  switch (iconType) {
    case 'lightning':
      return { name: 'bolt', fill: false }
    case 'check':
      return { name: 'check_circle', fill: false }
    case 'plus':
      return { name: 'add_circle', fill: false }
    case 'star':
      return { name: 'star', fill: true }
    case 'dollar':
      return { name: 'payments', fill: false }
    default:
      return { name: iconType, fill: false }
  }
}

function RecentActivityFeed() {
  return (
    <div
      className="bg-white border border-[#E5E2DA] rounded-lg p-5 shadow-sm"
      data-purpose="recent-store-activity"
    >
      <div className="flex items-center justify-between pb-3 border-b border-[#FAF9F5]">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <h2 className="text-sm font-bold text-[#222222]">Recent Store Activity</h2>
        </div>
        <span className="text-[11px] text-[#737373]">Real-time Stream</span>
      </div>

      {/* Feed timeline list */}
      <div className="mt-3 space-y-3 text-xs">
        {RECENT_ACTIVITIES_DATA.map((item) => {
          const { name, fill } = getActivityIcon(item.iconType)
          return (
            <div key={item.id} className="flex items-start gap-2.5">
              <span className={`mt-0.5 p-1 rounded flex items-center justify-center ${item.iconBg}`}>
                <Icon name={name} className="size-3.5" fill={fill} />
              </span>
              <div className="flex-1">
                <p className="text-[#434343] leading-snug">
                  {item.leadingText}{' '}
                  {item.highlightText && (
                    <span className="font-semibold text-[#222222]">{item.highlightText} </span>
                  )}
                  {item.trailingText && <span>{item.trailingText} </span>}
                  {item.quoteText && (
                    <em className="text-[#737373]">{item.quoteText} </em>
                  )}
                  {item.amountText && (
                    <span className="font-bold text-[#222222]">{item.amountText}</span>
                  )}
                </p>
                <span className="text-[10px] text-[#737373]">{item.time}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default RecentActivityFeed


