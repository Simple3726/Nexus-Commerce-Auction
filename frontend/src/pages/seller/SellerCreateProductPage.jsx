import { useState } from 'react'
import SellerHeader from '../../components/layout/SellerHeader'
import SellerFooter from '../../components/layout/SellerFooter'
import BasicInfoCard from '../../components/seller/create-product/BasicInfoCard'
import InventoryCard from '../../components/seller/create-product/InventoryCard'
import PricingCard from '../../components/seller/create-product/PricingCard'
import ProductStatusCard from '../../components/seller/create-product/ProductStatusCard'
import OrganizationCard from '../../components/seller/create-product/OrganizationCard'
import ProductMediaCard from '../../components/seller/create-product/ProductMediaCard'
import RealEstateFormCard from '../../components/seller/create-product/RealEstateFormCard'
import JobFormCard from '../../components/seller/create-product/JobFormCard'
import Icon from '../../components/common/Icon'
import { navigate } from '../../utils/navigation'
import { saveSellerProduct } from '../../api/seller/products.mock'

/**
 * Initial form state mirrors the API payload shape for POST /seller/products
 * @see API schema: CreateProductRequest
 */
const INITIAL_FORM = {
  // ── Basic Info ──────────────────────────────────────────────
  name: 'Sony WH-1000XM5 Wireless Noise Cancelling Headphones',
  description:
    '<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>',
  condition: 'NEW',

  // ── Pricing ─────────────────────────────────────────────────
  display_price: 349.0,
  compare_at_price: 399.0,
  cost_per_item: 210.0,
  currency: 'USD',
  is_auction_enabled: true,

  // ── Status ──────────────────────────────────────────────────
  status: 'ACTIVE',

  // ── Organization ────────────────────────────────────────────
  category_id: 'c1a2b3c4-d5e6-7f8a-9b0c-1d2e3f4a5b6c',
  attributes: [
    { attribute_id: 'a1111111-2222-3333-4444-555555555555', value: 'Sony' },
    { attribute_id: 'a2222222-3333-4444-5555-666666666666', value: 'Noise-Cancelling' },
  ],

  // ── Variants ────────────────────────────────────────────────
  variants: [
    {
      sku: 'NX-WHXM5-BLK',
      variant_name: 'Standard Black',
      price: 348.0,
      stock: 15,
      status: 'ACTIVE',
      image_url:
        'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=400&q=80',
      images: [
        'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=400&q=80',
      ],
      attributes: [
        { attribute_id: 'a3333333-4444-5555-6666-777777777777', value: 'Black' },
      ],
    },
  ],

  // ── Images ──────────────────────────────────────────────────
  images: [
    {
      image_url:
        'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=400&q=80',
      is_primary: true,
      sort_order: 0,
    },
    {
      image_url:
        'https://images.unsplash.com/photo-1484704849700-f032a568e944?auto=format&fit=crop&w=400&q=80',
      is_primary: false,
      sort_order: 1,
    },
  ],
}

