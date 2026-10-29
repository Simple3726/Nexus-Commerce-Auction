import { useState, useEffect, useMemo } from 'react'
import Icon from '../../common/Icon'
import { getSellerProducts, getStoredSellerProducts } from '../../../api/seller/products'
import { navigate } from '../../../utils/navigation'

function TopProductsTable({ onEditProduct, onAddProduct }) {
  const [products, setProducts] = useState(() => getStoredSellerProducts())
  const [selectedCategory, setSelectedCategory] = useState('All Categories')

  useEffect(() => {
    let isMounted = true
    getSellerProducts().then((live) => {
      if (isMounted && Array.isArray(live)) {
        setProducts(live)
      }
    })
    return () => {
      isMounted = false
    }
  }, [])

  const categories = useMemo(() => {
    const set = new Set()
    products.forEach((p) => {
      if (p.category) set.add(p.category)
    })
    return ['All Categories', ...Array.from(set)]
  }, [products])

  const filteredProducts = useMemo(() => {
    if (selectedCategory === 'All Categories') return products
    return products.filter((p) => p.category === selectedCategory)
  }, [products, selectedCategory])

  return (
    <div className="lg:col-span-7 bg-white border border-[#E5E2DA] rounded-xl p-6 shadow-xs flex flex-col justify-between">
      <div>
        {/* Header with Search & Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#E5E2DA]">
          <div>
            <h2 className="text-base font-bold text-[#222222]">Top Products</h2>
            <p className="text-xs text-[#737373] mt-0.5">Top performing merchandise by revenue</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="text-xs bg-[#FAF9F5] hover:bg-[#F2EFE9] border border-[#DDD8CE] rounded-lg px-2.5 py-1.5 text-[#222222] font-medium focus:ring-1 focus:ring-[#E46E2E] focus:outline-none cursor-pointer shadow-2xs transition-colors"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            {onAddProduct && (
              <button
                type="button"
                onClick={onAddProduct}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 bg-[#E46E2E] text-white rounded-lg hover:bg-[#d05c1e] transition-all shadow-xs cursor-pointer"
                title="Add New Product"
              >
                <Icon name="add" className="size-3.5" />
                <span>Add Product</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/seller/products')}
              className="text-xs font-semibold text-[#E46E2E] hover:underline whitespace-nowrap cursor-pointer ml-1"
            >
              View All ({products.length}) →
            </button>
          </div>
        </div>

        {/* Table Container */}
        <div className="overflow-x-auto mt-4 border border-[#E5E2DA] rounded-xl">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[11px] font-semibold text-[#737373] uppercase tracking-wider border-b border-[#E5E2DA] bg-[#FAF9F5]/70">
                <th className="py-2.5 px-3">Product</th>
                <th className="py-2.5 px-2">SKU</th>
                <th className="py-2.5 px-2 text-center">Units</th>
                <th className="py-2.5 px-2 text-right">Revenue</th>
                <th className="py-2.5 px-2 text-center">Rating</th>
                <th className="py-2.5 px-2">Stock</th>
                <th className="py-2.5 px-2 text-center">Action</th>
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
                      <span className="font-semibold text-xs text-[#222222]">No products added yet</span>
                      <span className="text-[11px] text-[#737373]">
                        Click Add Product to create your first store listing.
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => {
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
                            />
                          ) : (
                            <div className="size-8 rounded-lg bg-[#FAF9F5] border border-[#E5E2DA] flex items-center justify-center text-xs text-[#737373] font-mono shadow-2xs">
                              📦
                            </div>
                          )}
                          <span className="font-semibold text-xs leading-tight line-clamp-1">
                            {product.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-2 font-mono text-[11px] text-[#737373]">
                        {product.sku || 'N/A'}
                      </td>
                      <td className="py-3 px-2 text-center font-semibold text-[#222222]">
                        0
                      </td>
                      <td className="py-3 px-2 text-right font-semibold text-[#222222]">
                        {formattedRev}
                      </td>
                      <td className="py-3 px-2 text-center">
                        <span className="inline-flex items-center text-amber-500 font-semibold">
                          5.0 ★
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        {isLow ? (
                          <span className="px-2.5 py-0.5 text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200 rounded-full whitespace-nowrap shadow-2xs">
                            {stock}
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full whitespace-nowrap shadow-2xs">
                            {stock}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-center">
                        <button
                          type="button"
                          className="p-1.5 text-[#737373] hover:text-[#E46E2E] hover:bg-[#FAF9F5] rounded-lg transition-colors cursor-pointer"
                          title="Edit Product"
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

      <div className="pt-3.5 mt-3 border-t border-[#E5E2DA] flex items-center justify-between text-xs text-[#737373]">
        <span>Showing {filteredProducts.length} of {products.length} products</span>
        <button
          type="button"
          onClick={() => navigate('/seller/products')}
          className="text-[#434343] font-medium hover:text-[#E46E2E] transition-colors cursor-pointer"
        >
          Manage Catalog &amp; Stock Limits →
        </button>
      </div>
    </div>
  )
}

export default TopProductsTable
