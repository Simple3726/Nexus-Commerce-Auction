import { useState, useEffect } from 'react'
import { fetchAdminCategories } from '../../../api/adminCategories'
import { formatVND } from '../../../utils/currency'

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
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
    >
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E]">
              {productToEdit ? 'edit_note' : 'add_circle'}
            </span>
            <h2 className="text-base font-bold text-[#222222]">
              {productToEdit ? 'Chỉnh Sửa Sản Phẩm Trong Danh Mục' : 'Đăng Ký Sản Phẩm Mới'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1">
              Tên sản phẩm *
            </label>
            <input
              type="text"
              required
              placeholder="VD: Máy ảnh cơ Rangefinder 35mm cổ điển"
              value={formData.title}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, title: e.target.value }))
              }
              className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Mã SKU
              </label>
              <input
                type="text"
                value={formData.sku}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, sku: e.target.value }))
                }
                className="w-full px-3.5 py-2 text-xs font-mono bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Danh mục
              </label>
              <select
                value={formData.category}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, category: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              >
                {formData.category && !categoryOptions.includes(formData.category) && (
                  <option value={formData.category}>{formData.category}</option>
                )}
                {categoryOptions.map((catName) => (
                  <option key={catName} value={catName}>
                    {catName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Hình thức niêm yết
              </label>
              <select
                value={formData.type}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, type: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              >
                <option value="fixed">Giá cố định</option>
                <option value="auction">Lô đấu giá</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Giá bán / Khởi điểm (VNĐ) *
              </label>
              <input
                type="number"
                step="1000"
                required
                placeholder="3500000"
                value={formData.price}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, price: e.target.value }))
                }
                className="w-full px-3.5 py-2 text-xs font-mono bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Tồn kho / Số lượng
              </label>
              <input
                type="number"
                min="0"
                value={formData.stock}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, stock: e.target.value }))
                }
                className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Tên gian hàng
              </label>
              <input
                type="text"
                placeholder="Nhập tên gian hàng"
                value={formData.sellerName}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    sellerName: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Hạng đối tác
              </label>
              <select
                value={formData.sellerTier}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    sellerTier: e.target.value,
                  }))
                }
                className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              >
                <option>Hạng 1</option>
                <option>Doanh nghiệp</option>
                <option>Bảo chứng ký quỹ</option>
                <option>Đối tác</option>
                <option>Thủ công mỹ nghệ</option>
                <option>Nhà sản xuất chính hãng</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1">
              Mô tả / Ghi chú thẩm định
            </label>
            <textarea
              rows={2}
              placeholder="Bổ sung thông số kỹ thuật, chứng nhận xuất xứ hoặc điều kiện bảo chứng ký quỹ..."
              value={formData.description}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  description: e.target.value,
                }))
              }
              className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222] resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E5E5E0]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-[#434343] hover:text-[#222222] hover:bg-gray-100 transition-colors cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#E46E2E] hover:bg-[#d46123] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">save</span>
              {productToEdit ? 'Lưu Thay Đổi' : 'Lưu Sản Phẩm'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
