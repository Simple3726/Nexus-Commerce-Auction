import { useState } from 'react';
import { ProductBuyerReviews } from './ProductBuyerReviews';

export const ProductTabs = ({ product }) => {
  const [activeTab, setActiveTab] = useState('specs'); // 'specs' | 'desc' | 'reviews'

  const defaultSpecs = [
    {
      label: 'Condition',
      value:
        product?.condition === 'NEW'
          ? 'Brand New'
          : product?.condition === 'USED'
          ? 'Pre-Owned'
          : product?.condition === 'REFURBISHED' || product?.condition === 'LIKE_NEW'
          ? 'Refurbished'
          : 'Verified Authentic',
    },
    { label: 'Category', value: product?.category?.name || 'Curated General' },
    {
      label: 'SKU',
      value:
        product?.sku ||
        (product?.id ? `NX-${String(product.id).slice(0, 8).toUpperCase()}` : 'NX-ITEM-01'),
    },
    {
      label: 'Listing Type',
      value: product?.is_auction_enabled ? 'Competitive Auction' : 'Buy Now (Fixed Price)',
    },
    { label: 'Currency', value: product?.currency || 'VND' },
    { label: 'Provenance Guarantee', value: '100% Authenticity Verified' },
    { label: 'Shipping & Dispatch', value: 'Insured Priority Dispatch (24-48h)' },
  ];

  const specs = product?.specs && product.specs.length > 0 ? product.specs : defaultSpecs;

  return (
    <section className="mt-6 lg:mt-8 bg-white border border-line rounded-xl p-6 lg:p-8 shadow-sm">
      {/* Tab Headers */}
      <div className="border-b border-line flex items-center gap-8 text-sm">
        <button
          type="button"
          onClick={() => setActiveTab('specs')}
          className={`pb-3 px-1 transition-all cursor-pointer font-bold ${
            activeTab === 'specs'
              ? 'text-ink border-b-2 border-[#E46E2E]'
              : 'text-secondary hover:text-ink'
          }`}
        >
          Specifications
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('desc')}
          className={`pb-3 px-1 transition-all cursor-pointer font-medium ${
            activeTab === 'desc'
              ? 'text-ink border-b-2 border-[#E46E2E]'
              : 'text-secondary hover:text-ink'
          }`}
        >
          Description & Details
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('reviews')}
          className={`pb-3 px-1 transition-all cursor-pointer font-medium flex items-center gap-1.5 ${
            activeTab === 'reviews'
              ? 'text-ink border-b-2 border-[#E46E2E]'
              : 'text-secondary hover:text-ink'
          }`}
        >
          <span>Buyer Reviews</span>
          <span className="bg-surface border border-line text-secondary text-[11px] px-2 py-0.5 rounded-full font-semibold">
            {product?.review_count ?? (Array.isArray(product?.reviews) ? product.reviews.length : 0)}
          </span>
        </button>
      </div>

      {/* Tab 1: Specifications */}
      {activeTab === 'specs' && (
        <div className="pt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* Key-Value Specs Table (8 cols) */}
          <div className="lg:col-span-8 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-ink">
                {product?.name ? `${product.name} Specifications` : 'Product Specifications'}
              </h2>
              <span className="text-xs text-secondary hidden sm:inline">
                Verified Certified Nexus Lot
              </span>
            </div>

            <div className="border border-line rounded-lg overflow-hidden divide-y divide-line text-xs">
              {specs.map((item, idx) => (
                <div
                  key={item.label}
                  className={`grid grid-cols-1 md:grid-cols-3 p-3.5 ${
                    idx % 2 === 0 ? 'bg-surface/50' : 'bg-white'
                  }`}
                >
                  <span className="font-semibold text-ink">{item.label}</span>
                  <span className="md:col-span-2 text-secondary tabular-nums mt-0.5 md:mt-0">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Verification & Protection Assurance (4 cols) */}
          <div className="lg:col-span-4 flex flex-col justify-between gap-6 bg-surface border border-line rounded-xl p-6 shadow-2xs">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <span className="text-[11px] uppercase tracking-wider text-[#E46E2E] font-bold">
                  Bảo Đảm Chất Lượng
                </span>
                <span className="text-[11px] text-secondary">Nexus Escrow Protection</span>
              </div>

              <div className="space-y-3.5">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-100">
                    <span className="material-symbols-outlined text-[18px]">verified</span>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-ink">100% Chính Hãng</h4>
                    <p className="text-[11px] text-secondary mt-0.5 leading-relaxed">
                      Sản phẩm được niêm phong, kiểm tra đối chiếu nguồn gốc và chất lượng trước khi bàn giao.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-amber-50 text-[#E46E2E] flex items-center justify-center shrink-0 border border-amber-100">
                    <span className="material-symbols-outlined text-[18px]">shield</span>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-ink">Bảo Vệ Thanh Toán Ký Quỹ</h4>
                    <p className="text-[11px] text-secondary mt-0.5 leading-relaxed">
                      Khoản thanh toán được bảo lưu an toàn, chỉ giải ngân cho Người bán khi bạn hài lòng với đơn hàng.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
                    <span className="material-symbols-outlined text-[18px]">local_shipping</span>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-ink">Giao Vận Đảm Bảo</h4>
                    <p className="text-[11px] text-secondary mt-0.5 leading-relaxed">
                      Giao hàng nhanh có bảo hiểm toàn diện và đóng gói chống sốc tiêu chuẩn.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white border border-line rounded-lg p-3 text-center">
              <p className="text-[11px] text-secondary">
                Cần hỗ trợ thông tin hoặc kiểm tra quy cách?
              </p>
              <a
                href="/support/create"
                className="mt-1 text-xs font-bold text-[#E46E2E] hover:underline block"
              >
                Liên hệ Nexus Specialist
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Description & Details */}
      {activeTab === 'desc' && (
        <div className="pt-8 space-y-6 text-sm text-muted leading-relaxed max-w-4xl">
          <p className="text-base text-ink font-medium leading-relaxed whitespace-pre-line">
            {product?.long_description ||
              product?.description ||
              'No detailed description provided for this item.'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
            <div className="p-4 bg-surface rounded-lg border border-line space-y-2">
              <h3 className="font-bold text-ink text-sm">Escrow Provenance Guarantee</h3>
              <p className="text-xs text-secondary">
                Each unit undergoes rigorous bench testing and multi-point physical inspection before release from the secure regional vault.
              </p>
            </div>
            <div className="p-4 bg-surface rounded-lg border border-line space-y-2">
              <h3 className="font-bold text-ink text-sm">Insured Direct Logistics</h3>
              <p className="text-xs text-secondary">
                Dispatched with tamper-evident serial security seals and encrypted NFC verification certificates in transit.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Reviews */}
      {activeTab === 'reviews' && (
        <ProductBuyerReviews product={product} />
      )}
    </section>
  );
};
