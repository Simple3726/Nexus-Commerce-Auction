import { useNotifications } from '../../context/NotificationContext'

function getNotificationBadgeStyle(type) {
  switch (type) {
    case 'OUTBID':
      return {
        icon: 'warning',
        bg: 'bg-amber-500/10 text-amber-600 border-amber-200',
        badge: 'bg-amber-600',
      }
    case 'AUCTION_WON':
      return {
        icon: 'emoji_events',
        bg: 'bg-emerald-500/10 text-emerald-600 border-emerald-200',
        badge: 'bg-emerald-600',
      }
    case 'ORDER_PAID':
      return {
        icon: 'check_circle',
        bg: 'bg-blue-500/10 text-blue-600 border-blue-200',
        badge: 'bg-blue-600',
      }
    case 'REPUTATION_PENALTY':
      return {
        icon: 'gavel',
        bg: 'bg-rose-500/10 text-rose-600 border-rose-200',
        badge: 'bg-rose-600',
      }
    case 'PASSWORD_CHANGED':
    case 'PASSWORD_RESET':
      return {
        icon: 'security',
        bg: 'bg-purple-500/10 text-purple-600 border-purple-200',
        badge: 'bg-purple-600',
      }
    default:
      return {
        icon: 'notifications',
        bg: 'bg-slate-500/10 text-slate-700 border-slate-200',
        badge: 'bg-slate-700',
      }
  }
}

export function NotificationToast() {
  const { latestToast, dismissToast, markAsRead } = useNotifications()

  if (!latestToast) return null

  const style = getNotificationBadgeStyle(latestToast.type)

  const handleClick = () => {
    markAsRead(latestToast.id)
    dismissToast()

    // Smart navigation based on type
    if (latestToast.type === 'OUTBID' || latestToast.type === 'AUCTION_WON' || latestToast.type === 'AUCTION_CANCELLED') {
      if (window.nexusNavigate) {
        window.nexusNavigate('/auctions')
      } else {
        window.location.assign('/auctions')
      }
    } else if (latestToast.type === 'ORDER_PAID') {
      if (window.nexusNavigate) {
        window.nexusNavigate('/profile')
      } else {
        window.location.assign('/profile')
      }
    }
  }

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed bottom-6 right-6 z-50 max-w-sm w-full bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-slate-200/80 p-4 transition-all duration-200 animate-in fade-in slide-in-from-bottom-5"
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${style.bg}`}
        >
          <span className="material-symbols-outlined text-[20px]">{style.icon}</span>
        </div>

        <div className="flex-1 min-w-0 cursor-pointer" onClick={handleClick}>
          <div className="flex items-center gap-1.5 mb-1">
            <span className={`w-2 h-2 rounded-full ${style.badge}`}></span>
            <h4 className="text-xs font-bold text-slate-900 truncate">{latestToast.title}</h4>
          </div>
          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
            {latestToast.content}
          </p>
          <span className="inline-block mt-2 text-[11px] font-semibold text-primary hover:underline">
            Nhấn để xem chi tiết →
          </span>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            dismissToast()
          }}
          className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          title="Đóng thông báo"
        >
          <span className="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>
    </div>
  )
}
