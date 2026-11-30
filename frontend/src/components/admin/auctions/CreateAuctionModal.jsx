import { useState, useRef, useEffect, useMemo } from 'react'
import { formatVND } from '../../../utils/currency'
import { uploadProductImages } from '../../../api/media'
import { getCategories } from '../../../api/catalog'
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
} from '../../ui'

const CATEGORY_OPTIONS = [
  { value: 'Đồng hồ sưu tầm', label: 'Đồng hồ sưu tầm' },
  { value: 'Túi xách xa xỉ', label: 'Túi xách xa xỉ' },
  { value: 'Tranh & Điêu khắc', label: 'Tranh & Điêu khắc' },
  { value: 'Trang sức & Kim cương', label: 'Trang sức & Kim cương' },
  { value: 'Rượu vang quý', label: 'Rượu vang quý' },
]

const DURATION_OPTIONS = [
  { value: '24', label: '24 giờ (1 ngày)' },
  { value: '48', label: '48 giờ (2 ngày)' },
  { value: '72', label: '72 giờ (3 ngày)' },
  { value: '168', label: '7 ngày (1 tuần)' },
]

function generateFriendlySku(category = 'AUC') {
  const catPrefix = String(category || 'AUC')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 3)
    .toUpperCase() || 'AUC'
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase()
  const time = Date.now().toString(36).slice(-3).toUpperCase()
  return `SKU-${catPrefix}-${rand}${time}`
}

