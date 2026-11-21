import { useState, useEffect } from 'react'
import { notificationApi } from '../../api/notification'

const DEFAULT_PREFERENCES = [
  {
    type: 'OUTBID',
    category: 'AUCTIONS',
    label: 'Bị trả giá cao hơn (Live Auction)',
    desc: 'Cảnh báo tức thì khi có người tham gia trả giá thầu cao hơn bạn',
    icon: 'warning',
    inApp: true,
    email: true,
    isMandatory: false,
  },
  {
    type: 'AUCTION_WON',
    category: 'AUCTIONS',
    label: 'Chiến thắng phiên đấu giá',
    desc: 'Thông báo trúng thầu và hướng dẫn thanh toán ký quỹ theo thời hạn quy định',
    icon: 'emoji_events',
    inApp: true,
    email: true,
    isMandatory: false,
  },
  {
    type: 'ORDER_PAID',
    category: 'ORDERS',
    label: 'Cập nhật Đơn hàng & Vận chuyển',
    desc: 'Xác nhận thanh toán thành công, mã vận đơn GHN và khi hàng đang giao',
    icon: 'local_shipping',
    inApp: true,
    email: true,
    isMandatory: false,
  },
  {
    type: 'ESCROW_LOCKED',
    category: 'ESCROW',
    label: 'Ký quỹ Escrow & Giải ngân ví',
    desc: 'Thông báo khi tiền cọc được khóa vào Vault hoặc khi giải ngân tiền về ví',
    icon: 'lock',
    inApp: true,
    email: false,
    isMandatory: false,
  },
  {
    type: 'PASSWORD_CHANGED',
    category: 'SECURITY',
    label: 'Bảo mật tài khoản & Đăng nhập',
    desc: 'Cảnh báo đăng nhập từ thiết bị lạ, đổi mật khẩu và xác thực danh tính KYC',
    icon: 'security',
    inApp: true,
    email: true,
    isMandatory: true, // Bắt buộc nhận để an toàn
  },
  {
    type: 'SYSTEM_ANNOUNCEMENT',
    category: 'SYSTEM',
    label: 'Bản tin sàn & Ưu đãi đặc quyền',
    desc: 'Thông báo nâng cấp hệ thống định kỳ, sự kiện Private Sales và mã giảm giá',
    icon: 'campaign',
    inApp: true,
    email: false,
    isMandatory: false,
  },
]

