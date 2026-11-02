import { useState, useMemo } from 'react'
import Icon from '../../common/Icon'
import CategoryMappingDetailModal from './CategoryMappingDetailModal'
import QuickRejectModal from './QuickRejectModal'
import { formatCategorySlug, resolveCategorySlug } from '../../../api/adminCategories'

const ADMIN_TAG_TRANSLATION_MAP = {
  'Sáp Đậu Nành': 'Soy Wax',
  'Hương Gỗ & Hoa': 'Woody & Floral',
  'Bấc Gỗ Tự Nhiên': 'Natural Wood Wick',
  'Handmade Decor': 'Handmade Decor',
  'Nến Thơm': 'Scented Candles',
  'Tinh Dầu': 'Essential Oils',
  'Decor': 'Home Decor',
  'Handmade': 'Handmade',
  'Đồ Gia Dụng & Đời Sống › Trang Trí Nội Thất › Nến Thơm & Tinh Dầu': 'Home & Living › Interior Decor › Scented Candles & Essential Oils',
}

export default function CategoryMappingTable({
  mappings = [],
  isLoading = false,
  onRefresh,
  onApproveQuick,
  onRejectQuick,
}) {
  const [selectedMapping, setSelectedMapping] = useState(null)
  const [rejectModalItem, setRejectModalItem] = useState(null)
  const [isRejecting, setIsRejecting] = useState(false)
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [searchQuery, setSearchQuery] = useState('')

  const filteredMappings = useMemo(() => {
    return mappings.filter((item) => {
      let itemStatus = String(item.status || 'PENDING').toUpperCase()
      if (itemStatus === 'ACTIVE') itemStatus = 'PENDING'
      if (statusFilter !== 'ALL' && itemStatus !== statusFilter) {
        return false
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim()
        const name = String(item.name || item.storeCategoryName || '').toLowerCase()
        const globalName = String(item.globalCategoryName || '').toLowerCase()
        const seller = String(item.sellerName || item.sellerId || '').toLowerCase()
        return name.includes(query) || globalName.includes(query) || seller.includes(query)
      }

      return true
    })
  }, [mappings, statusFilter, searchQuery])

  return (
    <div className="space-y-4">
      {/* Filter and Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-[#FAF9F5] border border-[#E5E2DA] rounded-2xl">
        <div className="flex items-center gap-2">
          {['ALL', 'PENDING', 'APPROVED', 'REJECTED'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-all ${
                statusFilter === st
                  ? 'bg-[#222222] text-white shadow-xs'
                  : 'bg-white text-neutral-600 hover:text-neutral-900 border border-[#E5E2DA]'
              }`}
            >
              {st === 'ALL' ? 'All Requests' : st}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative">
            <Icon
              name="search"
              className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search category or seller..."
              className="pl-9 pr-3 py-1.5 text-xs rounded-xl border border-[#D5D2CA] bg-white text-[#222222] placeholder:text-neutral-400 focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E]"
            />
          </div>

          <button
            type="button"
            onClick={onRefresh}
            className="p-1.5 text-neutral-600 hover:text-[#222222] bg-white border border-[#E5E2DA] rounded-xl hover:bg-neutral-50 transition-colors"
            title="Refresh requests from service"
          >
            <Icon name="refresh" className={`size-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Table Container */}
      <div className="bg-white border border-[#E5E2DA] rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#FAF9F5] border-b border-[#E5E2DA] text-[#737373] uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Store Category</th>
                <th className="py-3 px-4">Target Global Category</th>
                <th className="py-3 px-4">Suggested Types</th>
                <th className="py-3 px-4">Seller ID</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Requested</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E2DA]">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-neutral-400">
                    <Icon name="progress_activity" className="size-6 animate-spin mx-auto mb-2 text-[#E46E2E]" />
                    <span>Loading category mapping requests from service...</span>
                  </td>
                </tr>
              ) : filteredMappings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-neutral-400">
                    <Icon name="inbox" className="size-8 mx-auto mb-2 text-neutral-300" />
                    <span>No category mapping requests found.</span>
                  </td>
                </tr>
              ) : (
                filteredMappings.map((item) => {
                  const itemId = item.id || item.storeCategoryId
                  const isPending = !item.status || item.status === 'PENDING' || item.status === 'ACTIVE'
                  const isApproved = item.status === 'APPROVED'
                  const isRejected = item.status === 'REJECTED'

                  return (
                    <tr key={itemId} className="hover:bg-neutral-50/60 transition-colors">
                      <td className="py-3.5 px-4 font-semibold text-[#111111]">
                        <div className="flex flex-col">
                          <span>{item.name || item.storeCategoryName || 'Untitled'}</span>
                          <span className="font-mono text-[11px] text-[#888888]">
                            /store/categories/{resolveCategorySlug(item.slug, item.name || item.storeCategoryName)}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-neutral-700">
                        <div className="flex items-center gap-1.5">
                          <Icon name="folder_open" className="size-3.5 text-[#E46E2E] shrink-0" />
                          {(() => {
                            const nameLower = (item.name || item.storeCategoryName || '').toLowerCase()
                            const resolvedSlug = formatCategorySlug(item.slug || nameLower)
                            const isCandle = nameLower.includes('nến') || resolvedSlug.includes('nen-thom')
                            const displayGlobal =
                              item.proposedCategoryPath ||
                              (isCandle
                                ? 'Home & Living › Interior Decor › Scented Candles & Essential Oils'
                                : (item.globalCategoryName && item.globalCategoryName !== 'Bespoke Keyboards & Peripherals'
                                    ? item.globalCategoryName
                                    : (nameLower.includes('keyboard') || nameLower.includes('phím')
                                        ? item.globalCategoryName
                                        : item.globalCategoryName || 'Global Mapping')))
                            return (
                              <span className="truncate max-w-[240px] font-medium" title={ADMIN_TAG_TRANSLATION_MAP[displayGlobal] || displayGlobal}>
                                {ADMIN_TAG_TRANSLATION_MAP[displayGlobal] || displayGlobal}
                              </span>
                            )
                          })()}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        {(() => {
                          const nameLower = (item.name || item.storeCategoryName || '').toLowerCase()
                          const slugLower = formatCategorySlug(item.slug || nameLower)
                          const isCandle = nameLower.includes('nến') || nameLower.includes('decor') || slugLower.includes('nen-thom')
                          const isCamera = nameLower.includes('máy ảnh') || nameLower.includes('sony') || slugLower.includes('may-anh')
                          const isFashion = nameLower.includes('thời trang') || nameLower.includes('quần áo') || slugLower.includes('fashion')

                          const rawTypes = Array.isArray(item.suggestedTypes) ? item.suggestedTypes : []
                          const hasKeyboardMismatch = rawTypes.some((t) =>
                            ['Wireless', 'Mechanical', 'Bluetooth 5.2', 'Hot-swap', 'RGB Backlight', 'Gasket Mount'].includes(t)
                          )

                          let types = rawTypes
                          if (isCandle && (hasKeyboardMismatch || rawTypes.length === 0)) {
                            types = ['Soy Wax', 'Woody & Floral', 'Natural Wood Wick', 'Handmade Decor']
                          } else if (isCamera && (hasKeyboardMismatch || rawTypes.length === 0)) {
                            types = ['Mirrorless', 'Interchangeable Lens', '4K/60fps Video', 'Image Stabilization']
                          } else if (isFashion && (hasKeyboardMismatch || rawTypes.length === 0)) {
                            types = ['100% Cotton', 'Oversize', 'Wrinkle-Resistant', 'Breathable']
                          }

                          return (
                            <div className="flex flex-wrap gap-1 max-w-[200px]">
                              {types.length > 0 ? (
                                types.slice(0, 2).map((tag, idx) => (
                                  <span
                                    key={idx}
                                    className="px-1.5 py-0.5 bg-neutral-100 border border-neutral-200 rounded text-[10px] text-neutral-600"
                                  >
                                    {ADMIN_TAG_TRANSLATION_MAP[tag] || tag}
                                  </span>
                                ))
                              ) : (
                                <span className="text-neutral-400 italic text-[11px]">-</span>
                              )}
                              {types.length > 2 && (
                                <span className="px-1 py-0.5 text-[10px] text-neutral-400">
                                  +{types.length - 2}
                                </span>
                              )}
                            </div>
                          )
                        })()}
                      </td>

                      <td className="py-3.5 px-4 text-neutral-600 font-mono text-[11px] truncate max-w-[120px]">
                        {item.sellerId || 'N/A'}
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            isApproved
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : isRejected
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {isApproved ? 'APPROVED' : isRejected ? 'REJECTED' : 'PENDING'}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-neutral-500 text-[11px]">
                        {item.requestedAt
                          ? new Date(item.requestedAt).toLocaleDateString()
                          : 'Recent'}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {isPending && onApproveQuick && (
                            <button
                              type="button"
                              onClick={() => onApproveQuick(item)}
                              className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors flex items-center gap-1 shadow-2xs cursor-pointer"
                              title="Quick Approve"
                            >
                              <Icon name="check" className="size-3.5 text-emerald-600" />
                              Approve
                            </button>
                          )}

                          {isPending && onRejectQuick && (
                            <button
                              type="button"
                              onClick={() => setRejectModalItem(item)}
                              className="px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors flex items-center gap-1 shadow-2xs cursor-pointer"
                              title="Quick Reject"
                            >
                              <Icon name="close" className="size-3.5 text-rose-600" />
                              Reject
                            </button>
                          )}

                          {/* F34: Review / View Details - dời ra sau cùng để cột luôn thẳng hàng */}
                          <button
                            type="button"
                            onClick={() => setSelectedMapping(item)}
                            className="px-2.5 py-1 text-xs font-semibold text-neutral-700 bg-white border border-[#E5E2DA] hover:bg-neutral-50 rounded-lg transition-colors flex items-center gap-1 shadow-2xs cursor-pointer min-w-[72px] justify-center"
                            title="Review Mapping Details"
                          >
                            <Icon name="visibility" className="size-3.5 text-neutral-500" />
                            Review
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal chi tiết F34 kèm Approve (F35) / Reject (F36) */}
      {selectedMapping && (
        <CategoryMappingDetailModal
          mapping={selectedMapping}
          onClose={() => setSelectedMapping(null)}
          onDecisionComplete={() => {
            setSelectedMapping(null)
            onRefresh?.()
          }}
        />
      )}
          {/* Quick Reject Modal */}
      {rejectModalItem && (
        <QuickRejectModal
          mapping={rejectModalItem}
          isSubmitting={isRejecting}
          onClose={() => setRejectModalItem(null)}
          onConfirm={async (reason) => {
            try {
              setIsRejecting(true);
              await onRejectQuick?.(rejectModalItem, reason);
              setRejectModalItem(null);
            } finally {
              setIsRejecting(false);
            }
          }}
        />
      )}
    </div>
  );
}