export default function CreateAuctionModal({
  isOpen,
  onClose,
  onSave,
  onSaveAuction,
  isSubmitting = false,
}) {
  const [formData, setFormData] = useState({
    title: '',
    sku: generateFriendlySku('Đồng hồ sưu tầm'),
    category: 'Đồng hồ sưu tầm',
    startPrice: '',
    reservePrice: '',
    durationHours: '48',
    sellerName: '',
    sellerId: '',
    sellerBadge: 'Đã xác minh',
    image: '',
  })

  const [imageFileName, setImageFileName] = useState(null)
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [isDraggingOver, setIsDraggingOver] = useState(false)
  const [globalCategories, setGlobalCategories] = useState([])
  const fileInputRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return undefined
    let active = true
    getCategories({ scope: 'GLOBAL', size: 200 })
      .then((res) => {
        if (!active) return
        const rawList = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []
        const flattened = []
        const seen = new Set()
        const pushItem = (item) => {
          const name = String(item?.name || '').trim()
          if (!name || seen.has(name.toLowerCase())) return
          seen.add(name.toLowerCase())
          flattened.push({ value: name, label: name })
          if (Array.isArray(item?.children)) {
            item.children.forEach(pushItem)
          }
        }
        rawList.forEach(pushItem)
        if (flattened.length > 0) {
          setGlobalCategories(flattened)
        }
      })
      .catch(() => {
        // Fallback to CATEGORY_OPTIONS
      })
    return () => {
      active = false
    }
  }, [isOpen])

  const categoryOptions = useMemo(() => {
    const base = globalCategories.length > 0 ? globalCategories : CATEGORY_OPTIONS
    if (formData.category && !base.some((opt) => opt.value === formData.category)) {
      return [{ value: formData.category, label: formData.category }, ...base]
    }
    return base
  }, [globalCategories, formData.category])

  if (!isOpen) return null

  const handleRegenerateSku = () => {
    setFormData((prev) => ({
      ...prev,
      sku: generateFriendlySku(prev.category),
    }))
  }

  const handleFileSelect = async (file) => {
    if (!file || !file.type.startsWith('image/')) return

    setImageFileName(file.name)
    const reader = new FileReader()
    reader.onload = (e) => {
      setFormData((prev) => ({ ...prev, image: e.target?.result || '' }))
    }
    reader.readAsDataURL(file)

    setIsUploadingImage(true)
    try {
      const uploaded = await uploadProductImages([file])
      const first = Array.isArray(uploaded) ? uploaded[0] : null
      if (first?.url && !first.isLocalFallback && !first.url.startsWith('blob:') && !first.url.startsWith('data:')) {
        setFormData((prev) => ({ ...prev, image: first.url }))
      } else {
        setFormData((prev) => ({ ...prev, image: '' }))
        setImageFileName('')
      }
    } catch (err) {
      console.warn('Media upload notice:', err)
      setFormData((prev) => ({ ...prev, image: '' }))
      setImageFileName('')
    } finally {
      setIsUploadingImage(false)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDraggingOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) handleFileSelect(file)
  }

  const handleRemoveImage = () => {
    setFormData((prev) => ({ ...prev, image: '' }))
    setImageFileName(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!formData.title.trim()) return

    const startNum = parseFloat(formData.startPrice) || 0
    const reserveNum = parseFloat(formData.reservePrice) || 0
    const fallbackImage =
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=400&q=80'

    const newAuction = {
      id: `auc-${Date.now()}`,
      code: `#AUC-${Math.floor(1000 + Math.random() * 9000)}`,
      sku: formData.sku || generateFriendlySku(formData.category),
      title: formData.title,
      image: formData.image || fallbackImage,
      category: formData.category,
      seller: {
        name: formData.sellerName || 'Gian hàng trên sàn',
        id: formData.sellerId || '#USR-0000',
        badge: formData.sellerBadge,
        score: '100%',
      },
      currentBid: startNum,
      currentBidFormatted: formatVND(startNum),
      bidCount: 0,
      startPriceFormatted: formatVND(startNum),
      reserveStatus:
        reserveNum > 0 ? `Giá sàn: ${formatVND(reserveNum)}` : 'Không đặt giá sàn',
      reserveMet: false,
      timeStatus: `Kết thúc sau ${formData.durationHours} giờ`,
      timeIcon: 'timer',
      timeIconColor: 'text-amber-600',
      dateRange: 'Bắt đầu hôm nay',
      status: 'LIVE',
      statusLabel: 'ĐANG DIỄN RA',
      bidHistory: [],
    }

    const saveFn = onSaveAuction || onSave
    if (saveFn) saveFn(newAuction)
    onClose()
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="font-nimbus max-w-lg max-h-[90vh] flex flex-col bg-white rounded-2xl border-[#E5E5E0] p-0 overflow-hidden gap-0">
        <DialogHeader className="px-6 py-4 border-b border-[#E5E5E0] bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E]" aria-hidden="true">
              gavel
            </span>
            <DialogTitle className="text-base font-bold text-[#222222]">
              Tạo Lô Đấu Giá Mới
            </DialogTitle>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          <div>
            <Label htmlFor="create-auction-title" className="block text-xs font-semibold text-[#222222] mb-1">
              Tên lô đấu giá *
            </Label>
            <Input
              id="create-auction-title"
              type="text"
              required
              placeholder="VD: Đồng hồ cơ Chronograph cổ điển năm 1968"
              value={formData.title}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, title: e.target.value }))
              }
              className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border-[#E5E5E0] rounded-lg focus-visible:border-[#222222] text-[#222222]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <Label htmlFor="create-auction-sku" className="block text-xs font-semibold text-[#222222]">
                  Mã SKU (Tự động sinh) *
                </Label>
                <button
                  type="button"
                  onClick={handleRegenerateSku}
                  className="text-[11px] text-[#E46E2E] hover:underline flex items-center gap-0.5 cursor-pointer font-medium"
                >
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">refresh</span>
                  Đổi mã
                </button>
              </div>
              <div className="relative">
                <Input
                  id="create-auction-sku"
                  type="text"
                  required
                  placeholder="SKU tự động..."
                  value={formData.sku}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, sku: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 pr-14 text-xs font-mono bg-orange-50/30 border-[#E5E5E0] rounded-lg focus-visible:border-[#E46E2E] text-[#222222]"
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] uppercase font-bold text-amber-800 bg-amber-100/90 px-1.5 py-0.5 rounded border border-amber-200">
                  TỰ SINH
                </span>
              </div>
            </div>
            <div>
              <Label className="block text-xs font-semibold text-[#222222] mb-1">
                Danh mục
              </Label>
              <Select
                value={formData.category}
                onValueChange={(nextCat) =>
                  setFormData((prev) => ({
                    ...prev,
                    category: nextCat,
                    sku: generateFriendlySku(nextCat),
                  }))
                }
                searchable={true}
                searchPlaceholder="Tìm nhanh danh mục..."
                size="sm"
                ariaLabel="Danh mục lô đấu giá"
                options={categoryOptions}
                className="w-full bg-[#FAF9F5] border-[#E5E5E0] rounded-lg text-xs text-[#222222]"
              />
            </div>
          </div>

          {/* Import hình ảnh */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <Label className="block text-xs font-semibold text-[#222222]">
                Hình ảnh lô đấu giá
              </Label>
              <span className="text-[11px] text-gray-500">
                Hỗ trợ PNG, JPG, WEBP
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              aria-label="Tải ảnh lô đấu giá"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) handleFileSelect(file)
              }}
              className="hidden"
            />

            {formData.image ? (
              <div className="border border-[#E5E5E0] rounded-xl p-3 bg-[#FAF9F5] flex items-center gap-3">
                <img
                  src={formData.image}
                  alt="Xem trước"
                  className="w-14 h-14 object-cover rounded-lg border border-[#E5E5E0] bg-white shadow-xs"
                  loading="lazy"
                  decoding="async"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-[#222222] truncate">
                    {imageFileName || 'Ảnh lô đấu giá'}
                  </p>
                  <p className="text-[11px] text-emerald-700 flex items-center gap-1 mt-0.5">
                    <span className="material-symbols-outlined text-[13px] text-emerald-600" aria-hidden="true">check_circle</span>
                    {isUploadingImage ? 'Đang đồng bộ...' : 'Đã nhập ảnh thành công'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs font-semibold text-[#222222] bg-white border-[#E5E5E0] rounded-lg hover:bg-gray-100"
                  >
                    Đổi ảnh
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={handleRemoveImage}
                    aria-label="Xóa ảnh lô đấu giá"
                    className="text-rose-600 hover:bg-rose-50 rounded-lg"
                    title="Xóa ảnh"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">delete</span>
                  </Button>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    fileInputRef.current?.click()
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault()
                  setIsDraggingOver(true)
                }}
                onDragLeave={(e) => {
                  e.preventDefault()
                  setIsDraggingOver(false)
                }}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-1.5 ${
                  isDraggingOver
                    ? 'border-[#E46E2E] bg-orange-50/50'
                    : 'border-[#E5E5E0] hover:border-[#E46E2E] bg-[#FAF9F5] hover:bg-orange-50/20'
                }`}
              >
                <span className="material-symbols-outlined text-[28px] text-[#E46E2E]" aria-hidden="true">
                  cloud_upload
                </span>
                <p className="text-xs font-semibold text-[#222222]">
                  Nhấp để tải ảnh lên hoặc kéo thả vào đây
                </p>
                <p className="text-[10px] text-gray-500">
                  Tệp ảnh được lưu trữ tự động trên hệ thống
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="create-auction-start-price" className="block text-xs font-semibold text-[#222222] mb-1">
                Giá khởi điểm (VNĐ) *
              </Label>
              <Input
                id="create-auction-start-price"
                type="number"
                required
                min="0"
                step="1000"
                placeholder="VD: 50000000"
                value={formData.startPrice}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, startPrice: e.target.value }))
                }
                className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border-[#E5E5E0] rounded-lg focus-visible:border-[#222222] text-[#222222]"
              />
            </div>
            <div>
              <Label htmlFor="create-auction-reserve-price" className="block text-xs font-semibold text-[#222222] mb-1">
                Giá sàn / Reserve Price (VNĐ)
              </Label>
              <Input
                id="create-auction-reserve-price"
                type="number"
                min="0"
                step="1000"
                placeholder="VD: 70000000"
                value={formData.reservePrice}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    reservePrice: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border-[#E5E5E0] rounded-lg focus-visible:border-[#222222] text-[#222222]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="block text-xs font-semibold text-[#222222] mb-1">
                Thời lượng diễn ra
              </Label>
              <Select
                value={formData.durationHours}
                onValueChange={(nextVal) =>
                  setFormData((prev) => ({
                    ...prev,
                    durationHours: nextVal,
                  }))
                }
                searchable={false}
                size="sm"
                ariaLabel="Thời lượng diễn ra phiên đấu giá"
                options={DURATION_OPTIONS}
                className="w-full bg-[#FAF9F5] border-[#E5E5E0] rounded-lg text-xs text-[#222222]"
              />
            </div>
            <div>
              <Label htmlFor="create-auction-seller" className="block text-xs font-semibold text-[#222222] mb-1">
                Gian hàng chủ sở hữu
              </Label>
              <Input
                id="create-auction-seller"
                type="text"
                placeholder="VD: Heritage Fine Timepieces"
                value={formData.sellerName}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    sellerName: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border-[#E5E5E0] rounded-lg focus-visible:border-[#222222] text-[#222222]"
              />
            </div>
          </div>

          <DialogFooter className="pt-2 border-t border-[#E5E5E0]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              className="text-xs font-semibold text-[#555555] hover:text-[#222222] bg-[#FAF9F5] hover:bg-gray-100 border-[#E5E5E0]"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="brand"
              size="sm"
              disabled={isSubmitting}
              className="text-xs font-bold text-white bg-[#E46E2E] hover:bg-[#d05d1d] shadow-sm"
            >
              {isSubmitting ? 'Đang tạo...' : 'Tạo Phiên Đấu Giá'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
