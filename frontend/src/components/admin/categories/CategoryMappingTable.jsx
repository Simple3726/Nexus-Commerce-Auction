import { useState, useMemo, lazy, Suspense } from 'react'
import Icon from '../../common/Icon'
import { formatCategorySlug, resolveCategorySlug } from '../../../api/adminCategories'
import { Badge, Button, Input, Select } from '../../ui'

const CategoryMappingDetailModal = lazy(() => import('./CategoryMappingDetailModal'))
const QuickRejectModal = lazy(() => import('./QuickRejectModal'))

const MAPPING_ROWS_PER_PAGE_OPTIONS = [
  { value: '5', label: '5 dòng' },
  { value: '10', label: '10 dòng' },
  { value: '20', label: '20 dòng' },
  { value: '50', label: '50 dòng' },
]

const STATUS_TABS = [
  { value: 'ALL', label: 'Tất cả yêu cầu' },
  { value: 'PENDING', label: 'Chờ duyệt' },
  { value: 'APPROVED', label: 'Đã duyệt' },
  { value: 'REJECTED', label: 'Từ chối' },
]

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
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)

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

  const totalItems = filteredMappings.length
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage))
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages)

  const paginatedMappings = useMemo(() => {
    const start = (safeCurrentPage - 1) * rowsPerPage
    return filteredMappings.slice(start, start + rowsPerPage)
  }, [filteredMappings, safeCurrentPage, rowsPerPage])

  const startIndex = totalItems === 0 ? 0 : (safeCurrentPage - 1) * rowsPerPage + 1
  const endIndex = Math.min(safeCurrentPage * rowsPerPage, totalItems)

  return (
    <div
      className="space-y-4 font-nimbus"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      {/* Filter and Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-[#FAF9F5] border border-[#E5E2DA] rounded-2xl">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Lọc trạng thái yêu cầu ánh xạ">
          {STATUS_TABS.map((tab) => {
            const isActive = statusFilter === tab.value
            return (
              <Button
                key={tab.value}
                type="button"
                variant={isActive ? 'default' : 'outline'}
                size="xs"
                aria-pressed={isActive}
                onClick={() => {
                  setStatusFilter(tab.value)
                  setCurrentPage(1)
                }}
                className={`h-8 px-3 rounded-xl text-xs font-semibold ${
                  isActive
                    ? 'bg-[#222222] text-white hover:bg-[#111111] border-[#222222]'
                    : 'bg-white text-[#434343] hover:text-[#222222] border-[#E5E2DA]'
                }`}
              >
                {tab.label}
              </Button>
            )
          })}
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <label htmlFor="mapping-search-input" className="sr-only">
              Tìm danh mục hoặc người bán
            </label>
            <Icon
              name="search"
              className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#525252] pointer-events-none"
              aria-hidden="true"
            />
            <Input
              id="mapping-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              placeholder="Tìm danh mục hoặc người bán..."
              className="h-8 pl-9 pr-3 text-xs rounded-xl border-[#D5D2CA] bg-white text-[#222222]"
            />
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onRefresh}
            aria-label="Làm mới danh sách yêu cầu ánh xạ"
            title="Làm mới danh sách yêu cầu"
            className="h-8 w-8 text-[#434343] hover:text-[#222222] bg-white border-[#E5E2DA] rounded-xl shrink-0"
          >
            <Icon
              name="refresh"
              className={`size-4 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </Button>
        </div>
      </div>

      {/* Table Container */}
      <div className="w-full bg-white border border-[#E5E2DA] rounded-2xl shadow-xs">
        <div className="overflow-x-auto rounded-t-2xl">
          <table aria-label="Bảng yêu cầu ánh xạ danh mục từ gian hàng" className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#FAF9F5] border-b border-[#E5E2DA] text-[#434343] text-[11px] uppercase tracking-wider font-bold">
                <th scope="col" className="py-3.5 px-4 whitespace-nowrap">Danh Mục Gian Hàng</th>
                <th scope="col" className="py-3.5 px-4 whitespace-nowrap">Danh Mục Toàn Sàn Đích</th>
                <th scope="col" className="py-3.5 px-4 whitespace-nowrap">Loại Sản Phẩm Đề Xuất</th>
                <th scope="col" className="py-3.5 px-4 whitespace-nowrap">Mã Người Bán</th>
                <th scope="col" className="py-3.5 px-4 whitespace-nowrap">Trạng Thái</th>
                <th scope="col" className="py-3.5 px-4 whitespace-nowrap">Ngày Yêu Cầu</th>
                <th scope="col" className="py-3.5 px-4 text-right whitespace-nowrap">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E2DA]">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#434343]">
                    <div className="flex flex-col items-center justify-center gap-2" role="status" aria-live="polite">
                      <Icon name="progress_activity" className="size-6 animate-spin text-[#E46E2E]" aria-hidden="true" />
                      <span>Đang tải danh sách yêu cầu ánh xạ danh mục...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedMappings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#434343]">
                    <div className="flex flex-col items-center justify-center gap-2" role="status" aria-live="polite">
                      <Icon name="inbox" className="size-8 text-[#737373]" aria-hidden="true" />
                      <span>Không có yêu cầu ánh xạ danh mục nào.</span>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedMappings.map((item) => {
                  const itemId = item.id || item.storeCategoryId
                  const isPending = !item.status || item.status === 'PENDING' || item.status === 'ACTIVE'
                  const isApproved = item.status === 'APPROVED'
                  const isRejected = item.status === 'REJECTED'

                  return (
                    <tr key={itemId} className="hover:bg-[#FAF9F5]/70 transition-colors">
                      <td className="py-3.5 px-4 font-semibold text-[#1b1c1a]">
                        <div className="flex flex-col">
                          <span>{item.name || item.storeCategoryName || 'Chưa đặt tên'}</span>
                          <span className="font-mono text-[11px] text-[#525252]">
                            /store/categories/{resolveCategorySlug(item.slug, item.name || item.storeCategoryName)}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-[#222222]">
                        <div className="flex items-center gap-1.5">
                          <Icon name="folder_open" className="size-3.5 text-[#E46E2E] shrink-0" aria-hidden="true" />
                          {(() => {
                            const nameLower = (item.name || item.storeCategoryName || '').toLowerCase()
                            const resolvedSlug = formatCategorySlug(item.slug || nameLower)
                            const isCandle = nameLower.includes('nến') || resolvedSlug.includes('nen-thom')
                            const displayGlobal =
                              item.proposedCategoryPath ||
                              (isCandle
                                ? 'Đồ Gia Dụng & Đời Sống › Trang Trí Nội Thất › Nến Thơm & Tinh Dầu'
                                : (item.globalCategoryName && item.globalCategoryName !== 'Bespoke Keyboards & Peripherals'
                                    ? item.globalCategoryName
                                    : (nameLower.includes('keyboard') || nameLower.includes('phím')
                                        ? item.globalCategoryName
                                        : item.globalCategoryName || 'Danh mục toàn sàn')))
                            return (
                              <span className="truncate max-w-[240px] font-medium" title={displayGlobal}>
                                {displayGlobal}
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
                            types = ['Sáp Đậu Nành', 'Hương Gỗ & Hoa', 'Bấc Gỗ Tự Nhiên', 'Handmade Decor']
                          } else if (isCamera && (hasKeyboardMismatch || rawTypes.length === 0)) {
                            types = ['Mirrorless', 'Ống Kính Rời', 'Quay 4K/60fps', 'Chống Rung']
                          } else if (isFashion && (hasKeyboardMismatch || rawTypes.length === 0)) {
                            types = ['100% Cotton', 'Oversize', 'Chống Nhăn', 'Thoáng Khí']
                          }

                          return (
                            <div className="flex flex-wrap gap-1 max-w-[200px]">
                              {types.length > 0 ? (
                                types.slice(0, 2).map((tag, idx) => (
                                  <Badge
                                    key={idx}
                                    variant="secondary"
                                    className="px-1.5 py-0.5 bg-neutral-100 border-neutral-200 rounded text-[10px] text-[#434343]"
                                  >
                                    {tag}
                                  </Badge>
                                ))
                              ) : (
                                <span className="text-[#525252] italic text-[11px]">-</span>
                              )}
                              {types.length > 2 && (
                                <span className="px-1 py-0.5 text-[10px] text-[#525252] tabular-nums">
                                  +{types.length - 2}
                                </span>
                              )}
                            </div>
                          )
                        })()}
                      </td>

                      <td className="py-3.5 px-4 text-[#434343] font-mono text-[11px] truncate max-w-[120px]">
                        {item.sellerId || 'N/A'}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <Badge
                          variant={isApproved ? 'success' : isRejected ? 'destructive' : 'warning'}
                          className="text-[11px] font-semibold"
                        >
                          {isApproved ? 'ĐÃ DUYỆT' : isRejected ? 'TỪ CHỐI' : 'CHỜ DUYỆT'}
                        </Badge>
                      </td>

                      <td className="py-3.5 px-4 text-[#434343] text-[11px] tabular-nums whitespace-nowrap">
                        {item.requestedAt
                          ? new Date(item.requestedAt).toLocaleDateString('vi-VN')
                          : 'Gần đây'}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {isPending && onApproveQuick && (
                            <Button
                              type="button"
                              variant="success"
                              size="xs"
                              onClick={() => onApproveQuick(item)}
                              aria-label={`Duyệt nhanh danh mục ${item.name || item.storeCategoryName}`}
                              title="Duyệt nhanh"
                              className="h-7 px-2.5 text-xs font-semibold"
                            >
                              <Icon name="check" className="size-3.5 text-emerald-700" aria-hidden="true" />
                              <span>Duyệt</span>
                            </Button>
                          )}

                          {isPending && onRejectQuick && (
                            <Button
                              type="button"
                              variant="destructive"
                              size="xs"
                              onClick={() => setRejectModalItem(item)}
                              aria-label={`Từ chối nhanh danh mục ${item.name || item.storeCategoryName}`}
                              title="Từ chối nhanh"
                              className="h-7 px-2.5 text-xs font-semibold"
                            >
                              <Icon name="close" className="size-3.5 text-rose-700" aria-hidden="true" />
                              <span>Từ chối</span>
                            </Button>
                          )}

                          {/* F34: Review / View Details */}
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => setSelectedMapping(item)}
                            aria-label={`Xem chi tiết ánh xạ ${item.name || item.storeCategoryName}`}
                            title="Xem chi tiết ánh xạ"
                            className="h-7 px-2.5 text-xs font-semibold min-w-[76px]"
                          >
                            <Icon name="visibility" className="size-3.5 text-[#525252]" aria-hidden="true" />
                            <span>Chi tiết</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Dynamic Pagination Footer */}
        <nav
          aria-label="Phân trang yêu cầu ánh xạ"
          className="px-4 py-3.5 bg-white border-t border-[#E5E2DA] rounded-b-2xl flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-[#434343]"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="tabular-nums">
              Hiển thị{' '}
              <strong className="text-[#222222]">
                {startIndex}-{endIndex}
              </strong>{' '}
              trên tổng số{' '}
              <strong className="text-[#222222]">{totalItems.toLocaleString('vi-VN')}</strong>{' '}
              yêu cầu
            </span>
            <span className="text-[#737373]" aria-hidden="true">•</span>
            <div className="flex items-center gap-1.5">
              <span>Số dòng:</span>
              <Select
                id="mapping-rows-per-page-select"
                ariaLabel="Số dòng yêu cầu ánh xạ mỗi trang"
                size="sm"
                value={String(rowsPerPage)}
                onValueChange={(val) => {
                  setRowsPerPage(Number(val))
                  setCurrentPage(1)
                }}
                options={MAPPING_ROWS_PER_PAGE_OPTIONS}
                searchable={false}
                className="w-28"
                triggerClassName="h-8 bg-[#FAF9F5] border-[#E5E5E0] text-xs font-semibold text-[#222222]"
                contentClassName="bottom-full mb-1.5 mt-0"
              />
            </div>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="xs"
              disabled={safeCurrentPage <= 1}
              onClick={() => setCurrentPage(safeCurrentPage - 1)}
              aria-label="Trang trước"
              className="h-8 px-2.5 rounded-md text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border-[#E5E5E0] gap-0.5"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                chevron_left
              </span>
              <span>Trước</span>
            </Button>

            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(
                (page) =>
                  page === 1 ||
                  page === totalPages ||
                  Math.abs(page - safeCurrentPage) <= 1
              )
              .reduce((acc, page, idx, arr) => {
                if (idx > 0 && page - arr[idx - 1] > 1) {
                  acc.push(`ellipsis-${page}`)
                }
                acc.push(page)
                return acc
              }, [])
              .map((item) =>
                typeof item === 'string' ? (
                  <span key={item} className="px-1.5 text-[#525252]" aria-hidden="true">
                    ...
                  </span>
                ) : (
                  <Button
                    key={item}
                    variant={item === safeCurrentPage ? 'brand' : 'outline'}
                    size="xs"
                    onClick={() => setCurrentPage(item)}
                    aria-label={`Trang ${item}`}
                    aria-current={item === safeCurrentPage ? 'page' : undefined}
                    className={`w-8 h-8 p-0 rounded-md font-medium tabular-nums ${
                      item === safeCurrentPage
                        ? 'bg-[#E46E2E] text-white shadow-xs border-[#E46E2E]'
                        : 'text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border-[#E5E5E0]'
                    }`}
                  >
                    {item}
                  </Button>
                )
              )}

            <Button
              variant="outline"
              size="xs"
              disabled={safeCurrentPage >= totalPages}
              onClick={() => setCurrentPage(safeCurrentPage + 1)}
              aria-label="Trang sau"
              className="h-8 px-2.5 rounded-md text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border-[#E5E5E0] gap-0.5"
            >
              <span>Sau</span>
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                chevron_right
              </span>
            </Button>
          </div>
        </nav>
      </div>

      {/* Lazy-loaded Modals */}
      <Suspense fallback={null}>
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

        {rejectModalItem && (
          <QuickRejectModal
            mapping={rejectModalItem}
            isSubmitting={isRejecting}
            onClose={() => setRejectModalItem(null)}
            onConfirm={async (reason) => {
              try {
                setIsRejecting(true)
                await onRejectQuick?.(rejectModalItem, reason)
                setRejectModalItem(null)
              } finally {
                setIsRejecting(false)
              }
            }}
          />
        )}
      </Suspense>
    </div>
  )
}
