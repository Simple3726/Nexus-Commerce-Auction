import { useState, useMemo, useEffect } from 'react'
import { MOCK_ADMIN_CATEGORIES } from '../../../data/mockAdminCategories'
import { buildCategoryTree, fetchAdminCategories } from '../../../api/adminCategories'
import { formatVND } from '../../../utils/currency'

function PromotionForm({ promoToEdit, onSavePromotion, onClose }) {
  // Scope: 'SHIPPING' | 'CATEGORY' | 'GLOBAL'
  const initialScope = useMemo(() => {
    if (!promoToEdit) return 'GLOBAL'
    const s = (promoToEdit.scope || promoToEdit.scopeBadge || '').toUpperCase()
    if (s.includes('SHIP') || s.includes('LOGISTIC')) return 'SHIPPING'
    if (s.includes('CAT')) return 'CATEGORY'
    return 'GLOBAL'
  }, [promoToEdit])

  const [scope, setScope] = useState(initialScope)
  const [code, setCode] = useState(promoToEdit?.code || '')
  const [name, setName] = useState(promoToEdit?.name || '')
  const [description, setDescription] = useState(promoToEdit?.description || '')

  // Discount configuration
  const [discountType, setDiscountType] = useState(
    promoToEdit?.discountType || (initialScope === 'SHIPPING' ? 'FREE_SHIPPING' : 'PERCENTAGE')
  )
  const [discountValue, setDiscountValue] = useState(
    promoToEdit
      ? String(promoToEdit.discountValue ?? (discountType === 'FIXED' ? '50000' : '20'))
      : discountType === 'FIXED'
        ? '50000'
        : '20'
  )

  // Shipping Specific Options
  const [freeShipType, setFreeShipType] = useState(
    promoToEdit?.shippingOptions?.freeShipType || 'FULL'
  )
  const [carrier, setCarrier] = useState(
    promoToEdit?.shippingOptions?.carrier || 'ALL'
  )
  const [maxShippingDiscount, setMaxShippingDiscount] = useState(
    promoToEdit?.shippingOptions?.maxShippingDiscount
      ? String(promoToEdit.shippingOptions.maxShippingDiscount)
      : '30000'
  )

  // Category Specific Options & Categories hierarchy sync
  const [categoriesList, setCategoriesList] = useState(MOCK_ADMIN_CATEGORIES)
  const [selectedCategoryIds, setSelectedCategoryIds] = useState(
    promoToEdit?.categoryTargets?.categoryIds || promoToEdit?.categoryIds || []
  )

  // Fetch real categories from admin catalog service if available
  useEffect(() => {
    let isMounted = true
    fetchAdminCategories()
      .then((cats) => {
        if (isMounted && Array.isArray(cats) && cats.length > 0) {
          setCategoriesList(cats)
        }
      })
      .catch(() => {
        // use fallback MOCK_ADMIN_CATEGORIES
      })

    return () => {
      isMounted = false
    }
  }, [])

  // Build category hierarchy tree for synchronized dropdown
  const categoryTree = useMemo(() => {
    return buildCategoryTree(categoriesList)
  }, [categoriesList])

  // Flat lookup map of categories for label rendering
  const categoryMap = useMemo(() => {
    const map = new Map()
    const traverse = (items) => {
      if (!Array.isArray(items)) return
      items.forEach((it) => {
        map.set(String(it.id), it.name)
        if (it.children && it.children.length > 0) {
          traverse(it.children)
        }
      })
    }
    traverse(categoryTree)
    return map
  }, [categoryTree])

  // Financial Guardrails (in VNĐ)
  const [minSpend, setMinSpend] = useState(
    promoToEdit
      ? String(promoToEdit.minSpendValue ?? promoToEdit.min_spend ?? '200000')
      : '200000'
  )
  const [maxCap, setMaxCap] = useState(
    promoToEdit
      ? String(promoToEdit.maxCapValue ?? promoToEdit.max_cap ?? (promoToEdit.maxCap?.toLowerCase().includes('không') ? '' : '50000'))
      : '50000'
  )
  const [limit, setLimit] = useState(promoToEdit?.limit ? String(promoToEdit.limit) : '1000')
  const [audience, setAudience] = useState(promoToEdit?.audience || promoToEdit?.targetAudience || 'all')
  const [startDate, setStartDate] = useState(promoToEdit?.startDate || '2026-06-01')
  const [endDate, setEndDate] = useState(promoToEdit?.endDate || '2026-06-30')

  const handleToggleCategory = (catId) => {
    if (!catId) return
    const idStr = String(catId)
    setSelectedCategoryIds((prev) =>
      prev.includes(idStr) ? prev.filter((id) => id !== idStr) : [...prev, idStr]
    )
  }

  const handleSelectAllCategories = () => {
    const allIds = Array.from(categoryMap.keys())
    if (selectedCategoryIds.length === allIds.length) {
      setSelectedCategoryIds([])
    } else {
      setSelectedCategoryIds(allIds)
    }
  }

  // Generate random code helper
  const handleGenerateCode = () => {
    const randomHex = Math.random().toString(36).substring(2, 6).toUpperCase()
    let prefix = 'NEXUS'
    if (scope === 'SHIPPING') prefix = 'SHIP'
    else if (scope === 'CATEGORY') prefix = 'CAT'
    setCode(`${prefix}_${randomHex}`)
  }

  // Handle scope change
  const handleScopeChange = (newScope) => {
    setScope(newScope)
    if (newScope === 'SHIPPING') {
      setDiscountType('FREE_SHIPPING')
      if (!name) setName('Voucher Miễn phí vận chuyển toàn sàn')
    } else if (newScope === 'CATEGORY') {
      setDiscountType('PERCENTAGE')
      if (!name) setName('Ưu đãi độc quyền theo Danh mục sản phẩm')
    } else {
      setDiscountType('PERCENTAGE')
      if (!name) setName('Chiến dịch Giảm giá toàn sàn NEXUS')
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!code.trim() || !name.trim()) return

    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '_')
    const valNum = parseFloat(discountValue) || 0
    const limitNum = parseInt(limit, 10) || 1000
    const minSpendNum = parseFloat(minSpend) || 0
    const maxCapNum = maxCap ? parseFloat(maxCap) || null : null

    // Determine label and badge (VND formatting)
    let label
    let scopeBadge

    if (scope === 'SHIPPING') {
      scopeBadge = 'Shipping'
      if (freeShipType === 'FULL') {
        label = 'Miễn phí vận chuyển (Free Ship 100%)'
      } else if (freeShipType === 'PARTIAL_FIXED') {
        label = `Giảm ${formatVND(valNum)} tiền ship`
      } else {
        label = `Giảm ${valNum}% phí ship`
      }
    } else if (scope === 'CATEGORY') {
      const selectedNames = selectedCategoryIds.map((id) => categoryMap.get(id) || id)
      scopeBadge = selectedNames.length > 0 ? `Category: ${selectedNames[0]}` : 'Category Specific'
      label = discountType === 'PERCENTAGE' ? `${valNum}% OFF` : `${formatVND(valNum)} Flat OFF`
    } else {
      scopeBadge = 'Sitewide'
      label = discountType === 'PERCENTAGE' ? `${valNum}% OFF` : `${formatVND(valNum)} Flat OFF`
    }

    const selectedCategoryNames = selectedCategoryIds.map((id) => categoryMap.get(id) || id)

    const newPromo = {
      id: promoToEdit ? promoToEdit.id : `promo-${Date.now()}`,
      code: cleanCode,
      name: name.trim(),
      description: description.trim() || 'Voucher ưu đãi cho khách hàng xác thực.',
      scope,
      scopeBadge,
      discountType: scope === 'SHIPPING' ? 'FREE_SHIPPING' : discountType,
      discountValue: scope === 'SHIPPING' && freeShipType === 'FULL' ? 100 : valNum,
      discountLabel: label,
      minSpend: formatVND(minSpendNum),
      minSpendValue: minSpendNum,
      maxCap: maxCapNum ? formatVND(maxCapNum) : 'Không giới hạn',
      maxCapValue: maxCapNum,
      used: promoToEdit ? promoToEdit.used : 0,
      limit: limitNum,
      usagePct: promoToEdit ? promoToEdit.usagePct : 0.0,
      usageRule: '1 lần/tài khoản • Kiểm định thiết bị SHA-256',
      dateRange: `${startDate} – ${endDate}`,
      startDate,
      endDate,
      timeStatus: promoToEdit?.status === 'PAUSED' ? 'Đang tạm dừng' : 'Đang hoạt động',
      timeColor: promoToEdit?.status === 'PAUSED' ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium',
      status: promoToEdit ? promoToEdit.status : 'ACTIVE',
      audience,
      targetAudience: audience === 'vip' ? 'Khách VIP Tier 3+' : 'Tất cả khách hàng xác thực',

      // Shipping specific options (VND)
      shippingOptions: {
        carrier,
        freeShipType,
        maxShippingDiscount: parseFloat(maxShippingDiscount) || 30000,
      },

      // Category targets
      categoryTargets: {
        categoryIds: selectedCategoryIds,
        categoryNames: selectedCategoryNames,
      },
      categories: selectedCategoryNames.length > 0 ? selectedCategoryNames : ['Tất cả Danh mục Toàn sàn'],
    }

    onSavePromotion(newPromo, Boolean(promoToEdit))
    onClose()
  }

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1 max-h-[82vh]">
      {/* 1. Scope Type Selector */}
      <div>
        <label className="block text-xs font-bold text-[#222222] mb-1.5 uppercase tracking-wider">
          Loại Voucher &amp; Phạm vi Áp dụng (Scope) *
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => handleScopeChange('SHIPPING')}
            className={`flex items-center gap-2 p-3 rounded-xl border text-left transition-all cursor-pointer ${
              scope === 'SHIPPING'
                ? 'border-cyan-600 bg-cyan-50/70 text-cyan-900 shadow-xs ring-1 ring-cyan-500'
                : 'border-[#E5E5E0] bg-[#FAF9F5] text-[#555] hover:border-gray-400'
            }`}
          >
            <span className="material-symbols-outlined text-[20px] text-cyan-600 shrink-0">
              local_shipping
            </span>
            <div>
              <div className="text-xs font-bold">Vận chuyển</div>
              <div className="text-[10px] text-muted">Free Ship &amp; Giảm phí ship</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleScopeChange('CATEGORY')}
            className={`flex items-center gap-2 p-3 rounded-xl border text-left transition-all cursor-pointer ${
              scope === 'CATEGORY'
                ? 'border-purple-600 bg-purple-50/70 text-purple-900 shadow-xs ring-1 ring-purple-500'
                : 'border-[#E5E5E0] bg-[#FAF9F5] text-[#555] hover:border-gray-400'
            }`}
          >
            <span className="material-symbols-outlined text-[20px] text-purple-600 shrink-0">
              category
            </span>
            <div>
              <div className="text-xs font-bold">Theo Danh mục</div>
              <div className="text-[10px] text-muted">Category Specific</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleScopeChange('GLOBAL')}
            className={`flex items-center gap-2 p-3 rounded-xl border text-left transition-all cursor-pointer ${
              scope === 'GLOBAL'
                ? 'border-[#E46E2E] bg-orange-50/60 text-[#E46E2E] shadow-xs ring-1 ring-[#E46E2E]'
                : 'border-[#E5E5E0] bg-[#FAF9F5] text-[#555] hover:border-gray-400'
            }`}
          >
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E] shrink-0">
              public
            </span>
            <div>
              <div className="text-xs font-bold">Toàn sàn (Sitewide)</div>
              <div className="text-[10px] text-muted">Tất cả sản phẩm sàn</div>
            </div>
          </button>
        </div>
      </div>

      {/* 2. Promo Code & Campaign Name */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-semibold text-[#222222]">
              Mã Voucher (Promo Code) *
            </label>
            <button
              type="button"
              onClick={handleGenerateCode}
              className="text-[11px] font-medium text-[#E46E2E] hover:underline cursor-pointer flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[13px]">autorenew</span>
              Tạo mã tự động
            </button>
          </div>
          <input
            type="text"
            required
            placeholder="e.g. FREESHIP_50K hoặc SALE_100K"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            className="w-full font-mono font-bold tracking-wider px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Tên Chiến dịch / Campaign Name *
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Miễn phí vận chuyển toàn quốc"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
          />
        </div>
      </div>

      {/* 3. Description */}
      <div>
        <label className="block text-xs font-semibold text-[#222222] mb-1">
          Mô tả điều khoản khuyến mãi
        </label>
        <textarea
          rows={2}
          placeholder="Mô tả điều kiện sử dụng cho khách hàng và bộ phận kiểm toán..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
        />
      </div>

      {/* 4. SCOPE SPECIFIC DETAILS */}
      {/* 4A. If SHIPPING Scope */}
      {scope === 'SHIPPING' && (
        <div className="rounded-xl border border-cyan-200 bg-cyan-50/50 p-4 space-y-3.5">
          <div className="flex items-center gap-2 text-xs font-bold text-cyan-950">
            <span className="material-symbols-outlined text-[18px] text-cyan-700">local_shipping</span>
            <span>Cấu hình Voucher Vận chuyển (Shipping Configuration)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-cyan-900 mb-1">
                Kiểu Miễn/Giảm Ship *
              </label>
              <select
                value={freeShipType}
                onChange={(e) => setFreeShipType(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-cyan-300 rounded-lg focus:outline-none focus:border-cyan-600 text-cyan-950 font-medium cursor-pointer"
              >
                <option value="FULL">Miễn phí 100% vận chuyển (Free 100%)</option>
                <option value="PARTIAL_FIXED">Giảm số tiền cố định (VNĐ Flat Off)</option>
                <option value="PARTIAL_PERCENT">Giảm theo % phí ship (% Off)</option>
              </select>
            </div>

            {freeShipType !== 'FULL' && (
              <div>
                <label className="block text-xs font-semibold text-cyan-900 mb-1">
                  Giá trị giảm {freeShipType === 'PARTIAL_PERCENT' ? '(%)' : '(VNĐ)'} *
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  placeholder={freeShipType === 'PARTIAL_PERCENT' ? '50' : '30000'}
                  className="w-full px-3 py-2 text-xs bg-white border border-cyan-300 rounded-lg focus:outline-none focus:border-cyan-600 text-cyan-950 font-medium"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-cyan-900 mb-1">
                Phương thức Vận chuyển
              </label>
              <select
                value={carrier}
                onChange={(e) => setCarrier(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-cyan-300 rounded-lg focus:outline-none focus:border-cyan-600 text-cyan-950 cursor-pointer"
              >
                <option value="ALL">Tất cả phương thức (Standard &amp; Express)</option>
                <option value="WHITE_GLOVE">Chỉ White-Glove Transit (Bọc giáp bảo mật)</option>
                <option value="EXPRESS">Chỉ Chuyển phát nhanh (Express)</option>
                <option value="STANDARD">Chỉ Tiêu chuẩn (Standard Ground)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-cyan-900 mb-1">
                Giảm tối đa phí ship (VNĐ)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={maxShippingDiscount}
                onChange={(e) => setMaxShippingDiscount(e.target.value)}
                placeholder="e.g. 30000"
                className="w-full px-3 py-2 text-xs bg-white border border-cyan-300 rounded-lg focus:outline-none focus:border-cyan-600 text-cyan-950"
              />
            </div>
          </div>
        </div>
      )}

      {/* 4B. If CATEGORY Scope */}
      {scope === 'CATEGORY' && (
        <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-purple-950">
              <span className="material-symbols-outlined text-[18px] text-purple-700">category</span>
              <span>Đồng bộ Dropdown Danh mục Áp dụng (Category Hierarchy Dropdown)</span>
            </div>
            <button
              type="button"
              onClick={handleSelectAllCategories}
              className="text-[11px] font-semibold text-purple-700 hover:underline cursor-pointer"
            >
              {selectedCategoryIds.length === categoryMap.size ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
            </button>
          </div>

          {/* Synchronized Hierarchical Category Dropdown */}
          <div>
            <label className="block text-[11px] font-semibold text-purple-950 mb-1">
              Chọn danh mục từ cây phân cấp (L1 / L2 / L3) để thêm vào voucher:
            </label>
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  handleToggleCategory(e.target.value)
                }
              }}
              className="w-full px-3 py-2 text-xs bg-white border border-purple-300 rounded-lg focus:outline-none focus:border-purple-600 text-purple-950 font-medium cursor-pointer shadow-2xs"
            >
              <option value="">-- Bấm để chọn danh mục thêm vào danh sách ưu đãi --</option>
              {categoryTree.map((root) => {
                const isRootSelected = selectedCategoryIds.includes(String(root.id))
                return (
                  <optgroup key={root.id} label={`Root: ${root.name}`}>
                    <option value={root.id}>
                      {isRootSelected ? '✓ ' : '└─ '} {root.name} (L1)
                    </option>
                    {root.children &&
                      root.children.map((sub) => {
                        const isSubSelected = selectedCategoryIds.includes(String(sub.id))
                        return (
                          <optgroup key={sub.id} label={`  └─ ${sub.name}`}>
                            <option value={sub.id}>
                              &nbsp;&nbsp;&nbsp;&nbsp;{isSubSelected ? '✓ ' : '└─ '} {sub.name} (L2)
                            </option>
                            {sub.children &&
                              sub.children.map((leaf) => {
                                const isLeafSelected = selectedCategoryIds.includes(String(leaf.id))
                                return (
                                  <option key={leaf.id} value={leaf.id}>
                                    &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{isLeafSelected ? '✓ ' : '└─ '} {leaf.name} (L3)
                                  </option>
                                )
                              })}
                          </optgroup>
                        )
                      })}
                  </optgroup>
                )
              })}
            </select>
          </div>

          {/* Selected Categories Chips */}
          {selectedCategoryIds.length > 0 ? (
            <div className="space-y-1">
              <span className="text-[10px] font-semibold text-purple-900 uppercase tracking-wide block">
                Danh mục đã chọn ({selectedCategoryIds.length}):
              </span>
              <div className="flex flex-wrap gap-1.5 p-2.5 bg-white/90 rounded-lg border border-purple-200 max-h-32 overflow-y-auto">
                {selectedCategoryIds.map((catId) => (
                  <span
                    key={catId}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-purple-100 text-purple-950 text-[11px] font-medium border border-purple-300 shadow-2xs"
                  >
                    <span>{categoryMap.get(catId) || catId}</span>
                    <button
                      type="button"
                      onClick={() => handleToggleCategory(catId)}
                      className="hover:text-red-600 font-bold cursor-pointer ml-1 text-purple-700"
                      title="Bỏ chọn danh mục này"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-purple-700 italic">
              * Chưa có danh mục nào được chọn. Hãy chọn ít nhất 1 danh mục từ dropdown phía trên.
            </p>
          )}

          {/* Discount Settings for Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-purple-200/70">
            <div>
              <label className="block text-xs font-semibold text-purple-950 mb-1">
                Hình thức giảm giá *
              </label>
              <select
                value={discountType}
                onChange={(e) => {
                  const newT = e.target.value
                  setDiscountType(newT)
                  if (newT === 'FIXED' && discountValue === '20') {
                    setDiscountValue('50000')
                  } else if (newT === 'PERCENTAGE' && discountValue === '50000') {
                    setDiscountValue('20')
                  }
                }}
                className="w-full px-3 py-2 text-xs bg-white border border-purple-300 rounded-lg focus:outline-none focus:border-purple-600 text-purple-950 cursor-pointer"
              >
                <option value="PERCENTAGE">Giảm theo phần trăm (% OFF)</option>
                <option value="FIXED">Giảm số tiền cố định (VNĐ Flat OFF)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-purple-950 mb-1">
                Mức giảm {discountType === 'PERCENTAGE' ? '(%)' : '(VNĐ)'} *
              </label>
              <input
                type="number"
                min="1"
                step="any"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                placeholder={discountType === 'PERCENTAGE' ? 'e.g. 15' : 'e.g. 50000'}
                className="w-full px-3 py-2 text-xs bg-white border border-purple-300 rounded-lg focus:outline-none focus:border-purple-600 text-purple-950 font-bold"
              />
            </div>
          </div>
        </div>
      )}

      {/* 4C. If GLOBAL Scope */}
      {scope === 'GLOBAL' && (
        <div className="rounded-xl border border-orange-200 bg-orange-50/40 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
            <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">public</span>
            <span>Cấu hình Giảm giá Toàn sàn (Sitewide Discount)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-amber-950 mb-1">
                Hình thức giảm giá *
              </label>
              <select
                value={discountType}
                onChange={(e) => {
                  const newT = e.target.value
                  setDiscountType(newT)
                  if (newT === 'FIXED' && discountValue === '20') {
                    setDiscountValue('50000')
                  } else if (newT === 'PERCENTAGE' && discountValue === '50000') {
                    setDiscountValue('20')
                  }
                }}
                className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg focus:outline-none focus:border-[#E46E2E] text-amber-950 cursor-pointer"
              >
                <option value="PERCENTAGE">Giảm theo phần trăm (% OFF)</option>
                <option value="FIXED">Giảm số tiền cố định (VNĐ Flat OFF)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-amber-950 mb-1">
                Mức giảm {discountType === 'PERCENTAGE' ? '(%)' : '(VNĐ)'} *
              </label>
              <input
                type="number"
                min="1"
                step="any"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                placeholder={discountType === 'PERCENTAGE' ? 'e.g. 20' : 'e.g. 100000'}
                className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg focus:outline-none focus:border-[#E46E2E] text-amber-950 font-bold"
              />
            </div>
          </div>
        </div>
      )}

      {/* 5. Financial Guardrails in VNĐ (Đơn tối thiểu & Giảm tối đa) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Đơn tối thiểu (Min Spend VNĐ)
          </label>
          <input
            type="number"
            min="0"
            step="any"
            placeholder="e.g. 200000"
            value={minSpend}
            onChange={(e) => setMinSpend(e.target.value)}
            className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Giảm tối đa (Max Cap VNĐ)
          </label>
          <input
            type="number"
            min="0"
            step="any"
            placeholder="e.g. 50000 (Không giới hạn nếu trống)"
            value={maxCap}
            onChange={(e) => setMaxCap(e.target.value)}
            className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Số lượng phát hành (Limit)
          </label>
          <input
            type="number"
            min="1"
            placeholder="1000"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
          />
        </div>
      </div>

      {/* 6. Target Audience & Dates */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Đối tượng áp dụng
          </label>
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222] cursor-pointer"
          >
            <option value="all">Tất cả khách hàng (All Customers)</option>
            <option value="first_time">Khách hàng mới (First-Time Buyers)</option>
            <option value="vip">Khách VIP &amp; Thương nhân (Tier 3+)</option>
            <option value="high_ltv">Người tham gia Đấu giá (High-LTV Bidders)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Ngày bắt đầu
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Ngày kết thúc
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
          />
        </div>
      </div>

      {/* 7. Abuse Protection Notice */}
      <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-start gap-2">
        <span className="material-symbols-outlined text-[18px] text-emerald-700 shrink-0 mt-0.5">
          verified_user
        </span>
        <div className="leading-relaxed">
          <strong>Bảo mật Escrow &amp; Anti-Sybil:</strong> Voucher được bảo vệ bởi giao thức MKT-SEC-04.
          Tự động giới hạn 1 voucher/tài khoản và kiểm tra thiết bị chống gian lận.
        </div>
      </div>

      {/* Modal Actions */}
      <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E5E5E0]">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-lg text-xs font-medium text-[#434343] hover:text-[#222222] transition-colors cursor-pointer"
        >
          Hủy bỏ
        </button>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#E46E2E] hover:bg-[#d05c1e] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">
            {promoToEdit ? 'save' : 'add'}
          </span>
          <span>{promoToEdit ? 'Lưu thay đổi' : 'Tạo Voucher Khuyến Mãi'}</span>
        </button>
      </div>
    </form>
  )
}

export default function CreatePromotionModal({
  isOpen,
  onClose,
  onSavePromotion,
  promoToEdit = null,
}) {
  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5] shrink-0">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E]">
              confirmation_number
            </span>
            <h2 className="text-base font-bold text-[#222222]">
              {promoToEdit ? 'Chỉnh sửa Khuyến mãi (Edit Promotion)' : 'Tạo mới Voucher Khuyến Mãi (New Promotion)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <PromotionForm
          key={promoToEdit?.id || 'new-promo'}
          promoToEdit={promoToEdit}
          onSavePromotion={onSavePromotion}
          onClose={onClose}
        />
      </div>
    </div>
  )
}
