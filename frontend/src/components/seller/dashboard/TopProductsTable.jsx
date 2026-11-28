import { useState, useEffect, useMemo } from 'react'
import Icon from '../../common/Icon'
import { PaginationBar } from '../../ui'
import { getSellerProducts, getStoredSellerProducts } from '../../../api/seller/products'
import { getProductSalesStatsBatch } from '../../../api/productSales'
import { isUuid } from '../../../utils/productSlug'
import { navigate } from '../../../utils/navigation'

const ALL_CATEGORIES_VALUE = 'ALL_CATEGORIES'

function TopProductsTable({ onEditProduct, onAddProduct }) {
  const [products, setProducts] = useState(() => getStoredSellerProducts())
  const [selectedCategory, setSelectedCategory] = useState(ALL_CATEGORIES_VALUE)
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)

  useEffect(() => {
    let isMounted = true
    getSellerProducts()
      .then(async (live) => {
        if (!isMounted || !Array.isArray(live)) return
        setProducts(live)
        const ids = live
          .map((p) => p?.id)
          .filter((id) => id && isUuid(String(id)))
          .map(String)
        if (ids.length === 0) return
        const salesMap = await getProductSalesStatsBatch(ids).catch(() => null)
        if (!isMounted || !(salesMap instanceof Map) || salesMap.size === 0) return
        setProducts((prev) =>
          prev
            .map((p) => {
              const stats = salesMap.get(String(p.id))
              if (!stats) return p
              return {
                ...p,
                soldCount: Math.max(Number(stats.soldQuantity ?? 0), Number(p.soldCount ?? 0)),
              }
            })
            .sort((a, b) => Number(b.soldCount ?? 0) - Number(a.soldCount ?? 0))
        )
      })
      .catch(() => {})
    return () => {
      isMounted = false
    }
  }, [])

  const categories = useMemo(() => {
    const set = new Set()
    products.forEach((p) => {
      if (p.category) set.add(p.category)
    })
    return [ALL_CATEGORIES_VALUE, ...Array.from(set)]
  }, [products])

  const filteredProducts = useMemo(() => {
    if (selectedCategory === ALL_CATEGORIES_VALUE) return products
    return products.filter((p) => p.category === selectedCategory)
  }, [products, selectedCategory])

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize))
  const safeCurrentPage = Math.min(currentPage, totalPages)

  const paginatedProducts = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * pageSize
    return filteredProducts.slice(startIndex, startIndex + pageSize)
  }, [filteredProducts, safeCurrentPage, pageSize])

  return (
    <div className="lg:col-span-7 bg-white border border-[#E5E2DA] rounded-xl p-6 shadow-xs flex flex-col justify-between">
      <div>
        {/* Header with Search & Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#E5E2DA]">
          <div>
            <h2 className="text-base font-bold text-[#222222]">Sản phẩm hàng đầu</h2>
            <p className="text-[13px] text-[#737373] mt-0.5">Các mặt hàng có hiệu quả doanh thu nổi bật</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value)
                setCurrentPage(1)
              }}
              className="text-xs bg-[#FAF9F5] hover:bg-[#F2EFE9] border border-[#DDD8CE] rounded-lg px-2.5 py-1.5 text-[#222222] font-medium focus:ring-1 focus:ring-[#E46E2E] focus:outline-none cursor-pointer shadow-2xs transition-colors"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === ALL_CATEGORIES_VALUE ? 'Tất cả danh mục' : cat}
                </option>
              ))}
            </select>
            {onAddProduct && (
              <button
                type="button"
                onClick={onAddProduct}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 bg-[#E46E2E] text-white rounded-lg hover:bg-[#d05c1e] transition-all shadow-xs cursor-pointer"
                title="Thêm sản phẩm mới"
              >
                <Icon name="add" className="size-3.5" />
                <span>Thêm sản phẩm</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/seller/products')}
              className="text-xs font-semibold text-[#E46E2E] hover:underline whitespace-nowrap cursor-pointer ml-1"
            >
              Xem tất cả ({products.length}) →
            </button>
          </div>
        </div>

        {/* Table Container */}
        <div className="overflow-x-auto mt-4 border border-[#E5E2DA] rounded-xl">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="text-[11px] font-bold text-[#574239] uppercase tracking-wider border-b border-[#E5E2DA] bg-[#FAF9F5]">
                <th className="py-3 px-3 whitespace-nowrap">Sản phẩm</th>
                <th className="py-3 px-2.5 whitespace-nowrap">Mã SKU</th>
                <th className="py-3 px-2.5 text-center whitespace-nowrap">Đã bán</th>
                <th className="py-3 px-2.5 text-right whitespace-nowrap">Giá bán</th>
                <th className="py-3 px-2.5 text-center whitespace-nowrap">Đánh giá</th>
                <th className="py-3 px-2.5 text-center whitespace-nowrap">Tồn kho</th>
                <th className="py-3 px-2.5 text-center whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E2DA]/60">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-[#737373]">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="size-10 rounded-full bg-[#FAF9F5] border border-[#E5E2DA] flex items-center justify-center">
                        <Icon name="inventory_2" className="size-5 text-[#999999]" />
                      </div>
                      <span className="font-semibold text-xs text-[#222222]">Chưa có sản phẩm nào</span>
                      <span className="text-[11px] text-[#737373]">
                        Nhấn &ldquo;Thêm sản phẩm&rdquo; để đăng mặt hàng đầu tiên cho gian hàng.
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedProducts.map((product) => {
                  const stock = product.stock ?? 0
                  const isLow = stock <= 5
                  const formattedRev = product.price
                    ? new Intl.NumberFormat('vi-VN').format(product.price) + ' đ'
                    : '0 đ'

                  return (
                    <tr key={product.id} className="hover:bg-[#FAF9F5]/60 transition-colors">
                      <td className="py-3 px-3 font-medium text-[#222222]">
                        <div className="flex items-center gap-2.5">
                          {product.image ? (
                            <img
                              src={product.image}
                              alt={product.name}
                              className="size-8 rounded-lg object-cover border border-[#E5E2DA] shadow-2xs"
                              loading="lazy"
                              decoding="async"
                            />
                          ) : (
                            <div className="size-8 rounded-lg bg-[#FAF9F5] border border-[#E5E2DA] flex items-center justify-center text-xs text-[#737373] font-mono shadow-2xs">
                              📦
                            </div>
                          )}
                          <span className="font-semibold text-[13px] text-[#1b1c1a] leading-snug truncate max-w-[190px]" title={product.name}>
                            {product.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-2.5 text-xs text-[#666666] tabular-nums whitespace-nowrap">
                        {product.sku || 'Chưa có'}
                      </td>
                      <td className="py-3 px-2.5 text-center text-sm font-semibold text-[#1b1c1a] tabular-nums whitespace-nowrap">
                        {product.soldCount ?? 0}
                      </td>
                      <td className="py-3 px-2.5 text-right text-sm font-bold text-[#1b1c1a] tabular-nums whitespace-nowrap">
                        {formattedRev}
                      </td>
                      <td className="py-3 px-2.5 text-center whitespace-nowrap">
                        <span className="inline-flex items-center text-[13px] text-amber-500 font-semibold tabular-nums">
                          5.0 ★
                        </span>
                      </td>
                      <td className="py-3 px-2.5 text-center whitespace-nowrap">
                        {isLow ? (
                          <span className="px-2.5 py-0.5 text-xs font-semibold bg-red-50 text-red-700 border border-red-200 rounded-full whitespace-nowrap tabular-nums shadow-2xs">
                            {stock}
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full whitespace-nowrap tabular-nums shadow-2xs">
                            {stock}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-center">
                        <button
                          type="button"
                          className="p-1.5 text-[#737373] hover:text-[#E46E2E] hover:bg-[#FAF9F5] rounded-lg transition-colors cursor-pointer"
                          title="Chỉnh sửa sản phẩm"
                          onClick={() => onEditProduct && onEditProduct(product)}
                        >
                          <Icon name="edit" className="size-3.5" />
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

      {filteredProducts.length > 0 && (
        <PaginationBar
          currentPage={safeCurrentPage}
          totalPages={totalPages}
          totalItems={filteredProducts.length}
          pageSize={pageSize}
          pageSizeOptions={[5, 10, 20]}
          onPageChange={setCurrentPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize)
            setCurrentPage(1)
          }}
          itemLabel="sản phẩm"
          ariaLabel="Phân trang sản phẩm hàng đầu"
          className="pt-3.5 mt-3 border-t border-[#E5E2DA] px-0 py-0 bg-transparent rounded-none border-x-0 border-b-0"
        />
      )}
    </div>
  )
}

export default TopProductsTable
