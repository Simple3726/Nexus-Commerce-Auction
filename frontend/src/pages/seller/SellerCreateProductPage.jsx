import { useState } from 'react'
import SellerHeader from '../../components/layout/SellerHeader'
import SellerFooter from '../../components/layout/SellerFooter'
import BasicInfoCard from '../../components/seller/create-product/BasicInfoCard'
import InventoryCard from '../../components/seller/create-product/InventoryCard'
import PricingCard from '../../components/seller/create-product/PricingCard'
import ProductStatusCard from '../../components/seller/create-product/ProductStatusCard'
import OrganizationCard from '../../components/seller/create-product/OrganizationCard'
import ProductMediaCard from '../../components/seller/create-product/ProductMediaCard'
import Icon from '../../components/common/Icon'
import { navigate } from '../../utils/navigation'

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
      status: 'ACTIVE',
      image_url:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuCn64vXG7AI1XMh7xHt02TACS17_EoPIwjT0mwmbpnlSXK6yg5Nn4o1Z0ShjpRklZmOIj7EanSwl6-ddcw6jnz1cvnu1dxln2RkBWGPa1hgoCBsmmG3HT7H1aGJmyaxITMJ4-eO7JSRJosMHOfoe1Tg1mfZnq58bjlkvGc5tLySgmG7ej0gGH0UfenhSfTNsFk5a1EQI8DYGxB2FSKddjVMfrBqN4WwZnx_wfKpwMdCdQNCh09heu0E',
      images: [
        'https://lh3.googleusercontent.com/aida-public/AB6AXuCn64vXG7AI1XMh7xHt02TACS17_EoPIwjT0mwmbpnlSXK6yg5Nn4o1Z0ShjpRklZmOIj7EanSwl6-ddcw6jnz1cvnu1dxln2RkBWGPa1hgoCBsmmG3HT7H1aGJmyaxITMJ4-eO7JSRJosMHOfoe1Tg1mfZnq58bjlkvGc5tLySgmG7ej0gGH0UfenhSfTNsFk5a1EQI8DYGxB2FSKddjVMfrBqN4WwZnx_wfKpwMdCdQNCh09heu0E',
      ],
      attributes: [
        { attribute_id: 'a3333333-4444-5555-6666-777777777777', value: 'Black' },
      ],
    },
  ],

  // ── Images ──────────────────────────────────────────────────
  images: [
    {
      image_url: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCn64vXG7AI1XMh7xHt02TACS17_EoPIwjT0mwmbpnlSXK6yg5Nn4o1Z0ShjpRklZmOIj7EanSwl6-ddcw6jnz1cvnu1dxln2RkBWGPa1hgoCBsmmG3HT7H1aGJmyaxITMJ4-eO7JSRJosMHOfoe1Tg1mfZnq58bjlkvGc5tLySgmG7ej0gGH0UfenhSfTNsFk5a1EQI8DYGxB2FSKddjVMfrBqN4WwZnx_wfKpwMdCdQNCh09heu0E',
      is_primary: true,
      sort_order: 0,
    },
    {
      image_url: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDfv2vtLu2qX4FDHePyvWllHPFeDc7Ui98pa70Jmyh5NWtdm8l1cODWqEdpuHQTjSV1I7K47Xx1sWXSNVKwpVtJGDnpKiVxWXnLc6-WmiGUQN5QedIQRSSO3A014a-BRNiOhzBX7pnuQFscO_ytjzPSi6bLPBfsTOsLFyL3nfsCbDbWZa_bHmAeigC91N2eRZ4QIYOZB80Yx7XatTrdCeSohdxrJ_0WEl9cwBBmeDvu6pKq-TzLRF_8',
      is_primary: false,
      sort_order: 1,
    },
    {
      image_url: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCBmxEkDzZ0X4aqKP25ZkAJHPyOeHIn_A_dECgZYIXAuVCXQ7OWS7OlwTb4mN4n33gMOXhZUuSuDPUznQUSFqTxkjRSq8Z0seAYVA-ycYGMFinB6KNTTK5OqMFxMvxPPtBaku9u5dJhTUwoRtcLVf0W3v7mPdCU_PUepazK-kzfWvb62lwy6DN_USIJZjQz2X6P-HwO8ngnbndTSr49d57N_Oksi6W9jbpBem2ZkrfpTJ8vhDU7eNBX',
      is_primary: false,
      sort_order: 2,
    },
  ],
}

function SellerCreateProductPage() {
  const [activeTab, setActiveTab] = useState('products')
  const [formData, setFormData] = useState(INITIAL_FORM)
  const [toast, setToast] = useState(null)

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3500)
  }

  const handleCancel = () => {
    navigate('/seller')
  }

  const handleSaveDraft = () => {
    const payload = { ...formData, status: 'DRAFT' }
    console.log('[CreateProduct] Save as Draft payload:', payload)
    showToast('Draft saved successfully. Returning to dashboard...')
    setTimeout(() => {
      navigate('/seller')
    }, 1200)
  }

  const handlePublish = () => {
    const payload = { ...formData, status: 'ACTIVE' }
    console.log('[CreateProduct] Publish payload:', payload)
    showToast('Product saved and published! Returning to dashboard...')
    setTimeout(() => {
      navigate('/seller')
    }, 1200)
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
                  onClick={() => navigate('/seller')}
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
                Status: Draft
              </div>
              <div className="flex items-center gap-1 text-xs text-[#434343] font-medium bg-white px-3 py-1.5 rounded border border-[#E5E2DA] shadow-xs">
                <Icon name="cloud_done" className="size-4 text-emerald-600" />
                <span>Auto-saved 2 mins ago</span>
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
              {/* 2. Variants (SKU, price, color attributes) */}
              <InventoryCard formData={formData} onChange={handleChange} />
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
            <span className="font-medium text-[#222222]">Unsaved draft changes</span>
            <span className="text-[#E5E2DA] hidden sm:inline">•</span>
            <span className="hidden sm:inline">All essential fields validated</span>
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
              onClick={handleSaveDraft}
              className="px-4 py-2 text-xs font-semibold text-[#222222] bg-white border border-[#222222] rounded hover:bg-stone-50 transition-colors shadow-xs cursor-pointer"
            >
              Save as Draft
            </button>
            <button
              type="button"
              onClick={handlePublish}
              className="px-6 py-2.5 text-xs font-semibold text-white bg-[#E46E2E] rounded-lg hover:brightness-105 transition-all shadow-sm flex items-center gap-2 cursor-pointer"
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
