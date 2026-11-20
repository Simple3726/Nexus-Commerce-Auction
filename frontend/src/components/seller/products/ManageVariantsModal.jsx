import { useState, useEffect } from 'react'
import Icon from '../../common/Icon'
import { formatVND, formatPriceInput, parsePriceTyping } from '../../../utils/currency'
import {
  getProductVariants,
  getFulfillmentInventory,
  createProductVariant,
  updateProductVariant,
  deleteProductVariant,
  isUuid,
} from '../../../api/seller/products'
import { adjustInventoryStock } from '../../../api/seller/inventory'

export function ManageVariantsModal({ isOpen, product, onClose, onVariantUpdated }) {
  const [variants, setVariants] = useState([])
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState(null)
  const [successMessage, setSuccessMessage] = useState(null)

  // New variant form state
  const [showAddForm, setShowAddForm] = useState(false)
  const [newSku, setNewSku] = useState('')
  const [newName, setNewName] = useState('')
  const [newPrice, setNewPrice] = useState('')
  const [newStock, setNewStock] = useState('')
  const [newAttrValue, setNewAttrValue] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Inline edit price state
  const [editingPriceId, setEditingPriceId] = useState(null)
  const [editingPriceVal, setEditingPriceVal] = useState('')

  // Inline edit stock state
  const [editingStockId, setEditingStockId] = useState(null)
  const [editingStockVal, setEditingStockVal] = useState('')
  const [copiedSku, setCopiedSku] = useState(null)

  useEffect(() => {
    if (!isOpen || !product?.id) return

    let cancelled = false

    const fetchVariants = async () => {
      setErrorMessage(null)
      setSuccessMessage(null)

      // Seed from product.variants if present
      if (Array.isArray(product.variants) && product.variants.length > 0) {
        setVariants(product.variants)
      }

      setLoading(true)
      try {
        const data = await getProductVariants(product.id)
        if (!cancelled) {
          if (Array.isArray(data) && data.length > 0) {
            const liveInvResults = await Promise.allSettled(
              data.map((v) =>
                v.id ? getFulfillmentInventory(v.id) : Promise.resolve(null)
              )
            )
            if (cancelled) return
            const syncedData = data.map((v, idx) => {
              const res = liveInvResults[idx]
              const qty =
                res?.status === 'fulfilled' && res.value
                  ? res.value.quantity_available ?? res.value.quantityAvailable
                  : undefined
              if (qty !== undefined && qty !== null && !isNaN(Number(qty))) {
                const liveQty = Math.max(0, Number(qty))
                return { ...v, stock: liveQty, initialStock: liveQty, quantityAvailable: liveQty }
              }
              return v
            })
            setVariants(syncedData)
          } else if (Array.isArray(product.variants) && product.variants.length > 0) {
            setVariants(product.variants)
          } else {
            // Default initial variant from product
            setVariants([
              {
                id: `var-${product.id}-default`,
                sku: product.sku || `NX-${product.id.slice(0, 8).toUpperCase()}`,
                variantName: 'Standard Edition',
                price: product.displayPrice || 0,
                stock: product.stock || 10,
                status: product.status || 'ACTIVE',
                attributes: [{ name: 'Option', value: 'Standard' }],
              },
            ])
          }
        }
      } catch (err) {
        console.warn('Failed to load variants in modal:', err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchVariants()

    return () => {
      cancelled = true
    }
  }, [isOpen, product])

  if (!isOpen || !product) return null

  const showSuccess = (msg) => {
    setSuccessMessage(msg)
    setTimeout(() => setSuccessMessage(null), 3000)
  }

  const showError = (msg) => {
    setErrorMessage(msg)
    setTimeout(() => setErrorMessage(null), 3500)
  }

  // Handle Add New Variant
  const handleAddVariant = async (e) => {
    e.preventDefault()
    if (!newSku.trim()) {
      showError('Vui lòng nhập mã SKU cho biến thể mới!')
      return
    }
    if (!newName.trim()) {
      showError('Vui lòng nhập Tên biến thể!')
      return
    }
    const cleanedDigits = String(newPrice).replace(/\D/g, '')
    const parsedPrice = parseInt(cleanedDigits, 10)
    if (!cleanedDigits || isNaN(parsedPrice) || parsedPrice < 0) {
      showError('Vui lòng nhập Giá bán hợp lệ!')
      return
    }

    // Check duplicate SKU
    const targetSku = newSku.trim().toUpperCase()
    if (variants.some((v) => (v.sku || '').toUpperCase() === targetSku)) {
      showError(`Mã SKU "${targetSku}" đã tồn tại! Vui lòng chọn mã SKU khác.`)
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        sku: newSku.trim(),
        variantName: newName.trim(),
        variant_name: newName.trim(),
        price: parsedPrice,
        stock: parseInt(newStock, 10) || 0,
        initialStock: parseInt(newStock, 10) || 0,
        status: 'ACTIVE',
        attributes: newAttrValue.trim()
          ? [{ name: 'Option', value: newAttrValue.trim() }]
          : [],
      }

      const res = await createProductVariant(product.id, payload)
      const added = res?.data || res || { ...payload, id: `var-${Date.now()}` }
      if (added?.id && isUuid(added.id)) {
        try {
          await adjustInventoryStock({
            skuId: added.id,
            newStock: payload.initialStock,
            reason: 'Khởi tạo tồn kho biến thể mới',
          })
        } catch (invErr) {
          console.warn('Failed to initialize fulfillment inventory for new variant:', invErr?.message || invErr)
        }
      }

      setVariants((prev) => [...prev, added])
      showSuccess(`Đã thêm biến thể "${newName.trim()}" thành công!`)
      setShowAddForm(false)
      setNewSku('')
      setNewName('')
      setNewPrice('')
      setNewStock('')
      setNewAttrValue('')

      if (onVariantUpdated) onVariantUpdated()
    } catch (err) {
      showError(`Không thể thêm biến thể: ${err?.message || 'Lỗi lưu dữ liệu'}`)
    } finally {
      setSubmitting(false)
    }
  }

  // Toggle Variant Status (ACTIVE / INACTIVE)
  const handleToggleStatus = async (variantId, currentStatus) => {
    const nextStatus = currentStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'

    // Optimistic UI update
    setVariants((prev) =>
      prev.map((v) => (v.id === variantId ? { ...v, status: nextStatus } : v))
    )

    try {
      await updateProductVariant(product.id, variantId, { status: nextStatus })
      showSuccess(`Đã cập nhật trạng thái sang ${nextStatus === 'ACTIVE' ? 'Đang bán' : 'Ngừng bán'}`)
      if (onVariantUpdated) onVariantUpdated()
    } catch (err) {
      // Revert on error
      setVariants((prev) =>
        prev.map((v) => (v.id === variantId ? { ...v, status: currentStatus } : v))
      )
      showError(`Cập nhật trạng thái thất bại: ${err?.message || 'Lỗi máy chủ'}`)
    }
  }

  // Save Inline Price
  const handleSavePrice = async (variantId) => {
    const cleanedDigits = String(editingPriceVal).replace(/\D/g, '')
    const parsed = parseInt(cleanedDigits, 10)
    if (!cleanedDigits || isNaN(parsed) || parsed < 0) {
      showError('Giá bán phải là số lớn hơn hoặc bằng 0!')
      return
    }

    const previousVariant = variants.find((v) => v.id === variantId)
    const prevPrice = previousVariant?.price

    setVariants((prev) =>
      prev.map((v) => (v.id === variantId ? { ...v, price: parsed } : v))
    )
    setEditingPriceId(null)

    try {
      await updateProductVariant(product.id, variantId, { price: parsed })
      showSuccess('Đã cập nhật giá biến thể thành công!')
      if (onVariantUpdated) onVariantUpdated()
    } catch (err) {
      setVariants((prev) =>
        prev.map((v) => (v.id === variantId ? { ...v, price: prevPrice } : v))
      )
      showError(`Cập nhật giá thất bại: ${err?.message || 'Không thể lưu giá mới'}`)
    }
  }

  // Save Inline Stock
  const handleSaveStock = async (variantId) => {
    const cleanedDigits = String(editingStockVal).replace(/\D/g, '')
    const parsed = parseInt(cleanedDigits, 10)
    if (!cleanedDigits || isNaN(parsed) || parsed < 0) {
      showError('Stock must be a non-negative number!')
      return
    }

    const previousVariant = variants.find((v) => v.id === variantId)
    const prevStock = previousVariant?.stock ?? previousVariant?.initialStock

    setVariants((prev) =>
      prev.map((v) => (v.id === variantId ? { ...v, stock: parsed, initialStock: parsed } : v))
    )
    setEditingStockId(null)

    try {
      await updateProductVariant(product.id, variantId, { initialStock: parsed })
      if (isUuid(variantId)) {
        await adjustInventoryStock({
          skuId: variantId,
          newStock: parsed,
          reason: 'Cập nhật tồn kho từ quản lý biến thể',
        })
      }
      showSuccess('Đã cập nhật số lượng tồn kho thành công!')
      if (onVariantUpdated) onVariantUpdated()
    } catch (err) {
      setVariants((prev) =>
        prev.map((v) => (v.id === variantId ? { ...v, stock: prevStock, initialStock: prevStock } : v))
      )
      showError(`Failed to update stock: ${err?.message || 'Could not save stock'}`)
    }
  }

  // Delete Variant
  const handleDeleteVariant = async (variantId, variantName) => {
    let ok = true
    if (window.nexusConfirm) {
      ok = await window.nexusConfirm({
        title: 'Xóa biến thể',
        message: `Bạn có chắc chắn muốn xóa biến thể "${variantName}" không?`,
        confirmText: 'Xóa biến thể',
        variant: 'danger',
      })
    } else if (typeof window !== 'undefined' && window.confirm) {
      ok = window.confirm(`Bạn có chắc chắn muốn xóa biến thể "${variantName}" không?`)
    }
    if (!ok) {
      return
    }

    const prevList = [...variants]
    setVariants((prev) => prev.filter((v) => v.id !== variantId))

    try {
      await deleteProductVariant(product.id, variantId)
      showSuccess(`Đã xóa biến thể "${variantName}" thành công`)
      if (onVariantUpdated) onVariantUpdated()
    } catch (err) {
      setVariants(prevList)
      showError(`Xóa biến thể thất bại: ${err?.message || 'Không thể xóa'}`)
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="relative bg-white rounded-2xl border border-[#E5E2DA] max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl animate-in fade-in duration-200 overflow-hidden">
        {/* Modal Header */}
        <div className="p-5 border-b border-[#E5E2DA] flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-orange-100 border border-orange-200 flex items-center justify-center text-[#E46E2E] shrink-0">
              <Icon name="tune" className="size-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-[#222222] truncate">
                  Quản lý biến thể sản phẩm
                </h3>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-orange-50 text-[#E46E2E] border border-orange-200 shrink-0">
                  {variants.length} biến thể
                </span>
              </div>
              <p className="text-xs text-[#737373] truncate mt-1 flex items-center gap-1.5 flex-wrap">
                <span>Sản phẩm:</span>
                <span className="font-semibold text-[#222222]">{product.name}</span>
                <span className="text-[#CCCCCC]">•</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-stone-100 border border-stone-200 text-stone-700 font-mono text-[11px] font-bold">
                  <Icon name="tag" className="size-3 text-stone-400" />
                  {product.sku}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#737373] hover:text-[#222222] hover:bg-[#E5E2DA]/60 rounded-lg transition-colors cursor-pointer"
          >
            <Icon name="close" className="size-5" />
          </button>
        </div>

        {/* Alerts */}
        {successMessage && (
          <div className="mx-6 mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-xs text-emerald-800 font-medium animate-in fade-in">
            <Icon name="check_circle" className="size-4 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs text-red-800 font-medium animate-in fade-in">
            <Icon name="error" className="size-4 text-red-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Top Action & Sub-heading */}
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-[#222222]">Danh sách biến thể</h4>
              <p className="text-xs text-[#737373] mt-0.5">
                Chuyển đổi trạng thái bán, chỉnh sửa nhanh giá bán hoặc thêm biến thể mới
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#E46E2E] hover:bg-[#d05d1f] text-white rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer"
            >
              <Icon name={showAddForm ? 'close' : 'add'} className="size-4" />
              <span>{showAddForm ? 'Đóng biểu mẫu' : 'Thêm biến thể mới'}</span>
            </button>
          </div>

          {/* Collapsible Add New Variant Form */}
          {showAddForm && (
            <form
              onSubmit={handleAddVariant}
              className="p-4 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl space-y-3 animate-in fade-in duration-150"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[#E5E2DA]">
                <span className="text-xs font-bold text-[#222222] flex items-center gap-1.5">
                  <Icon name="add_circle" className="size-4 text-[#E46E2E]" />
                  Thông tin biến thể mới
                </span>
                <span className="text-[11px] text-[#737373]">API: POST /api/v1/products/{product.id}/variants</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* SKU */}
                <div>
                  <label className="block text-[11px] font-semibold text-[#222222] mb-1">
                    Mã SKU <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: NX-VAR-NEW"
                    value={newSku}
                    onChange={(e) => setNewSku(e.target.value)}
                    className="w-full text-xs font-mono uppercase bg-white border border-[#E5E2DA] rounded-lg px-2.5 py-1.5 outline-none focus:border-[#E46E2E]"
                  />
                </div>

                {/* Variant Name */}
                <div>
                  <label className="block text-[11px] font-semibold text-[#222222] mb-1">
                    Tên biến thể <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: Bạc - 128GB"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="w-full text-xs bg-white border border-[#E5E2DA] rounded-lg px-2.5 py-1.5 outline-none focus:border-[#E46E2E]"
                  />
                </div>

                {/* Price */}
                <div>
                  <label className="block text-[11px] font-semibold text-[#222222] mb-1">
                    Giá bán (VNĐ) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: 4.650.000"
                    value={newPrice}
                    onChange={(e) => {
                      const { displayStr } = parsePriceTyping(e.target.value, 'VND')
                      setNewPrice(displayStr)
                    }}
                    className="w-full text-xs font-semibold bg-white border border-[#E5E2DA] rounded-lg px-2.5 py-1.5 outline-none focus:border-[#E46E2E]"
                  />
                </div>

                {/* Initial Stock */}
                <div>
                  <label className="block text-[11px] font-semibold text-[#222222] mb-1">
                    Tồn kho ban đầu <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    placeholder="0"
                    value={newStock}
                    onChange={(e) => setNewStock(e.target.value)}
                    className="w-full text-xs font-semibold bg-white border border-[#E5E2DA] rounded-lg px-2.5 py-1.5 outline-none focus:border-[#E46E2E]"
                  />
                </div>
              </div>

              {/* Attribute text */}
              <div>
                <label className="block text-[11px] font-semibold text-[#222222] mb-1">
                  Thuộc tính / Tùy chọn (Màu sắc, Dung lượng, Kích cỡ...)
                </label>
                <input
                  type="text"
                  placeholder="VD: Bạc, 128GB"
                  value={newAttrValue}
                  onChange={(e) => setNewAttrValue(e.target.value)}
                  className="w-full text-xs bg-white border border-[#E5E2DA] rounded-lg px-2.5 py-1.5 outline-none focus:border-[#E46E2E]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-3 py-1.5 text-xs text-[#737373] hover:text-[#222222] hover:bg-neutral-200 rounded-lg transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-[#E46E2E] hover:bg-[#d05d1f] text-white text-xs font-bold rounded-lg shadow-xs transition-all cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Đang lưu...' : 'Lưu biến thể mới'}
                </button>
              </div>
            </form>
          )}

          {/* Variants Table */}
          <div className="border border-[#E5E2DA] rounded-xl shadow-2xs overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse table-auto">
              <thead>
                <tr className="bg-[#F8F7F3] border-b border-[#E5E2DA] text-[11px] font-bold text-[#555555] uppercase tracking-wider">
                  <th className="py-2.5 px-3 whitespace-nowrap w-[205px]">Mã SKU</th>
                  <th className="py-2.5 px-3 min-w-[170px]">Tên biến thể &amp; Thuộc tính</th>
                  <th className="py-2.5 px-3 whitespace-nowrap w-[130px]">Giá bán (VNĐ)</th>
                  <th className="py-2.5 px-3 whitespace-nowrap w-[105px]">Tồn kho</th>
                  <th className="py-2.5 px-3 whitespace-nowrap w-[110px] text-center">Trạng thái</th>
                  <th className="py-2.5 px-3 whitespace-nowrap w-[60px] text-center">Thao tác</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#EFECE6] bg-white">
                {loading ? (
                  <tr>
                    <td colSpan="6" className="py-8 text-center text-xs text-[#737373]">
                      Đang tải danh sách biến thể...
                    </td>
                  </tr>
                ) : variants.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="py-8 text-center text-xs text-[#737373]">
                      Chưa có biến thể nào được thiết lập cho sản phẩm này.
                    </td>
                  </tr>
                ) : (
                  variants.map((v) => {
                    const isEditingPrice = editingPriceId === v.id
                    const isEditingStock = editingStockId === v.id
                    const attrText = (v.attributes || [])
                      .map((a) => (a.name ? `${a.name}: ${a.value}` : a.value))
                      .filter(Boolean)
                      .join(' • ')

                    return (
                      <tr key={v.id || v.sku} className="hover:bg-[#FAF9F5]/70 transition-colors">
                        {/* SKU */}
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F5F3EC] hover:bg-[#ECE8DD] border border-[#DED9CC] text-[#222222] font-mono text-[11px] font-bold shadow-2xs transition group/msku">
                            <Icon name="tag" className="size-3 text-stone-500 shrink-0" />
                            <span className="select-all tracking-tight">{v.sku}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                if (navigator.clipboard?.writeText) {
                                  navigator.clipboard.writeText(v.sku).catch(() => {})
                                }
                                setCopiedSku(v.sku)
                                setTimeout(() => setCopiedSku((prev) => (prev === v.sku ? null : prev)), 2000)
                              }}
                              className="opacity-50 group-hover/msku:opacity-100 hover:text-[#E46E2E] transition cursor-pointer p-0.5 ml-0.5"
                              title={copiedSku === v.sku ? 'Đã sao chép!' : 'Sao chép mã SKU'}
                            >
                              <Icon
                                name={copiedSku === v.sku ? 'check' : 'content_copy'}
                                className={`size-3 ${copiedSku === v.sku ? 'text-emerald-600' : 'text-stone-500 hover:text-[#E46E2E]'}`}
                              />
                            </button>
                          </div>
                        </td>

                        {/* Name & Attributes */}
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-xs text-[#1A1A1A] leading-snug break-words [text-wrap:pretty]">
                            {v.variantName || v.variant_name || 'Biến thể'}
                          </div>
                          {attrText && (
                            <div className="text-[11px] text-[#737373] mt-0.5 leading-normal break-words [text-wrap:pretty]">
                              {attrText}
                            </div>
                          )}
                        </td>

                        {/* Price & Quick Edit */}
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {isEditingPrice ? (
                            <div className="flex items-center gap-1 whitespace-nowrap">
                              <input
                                type="text"
                                value={editingPriceVal}
                                onChange={(e) => {
                                  const { displayStr } = parsePriceTyping(e.target.value, 'VND')
                                  setEditingPriceVal(displayStr)
                                }}
                                className="w-24 text-xs font-semibold px-1.5 py-0.5 bg-white border border-[#E46E2E] rounded outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleSavePrice(v.id)}
                                className="px-1.5 py-0.5 bg-[#E46E2E] text-white rounded text-[10px] font-bold hover:bg-[#d05d1f] cursor-pointer"
                                title="Lưu giá"
                              >
                                Lưu
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingPriceId(null)}
                                className="p-0.5 text-[#737373] hover:text-[#222222] cursor-pointer"
                                title="Hủy"
                              >
                                <Icon name="close" className="size-3" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 group whitespace-nowrap">
                              <span className="font-bold text-xs text-[#E46E2E] tabular-nums whitespace-nowrap">
                                {formatVND(v.price)}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPriceId(v.id)
                                  setEditingPriceVal(formatPriceInput(v.price, 'VND'))
                                }}
                                className="opacity-0 group-hover:opacity-100 p-0.5 text-[#737373] hover:text-[#E46E2E] transition-opacity cursor-pointer"
                                title="Sửa nhanh giá bán"
                              >
                                <Icon name="edit" className="size-3" />
                              </button>
                            </div>
                          )}
                        </td>

                        {/* Initial Stock */}
                        <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-[#444444]">
                          {isEditingStock ? (
                            <div className="flex items-center gap-1 whitespace-nowrap">
                              <input
                                type="number"
                                min="0"
                                value={editingStockVal}
                                onChange={(e) => setEditingStockVal(e.target.value)}
                                className="w-16 text-xs font-semibold px-1.5 py-0.5 bg-white border border-[#E46E2E] rounded outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveStock(v.id)}
                                className="px-1.5 py-0.5 bg-[#E46E2E] text-white rounded text-[10px] font-bold hover:bg-[#d05d1f] cursor-pointer"
                                title="Lưu tồn kho"
                              >
                                Lưu
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingStockId(null)}
                                className="p-0.5 text-[#737373] hover:text-[#222222] cursor-pointer"
                                title="Hủy"
                              >
                                <Icon name="close" className="size-3" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 group whitespace-nowrap text-xs">
                              <span className="font-bold text-[#1A1A1A]">{v.stock ?? v.initialStock ?? 0}</span>
                              <span className="text-[#777777] text-[11px]">sản phẩm</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStockId(v.id)
                                  setEditingStockVal(String(v.stock ?? v.initialStock ?? 0))
                                }}
                                className="opacity-0 group-hover:opacity-100 p-0.5 text-[#737373] hover:text-[#E46E2E] transition-opacity cursor-pointer"
                                title="Chỉnh sửa số lượng tồn kho"
                              >
                                <Icon name="edit" className="size-3" />
                              </button>
                            </div>
                          )}
                        </td>

                        {/* Status Toggle */}
                        <td className="py-2.5 px-3 whitespace-nowrap text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(v.id, v.status)}
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap transition cursor-pointer ${
                              v.status === 'ACTIVE'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                                : 'bg-stone-100 text-stone-700 border border-stone-300 hover:bg-stone-200'
                            }`}
                            title="Nhấn để đổi trạng thái (Đang bán / Ngừng bán)"
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                v.status === 'ACTIVE' ? 'bg-emerald-600' : 'bg-stone-400'
                              }`}
                            />
                            <span>{v.status === 'ACTIVE' ? 'Đang bán' : 'Ngừng bán'}</span>
                          </button>
                        </td>

                        {/* Actions */}
                        <td className="py-2.5 px-3 whitespace-nowrap text-center">
                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteVariant(
                                v.id,
                                v.variantName || v.variant_name || v.sku
                              )
                            }
                            className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            title="Xóa biến thể này"
                            aria-label={`Xóa biến thể ${v.variantName || v.sku}`}
                          >
                            <Icon name="delete" className="size-4" />
                          </button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-[#E5E2DA] flex justify-end bg-[#FAF9F5]">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-[#222222] hover:bg-[#333333] text-white text-xs font-semibold rounded-lg transition-all cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  )
}

export default ManageVariantsModal
