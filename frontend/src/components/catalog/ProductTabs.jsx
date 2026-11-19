import { useState, useMemo } from 'react';
import { ProductBuyerReviews } from './ProductBuyerReviews';

export const ProductTabs = ({ product, preloadedReviews, preloadedSummary }) => {
  const [activeTab, setActiveTab] = useState('specs'); // 'specs' | 'desc' | 'reviews'

  const reviewCount = useMemo(() => {
    const apiTotal = preloadedSummary?.totalReviews;
    const embeddedCount = Number(
      product?.review_count ??
        (Array.isArray(preloadedReviews)
          ? preloadedReviews.length
          : Array.isArray(product?.reviews)
          ? product.reviews.length
          : 0)
    );
    let count = Math.max(Number(apiTotal || 0), embeddedCount);
    if (typeof window !== 'undefined' && product?.id) {
      try {
        const stored = JSON.parse(localStorage.getItem('nexus_product_reviews') || '[]');
        const matching = stored.filter((r) => r.productId === product.id || r.product_id === product.id);
        count = Math.max(count, matching.length);
      } catch {
        // ignore
      }
    }
    return count;
  }, [preloadedSummary?.totalReviews, preloadedReviews, product?.review_count, product?.reviews, product?.id]);

  const productAddress =
    product?.address ||
    product?.location ||
    product?.origin ||
    product?.warehouse_address ||
    product?.warehouseAddress ||
    product?.seller_address ||
    product?.sellerAddress ||
    product?.seller_info?.address ||
    product?.seller_info?.location ||
    product?.property_details?.address ||
    (product?.warehouse && product.warehouse !== 'WH_MAIN' ? product.warehouse : null);

  const defaultSpecs = [
    {
      label: 'Tình trạng',
      value:
        product?.condition === 'NEW'
          ? 'Mới 100%'
          : product?.condition === 'USED'
          ? 'Đã qua sử dụng'
          : product?.condition === 'REFURBISHED' || product?.condition === 'LIKE_NEW'
          ? 'Như mới / Đã tân trang'
          : 'Đã kiểm định chính hãng',
    },
    { label: 'Danh mục', value: product?.category?.name || 'Danh mục tuyển chọn' },
    { label: 'Địa chỉ sản phẩm', value: productAddress || 'Chưa cập nhật' },
    { label: 'Cam kết nguồn gốc', value: '100% Chính hãng đã kiểm định' },
  ];

  const specs = product?.specs && product.specs.length > 0 ? product.specs : defaultSpecs;

  return (
    <section className="mt-6 lg:mt-8 bg-white border border-line rounded-xl p-6 lg:p-8 shadow-sm">
      {/* Tab Headers */}
      <div className="border-b border-line flex items-center gap-8 text-sm">
        <button
          type="button"
          onClick={() => setActiveTab('specs')}
          className={`h-11 inline-flex items-center px-1 -mb-px border-b-2 font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'specs'
              ? 'text-ink border-[#E46E2E]'
              : 'text-secondary border-transparent hover:text-ink'
          }`}
        >
          Thông số kỹ thuật
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('desc')}
          className={`h-11 inline-flex items-center px-1 -mb-px border-b-2 font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'desc'
              ? 'text-ink border-[#E46E2E]'
              : 'text-secondary border-transparent hover:text-ink'
          }`}
        >
          Mô tả & Chi tiết
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('reviews')}
          className={`h-11 inline-flex items-center gap-1.5 px-1 -mb-px border-b-2 font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'reviews'
              ? 'text-ink border-[#E46E2E]'
              : 'text-secondary border-transparent hover:text-ink'
          }`}
        >
          <span>Đánh giá từ người mua</span>
          <span className="bg-surface border border-line text-secondary text-[11px] leading-none px-2 py-0.5 rounded-full font-semibold">
            {reviewCount}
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
                {product?.name ? `Thông số kỹ thuật: ${product.name}` : 'Thông số kỹ thuật sản phẩm'}
              </h2>
              <span className="text-xs text-secondary hidden sm:inline">
                Đã kiểm định nguồn gốc độc lập NEXUS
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
              'Chưa có thông tin mô tả chi tiết cho sản phẩm này.'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
            <div className="p-4 bg-surface rounded-lg border border-line space-y-2">
              <h3 className="font-bold text-ink text-sm">Cam kết nguồn gốc Ký quỹ</h3>
              <p className="text-xs text-secondary">
                Mỗi sản phẩm đều trải qua quy trình kiểm thử nghiêm ngặt và đồng kiểm thực tế trước khi xuất kho giao tới người mua.
              </p>
            </div>
            <div className="p-4 bg-surface rounded-lg border border-line space-y-2">
              <h3 className="font-bold text-ink text-sm">Vận chuyển bảo đảm toàn phần</h3>
              <p className="text-xs text-secondary">
                Đóng gói niêm phong an ninh chuyên biệt, theo dõi hành trình trực tiếp và có bảo hiểm 100% trong quá trình vận chuyển.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Reviews */}
      {activeTab === 'reviews' && (
        <ProductBuyerReviews
          product={product}
          preloadedReviews={preloadedReviews}
          preloadedSummary={preloadedSummary}
        />
      )}
    </section>
  );
};
