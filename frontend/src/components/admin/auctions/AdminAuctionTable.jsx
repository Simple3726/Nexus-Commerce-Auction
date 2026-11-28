import { useMemo } from 'react'
import { Button, Card, PaginationBar } from '../../ui'

export default function AdminAuctionTable({
  auctions = [],
  selectedIds = [],
  onToggleSelectAll,
  onToggleSelectOne,
  onViewDetails,
  onOpenBidMonitor,
  onForceCancel,
  onActionToast,
  currentPage = 1,
  onPageChange,
  rowsPerPage = 20,
  onRowsPerPageChange,
  isLoading = false,
}) {
  const totalPages = Math.max(1, Math.ceil(auctions.length / rowsPerPage))
  const safeCurrentPage = Math.min(currentPage, totalPages)

  const paginatedAuctions = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * rowsPerPage
    return auctions.slice(startIndex, startIndex + rowsPerPage)
  }, [auctions, safeCurrentPage, rowsPerPage])

  const isAllSelected =
    auctions.length > 0 && selectedIds.length === auctions.length

  return (
    <Card className="bg-[#FFFFFF] rounded-2xl border-[#E5E5E0] overflow-hidden shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#FAF9F5] border-b border-[#E5E5E0] text-[11px] font-bold uppercase tracking-wider text-[#434343]">
              <th scope="col" className="py-3.5 px-4 w-10 text-center">
                <input
                  type="checkbox"
                  disabled={isLoading}
                  checked={isAllSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Chọn tất cả phiên đấu giá"
                  className="rounded border-[#cfc4c5] accent-[#E46E2E] focus:ring-0 cursor-pointer disabled:opacity-40"
                />
              </th>
              <th scope="col" className="py-4 px-4 min-w-[280px] whitespace-nowrap">
                Lô Đấu Giá &amp; Sản Phẩm
              </th>
              <th scope="col" className="py-4 px-4 min-w-[180px] whitespace-nowrap">
                Người Bán / Ký Gửi
              </th>
              <th scope="col" className="py-4 px-4 min-w-[200px] whitespace-nowrap">
                Mức Giá &amp; Lượt Trả Giá
              </th>
              <th scope="col" className="py-4 px-4 min-w-[210px] whitespace-nowrap">
                Thời Lượng &amp; Lịch Trình
              </th>
              <th scope="col" className="py-4 px-4 min-w-[140px] whitespace-nowrap">Trạng Thái</th>
              <th scope="col" className="py-4 px-4 min-w-[140px] text-right whitespace-nowrap">Thao Tác</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E5E5E0] text-[13px]">
            {isLoading ? (
              [...Array(rowsPerPage > 5 ? 5 : rowsPerPage)].map((_, idx) => (
                <tr key={idx} className="animate-pulse">
                  <td className="py-4 px-4 text-center">
                    <div className="w-4 h-4 bg-gray-200 rounded mx-auto" />
                  </td>
                  <td className="py-4 px-4 min-w-[280px]">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-gray-200 shrink-0" />
                      <div className="space-y-1.5 flex-1">
                        <div className="h-4 bg-gray-200 rounded w-44" />
                        <div className="h-3 bg-gray-200 rounded w-28" />
                      </div>
                    </div>
                  </td>
                  <td className="py-4 px-4 min-w-[180px]">
                    <div className="space-y-1.5">
                      <div className="h-3.5 bg-gray-200 rounded w-32" />
                      <div className="h-3 bg-gray-200 rounded w-20" />
                    </div>
                  </td>
                  <td className="py-4 px-4 min-w-[200px]">
                    <div className="space-y-1.5">
                      <div className="h-4 bg-gray-200 rounded w-24" />
                      <div className="h-3 bg-gray-200 rounded w-28" />
                    </div>
                  </td>
                  <td className="py-4 px-4 min-w-[210px]">
                    <div className="space-y-1.5">
                      <div className="h-3.5 bg-gray-200 rounded w-36" />
                      <div className="h-3 bg-gray-200 rounded w-24" />
                    </div>
                  </td>
                  <td className="py-4 px-4 min-w-[120px]">
                    <div className="h-6 bg-gray-200 rounded-full w-20" />
                  </td>
                  <td className="py-4 px-4 min-w-[140px] text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <div className="w-8 h-8 bg-gray-200 rounded-lg" />
                      <div className="w-8 h-8 bg-gray-200 rounded-lg" />
                    </div>
                  </td>
                </tr>
              ))
            ) : auctions.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-[#434343]">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-[36px] text-gray-400">
                      gavel
                    </span>
                    <p className="text-sm font-medium">
                      Chưa có phiên đấu giá nào phù hợp với bộ lọc hiện tại.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              paginatedAuctions.map((auction) => {
                const isSelected = selectedIds.includes(auction.id)
                const statusLower = (auction.status || '').toLowerCase()
                const isLive = statusLower === 'live'
                const isClosing = statusLower === 'closing'
                const isUpcoming = statusLower === 'upcoming' || statusLower === 'scheduled'
                const isEscrow = statusLower === 'escrow_held'
                const isEnded = statusLower === 'ended'
                const isCancelled = statusLower === 'cancelled'

                return (
                  <tr
                    key={auction.id}
                    className={`transition-colors ${
                      isSelected
                        ? 'bg-[#FAF9F5]'
                        : isCancelled
                        ? 'bg-red-50/15 hover:bg-red-50/25'
                        : isClosing
                        ? 'bg-amber-50/20 hover:bg-amber-50/30'
                        : 'hover:bg-[#FAF9F5]/70'
                    }`}
                  >
                    <td className="py-3.5 px-4 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelectOne(auction.id)}
                        aria-label={`Chọn ${auction.title}`}
                        className="rounded border-[#cfc4c5] accent-[#E46E2E] focus:ring-0 cursor-pointer"
                      />
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded bg-[#efeeea] shrink-0 overflow-hidden border border-[#E5E5E0]">
                          <img
                            src={auction.image}
                            alt={auction.title}
                            className="w-full h-full object-cover"
                            loading="lazy"
                            decoding="async"
                          />
                        </div>
                        <div className="flex flex-col min-w-0 max-w-[280px]">
                          <span
                            onClick={() => onViewDetails(auction)}
                            className="text-sm font-semibold text-[#1b1c1a] truncate hover:text-[#E46E2E] cursor-pointer"
                            title={auction.title}
                          >
                            {auction.title}
                          </span>
                          <div className="flex items-center gap-2 text-xs text-[#555555] mt-1 whitespace-nowrap">
                            <span className="tabular-nums bg-[#efeeea] px-1.5 py-0.5 rounded text-[#222222] font-semibold">
                              {auction.code}
                            </span>
                            <span>•</span>
                            <span className="tabular-nums">
                              SKU: {auction.sku}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span className="text-sm font-semibold text-[#1b1c1a]">
                          {auction.seller?.name || 'Người bán trên sàn'}
                        </span>
                        <div className="flex items-center gap-1.5 text-xs text-[#555555] mt-0.5">
                          <span className="tabular-nums">{auction.seller?.id}</span>
                          {auction.seller?.badge && (
                            <>
                              <span>•</span>
                              <span
                                className={`font-semibold px-1 rounded text-[10px] ${
                                  auction.seller.badge === 'VIP'
                                    ? 'text-amber-800 bg-amber-50'
                                    : auction.seller.badge === 'Verified' || auction.seller.badge === 'Đã xác minh'
                                    ? 'text-blue-700 bg-blue-50'
                                    : auction.seller.badge === 'Certified' || auction.seller.badge === 'Chứng nhận'
                                    ? 'text-purple-700 bg-purple-50'
                                    : auction.seller.badge === 'Suspended' || auction.seller.badge === 'Đình chỉ'
                                    ? 'text-red-700 bg-red-50'
                                    : 'text-[#434343] bg-[#efeeea]'
                                }`}
                              >
                                {auction.seller.badge}
                              </span>
                            </>
                          )}
                          {auction.seller?.score && (
                            <>
                              <span>•</span>
                              <span className="text-emerald-700 font-medium">
                                {auction.seller.score}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="flex flex-col">
                        <div className="flex items-baseline gap-2">
                          <span
                            className={`text-[15px] font-bold tabular-nums ${
                              isCancelled
                                ? 'line-through text-[#ba1a1a]'
                                : isUpcoming
                                ? 'text-[#434343]'
                                : 'text-[#1b1c1a]'
                            }`}
                          >
                            {auction.currentBidFormatted}
                          </span>
                          <span
                            className={`text-xs font-medium ${
                              auction.hammerPrice || auction.completed
                                ? 'text-emerald-700'
                                : isCancelled
                                ? 'text-[#ba1a1a]'
                                : 'text-[#555555]'
                            }`}
                          >
                            {auction.hammerPrice
                              ? 'Giá chốt búa'
                              : auction.completed
                              ? 'Đã hoàn tất'
                              : isCancelled
                              ? '(Đã hủy)'
                              : `(${auction.bidCount || 0} lượt trả giá)`}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs mt-1">
                          {isCancelled ? (
                            <span className="text-[#ba1a1a]">
                              Lý do: {auction.cancelReason || auction.cancellationReason || 'Đã hủy bởi quản trị viên'}
                            </span>
                          ) : auction.winner ? (
                            <span className="text-[#434343]">
                              Thắng phiên:{' '}
                              <strong className="tabular-nums text-[#1b1c1a]">
                                {auction.winner}
                              </strong>{' '}
                              • {auction.bidCount || 0} lượt
                            </span>
                          ) : (
                            <>
                              <span className="text-[#555555] tabular-nums">
                                Khởi điểm: {auction.startPriceFormatted}
                              </span>
                              <span>•</span>
                              <span
                                className={
                                  auction.reserveMet
                                    ? 'text-emerald-700 font-semibold'
                                    : 'text-[#555555]'
                                }
                              >
                                {auction.reserveStatus}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="flex flex-col">
                        <div
                          className={`flex items-center gap-1.5 font-semibold text-[13px] ${
                            isClosing
                              ? 'text-[#E46E2E] font-bold'
                              : isUpcoming
                              ? 'text-sky-700'
                              : isCancelled
                              ? 'text-[#ba1a1a]'
                              : 'text-[#1b1c1a]'
                          }`}
                        >
                          {auction.timeIcon && (
                            <span
                              className={`material-symbols-outlined text-[15px] ${
                                auction.timeIconColor || ''
                              }`}
                            >
                              {auction.timeIcon}
                            </span>
                          )}
                          <span className="tabular-nums">{auction.timeStatus}</span>
                        </div>
                        <div className="text-xs text-[#555555] tabular-nums mt-0.5">
                          {auction.dateRange}
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      {isLive && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                          ĐANG DIỄN RA
                        </span>
                      )}
                      {isClosing && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap bg-amber-50 text-amber-800 border border-amber-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-ping"></span>
                          SẮP ĐÓNG PHIÊN
                        </span>
                      )}
                      {isUpcoming && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap bg-sky-50 text-sky-700 border border-sky-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-sky-600"></span>
                          SẮP DIỄN RA
                        </span>
                      )}
                      {isEscrow && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap bg-[#efeeea] text-[#434343] border border-[#cfc4c5]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#7e7576]"></span>
                          GIỮ KÝ QUỸ
                        </span>
                      )}
                      {isEnded && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap bg-[#FAF9F5] text-[#434343] border border-[#E5E5E0]">
                          <span className="material-symbols-outlined text-[14px] text-emerald-600">
                            verified
                          </span>
                          ĐÃ KẾT THÚC
                        </span>
                      )}
                      {isCancelled && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap bg-red-50 text-[#ba1a1a] border border-red-200">
                          <span className="material-symbols-outlined text-[14px]">
                            block
                          </span>
                          ĐÃ HỦY
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => onViewDetails(auction)}
                          aria-label={`Xem chi tiết phiên đấu giá ${auction.code}`}
                          className="rounded hover:bg-[#efeeea] text-[#434343] hover:text-[#222222]"
                          title="Xem chi tiết"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            visibility
                          </span>
                        </Button>

                        {(isLive || isClosing) && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => onOpenBidMonitor(auction)}
                            aria-label={`Theo dõi luồng trả giá trực tiếp ${auction.code}`}
                            className="rounded hover:bg-[#efeeea] text-[#434343] hover:text-[#222222]"
                            title="Theo dõi luồng trả giá trực tiếp"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              monitoring
                            </span>
                          </Button>
                        )}

                        {isUpcoming && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() =>
                              onActionToast(
                                `Đang mở chỉnh sửa lịch trình cho phiên ${auction.code}`
                              )
                            }
                            aria-label={`Chỉnh sửa lịch trình ${auction.code}`}
                            className="rounded hover:bg-[#efeeea] text-[#434343] hover:text-[#222222]"
                            title="Chỉnh sửa lịch trình"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              edit_calendar
                            </span>
                          </Button>
                        )}

                        {(isEscrow || isEnded) && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() =>
                              onActionToast(
                                `Đã mở sổ cái quyết toán ký quỹ cho phiên ${auction.code}`
                              )
                            }
                            aria-label={`Xem sổ cái quyết toán ${auction.code}`}
                            className="rounded hover:bg-[#efeeea] text-[#434343] hover:text-[#222222]"
                            title="Xem sổ cái quyết toán"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              receipt_long
                            </span>
                          </Button>
                        )}

                        {(isEscrow || isEnded) && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() =>
                              onActionToast(
                                `Đã hiển thị nhật ký kiểm toán cho phiên ${auction.code}`
                              )
                            }
                            aria-label={`Nhật ký kiểm toán ${auction.code}`}
                            className="rounded hover:bg-[#efeeea] text-[#434343] hover:text-[#222222]"
                            title="Nhật ký kiểm toán"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              history
                            </span>
                          </Button>
                        )}

                        {isCancelled && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() =>
                              onActionToast(
                                `Báo cáo sự cố bảo mật cho phiên ${auction.code}`
                              )
                            }
                            aria-label={`Xem biên bản hủy phiên ${auction.code}`}
                            className="rounded hover:bg-[#efeeea] text-[#ba1a1a] hover:text-[#222222]"
                            title="Xem biên bản hủy phiên"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              find_in_page
                            </span>
                          </Button>
                        )}

                        {(isLive || isClosing || isUpcoming) && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => onForceCancel(auction)}
                            aria-label={`Cưỡng chế hủy phiên ${auction.code}`}
                            className="rounded hover:bg-red-50 text-[#ba1a1a]"
                            title="Cưỡng chế hủy phiên (Có kiểm toán)"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              cancel
                            </span>
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {!isLoading && auctions.length > 0 && (
        <PaginationBar
          currentPage={safeCurrentPage}
          totalPages={totalPages}
          totalItems={auctions.length}
          pageSize={rowsPerPage}
          pageSizeOptions={[10, 20, 50, 100]}
          onPageChange={onPageChange}
          onPageSizeChange={(nextSize) => {
            onRowsPerPageChange?.(nextSize)
            onPageChange?.(1)
          }}
          itemLabel="phiên đấu giá"
          ariaLabel="Phân trang danh sách phiên đấu giá"
          className="px-4 py-3.5 border-t border-[#E5E5E0] bg-[#FFFFFF] rounded-none border-x-0 border-b-0"
        />
      )}
    </Card>
  )
}
