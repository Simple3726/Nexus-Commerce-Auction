import { useState, useEffect, useMemo } from 'react'
import { fetchAdminCategories } from '../../../api/adminCategories'
import { formatVND } from '../../../utils/currency'
import { Button, Input, Label, Select, Textarea } from '../../ui'

const LISTING_TYPE_OPTIONS = [
  { value: 'fixed', label: 'Giá cố định' },
  { value: 'auction', label: 'Lô đấu giá' },
]

const SELLER_TIER_OPTIONS = [
  { value: 'Hạng 1', label: 'Hạng 1' },
  { value: 'Doanh nghiệp', label: 'Doanh nghiệp' },
  { value: 'Bảo chứng ký quỹ', label: 'Bảo chứng ký quỹ' },
  { value: 'Đối tác', label: 'Đối tác' },
  { value: 'Thủ công mỹ nghệ', label: 'Thủ công mỹ nghệ' },
  { value: 'Nhà sản xuất chính hãng', label: 'Nhà sản xuất chính hãng' },
]

export default function CreateProductModal({
  isOpen,
  onClose,
  onSave,
  initialCategory,
  productToEdit,
}) {
  const [categoryOptions, setCategoryOptions] = useState([])

  useEffect(() => {
    let isCancelled = false
    fetchAdminCategories()
      .then((cats) => {
        if (!isCancelled && Array.isArray(cats) && cats.length > 0) {
          const names = cats.map((c) => c.name).filter(Boolean)
          setCategoryOptions(Array.from(new Set(names)))
        }
      })
      .catch((err) => {
        console.warn('Failed to fetch categories for product modal:', err)
      })
    return () => {
      isCancelled = true
    }
  }, [])

  useEffect(() => {
    if (!isOpen) return undefined
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const [formData, setFormData] = useState(() => ({
    title: productToEdit?.title || '',
    sku: productToEdit?.sku || `SKU-${Math.floor(10000 + Math.random() * 90000)}`,
    category: productToEdit?.category || initialCategory || 'Điện tử & Âm thanh',
    type: productToEdit?.type || 'fixed',
    price: productToEdit?.price != null ? String(productToEdit.price) : '',
    stock: productToEdit?.stock != null ? String(productToEdit.stock) : '1',
    sellerName: productToEdit?.seller?.name || '',
    sellerHandle: productToEdit?.seller?.handle || '',
    sellerTier: productToEdit?.seller?.tier || 'Đối tác',
    image:
      productToEdit?.image ||
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=400&q=80',
    description: productToEdit?.description || '',
  }))

  const categorySelectOptions = useMemo(() => {
    const names = new Set(categoryOptions)
    if (formData.category) {
      names.add(formData.category)
    }
    return Array.from(names).map((catName) => ({ value: catName, label: catName }))
  }, [categoryOptions, formData.category])

  if (!isOpen) return null

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!formData.title.trim()) return

    const priceNum = parseFloat(formData.price) || 0
    const newProduct = {
      ...(productToEdit || {}),
      id: productToEdit?.id || `prod-${Date.now()}`,
      title: formData.title,
      sku: formData.sku,
      image: formData.image,
      seller: {
        ...(productToEdit?.seller || {}),
        name: formData.sellerName || 'Gian hàng trên sàn',
        handle: formData.sellerHandle || '@gian_hang',
        verified: true,
        tier: formData.sellerTier,
      },
      category: formData.category,
      price: priceNum,
      priceFormatted: formatVND(priceNum),
      priceSubText:
        formData.type === 'auction'
          ? (productToEdit?.lotLabel ? `Giá hiện tại • ${productToEdit.lotLabel}` : 'Giá khởi điểm • 1 lô')
          : `Còn ${formData.stock} trong kho`,
      status: productToEdit?.status || 'active',
      statusLabel: productToEdit?.statusLabel || 'ĐANG BÁN',
      type: formData.type,
      typeLabel: formData.type === 'auction' ? 'Đấu giá' : 'Giá cố định',
      stock: parseInt(formData.stock, 10) || 1,
      description: formData.description || 'Sản phẩm niêm yết chính hãng trên sàn',
    }

    onSave(newProduct, Boolean(productToEdit))
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 font-nimbus"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
      aria-modal="true"
      aria-labelledby="create-product-modal-title"
      role="dialog"
    >
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-visible animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-4 border-b border-[#E5E5E0] rounded-t-2xl flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E]" aria-hidden="true">
              {productToEdit ? 'edit_note' : 'add_circle'}
            </span>
            <h2
              id="create-product-modal-title"
              style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
              className="text-base font-bold text-[#222222]"
            >
              {productToEdit ? 'Chỉnh Sửa Sản Phẩm Trong Danh Mục' : 'Đăng Ký Sản Phẩm Mới'}
            </h2>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="w-8 h-8 text-[#525252] hover:text-[#222222] hover:bg-gray-100 rounded-lg"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <Label htmlFor="modal-product-title" className="mb-1">
              Tên sản phẩm *
            </Label>
            <Input
              id="modal-product-title"
              type="text"
              required
              placeholder="VD: Máy ảnh cơ Rangefinder 35mm cổ điển"
              value={formData.title}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, title: e.target.value }))
              }
              className="h-9 px-3.5 text-xs bg-[#FAF9F5] border-[#E5E5E0] rounded-lg text-[#222222]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="modal-product-sku" className="mb-1">
                Mã SKU
              </Label>
              <Input
                id="modal-product-sku"
                type="text"
                value={formData.sku}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, sku: e.target.value }))
                }
                className="h-9 px-3.5 text-xs font-mono bg-[#FAF9F5] border-[#E5E5E0] rounded-lg text-[#222222]"
              />
            </div>

            <div>
              <Label htmlFor="modal-product-category" className="mb-1">
                Danh mục
              </Label>
              <Select
                id="modal-product-category"
                ariaLabel="Chọn danh mục sản phẩm"
                size="sm"
                value={formData.category}
                onValueChange={(val) =>
                  setFormData((prev) => ({ ...prev, category: val }))
                }
                options={categorySelectOptions}
                triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] rounded-lg text-xs text-[#222222]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label htmlFor="modal-product-type" className="mb-1">
                Hình thức niêm yết
              </Label>
              <Select
                id="modal-product-type"
                ariaLabel="Chọn hình thức niêm yết"
                size="sm"
                value={formData.type}
                onValueChange={(val) =>
                  setFormData((prev) => ({ ...prev, type: val }))
                }
                options={LISTING_TYPE_OPTIONS}
                searchable={false}
                triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] rounded-lg text-xs text-[#222222]"
              />
            </div>

            <div>
              <Label htmlFor="modal-product-price" className="mb-1">
                Giá bán / Khởi điểm (VNĐ) *
              </Label>
              <Input
                id="modal-product-price"
                type="number"
                step="1000"
                required
                placeholder="3500000"
                value={formData.price}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, price: e.target.value }))
                }
                className="h-9 px-3.5 text-xs font-mono bg-[#FAF9F5] border-[#E5E5E0] rounded-lg text-[#222222]"
              />
            </div>

            <div>
              <Label htmlFor="modal-product-stock" className="mb-1">
                Tồn kho / Số lượng
              </Label>
              <Input
                id="modal-product-stock"
                type="number"
                min="0"
                value={formData.stock}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, stock: e.target.value }))
                }
                className="h-9 px-3.5 text-xs bg-[#FAF9F5] border-[#E5E5E0] rounded-lg text-[#222222]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="modal-seller-name" className="mb-1">
                Tên gian hàng
              </Label>
              <Input
                id="modal-seller-name"
                type="text"
                placeholder="Nhập tên gian hàng"
                value={formData.sellerName}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    sellerName: e.target.value,
                  }))
                }
                className="h-9 px-3.5 text-xs bg-[#FAF9F5] border-[#E5E5E0] rounded-lg text-[#222222]"
              />
            </div>

            <div>
              <Label htmlFor="modal-seller-tier" className="mb-1">
                Hạng đối tác
              </Label>
              <Select
                id="modal-seller-tier"
                ariaLabel="Chọn hạng đối tác"
                size="sm"
                value={formData.sellerTier}
                onValueChange={(val) =>
                  setFormData((prev) => ({
                    ...prev,
                    sellerTier: val,
                  }))
                }
                options={SELLER_TIER_OPTIONS}
                searchable={false}
                triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] rounded-lg text-xs text-[#222222]"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="modal-product-description" className="mb-1">
              Mô tả / Ghi chú thẩm định
            </Label>
            <Textarea
              id="modal-product-description"
              rows={2}
              placeholder="Bổ sung thông số kỹ thuật, chứng nhận xuất xứ hoặc điều kiện bảo chứng ký quỹ..."
              value={formData.description}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  description: e.target.value,
                }))
              }
              className="px-3.5 py-2 text-xs bg-[#FAF9F5] border-[#E5E5E0] rounded-lg text-[#222222] resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E5E5E0]">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="rounded-lg text-xs font-medium text-[#434343] hover:text-[#222222]"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="brand"
              size="sm"
              className="rounded-lg px-5 gap-1.5 text-xs font-semibold"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">save</span>
              <span>{productToEdit ? 'Lưu Thay Đổi' : 'Lưu Sản Phẩm'}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
