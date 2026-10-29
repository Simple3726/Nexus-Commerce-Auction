import Icon from '../../common/Icon'

/**
 * Shimmering skeleton loader for the 5 KPI metric cards in ProductsSummaryHero
 */
export function ProductsSummaryHeroSkeleton() {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
      {[
        { label: 'Total Products', icon: 'inventory_2' },
        { label: 'Active', icon: 'check_circle' },
        { label: 'In Auction', icon: 'gavel' },
        { label: 'Low Stock', icon: 'warning' },
        { label: 'Out of Stock', icon: 'remove_shopping_cart' },
      ].map((card, idx) => (
        <div
          key={idx}
          className="bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl p-3.5 shadow-2xs animate-pulse"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#737373]">{card.label}</span>
            <Icon name={card.icon} className="size-3.5 text-[#CCCCCC]" />
          </div>
          <div className="mt-2 h-7 w-16 bg-[#E5E2DA] rounded-md" />
          <div className="mt-2 h-3 w-24 bg-[#EAE7DF] rounded" />
        </div>
      ))}
    </div>
  )
}

/**
 * Shimmering skeleton loader for Filter & Search toolbar
 */
export function ProductsFilterToolbarSkeleton() {
  return (
    <div className="bg-white border border-[#E5E2DA] rounded-xl p-3 sm:p-4 shadow-xs space-y-3.5 animate-pulse">
      {/* Tabs Row */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
        {[80, 70, 75, 85, 90, 95].map((width, idx) => (
          <div
            key={idx}
            style={{ width: `${width}px` }}
            className="h-7 bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg shrink-0"
          />
        ))}
      </div>

      {/* Controls Row */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1 border-t border-[#F0EEE6]">
        <div className="h-9 max-w-md w-full bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg" />
        <div className="flex items-center gap-2">
          <div className="h-9 w-36 bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg" />
          <div className="h-9 w-32 bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg" />
        </div>
      </div>
    </div>
  )
}

/**
 * Shimmering skeleton rows for ProductsTable
 */
export function ProductsTableSkeleton({ rows = 6 }) {
  return (
    <>
      {[...Array(rows)].map((_, idx) => (
        <tr
          key={idx}
          className="border-b border-[#F0EEE6] animate-pulse transition-colors"
        >
          {/* Checkbox */}
          <td className="py-3.5 px-4 text-center">
            <div className="size-4 bg-[#E5E2DA] rounded mx-auto" />
          </td>

          {/* Product Info: Thumbnail + Title + Meta */}
          <td className="py-3.5 px-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-[#E5E2DA] rounded-lg shrink-0" />
              <div className="flex flex-col gap-1.5 min-w-0">
                <div className="h-4 bg-[#E5E2DA] rounded w-48 sm:w-64 max-w-full" />
                <div className="flex items-center gap-2">
                  <div className="h-3 w-20 bg-[#EAE7DF] rounded" />
                  <div className="h-3 w-16 bg-[#EAE7DF] rounded" />
                  <div className="h-3 w-10 bg-[#EAE7DF] rounded" />
                </div>
              </div>
            </div>
          </td>

          {/* Listing Type Badge */}
          <td className="py-3 px-3 whitespace-nowrap">
            <div className="h-5 w-24 bg-[#EAE7DF] rounded-full" />
          </td>

          {/* Price / Bidding */}
          <td className="py-3 px-3 whitespace-nowrap">
            <div className="flex flex-col gap-1">
              <div className="h-4 w-28 bg-[#E5E2DA] rounded" />
              <div className="h-3 w-20 bg-[#EAE7DF] rounded" />
            </div>
          </td>

          {/* Stock */}
          <td className="py-3 px-3 whitespace-nowrap">
            <div className="h-5 w-24 bg-[#EAE7DF] rounded-full" />
          </td>

          {/* Sales */}
          <td className="py-3 px-3 whitespace-nowrap">
            <div className="h-4 w-12 bg-[#EAE7DF] rounded" />
          </td>

          {/* Status Toggle */}
          <td className="py-3 px-3 text-center whitespace-nowrap">
            <div className="h-5 w-11 bg-[#E5E2DA] rounded-full mx-auto" />
          </td>

          {/* Actions */}
          <td className="py-3 px-4 text-right whitespace-nowrap">
            <div className="flex items-center justify-end gap-1.5">
              <div className="size-7 bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg" />
              <div className="size-7 bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg" />
              <div className="size-7 bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg" />
            </div>
          </td>
        </tr>
      ))}
    </>
  )
}

/**
 * Full page skeleton for route lazy loading (React.Suspense fallback)
 */
export function SellerProductsPageSkeleton() {
  return (
    <div className="bg-[#FAF9F5] text-[#222222] min-h-screen flex flex-col font-sans antialiased">
      {/* Header bar placeholder */}
      <div className="w-full bg-[#1A1A1A] text-white py-3 px-6 shadow-md border-b border-neutral-800 animate-pulse">
        <div className="max-w-[1536px] mx-auto flex items-center justify-between">
          <div className="h-7 w-40 bg-neutral-700 rounded" />
          <div className="flex items-center gap-3">
            <div className="h-8 w-24 bg-neutral-800 rounded-lg" />
            <div className="size-8 rounded-full bg-neutral-700" />
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1536px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5 animate-pulse">
        {/* Hero Title & Actions Skeleton */}
        <div className="bg-white border border-[#E5E2DA] rounded-xl p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#F0EEE6] pb-4">
            <div className="space-y-2">
              <div className="h-7 w-52 bg-[#E5E2DA] rounded" />
              <div className="h-4 w-72 bg-[#EAE7DF] rounded" />
            </div>
            <div className="flex items-center gap-2">
              <div className="h-8 w-24 bg-[#EAE7DF] rounded-lg" />
              <div className="h-8 w-28 bg-[#EAE7DF] rounded-lg" />
              <div className="h-8 w-36 bg-[#E46E2E]/40 rounded-lg" />
            </div>
          </div>
          <ProductsSummaryHeroSkeleton />
        </div>

        {/* Toolbar Skeleton */}
        <ProductsFilterToolbarSkeleton />

        {/* Table Container Skeleton */}
        <div className="bg-white border border-[#E5E2DA] rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#FAF9F5] text-[#434343] font-semibold border-b border-[#E5E2DA]">
                <tr>
                  <th className="py-3 px-4 w-10 text-center">
                    <div className="size-4 bg-[#E5E2DA] rounded mx-auto" />
                  </th>
                  <th className="py-3 px-3">Product</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3">Price / Bidding</th>
                  <th className="py-3 px-3">Stock Level</th>
                  <th className="py-3 px-3">Sales</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                <ProductsTableSkeleton rows={7} />
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  )
}

export default SellerProductsPageSkeleton
