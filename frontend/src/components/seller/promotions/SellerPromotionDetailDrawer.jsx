import { useState } from 'react'
import Icon from '../../common/Icon'
import { formatVND } from '../../../utils/currency'

export default function SellerPromotionDetailDrawer({
  isOpen,
  onClose,
  promotion,
  onEdit,
  onToggleStatus,
  onDelete,
}) {
  const [copied, setCopied] = useState(false)

  if (!isOpen || !promotion) return null

  const used = promotion.usedCount || promotion.used || 0
  const limit = promotion.usageLimitTotal || promotion.limit || 1
  const pct = Math.min(100, Math.round((used / limit) * 100))

  const handleCopyCode = () => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(promotion.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-white shadow-2xl flex flex-col border-l border-[#E5E2DA]">
          {/* Header */}
          <div className="p-6 border-b border-[#E5E2DA] flex items-center justify-between bg-[#FAF9F5]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#E46E2E] flex items-center justify-center font-bold">
                <Icon name="local_offer" className="size-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#222222]">Chi Tiết Voucher Gian Hàng</h3>
                <p className="text-[13px] text-[#737373] font-mono">{promotion.id}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#737373] hover:text-[#222222] hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
            >
              <Icon name="close" className="size-5" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Voucher Code Card */}
            <div className="p-4 rounded-xl border border-dashed border-[#E46E2E] bg-orange-50/40 relative overflow-hidden">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-sm uppercase font-bold text-[#CE5E20] tracking-wider">
                    Mã Khuyến Mãi
                  </span>
                  <div className="text-xl font-black font-mono text-[#E46E2E] tracking-wider">
                    {promotion.code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="px-3 py-1.5 text-base font-semibold bg-white border border-orange-200 hover:border-[#E46E2E] text-[#E46E2E] rounded-lg shadow-2xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Icon name={copied ? 'check' : 'content_copy'} className="size-3.5" />
                  <span>{copied ? 'Đã sao chép' : 'Sao chép'}</span>
                </button>
              </div>

              <div className="mt-2 text-base font-semibold text-[#222222]">{promotion.name}</div>
              {promotion.description && (
                <div className="mt-1 text-sm text-[#737373]">{promotion.description}</div>
              )}

              <div className="mt-3 pt-3 border-t border-orange-200/60 flex items-center justify-between text-sm">
                <span className="font-bold text-[#E46E2E]">{promotion.discountLabel}</span>
                <span className="text-[#737373]">
                  Đơn từ: <strong>{promotion.minSpend || formatVND(promotion.minOrderValue)}</strong>
                </span>
              </div>
            </div>

            {/* Status & Scope */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl">
                <span className="text-sm text-[#737373] uppercase font-bold">Trạng Thái</span>
                <div className="mt-1 flex items-center gap-1.5 text-base font-bold">
                  {promotion.status === 'ACTIVE' ? (
                    <span className="text-emerald-700 flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                      Đang hoạt động
                    </span>
                  ) : promotion.status === 'PAUSED' ? (
                    <span className="text-amber-700 flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-amber-500" />
                      Tạm dừng
                    </span>
                  ) : (
                    <span className="text-gray-600 flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-gray-400" />
                      Hết hiệu lực
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl">
                <span className="text-sm text-[#737373] uppercase font-bold">Phạm Vi Áp Dụng</span>
                <div className="mt-1 text-base font-bold text-[#222222] flex items-center gap-1.5">
                  {promotion.scopeType === 'SHOP_PRODUCT' ? (
                    <>
                      <Icon name="inventory_2" className="size-4 text-purple-600 shrink-0" />
                      <span>Sản phẩm cụ thể</span>
                    </>
                  ) : (
                    <>
                      <Icon name="storefront" className="size-4 text-[#E46E2E] shrink-0" />
                      <span>Toàn bộ Shop</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Financial Parameters */}
            <div className="space-y-2">
              <h4 className="text-base font-bold text-[#737373] uppercase tracking-wider">
                Quy Tắc Tài Chính (VNĐ)
              </h4>
              <div className="p-3.5 bg-white border border-[#E5E2DA] rounded-xl space-y-2 text-sm">
                <div className="flex justify-between py-1 border-b border-gray-100">
                  <span className="text-[#737373]">Hình thức giảm:</span>
                  <span className="font-semibold text-[#222222]">
                    {promotion.discountType === 'PERCENTAGE' ? 'Theo % giá trị' : 'Số tiền cố định'}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-100">
                  <span className="text-[#737373]">Mức giảm:</span>
                  <span className="font-bold text-[#E46E2E]">{promotion.discountLabel}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-100">
                  <span className="text-[#737373]">Đơn tối thiểu:</span>
                  <span className="font-semibold text-[#222222]">
                    {promotion.minSpend || formatVND(promotion.minOrderValue)}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#737373]">Giảm tối đa:</span>
                  <span className="font-semibold text-[#222222]">
                    {promotion.maxCap || (promotion.maxDiscountAmount ? formatVND(promotion.maxDiscountAmount) : 'Không giới hạn')}
                  </span>
                </div>
              </div>
            </div>

            {/* Usage & Redemptions */}
            <div className="space-y-2">
              <h4 className="text-base font-bold text-[#737373] uppercase tracking-wider">
                Hiệu Suất Sử Dụng
              </h4>
              <div className="p-3.5 bg-white border border-[#E5E2DA] rounded-xl space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#737373]">Đã sử dụng</span>
                  <span className="font-bold text-[#222222]">
                    {used} / {limit} lượt ({pct}%)
                  </span>
                </div>
                <div className="w-full h-2 bg-[#E5E2DA] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#E46E2E] rounded-full transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex justify-between text-[13px] text-[#737373]">
                  <span>Giới hạn mỗi khách hàng:</span>
                  <span className="font-medium text-[#222222]">
                    {promotion.usageLimitPerUser || 1} lượt
                  </span>
                </div>
              </div>
            </div>

            {/* Target Products (If SHOP_PRODUCT) */}
            {promotion.scopeType === 'SHOP_PRODUCT' && (
              <div className="space-y-2">
                <h4 className="text-base font-bold text-[#737373] uppercase tracking-wider">
                  Sản Phẩm Áp Dụng ({promotion.targetProducts?.length || 0})
                </h4>
                <div className="p-2 border border-[#E5E2DA] rounded-xl bg-white max-h-48 overflow-y-auto divide-y divide-gray-100">
                  {!promotion.targetProducts || promotion.targetProducts.length === 0 ? (
                    <div className="p-3 text-center text-sm text-[#737373]">Chưa có sản phẩm liên kết</div>
                  ) : (
                    promotion.targetProducts.map((prod, idx) => (
                      <div key={prod.id || idx} className="p-2 flex items-center justify-between text-sm">
                        <span className="font-medium text-[#222222] truncate max-w-[200px]">
                          {prod.name}
                        </span>
                        {prod.price && (
                          <span className="text-[13px] font-semibold text-[#E46E2E]">
                            {formatVND(prod.price)}
                          </span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Dates & Validity */}
            <div className="p-3.5 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#737373]">Thời gian áp dụng:</span>
                <span className="font-semibold text-[#222222]">{promotion.dateRange}</span>
              </div>
              <div className="flex justify-between text-[13px]">
                <span className="text-[#737373]">Hiển thị công khai:</span>
                <span className="font-medium text-[#222222]">
                  {promotion.isPublic ? 'Có (Hiện trên Shop)' : 'Không (Mã bí mật)'}
                </span>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="p-4 border-t border-[#E5E2DA] bg-[#FAF9F5] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onDelete(promotion.id)
                onClose()
              }}
              className="px-3 py-2 text-base font-semibold text-red-600 hover:bg-red-50 border border-red-200 rounded-xl transition-colors cursor-pointer flex items-center gap-1"
            >
              <Icon name="delete" className="size-3.5" />
              <span>Xóa</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onToggleStatus(promotion.id, promotion.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE')
                }}
                className="px-3.5 py-2 text-base font-semibold text-[#5A5A5A] hover:text-[#222222] bg-white border border-[#E5E2DA] rounded-xl transition-colors cursor-pointer flex items-center gap-1"
              >
                <Icon name={promotion.status === 'ACTIVE' ? 'pause' : 'play_arrow'} className="size-3.5" />
                <span>{promotion.status === 'ACTIVE' ? 'Tạm Dừng' : 'Bật Lại'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose()
                  onEdit(promotion)
                }}
                className="px-4 py-2 text-base font-bold text-white bg-[#E46E2E] hover:bg-[#CE5E20] rounded-xl shadow-2xs transition-colors cursor-pointer flex items-center gap-1"
              >
                <Icon name="edit" className="size-3.5" />
                <span>Chỉnh Sửa</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