function SellerCreateProductPage() {
  const [activeTab, setActiveTab] = useState('products')
  const [formData, setFormData] = useState(INITIAL_FORM)
  const [toast, setToast] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const isRealEstate = formData.category_id === 'cat_real_estate'
  const isJob = formData.category_id === 'cat_jobs'

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  const handleSelectListingType = (type, catId) => {
    setFormData((prev) => {
      const next = { ...prev, category_id: catId }

      if (type === 'REAL_ESTATE') {
        if (next.name === INITIAL_FORM.name) {
          next.name = 'Căn Hộ Masteri Centre Point 2PN Full Nội Thất Cao Cấp - View Công Viên 36ha'
          next.description =
            '<h3>Bán Căn Hộ Cao Cấp View Thoáng Mát</h3><p>Gia đình chuyển công tác cần nhượng lại căn hộ 2 phòng ngủ thiết kế hiện đại, đầy đủ nội thất cao cấp. Pháp lý minh bạch, sổ hồng sang tên ngay trong ngày.</p>'
        }
        next.currency = 'VND'
        next.display_price = next.display_price === 349 ? 3850000000 : next.display_price
        next.is_auction_enabled = false
        if (!next.property_details) {
          next.property_details = {
            property_type: 'Căn hộ chung cư',
            project_name: 'Masteri Centre Point',
            address: 'Đường Nguyễn Xiển, Phường Long Bình, TP. Thủ Đức, TP. Hồ Chí Minh',
            area: 72,
            bedrooms: '2',
            bathrooms: '2',
            main_direction: 'Đông Nam',
            balcony_direction: 'Đông Nam',
            legal_status: 'Sổ hồng riêng (Đã có sổ)',
            furniture_status: 'Cao cấp đầy đủ',
            floor: 'Tầng 18',
            seller_role: 'Chính chủ đăng bán',
            contact_name: 'Nguyễn Hoàng Nam',
            contact_phone: '0909 888 777',
          }
        }
      } else if (type === 'JOB') {
        if (next.name === INITIAL_FORM.name || next.name.includes('Căn Hộ')) {
          next.name = 'Senior Frontend Engineer (React/TypeScript & Next.js)'
          next.description =
            '<h3>Mô Tả Công Việc</h3><p>Tham gia phát triển hệ thống sàn thương mại điện tử & đấu giá công nghệ cao NEXUS. Môi trường làm việc chuẩn quốc tế, đãi ngộ cạnh tranh, cơ hội thăng tiến rõ ràng.</p>'
        }
        next.currency = 'VND'
        next.display_price = next.display_price === 349 ? 35000000 : next.display_price
        next.is_auction_enabled = false
        if (!next.job_details) {
          next.job_details = {
            company_name: 'CÔNG TY CP TẬP ĐOÀN NEXUS ENTERPRISE',
            salary_range: '25.000.000 đ - 40.000.000 đ/tháng',
            salary_period: 'Theo tháng',
            education_level: 'Đại học trở lên',
            experience_level: '3 - 5 năm kinh nghiệm',
            job_type: 'Toàn thời gian (Full-time)',
            vacancies: '02 người',
            gender_requirement: 'Không yêu cầu',
            age_requirement: '24 - 36 tuổi',
            deadline: '30/11/2026',
            industry: 'Công nghệ thông tin / Phần mềm',
            work_address:
              'Tầng 18, Bitexco Financial Tower, 2 Hải Triều, P. Bến Nghé, Quận 1, TP. Hồ Chí Minh',
            work_time: 'Thứ 2 - Thứ 6 (08:30 - 17:30)',
            contact_name: 'Phòng Nhân Sự NEXUS',
            contact_phone: '0988 776 655',
            contact_email: 'tuyendung@nexus.vn',
          }
        }
      } else {
        if (next.name.includes('Căn Hộ') || next.name.includes('Engineer')) {
          next.name = INITIAL_FORM.name
          next.description = INITIAL_FORM.description
        }
        next.currency = 'USD'
        next.display_price = 349.0
        next.is_auction_enabled = true
      }

      return next
    })
  }

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3500)
  }

  const handleCancel = () => {
    navigate('/seller/products')
  }

  const validateForm = () => {
    if (!formData.name || !formData.name.trim()) {
      showToast(
        isRealEstate
          ? 'Vui lòng nhập Tiêu đề tin đăng Bất động sản!'
          : isJob
          ? 'Vui lòng nhập Tiêu đề vị trí tuyển dụng!'
          : 'Vui lòng nhập Tên sản phẩm!'
      )
      return false
    }
    if (!isJob) {
      const price = parseFloat(formData.display_price)
      if (isNaN(price) || price <= 0) {
        showToast('Vui lòng nhập Giá bán hợp lệ lớn hơn 0!')
        return false
      }
    }
    return true
  }

  const handleSaveDraft = () => {
    if (!formData.name || !formData.name.trim()) {
      showToast('Vui lòng nhập ít nhất Tiêu đề để lưu bản nháp!')
      return
    }

    setIsSubmitting(true)
    const price = parseFloat(formData.display_price) || 0
    const primaryImg =
      formData.images?.find((i) => i.is_primary)?.image_url ||
      formData.images?.[0]?.image_url ||
      formData.variants?.[0]?.image_url ||
      'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=400&q=80'

    let categoryName = 'Audio & Acoustics'
    if (isRealEstate) {
      categoryName = 'Bất động sản & Nhà đất'
    } else if (isJob) {
      categoryName = 'Việc làm & Tuyển dụng'
    }

    const newProduct = {
      id: `prod-${Date.now()}`,
      name: formData.name.trim(),
      sku: formData.variants?.[0]?.sku || `NX-DRAFT-${Date.now().toString().slice(-4)}`,
      category: categoryName,
      condition: formData.condition || 'NEW',
      displayPrice: price,
      compareAtPrice: parseFloat(formData.compare_at_price) || null,
      stock: Number(formData.variants?.[0]?.stock || 0),
      lowStockThreshold: 5,
      status: 'DRAFT',
      isAuctionEnabled: Boolean(formData.is_auction_enabled),
      currentBid: formData.is_auction_enabled ? price : null,
      bidCount: 0,
      thumbnail: primaryImg,
      salesCount: 0,
      createdAt: new Date().toISOString(),
      rating: 5.0,
      property_details: formData.property_details || null,
      job_details: formData.job_details || null,
    }

    saveSellerProduct(newProduct)
    showToast(
      isRealEstate
        ? 'Bản nháp BĐS đã được lưu thành công! Đang chuyển hướng về danh sách...'
        : isJob
        ? 'Bản nháp tuyển dụng đã được lưu thành công! Đang chuyển hướng về danh sách...'
        : 'Bản nháp đã được lưu thành công! Đang chuyển hướng về danh sách...'
    )
    setTimeout(() => {
      navigate('/seller/products')
    }, 1000)
  }

  const handlePublish = () => {
    if (!validateForm()) return

    setIsSubmitting(true)
    const price = parseFloat(formData.display_price) || 0
    const primaryImg =
      formData.images?.find((i) => i.is_primary)?.image_url ||
      formData.images?.[0]?.image_url ||
      formData.variants?.[0]?.image_url ||
      'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=400&q=80'

    let categoryName = 'Audio & Acoustics'
    if (isRealEstate) {
      categoryName = 'Bất động sản & Nhà đất'
    } else if (isJob) {
      categoryName = 'Việc làm & Tuyển dụng'
    }

    const newProduct = {
      id: `prod-${Date.now()}`,
      name: formData.name.trim(),
      sku: formData.variants?.[0]?.sku || `NX-PROD-${Date.now().toString().slice(-4)}`,
      category: categoryName,
      condition: formData.condition || 'NEW',
      displayPrice: price,
      compareAtPrice: parseFloat(formData.compare_at_price) || null,
      stock: Number(formData.variants?.[0]?.stock || 15),
      lowStockThreshold: 5,
      status: 'ACTIVE',
      isAuctionEnabled: Boolean(formData.is_auction_enabled),
      currentBid: formData.is_auction_enabled ? price : null,
      bidCount: 0,
      thumbnail: primaryImg,
      salesCount: 0,
      createdAt: new Date().toISOString(),
      rating: 5.0,
      property_details: formData.property_details || null,
      job_details: formData.job_details || null,
    }

    saveSellerProduct(newProduct)
    showToast(
      isRealEstate
        ? 'Đăng tin Bất động sản thành công! Đang chuyển hướng...'
        : isJob
        ? 'Đăng bài Tuyển dụng thành công! Đang chuyển hướng...'
        : 'Sản phẩm đã được lưu và đăng bán thành công! Đang chuyển hướng...'
    )
    setTimeout(() => {
      navigate('/seller/products')
    }, 1000)
  }

  const pageTitle = isRealEstate
    ? 'Đăng Tin Bất Động Sản & Nhà Đất'
    : isJob
    ? 'Đăng Tin Tuyển Dụng Việc Làm'
    : 'Create New Product'

  const pageSubtitle = isRealEstate
    ? 'Cung cấp thông số căn hộ, biệt thự, nhà phố, pháp lý và hình ảnh thực tế để tiếp cận người mua'
    : isJob
    ? 'Tạo bài đăng tuyển dụng nhân sự chất lượng cao, tiếp cận ứng viên tiềm năng nhanh chóng'
    : 'Configure product details, variants, pricing, and auction parameters'

  const breadcrumbCurrent = isRealEstate
    ? 'Đăng Tin BĐS'
    : isJob
    ? 'Đăng Tin Tuyển Dụng'
    : 'Create Product'

  const publishButtonLabel = isRealEstate
    ? 'Đăng Tin Bất Động Sản'
    : isJob
    ? 'Đăng Bài Tuyển Dụng'
    : 'Save & Publish Product'

  const draftButtonLabel = isRealEstate
    ? 'Lưu Nháp Tin BĐS'
    : isJob
    ? 'Lưu Nháp Tuyển Dụng'
    : 'Save as Draft'

  return (
    <div className="bg-[#FAF9F5] text-[#222222] antialiased min-h-screen flex flex-col font-sans">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 right-6 z-50 bg-[#222222] text-white px-4 py-2.5 rounded-lg shadow-xl text-xs flex items-center gap-2 animate-bounce">
          <span className="w-2 h-2 rounded-full bg-[#E46E2E]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Top Navigation */}
      <SellerHeader
        activeTab={activeTab}
        onTabChange={(tabId) => {
          if (tabId === 'dashboard') {
            navigate('/seller')
          } else if (tabId === 'products') {
            navigate('/seller/products')
          } else if (tabId === 'orders') {
            navigate('/seller/orders')
          } else {
            setActiveTab(tabId)
          }
        }}
      />

      {/* Main Content */}
      <main className="flex-1 w-full pb-20">
        {/* Sub-Bar & Breadcrumbs */}
        <div className="w-full bg-white border-b border-[#E5E2DA] px-6 sm:px-8 py-5">
          <div className="max-w-[1440px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Left: Breadcrumb + Title */}
            <div className="flex flex-col gap-1.5">
              <nav className="flex items-center gap-2 text-xs font-medium text-[#434343]">
                <button
                  type="button"
                  onClick={() => navigate('/seller/products')}
                  className="hover:text-[#222222] transition-colors flex items-center gap-1 cursor-pointer font-medium"
                >
                  <Icon name="arrow_back" className="size-3.5" />
                  Back to Products
                </button>
                <span className="text-[#E5E2DA]">/</span>
                <button
                  type="button"
                  onClick={() => navigate('/seller/products')}
                  className="hover:text-[#222222] transition-colors cursor-pointer"
                >
                  Products
                </button>
                <span className="text-[#E5E2DA]">/</span>
                <span className="text-[#222222] font-semibold">{breadcrumbCurrent}</span>
              </nav>
              <div className="flex flex-wrap items-baseline gap-3">
                <h1 className="text-2xl font-bold text-[#222222] tracking-tight">{pageTitle}</h1>
                <p className="text-xs text-[#555555] hidden sm:block">{pageSubtitle}</p>
              </div>
            </div>

            {/* Right: Status badges */}
            <div className="flex items-center gap-3 shrink-0">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                Status: {formData.status === 'ACTIVE' ? 'Active' : 'Draft'}
              </div>
              <div className="flex items-center gap-1 text-xs text-[#434343] font-medium bg-white px-3 py-1.5 rounded border border-[#E5E2DA] shadow-xs">
                <Icon name="cloud_done" className="size-4 text-emerald-600" />
                <span>Ready to publish</span>
              </div>
            </div>
          </div>
        </div>

        {/* Listing Type Switcher (Phân loại tin đăng thông minh - Phương án 1) */}
        <div className="w-full bg-[#FAF9F5] border-b border-[#E5E2DA] px-6 sm:px-8 py-3.5">
          <div className="max-w-[1440px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#434343]">
              <Icon name="tune" className="size-4 text-[#E46E2E]" />
              <span>LOẠI HÌNH ĐĂNG TIN:</span>
              <span className="text-[11px] font-normal text-[#777777] hidden sm:inline">
                (Chọn phân loại để tự động tối ưu hóa form biểu mẫu)
              </span>
            </div>

            <div className="inline-flex p-1 bg-white rounded-xl border border-[#E5E2DA] shadow-xs gap-1">
              {[
                {
                  id: 'PRODUCT',
                  catId: 'c1a2b3c4-d5e6-7f8a-9b0c-1d2e3f4a5b6c',
                  label: 'Sản phẩm & Đấu giá',
                  icon: 'inventory_2',
                  activeStyle: 'bg-amber-50 text-amber-900 border-amber-300 shadow-xs',
                },
                {
                  id: 'REAL_ESTATE',
                  catId: 'cat_real_estate',
                  label: 'Bất động sản & Nhà đất',
                  icon: 'apartment',
                  activeStyle: 'bg-orange-50 text-[#E46E2E] border-orange-300 shadow-xs',
                },
                {
                  id: 'JOB',
                  catId: 'cat_jobs',
                  label: 'Việc làm & Tuyển dụng',
                  icon: 'work',
                  activeStyle: 'bg-blue-50 text-blue-800 border-blue-300 shadow-xs',
                },
              ].map((tab) => {
                const isActive =
                  (tab.id === 'REAL_ESTATE' && isRealEstate) ||
                  (tab.id === 'JOB' && isJob) ||
                  (tab.id === 'PRODUCT' && !isRealEstate && !isJob)

                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectListingType(tab.id, tab.catId)}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      isActive
                        ? `${tab.activeStyle} border scale-[1.02]`
                        : 'text-[#666666] hover:text-[#222222] hover:bg-stone-50 border border-transparent'
                    }`}
                  >
                    <Icon name={tab.icon} className="size-4" />
                    <span>{tab.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Form Area */}
        <div className="w-full px-6 sm:px-8 py-6 max-w-[1440px] mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN ~70% */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              {/* 1. Basic Info */}
              <BasicInfoCard formData={formData} onChange={handleChange} />

              {/* Specialized Real Estate Form Card */}
              {isRealEstate && (
                <RealEstateFormCard formData={formData} onChange={handleChange} />
              )}

              {/* Specialized Job Form Card */}
              {isJob && <JobFormCard formData={formData} onChange={handleChange} />}

              {/* 2. Variants (SKU, price, color attributes - only for standard products) */}
              {!isRealEstate && !isJob && (
                <InventoryCard formData={formData} onChange={handleChange} />
              )}

              {/* 3. Pricing & Auction (Hidden for Jobs, specialized for Real Estate) */}
              {!isJob && (
                <PricingCard
                  formData={formData}
                  onChange={handleChange}
                  isRealEstate={isRealEstate}
                />
              )}
            </div>

            {/* RIGHT COLUMN ~30% */}
            <div className="lg:col-span-4 flex flex-col gap-6">
              {/* 4. Status */}
              <ProductStatusCard formData={formData} onChange={handleChange} />
              {/* 5. Category & Attributes */}
              <OrganizationCard formData={formData} onChange={handleChange} />
              {/* 6. Images */}
              <ProductMediaCard formData={formData} onChange={handleChange} />
            </div>
          </div>
        </div>
      </main>

      {/* Sticky Bottom Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-[#E5E2DA] z-40 py-3.5 px-6 sm:px-8 shadow-md">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between">
          {/* Left: hint */}
          <div className="flex items-center gap-2 text-xs text-[#434343]">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            <span className="font-medium text-[#222222] truncate max-w-[200px] sm:max-w-xs">
              {formData.name ? formData.name : 'Chưa đặt tên sản phẩm'}
            </span>
            <span className="text-[#E5E2DA] hidden sm:inline">•</span>
            <span className="hidden sm:inline">Kiểm tra thông tin trước khi đăng bán</span>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 text-xs font-medium text-[#434343] hover:text-[#222222] hover:bg-stone-100 rounded transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleSaveDraft}
              className="px-4 py-2 text-xs font-semibold text-[#222222] bg-white border border-[#222222] rounded hover:bg-stone-50 transition-colors shadow-xs cursor-pointer disabled:opacity-50"
            >
              {draftButtonLabel}
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handlePublish}
              className="px-6 py-2.5 text-xs font-semibold text-white bg-[#E46E2E] rounded-lg hover:brightness-105 transition-all shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <span>{publishButtonLabel}</span>
              <Icon name="arrow_forward" className="size-4" />
            </button>
          </div>
        </div>
      </div>

      <SellerFooter />
    </div>
  )
}

export default SellerCreateProductPage