export default function NotificationPreferencesModal({ isOpen, onClose }) {
  const [preferences, setPreferences] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('nexus_notification_preferences')
        if (saved) {
          const parsed = JSON.parse(saved)
          if (Array.isArray(parsed) && parsed.length > 0) return parsed
        }
      }
    } catch {
      // ignore
    }
    return DEFAULT_PREFERENCES
  })

  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)

  // Load preferences from backend API if available
  useEffect(() => {
    if (!isOpen) return
    let active = true

    async function loadPreferences() {
      setIsLoading(true)
      try {
        const res = await notificationApi.getPreferences()
        const list = Array.isArray(res) ? res : res?.data
        if (active && Array.isArray(list) && list.length > 0) {
          setPreferences((prev) =>
            prev.map((item) => {
              const matched = list.find((p) => p.notificationType === item.type)
              if (matched) {
                return {
                  ...item,
                  inApp: matched.inAppEnabled !== undefined ? Boolean(matched.inAppEnabled) : item.inApp,
                  email: matched.emailEnabled !== undefined ? Boolean(matched.emailEnabled) : item.email,
                }
              }
              return item
            })
          )
        }
      } catch {
        // Fallback to local state if offline or endpoint not yet initialized
      } finally {
        if (active) setIsLoading(false)
      }
    }

    loadPreferences()

    return () => {
      active = false
    }
  }, [isOpen])

  if (!isOpen) return null

  const handleToggle = (type, channel) => {
    setPreferences((prev) =>
      prev.map((item) => {
        if (item.type === type) {
          if (item.isMandatory && channel === 'inApp') {
            // Cannot disable mandatory security in-app alerts
            return item
          }
          return {
            ...item,
            [channel]: !item[channel],
          }
        }
        return item
      })
    )
  }

  const handleSave = async () => {
    setIsSaving(true)
    try {
      // Call updatePreference API for each preference
      await Promise.all(
        preferences.map((item) =>
          notificationApi
            .updatePreference({
              notificationType: item.type,
              inAppEnabled: item.inApp,
              emailEnabled: item.email,
              pushEnabled: item.inApp,
            })
            .catch(() => null)
        )
      )

      // Save to localStorage
      try {
        localStorage.setItem('nexus_notification_preferences', JSON.stringify(preferences))
      } catch {
        // ignore
      }

      setSaveSuccess(true)
      setTimeout(() => {
        setSaveSuccess(false)
        onClose()
      }, 1200)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="notif-pref-title"
        className="bg-white border border-[#DDD8CE] rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-neutral-100 flex items-center justify-between bg-[#FDFBF7]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-100 text-[#E46E2E] flex items-center justify-center">
              <span className="material-symbols-outlined text-xl">tune</span>
            </div>
            <div>
              <h2 id="notif-pref-title" className="text-base sm:text-lg font-bold text-neutral-900">
                Cài đặt nhận thông báo
              </h2>
              <p className="text-xs text-neutral-500">
                Tùy chỉnh kênh thông báo trong ứng dụng và qua email cho từng loại sự kiện
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer"
            title="Đóng"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {/* Content list */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {isLoading ? (
            <div className="space-y-4 animate-pulse">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-16 bg-neutral-100 rounded-xl" />
              ))}
            </div>
          ) : (
            <>
              {/* Channel Legends */}
              <div className="flex items-center justify-between pb-2 border-b border-neutral-100 text-xs font-semibold text-neutral-500">
                <span>Loại sự kiện & Nội dung</span>
                <div className="flex items-center gap-8 pr-2">
                  <span className="w-14 text-center">In-App</span>
                  <span className="w-14 text-center">Email</span>
                </div>
              </div>

              {/* Preferences items */}
              <div className="space-y-3">
                {preferences.map((item) => (
                  <div
                    key={item.type}
                    className="p-3.5 rounded-xl border border-neutral-200/80 hover:border-neutral-300 transition-all flex items-start justify-between gap-4 bg-white"
                  >
                    <div className="flex items-start gap-3 flex-1">
                      <div className="w-8 h-8 rounded-lg bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0 mt-0.5">
                        <span className="material-symbols-outlined text-base">{item.icon}</span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-neutral-900">{item.label}</span>
                          {item.isMandatory && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-neutral-100 text-neutral-600">
                              Bắt buộc
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-neutral-500 mt-0.5 leading-snug">{item.desc}</p>
                      </div>
                    </div>

                    {/* Toggle Switches */}
                    <div className="flex items-center gap-8 pr-2 shrink-0 pt-1">
                      {/* In-App Toggle */}
                      <button
                        type="button"
                        disabled={item.isMandatory}
                        onClick={() => handleToggle(item.type, 'inApp')}
                        className={`w-14 flex justify-center cursor-pointer ${
                          item.isMandatory ? 'opacity-50 cursor-not-allowed' : ''
                        }`}
                        title={item.isMandatory ? 'Thông báo an ninh bắt buộc' : 'Bật/tắt thông báo In-App'}
                      >
                        <div
                          className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors ${
                            item.inApp ? 'bg-[#E46E2E]' : 'bg-neutral-300'
                          }`}
                        >
                          <div
                            className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                              item.inApp ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </div>
                      </button>

                      {/* Email Toggle */}
                      <button
                        type="button"
                        onClick={() => handleToggle(item.type, 'email')}
                        className="w-14 flex justify-center cursor-pointer"
                        title="Bật/tắt gửi email thông báo"
                      >
                        <div
                          className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors ${
                            item.email ? 'bg-[#E46E2E]' : 'bg-neutral-300'
                          }`}
                        >
                          <div
                            className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                              item.email ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </div>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#FAF8F5] border-t border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-neutral-500">
            {saveSuccess ? (
              <span className="text-emerald-600 font-semibold flex items-center gap-1">
                <span className="material-symbols-outlined text-sm">check_circle</span>
                Đã lưu cài đặt thành công!
              </span>
            ) : (
              <span>Cài đặt sẽ có hiệu lực ngay lập tức</span>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 sm:gap-3 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-600 hover:bg-neutral-200/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSave}
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#E46E2E] hover:bg-[#d05c1e] text-white transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isSaving ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-sm">save</span>
                  <span>Lưu cài đặt</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
