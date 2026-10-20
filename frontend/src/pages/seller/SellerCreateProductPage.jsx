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

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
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
      showToast('Vui lòng nhập Tên sản phẩm!')
      return false
    }
    const price = parseFloat(formData.display_price)
    if (isNaN(price) || price <= 0) {
      showToast('Vui lòng nhập Giá bán hợp lệ lớn hơn 0!')
      return false
    }
    return true
  }

  const handleSaveDraft = () => {
    if (!formData.name || !formData.name.trim()) {
      showToast('Vui lòng nhập ít nhất Tên sản phẩm để lưu bản nháp!')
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
    if (formData.category_id === 'cat_real_estate') {
      categoryName = 'Bất động sản & Nhà đất'
    } else if (formData.category_id === 'cat_jobs') {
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
    showToast('Bản nháp đã được lưu thành công! Đang chuyển hướng về danh sách...')
    setTimeout(() => {
      navigate('/seller/products')
    }, 1000)
  }

  const handlePublish = () => {
    if (!validateForm()) return

    setIsSubmitting(true)
    const price = parseFloat(formData.display_price)
    const primaryImg =
      formData.images?.find((i) => i.is_primary)?.image_url ||
      formData.images?.[0]?.image_url ||
      formData.variants?.[0]?.image_url ||
      'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=400&q=80'

    let categoryName = 'Audio & Acoustics'
    if (formData.category_id === 'cat_real_estate') {
      categoryName = 'Bất động sản & Nhà đất'
    } else if (formData.category_id === 'cat_jobs') {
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
    showToast('Sản phẩm đã được lưu và đăng bán thành công! Đang chuyển hướng...')
    setTimeout(() => {
      navigate('/seller/products')
    }, 1000)
  }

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
        <div className="w-full bg-[#FAF9F5] border-b border-[#E5E2DA] px-6 sm:px-8 py-5">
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
                <span className="text-[#222222] font-semibold">Create Product</span>
              </nav>
              <div className="flex flex-wrap items-baseline gap-3">
                <h1 className="text-2xl font-semibold text-[#222222] tracking-tight">
                  Create New Product
                </h1>
                <p className="text-sm text-[#434343] hidden sm:block">
                  Configure product details, variants, pricing, and auction parameters
                </p>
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

        {/* Form Area */}
        <div className="w-full px-6 sm:px-8 py-6 max-w-[1440px] mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN ~70% */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              {/* 1. Basic Info */}
              <BasicInfoCard formData={formData} onChange={handleChange} />

              {/* Specialized Real Estate Form Card */}
              {formData.category_id === 'cat_real_estate' && (
                <RealEstateFormCard formData={formData} onChange={handleChange} />
              )}

              {/* Specialized Job Form Card */}
              {formData.category_id === 'cat_jobs' && (
                <JobFormCard formData={formData} onChange={handleChange} />
              )}

              {/* 2. Variants (SKU, price, color attributes) */}
              {formData.category_id !== 'cat_real_estate' &&
                formData.category_id !== 'cat_jobs' && (
                  <InventoryCard formData={formData} onChange={handleChange} />
                )}

              {/* 3. Pricing & Auction */}
              <PricingCard formData={formData} onChange={handleChange} />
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
            <span className="font-medium text-[#222222]">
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
              Save as Draft
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handlePublish}
              className="px-6 py-2.5 text-xs font-semibold text-white bg-[#E46E2E] rounded-lg hover:brightness-105 transition-all shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <span>Save &amp; Publish Product</span>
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
