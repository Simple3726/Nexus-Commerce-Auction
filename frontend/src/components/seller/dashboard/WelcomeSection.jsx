import { useState, useEffect } from 'react'
import Icon from '../../common/Icon'
import { getStoredAuthUser } from '../../../api/user'
import { getSellerWallet } from '../../../api/wallet'
import { formatVND } from '../../../utils/currency'

const DEFAULT_STATS = {
  storeHealth: '100% Tốt',
  slaFulfillment: '100%',
}

function WelcomeSection({ onAddProduct, onCreateAuction, onExportReport, currentUser: propUser }) {
  const verifiedTitle = 'Nhà bán hàng xác thực'
  const stats = DEFAULT_STATS
  const [syncedUser, setSyncedUser] = useState(null)
  const [walletAvailableBalance, setWalletAvailableBalance] = useState(0)

  const currentUser = propUser || syncedUser || getStoredAuthUser()
  const greetingName = currentUser?.name || 'Đối tác'

  useEffect(() => {
    let active = true
    getSellerWallet()
      .then((w) => {
        if (active && w) {
          setWalletAvailableBalance(Number(w.availableBalance ?? w.balance ?? 0))
        }
      })
      .catch(() => {})

    const handleUserUpdate = (e) => {
      const detail = e?.detail
      if (detail) {
        setSyncedUser((prev) => ({
          ...prev,
          name: detail.name || prev?.name,
        }))
      } else {
        setSyncedUser(getStoredAuthUser())
      }
    }

    window.addEventListener('nexus_user_updated', handleUserUpdate)

    return () => {
      active = false
      window.removeEventListener('nexus_user_updated', handleUserUpdate)
    }
  }, [])

  return (
    <section
      className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-2"
      data-purpose="welcome-header"
    >
      <div>
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-2xl font-bold text-[#222222] tracking-tight">
            Xin chào, {greetingName}
          </h1>
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800"
            title="Nhà bán hàng xác thực cấp 1"
          >
            <Icon name="verified" className="size-3.5 text-emerald-600" fill />
            {verifiedTitle}
          </span>
        </div>
        <p className="text-sm text-[#434343] mt-1">
          Tổng quan hoạt động gian hàng của bạn hôm nay trên kênh bán trực tiếp và đấu giá trực tuyến.
        </p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#737373] mt-2">
          <span className="inline-flex items-center gap-1 font-medium text-[#434343]">
            Tình trạng gian hàng: <span className="text-emerald-700 font-semibold">{stats.storeHealth}</span>
          </span>
          <span>•</span>
          <span className="inline-flex items-center gap-1 font-medium text-[#434343]">
            Cam kết SLA: <span className="text-emerald-700 font-semibold">{stats.slaFulfillment}</span>
          </span>
          <span>•</span>
          <span className="inline-flex items-center gap-1 font-medium text-[#434343]">
            Số dư ví doanh thu: <span className="text-[#222222] font-semibold">{formatVND(walletAvailableBalance)}</span>
          </span>
        </div>
      </div>

      {/* Action CTAs */}
      <div className="flex items-center gap-3 self-start lg:self-center flex-wrap">
        {/* Export Report outline button */}
        <button
          className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-white text-[#222222] border border-[#E5E2DA] rounded-lg text-xs font-semibold hover:bg-neutral-50 transition shadow-sm cursor-pointer"
          title="Xuất báo cáo hằng ngày"
          type="button"
          onClick={onExportReport}
        >
          <Icon name="description" className="size-4 text-[#434343]" />
          Xuất báo cáo
        </button>

        {/* Secondary Button: Create Auction */}
        <button
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-white text-[#222222] border border-[#E5E2DA] rounded-lg text-xs font-semibold hover:bg-neutral-50 transition shadow-sm cursor-pointer"
          type="button"
          onClick={onCreateAuction}
        >
          <Icon name="gavel" className="size-4 text-[#E46E2E]" />
          Tạo đấu giá
        </button>

        {/* Primary Button: Add Product */}
        <button
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#E46E2E] text-white rounded-lg text-xs font-semibold hover:bg-[#CE5E20] transition shadow-sm cursor-pointer"
          type="button"
          onClick={onAddProduct}
        >
          <Icon name="add" className="size-4" />
          + Thêm sản phẩm
        </button>
      </div>
    </section>
  )
}

export default WelcomeSection
