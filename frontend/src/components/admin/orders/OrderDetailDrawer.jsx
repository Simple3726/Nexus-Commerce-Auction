import { useState, useEffect } from 'react'
import {
  updateAdminOrderStatus,
  ORDER_STATUS_LABELS_VI,
  getPaymentMethodMeta,
  formatStatusHistoryNoteVi,
} from '../../../api/orders'
import { getPublicUserProfile, getAdminUserDetail } from '../../../api/user'
import { Badge, Button, Input, Label, Select } from '../../ui'

function getInitials(name) {
  const parts = String(name || 'NX').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function ProfileAvatar({ src, name, tone = 'neutral' }) {
  const [imgError, setImgError] = useState(false);

  const toneClasses =
    tone === 'seller'
      ? 'bg-orange-100 text-[#E46E2E] border-orange-200'
      : 'bg-blue-100 text-blue-700 border-blue-200';

  if (src && !imgError) {
    return (
      <img
        loading="lazy"
decoding="async"
src={src}
        alt={name || 'Avatar'}
        onError={() => setImgError(true)}
        className="w-10 h-10 rounded-full object-cover border border-[#efeeea] shrink-0"
      />
    );
  }

  return (
    <div
      className={`w-10 h-10 rounded-full border flex items-center justify-center font-bold text-xs shrink-0 ${toneClasses}`}
      aria-label={name || 'Avatar'}
    >
      {getInitials(name)}
    </div>
  );
}

function formatVND(amount) {
  if (!amount && amount !== 0) return '0 đ';
  return new Intl.NumberFormat('vi-VN').format(amount) + ' đ';
}

const ADMIN_STATUS_OPTIONS = [
  { value: 'PENDING_PAYMENT', label: 'Chờ thanh toán' },
  { value: 'PAID', label: 'Đã thanh toán – chờ xác nhận' },
  { value: 'CONFIRMED', label: 'Đã xác nhận – chờ tạo vận đơn' },
  { value: 'PROCESSING', label: 'Đang chuẩn bị hàng – chờ GHN lấy' },
  { value: 'SHIPPED', label: 'Đang giao hàng' },
  { value: 'DELIVERED', label: 'Đã giao thành công' },
  { value: 'CANCELLED', label: 'Đã hủy' },
  { value: 'REFUNDED', label: 'Đã hoàn tiền' },
];

const CARRIER_SYNC_ELIGIBLE_STATUSES = ['CONFIRMED', 'PROCESSING', 'SHIPPED'];

const ACTOR_ROLE_LABELS_VI = {
  SYSTEM: 'Hệ thống',
  BUYER: 'Người mua',
  SELLER: 'Người bán',
  ADMIN: 'Quản trị viên',
  CARRIER: 'Đơn vị vận chuyển',
  WEBHOOK: 'Hệ thống vận chuyển',
};

function formatActorRoleVi(role) {
  const normalized = String(role || 'SYSTEM').trim().toUpperCase();
  return ACTOR_ROLE_LABELS_VI[normalized] || role || 'Hệ thống';
}

export default function OrderDetailDrawer({
  order,
  isOpen,
  onClose,
  onOpenEscrowModal,
  onCopyTracking,
  onShowToast,
  onStatusChanged,
}) {
  const [adminStatus, setAdminStatus] = useState('PAID')
  const [adminNote, setAdminNote] = useState('')
  const [resumeCarrierSync, setResumeCarrierSync] = useState(false)
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [statusFeedback, setStatusFeedback] = useState(null)
  const [resolvedProfiles, setResolvedProfiles] = useState({ orderId: null, seller: null, buyer: null })

  useEffect(() => {
    if (order?.status) {
      let active = true
      Promise.resolve().then(() => {
        if (!active) return
        setAdminStatus(order.status)
        setAdminNote('')
        setResumeCarrierSync(false)
        setStatusFeedback(null)
      })
      return () => { active = false }
    }
  }, [order?.id, order?.status])

  useEffect(() => {
    if (!isOpen || !order?.id) return;
    let active = true;
    const sellerId = order.seller?.id || order.items?.[0]?.sellerId || null;
    const buyerId = order.buyer?.id || order.userId || null;

    if (!sellerId && !buyerId) return;

    Promise.all([
      sellerId
        ? Promise.allSettled([getPublicUserProfile(sellerId), getAdminUserDetail(sellerId)])
        : Promise.resolve([]),
      buyerId
        ? Promise.allSettled([getPublicUserProfile(buyerId), getAdminUserDetail(buyerId)])
        : Promise.resolve([]),
    ]).then(([sellerRes, buyerRes]) => {
      if (!active) return;

      const spPub = sellerRes[0]?.status === 'fulfilled' ? sellerRes[0].value : null;
      const spAdmRaw = sellerRes[1]?.status === 'fulfilled' ? sellerRes[1].value : null;
      const spAdm = spAdmRaw?.data || spAdmRaw || null;

      const bpPub = buyerRes[0]?.status === 'fulfilled' ? buyerRes[0].value : null;
      const bpAdmRaw = buyerRes[1]?.status === 'fulfilled' ? buyerRes[1].value : null;
      const bpAdm = bpAdmRaw?.data || bpAdmRaw || null;

      setResolvedProfiles({
        orderId: order.id,
        seller:
          spPub || spAdm
            ? {
                name:
                  spPub?.store_name ||
                  spPub?.storeName ||
                  spPub?.full_name ||
                  spPub?.fullName ||
                  spAdm?.full_name ||
                  spAdm?.fullName ||
                  null,
                avatar: spPub?.avatar_url || spPub?.avatarUrl || spAdm?.avatar_url || spAdm?.avatarUrl || null,
                email: spAdm?.email || null,
                trustScore: spPub?.trust_score ?? spPub?.trustScore ?? spAdm?.trust_score ?? spAdm?.trustScore ?? null,
              }
            : null,
        buyer:
          bpPub || bpAdm
            ? {
                name: bpPub?.full_name || bpPub?.fullName || bpAdm?.full_name || bpAdm?.fullName || null,
                avatar: bpPub?.avatar_url || bpPub?.avatarUrl || bpAdm?.avatar_url || bpAdm?.avatarUrl || null,
                email: bpAdm?.email || null,
              }
            : null,
      });
    });

    return () => {
      active = false;
    };
  }, [isOpen, order?.id, order?.seller?.id, order?.buyer?.id, order?.userId, order?.items]);

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen || !order) return null

  const activeResolved = resolvedProfiles.orderId === order.id ? resolvedProfiles : { seller: null, buyer: null };
  const sellerProfile = {
    ...order.seller,
    name: activeResolved.seller?.name || order.seller?.name || 'Đối tác NEXUS',
    avatar: activeResolved.seller?.avatar || order.seller?.avatar || null,
    email: activeResolved.seller?.email || order.seller?.email || '',
    trustScore: activeResolved.seller?.trustScore ?? order.seller?.trustScore ?? null,
  };
  const buyerProfile = {
    ...order.buyer,
    name: order.buyer?.name && order.buyer.name !== 'Khách hàng'
      ? order.buyer.name
      : activeResolved.buyer?.name || order.buyer?.name || 'Khách hàng',
    avatar: activeResolved.buyer?.avatar || order.buyer?.avatar || null,
    email: activeResolved.buyer?.email || order.buyer?.email || '',
  };

  const firstItem = order.items?.[0]
  const currentStatusLabel = ORDER_STATUS_LABELS_VI[order.status] || order.statusLabel || order.status
  const canResumeCarrierSync = Boolean(order.statusLockedByAdmin) && CARRIER_SYNC_ELIGIBLE_STATUSES.includes(adminStatus)

  const handleUpdateStatus = async (e) => {
    e.preventDefault()
    const cleanNote = (adminNote || '').trim()
    setUpdatingStatus(true)
    setStatusFeedback(null)
    try {
      await updateAdminOrderStatus(order.id, adminStatus, cleanNote, canResumeCarrierSync ? resumeCarrierSync : false)
      setStatusFeedback({ type: 'success', message: 'Đã cập nhật trạng thái đơn hàng thành công!' })
      setAdminNote('')
      onStatusChanged?.()
      onShowToast?.(`Đã cập nhật đơn #${order.orderNumber} sang: ${ORDER_STATUS_LABELS_VI[adminStatus] || adminStatus}`)
    } catch (err) {
      setStatusFeedback({ type: 'error', message: err?.message || 'Không thể cập nhật trạng thái đơn hàng.' })
    } finally {
      setUpdatingStatus(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden font-nimbus"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-detail-drawer-title"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-2xl bg-white shadow-2xl border-l border-[#efeeea] flex flex-col animate-in slide-in-from-right duration-300">
          {/* Drawer Header */}
          <div className="p-6 border-b border-[#efeeea] bg-[#faf9f5] flex items-center justify-between">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge className="text-xs font-mono font-bold text-[#E46E2E] bg-[#E46E2E]/10 px-2 py-0.5 rounded border-0">
                  {order.orderNumber}
                </Badge>
                <Badge variant="outline" className="text-xs font-semibold uppercase px-2 py-0.5 rounded bg-white border-[#dec0b4] text-[#1b1c1a]">
                  {order.type === 'AUCTION_WIN' || order.type === 'auction' ? 'Đấu giá thắng' : 'Mua trực tiếp'}
                </Badge>
                {(() => {
                  const pm = getPaymentMethodMeta(order.paymentMethod)
                  return (
                    <Badge className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${pm.badgeClass}`}>
                      {pm.shortLabel}
                    </Badge>
                  )
                })()}
                <span className="text-xs text-[#574239]">{order.displayTime || order.createdAt}</span>
              </div>
              <h2 id="order-detail-drawer-title" className="text-lg font-bold text-[#1b1c1a] mt-1">
                Chi tiết &amp; Xử lý đơn hàng
              </h2>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Đóng chi tiết đơn hàng"
              className="text-[#574239] hover:text-[#1b1c1a] hover:bg-white rounded-xl"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
            </Button>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs text-[#1b1c1a]">
            {/* Status & Lock Indicator Banner */}
            <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/70 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center text-blue-700 shrink-0" aria-hidden="true">
                <span className="material-symbols-outlined text-[22px]">verified</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-bold text-sm text-blue-950">
                    Trạng thái hiện tại: {currentStatusLabel}
                  </h4>
                  {order.statusLockedByAdmin && (
                    <Badge className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 whitespace-nowrap shrink-0">
                      <span className="material-symbols-outlined text-[12px]" aria-hidden="true">lock</span>
                      Khóa tự động bởi Admin
                    </Badge>
                  )}
                </div>
                <p className="text-blue-800 text-[11px] mt-0.5">
                  Được bảo vệ bởi hợp đồng Escrow NEXUS. Admin có toàn quyền can thiệp và điều chỉnh trạng thái.
                </p>
              </div>
            </div>

            {/* ADMIN STATUS OVERRIDE SECTION */}
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-amber-700 text-base" aria-hidden="true">admin_panel_settings</span>
                  <h3 className="font-bold text-xs uppercase tracking-wider text-amber-950">
                    Điều chỉnh trạng thái đơn hàng (Quản trị viên)
                  </h3>
                </div>
                <span className="text-[10px] text-amber-800 italic">
                  Tự động ghi nhật ký lịch sử
                </span>
              </div>

              <form onSubmit={handleUpdateStatus} className="space-y-3 pt-1">
                <div className={canResumeCarrierSync ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'grid grid-cols-1 gap-3'}>
                  <div>
                    <Label className="block text-[11px] font-semibold text-[#574239] mb-1">
                      Chọn trạng thái mới:
                    </Label>
                    <Select
                      value={adminStatus}
                      onValueChange={setAdminStatus}
                      searchable={false}
                      size="sm"
                      ariaLabel="Chọn trạng thái mới cho đơn hàng"
                      options={ADMIN_STATUS_OPTIONS.map((opt) => ({
                        value: opt.value,
                        label: `${opt.label} (${opt.value})`,
                      }))}
                      className="w-full bg-white border-[#DDD8CE] rounded-lg text-xs font-semibold text-[#1A1A1A]"
                    />
                  </div>

                  {canResumeCarrierSync && (
                    <div>
                      <Label htmlFor="resumeCarrierSync" className="block text-[11px] font-semibold text-[#574239] mb-1">
                        Chế độ đồng bộ GHN:
                      </Label>
                      <div className="flex items-center gap-2 pt-2">
                        <input
                          type="checkbox"
                          id="resumeCarrierSync"
                          checked={resumeCarrierSync}
                          onChange={(e) => setResumeCarrierSync(e.target.checked)}
                          className="rounded border-[#dec0b4] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer size-4"
                        />
                        <label htmlFor="resumeCarrierSync" className="text-[11px] text-[#574239] cursor-pointer select-none">
                          Tiếp tục đồng bộ tự động từ GHN (bỏ khóa Admin)
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <Label htmlFor="drawer-admin-note" className="block text-[11px] font-semibold text-[#574239] mb-1">
                    Lý do thay đổi trạng thái (không bắt buộc):
                  </Label>
                  <Input
                    id="drawer-admin-note"
                    type="text"
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    placeholder="VD: Khách hàng khiếu nại chưa nhận hàng / Đã hòa giải và hoàn tiền..."
                    className="w-full bg-white border-[#DDD8CE] rounded-lg px-3 py-2 text-xs text-[#1A1A1A] placeholder:text-[#757575]"
                  />
                </div>

                {statusFeedback && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`p-2.5 rounded-lg text-xs flex items-center gap-2 ${
                      statusFeedback.type === 'success'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-rose-50 text-rose-800 border border-rose-200'
                    }`}
                  >
                    <span className="material-symbols-outlined text-sm" aria-hidden="true">
                      {statusFeedback.type === 'success' ? 'check_circle' : 'error'}
                    </span>
                    <span>{statusFeedback.message}</span>
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <Button
                    type="submit"
                    variant="brand"
                    size="sm"
                    disabled={updatingStatus}
                    className="bg-[#E46E2E] hover:bg-[#D05C1E] text-white rounded-lg text-xs font-bold shadow-xs"
                  >
                    {updatingStatus ? 'Đang cập nhật...' : 'Áp dụng trạng thái'}
                  </Button>
                </div>
              </form>
            </div>

            {/* Product Item Card */}
            <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-3">
              <h3 className="font-bold text-xs uppercase tracking-wider text-[#574239]">
                Sản phẩm đặt mua ({order.items?.length || 1})
              </h3>
              <div className="flex items-start gap-4">
                <img
                  loading="lazy"
decoding="async"
src={firstItem?.thumbnail || firstItem?.imageUrl || firstItem?.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80'}
                  alt={firstItem?.title}
                  className="w-16 h-16 rounded-xl object-cover border border-[#efeeea] shrink-0"
                  onError={(e) => {
                    const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';
                    if (e.target.src !== placeholder) {
                      e.target.src = placeholder;
                    }
                  }}
                />
                <div className="flex-1 min-w-0">
                  <h4 className="font-bold text-base text-[#1A1A1A] leading-snug">
                    {firstItem?.title}
                  </h4>
                  <p className="text-xs text-[#574239] mt-1.5 font-sans">
                    SKU: <span className="font-semibold text-[#1A1A1A]">{firstItem?.sku || 'NEXUS-SKU'}</span> • Phân loại:{' '}
                    <span className="font-medium text-[#1A1A1A]">{firstItem?.condition || 'Chính hãng'}</span>
                  </p>
                  <div className="flex items-baseline justify-between mt-2.5 pt-2.5 border-t border-[#f4f4f0]">
                    <span className="text-sm font-medium text-[#3D332D]">
                      Số lượng: <strong className="text-[#1A1A1A]">{firstItem?.quantity}</strong> ×{' '}
                      {formatVND(firstItem?.unitPrice || firstItem?.price)}
                    </span>
                    <span className="text-base font-bold text-[#E46E2E]">
                      {formatVND((firstItem?.quantity || 1) * (firstItem?.unitPrice || firstItem?.price || order.financials?.totalAmount || 0))}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Buyer & Seller Dual Profile */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Buyer */}
              <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[11px] uppercase tracking-wider text-[#574239]">
                    Thông tin người mua
                  </span>
                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                    Xác thực
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <ProfileAvatar key={buyerProfile.avatar || 'buyer'} src={buyerProfile.avatar} name={buyerProfile.name} tone="buyer" />
                  <div className="min-w-0">
                    <h5 className="font-bold text-sm text-[#1b1c1a] truncate">{buyerProfile.name}</h5>
                    {buyerProfile.email ? (
                      <p className="text-[11px] text-[#574239] truncate">{buyerProfile.email}</p>
                    ) : null}
                  </div>
                </div>
                <div className="pt-2 text-xs text-[#574239] space-y-1">
                  <p><strong>Điện thoại:</strong> {buyerProfile.phone}</p>
                  <p><strong>Địa chỉ:</strong> {buyerProfile.address}</p>
                </div>
              </div>

              {/* Seller */}
              <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[11px] uppercase tracking-wider text-[#574239]">
                    Thông tin người bán
                  </span>
                  <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                    Đối tác Nexus
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <ProfileAvatar key={sellerProfile.avatar || 'seller'} src={sellerProfile.avatar} name={sellerProfile.name} tone="seller" />
                  <div className="min-w-0">
                    <h5 className="font-bold text-sm text-[#1b1c1a] truncate">{sellerProfile.name}</h5>
                    <p className="text-[11px] text-[#574239] truncate">
                      {sellerProfile.email || (sellerProfile.id ? `ID: ${String(sellerProfile.id).slice(0, 8)}` : 'Đối tác sàn NEXUS')}
                    </p>
                  </div>
                </div>
                <div className="pt-2 text-xs text-[#574239] space-y-1">
                  <p><strong>Cấp bậc:</strong> {sellerProfile.tier || 'Đối tác NEXUS'}</p>
                  <p>
                    <strong>Uy tín:</strong>{' '}
                    {sellerProfile.trustScore != null ? `${sellerProfile.trustScore}/100 điểm` : 'Đã xác thực'}
                  </p>
                </div>
              </div>
            </div>

            {/* Financial Ledger & Fees Breakdown */}
            <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-2.5">
              <h3 className="font-bold text-xs uppercase tracking-wider text-[#574239]">
                Bảng đối soát tài chính
              </h3>
              <div className="space-y-1.5 text-xs text-[#574239]">
                <div className="flex justify-between items-center">
                  <span>Phương thức thanh toán:</span>
                  {(() => {
                    const pm = getPaymentMethodMeta(order.paymentMethod)
                    return (
                      <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${pm.badgeClass}`}>
                        {pm.label}
                      </span>
                    )
                  })()}
                </div>
                <div className="flex justify-between">
                  <span>Tiền hàng:</span>
                  <span className="font-medium text-[#1b1c1a]">
                    {formatVND(order.financials?.subtotal || order.financials?.totalAmount)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Phí vận chuyển GHN:</span>
                  <span className="font-medium text-[#1b1c1a]">
                    {formatVND(order.financials?.shippingFee || 0)}
                  </span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Thực nhận người bán (0% phí sàn):</span>
                  <span className="font-semibold">
                    {formatVND(order.financials?.netSellerPayout ?? order.financials?.subtotal ?? 0)}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#efeeea] flex justify-between text-sm font-bold text-[#1b1c1a]">
                  <span>Tổng tiền ký quỹ Escrow:</span>
                  <span className="text-[#E46E2E]">
                    {formatVND(order.financials?.totalAmount || order.financials?.escrowTotal)}
                  </span>
                </div>
              </div>
            </div>

            {/* Carrier Logistics & Tracking */}
            <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-xs uppercase tracking-wider text-[#574239]">
                  Vận chuyển &amp; Vận đơn GHN
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                  {order.fulfillment?.status || 'Đồng bộ GHN'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-[11px]">
                <div>
                  <span className="text-[#574239]">Đơn vị vận chuyển:</span>
                  <p className="font-bold text-[#1b1c1a]">{order.fulfillment?.carrier || 'Giao Hàng Nhanh (GHN Express)'}</p>
                </div>
                <div>
                  <span className="text-[#574239]">Mã vận đơn GHN:</span>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span className="font-mono font-bold text-[#E46E2E]">
                      {order.fulfillment?.trackingNumber || order.trackingNumber || 'Chưa tạo vận đơn'}
                    </span>
                    {order.fulfillment?.trackingNumber && order.fulfillment.trackingNumber !== 'Chưa tạo vận đơn' && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => onCopyTracking(order.fulfillment.trackingNumber)}
                        className="text-[#574239] hover:text-[#1b1c1a]"
                        aria-label={`Sao chép mã vận đơn ${order.fulfillment.trackingNumber}`}
                        title="Sao chép"
                      >
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">content_copy</span>
                      </Button>
                    )}
                  </div>
                </div>
                <div>
                  <span className="text-[#574239]">Kho gửi hàng:</span>
                  <p className="font-medium text-[#1b1c1a]">72 Lê Thánh Tôn, Phường Sài Gòn, TP. Hồ Chí Minh</p>
                </div>
                <div>
                  <span className="text-[#574239]">Nơi nhận:</span>
                  <p className="font-medium text-[#1b1c1a]">{order.buyer?.address}</p>
                </div>
              </div>
            </div>

            {/* STATUS HISTORY AUDIT LOG */}
            <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-3">
              <h3 className="font-bold text-xs uppercase tracking-wider text-[#574239]">
                Lịch sử chuyển trạng thái
              </h3>
              {Array.isArray(order.statusHistory) && order.statusHistory.length > 0 ? (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {order.statusHistory.map((item, idx) => {
                    const actorRoleKey = String(item.actorRole || 'SYSTEM').trim().toUpperCase();
                    const localizedNote = formatStatusHistoryNoteVi(item.note);
                    return (
                      <div key={idx} className="p-2.5 bg-[#FAF9F5] rounded-lg border border-[#EBE8DF] text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-medium">
                            <span className="text-[#666666]">
                              {item.fromStatusLabel || ORDER_STATUS_LABELS_VI[item.fromStatus] || item.fromStatus || 'Khởi tạo đơn'}
                            </span>
                            <span aria-hidden="true">→</span>
                            <span className="font-bold text-[#1A1A1A]">
                              {item.toStatusLabel || ORDER_STATUS_LABELS_VI[item.toStatus] || item.toStatus}
                            </span>
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            actorRoleKey === 'ADMIN'
                              ? 'bg-purple-100 text-purple-900'
                              : actorRoleKey === 'SELLER'
                              ? 'bg-blue-100 text-blue-900'
                              : actorRoleKey === 'CARRIER' || actorRoleKey === 'WEBHOOK'
                              ? 'bg-orange-100 text-orange-900'
                              : 'bg-neutral-200 text-neutral-800'
                          }`}>
                            {formatActorRoleVi(item.actorRole)}
                          </span>
                        </div>
                        {localizedNote && (
                          <p className="text-[11px] text-[#555555]">
                            Ghi chú: {localizedNote}
                          </p>
                        )}
                        <div className="text-[10px] text-[#757575] text-right">
                          {item.createdAt ? new Date(item.createdAt).toLocaleString('vi-VN') : ''}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-[#757575] italic">Chưa có bản ghi lịch sử trạng thái nào.</p>
              )}
            </div>
          </div>

          {/* Drawer Footer Actions */}
          <div className="p-4 border-t border-[#efeeea] bg-[#faf9f5] flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              className="text-xs font-semibold text-[#574239] bg-white border-[#e3e2df] rounded-xl hover:text-[#1b1c1a]"
            >
              Đóng
            </Button>

            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => onOpenEscrowModal(order)}
              className="gap-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">verified</span>
              <span>Giải ngân ký quỹ</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}