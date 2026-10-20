import { useState } from 'react'
import Icon from '../../common/Icon'
import { TOP_PRODUCTS_DATA } from '../../../api/seller/dashboard.mock'
import { navigate } from '../../../utils/navigation'

function TopProductsTable({ onEditProduct, onAddProduct }) {
  const { categories, totalCount, products } = TOP_PRODUCTS_DATA
  const [selectedCategory, setSelectedCategory] = useState(categories[0])

  const filteredProducts =
    selectedCategory === 'All Categories'
      ? products
      : products.filter((p) => p.category === selectedCategory)

  return (
    <div className="lg:col-span-7 bg-white border border-[#E5E2DA] rounded-lg p-5 shadow-sm flex flex-col justify-between">
      <div>
        {/* Header with Search & Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[#FAF9F5]">
          <div>
            <h2 className="text-base font-bold text-[#222222]">Top Products</h2>
            <p className="text-xs text-[#737373]">Top performing merchandise by revenue</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="text-xs bg-[#FAF9F5] border border-[#E5E2DA] rounded-md px-2 py-1 text-[#434343] focus:ring-1 focus:ring-[#E46E2E] focus:outline-none cursor-pointer"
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
                className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 bg-[#E46E2E] text-white rounded hover:bg-[#CE5E20] transition cursor-pointer"
                title="Add New Product"
              >
                <Icon name="add" className="size-3.5" />
                <span>Add Product</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/seller/products')}
              className="text-xs font-semibold text-[#E46E2E] hover:underline whitespace-nowrap cursor-pointer"
            >
              View All ({totalCount}) →
            </button>
          </div>
        </div>

        {/* Table Container */}
        <div className="overflow-x-auto mt-3">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[11px] font-semibold text-[#737373] uppercase tracking-wider border-b border-[#E5E2DA] bg-[#FAF9F5]/60">
                <th className="py-2.5 px-3">Product</th>
                <th className="py-2.5 px-2">SKU</th>
                <th className="py-2.5 px-2 text-center">Units</th>
                <th className="py-2.5 px-2 text-right">Revenue</th>
                <th className="py-2.5 px-2 text-center">Rating</th>
                <th className="py-2.5 px-2">Stock</th>
                <th className="py-2.5 px-2 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FAF9F5]">
              {filteredProducts.map((product) => (
                <tr key={product.id} className="hover:bg-neutral-50/70 transition">
                  <td className="py-3 px-3 font-medium text-[#222222]">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded bg-neutral-100 border border-neutral-200 flex items-center justify-center text-xs text-[#737373] font-mono">
                        {product.icon}
                      </div>
                      <span className="font-semibold text-xs leading-tight line-clamp-1">
                        {product.name}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-2 font-mono text-[11px] text-[#737373]">
                    {product.sku}
                  </td>
                  <td className="py-3 px-2 text-center font-semibold text-[#222222]">
                    {product.units}
                  </td>
                  <td className="py-3 px-2 text-right font-semibold text-[#222222]">
                    {product.revenue}
                  </td>
                  <td className="py-3 px-2 text-center">
                    <span className="inline-flex items-center text-amber-500 font-medium">
                      {product.rating}
                    </span>
                  </td>
                  <td className="py-3 px-2">
                    {product.stockStatus === 'low' ? (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200 rounded whitespace-nowrap">
                        {product.stock}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded whitespace-nowrap">
                        {product.stock}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-2 text-center">
                    <button
                      className="p-1 text-[#737373] hover:text-[#E46E2E] rounded transition cursor-pointer"
                      title="Edit Product"
                      onClick={() => onEditProduct && onEditProduct(product)}
                    >
                      <Icon name="edit" className="size-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="pt-3 mt-2 border-t border-[#FAF9F5] flex items-center justify-between text-xs text-[#737373]">
        <span>Showing {filteredProducts.length} of {totalCount} products</span>
        <a className="text-[#434343] font-medium hover:text-[#E46E2E] transition" href="#inventory">
          Manage Catalog & Stock Limits â†’
        </a>
      </div>
    </div>
  )
}

export default TopProductsTable


