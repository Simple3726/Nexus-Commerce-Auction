import { useState, useMemo } from 'react';
import { ProductBuyerReviews } from './ProductBuyerReviews';

const ALLOWED_DESC_TAGS = new Set([
  'P',
  'DIV',
  'BR',
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'STRIKE',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'PRE',
  'CODE',
  'H1',
  'H2',
  'H3',
  'H4',
  'SPAN',
]);

const BLOCKED_DESC_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG']);

function sanitizeDescriptionHtml(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return rawHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');

  const sanitizeNode = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }
    const tag = node.tagName.toUpperCase();
    if (BLOCKED_DESC_TAGS.has(tag)) {
      return null;
    }
    if (!ALLOWED_DESC_TAGS.has(tag)) {
      const fragment = document.createDocumentFragment();
      node.childNodes.forEach((child) => {
        const cleanChild = sanitizeNode(child);
        if (cleanChild) fragment.appendChild(cleanChild);
      });
      return fragment;
    }
    const cleanEl = document.createElement(tag.toLowerCase());
    node.childNodes.forEach((child) => {
      const cleanChild = sanitizeNode(child);
      if (cleanChild) cleanEl.appendChild(cleanChild);
    });
    return cleanEl;
  };

  const container = document.createElement('div');
  doc.body.childNodes.forEach((child) => {
    const cleanChild = sanitizeNode(child);
    if (cleanChild) container.appendChild(cleanChild);
  });
  return container.innerHTML;
}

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
    <section className="mt-6 lg:mt-8 bg-white border border-[#EAE5DC] rounded-2xl p-4 sm:p-6 lg:p-8 shadow-[0_1px_2px_rgba(0,0,0,0.03)] min-w-0">
      {/* Tab Headers */}
      <div className="border-b border-line flex items-center justify-between sm:justify-start gap-0.5 sm:gap-2 text-[9.5px] min-[390px]:text-[10.5px] sm:text-sm min-w-0">
        <button
          type="button"
          onClick={() => setActiveTab('specs')}
          className={`h-11 inline-flex items-center px-1 sm:px-4 -mb-px border-b-2 rounded-t-lg font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            activeTab === 'specs'
              ? 'bg-[#E46E2E] text-white border-[#E46E2E]'
              : 'text-secondary border-transparent hover:text-ink hover:bg-[#FAF7F2]'
          }`}
        >
          Thông số kỹ thuật
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('desc')}
          className={`h-11 inline-flex items-center px-1 sm:px-4 -mb-px border-b-2 rounded-t-lg font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            activeTab === 'desc'
              ? 'bg-[#E46E2E] text-white border-[#E46E2E]'
              : 'text-secondary border-transparent hover:text-ink hover:bg-[#FAF7F2]'
          }`}
        >
          Mô tả & Chi tiết
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('reviews')}
          className={`h-11 inline-flex items-center gap-1 sm:gap-1.5 px-1 sm:px-4 -mb-px border-b-2 rounded-t-lg font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            activeTab === 'reviews'
              ? 'bg-[#E46E2E] text-white border-[#E46E2E]'
              : 'text-secondary border-transparent hover:text-ink hover:bg-[#FAF7F2]'
          }`}
        >
          <span>Đánh giá từ người mua</span>
          <span
            className={`text-[9px] sm:text-[11px] leading-none px-1 sm:px-2 py-0.5 rounded-full font-semibold shrink-0 border ${
              activeTab === 'reviews'
                ? 'bg-white/20 border-white/30 text-white'
                : 'bg-surface border-line text-secondary'
            }`}
          >
            {reviewCount}
          </span>
        </button>
      </div>

      {/* Tab 1: Specifications */}
      {activeTab === 'specs' && (
        <div className="pt-4 sm:pt-8">
          {/* Key-Value Specs Table */}
          <div className="space-y-3 sm:space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm sm:text-base font-bold text-ink leading-snug">
                {product?.name ? `Thông số kỹ thuật: ${product.name}` : 'Thông số kỹ thuật sản phẩm'}
              </h2>
              <span className="text-xs text-secondary hidden sm:inline shrink-0">
                Đã kiểm định nguồn gốc độc lập NEXUS
              </span>
            </div>

            <div className="border border-line rounded-lg overflow-hidden divide-y divide-line text-xs sm:text-sm">
              {specs.map((item, idx) => (
                <div
                  key={item.label}
                  className={`grid grid-cols-1 md:grid-cols-3 p-3 sm:p-3.5 ${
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
        </div>
      )}

      {/* Tab 2: Description & Details */}
      {activeTab === 'desc' && (
        <div className="pt-4 sm:pt-8 space-y-4 sm:space-y-6 text-xs sm:text-sm text-muted leading-relaxed max-w-4xl">
          {(() => {
            const rawDesc =
              product?.long_description ||
              product?.description ||
              'Chưa có thông tin mô tả chi tiết cho sản phẩm này.';
            const hasHtmlTags = /<[a-z][\s\S]*>/i.test(rawDesc);
            if (!hasHtmlTags) {
              return (
                <p className="text-sm sm:text-base text-ink font-medium leading-relaxed whitespace-pre-line">
                  {rawDesc}
                </p>
              );
            }
            const cleanHtml = sanitizeDescriptionHtml(rawDesc);
            return (
              <div
                data-testid="product-description-html"
                className="text-sm sm:text-base text-ink font-normal leading-relaxed space-y-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-[#E46E2E] [&_blockquote]:pl-3 [&_blockquote]:italic [&_b]:font-bold [&_strong]:font-bold"
                dangerouslySetInnerHTML={{ __html: cleanHtml }}
              />
            );
          })()}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 pt-2 sm:pt-4">
            <div className="p-3.5 sm:p-4 bg-surface rounded-lg border border-line space-y-1.5 sm:space-y-2">
              <h3 className="font-bold text-ink text-xs sm:text-sm">Cam kết nguồn gốc Ký quỹ</h3>
              <p className="text-xs text-secondary leading-relaxed">
                Mỗi sản phẩm đều trải qua quy trình kiểm thử nghiêm ngặt và đồng kiểm thực tế trước khi xuất kho giao tới người mua.
              </p>
            </div>
            <div className="p-3.5 sm:p-4 bg-surface rounded-lg border border-line space-y-1.5 sm:space-y-2">
              <h3 className="font-bold text-ink text-xs sm:text-sm">Vận chuyển bảo đảm toàn phần</h3>
              <p className="text-xs text-secondary leading-relaxed">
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
