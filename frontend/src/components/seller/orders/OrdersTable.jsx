import { useState } from 'react';
import Icon from '../../common/Icon';
import { Badge, Button, Card, Select } from '../../ui';
import { getPaymentMethodMeta } from '../../../api/orders';

const PAGE_SIZE_OPTIONS = [
  { value: '10', label: '10 / trang' },
  { value: '20', label: '20 / trang' },
  { value: '50', label: '50 / trang' },
  { value: '100', label: '100 / trang' },
];

function buildPageNumbers(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = [1];
  if (current > 3) pages.push('ellipsis-left');
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (current < total - 2) pages.push('ellipsis-right');
  pages.push(total);
  return pages;
}

function formatVND(amount) {
  return new Intl.NumberFormat('vi-VN').format(amount) + ' đ';
}

function getStatusBadge(status) {
  switch (status) {
    case 'PENDING_PAYMENT':
      return {
        bg: 'bg-amber-50 text-amber-900 border-amber-200',
        dot: 'bg-amber-500',
        label: 'Chờ thanh toán',
      };
    case 'PAID':
    case 'PENDING':
      return {
        bg: 'bg-sky-50 text-sky-800 border-sky-200',
        dot: 'bg-sky-600',
        label: 'Đã thanh toán – chờ xác nhận',
      };
    case 'CONFIRMED':
    case 'READY_TO_SHIP':
      return {
        bg: 'bg-blue-50 text-blue-900 border-blue-200',
        dot: 'bg-blue-700',
        label: 'Đã xác nhận – chờ tạo vận đơn',
      };
    case 'PROCESSING':
      return {
        bg: 'bg-purple-50 text-purple-900 border-purple-200',
        dot: 'bg-purple-600',
        label: 'Đang chuẩn bị hàng – chờ GHN lấy',
      };
    case 'SHIPPED':
    case 'IN_TRANSIT':
      return {
        bg: 'bg-orange-50 text-orange-900 border-orange-200',
        dot: 'bg-orange-600',
        label: 'Đang giao hàng',
      };
    case 'DELIVERED':
      return {
        bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        dot: 'bg-emerald-600',
        label: 'Đã giao thành công',
      };
    case 'CANCELLED':
    case 'CANCELLED_RETURN':
      return {
        bg: 'bg-rose-50 text-rose-800 border-rose-200',
        dot: 'bg-rose-500',
        label: 'Đã hủy',
      };
    case 'REFUNDED':
      return {
        bg: 'bg-neutral-100 text-neutral-800 border-neutral-300',
        dot: 'bg-neutral-500',
        label: 'Đã hoàn tiền',
      };
    default:
      return {
        bg: 'bg-gray-50 text-gray-700 border-gray-200',
        dot: 'bg-gray-400',
        label: status,
      };
  }
}

function OrderItemThumbnail({ src, alt, isEnriching }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const resolvedSrc = src && failedSrc !== src ? src : null;

  if (resolvedSrc) {
    return (
      <img
        src={resolvedSrc}
        alt={alt}
        loading="lazy"
        decoding="async"
        className="w-12 h-12 rounded-lg object-cover border border-[#DDD8CE] bg-white shrink-0"
        onError={() => setFailedSrc(src)}
      />
    );
  }

  if (!src && isEnriching) {
    return (
      <div
        className="w-12 h-12 rounded-lg border border-[#E5E2DA] bg-[#F4F2EC] animate-pulse shrink-0"
        aria-hidden="true"
      />
    );
  }

  return (
    <div
      className="w-12 h-12 rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] text-[#A1A1AA] flex items-center justify-center shrink-0"
      aria-hidden="true"
    >
      <Icon name="image" className="size-4" />
    </div>
  );
}

export function OrdersTable({
  orders,
  selectedOrderIds,
  onSelectOrder,
  onSelectAll,
  onConfirmOrder,
  onCreateShipment,
  creatingShipmentId = null,
  onPrintLabel,
  onViewDetail,
  onBatchConfirm,
  onBatchPrint,
  isLoading = false,
  isEnrichingImages = false,
}) {
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const totalPages = Math.ceil(orders.length / itemsPerPage) || 1;
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedOrders = orders.slice(
    (safeCurrentPage - 1) * itemsPerPage,
    safeCurrentPage * itemsPerPage
  );

  const isAllSelected =
    paginatedOrders.length > 0 &&
    paginatedOrders.every((o) => selectedOrderIds.includes(o.id));
  const isPartiallySelected =
    selectedOrderIds.length > 0 && !isAllSelected;

  return (
    <Card className="bg-white border-[#E5E2DA] rounded-2xl shadow-sm flex flex-col">
      {/* Batch Floating Action Bar */}
      {selectedOrderIds.length > 0 && (
        <div
          role="region"
          aria-label="Thao tác hàng loạt đơn hàng"
          className="bg-[#1A1A1A] text-white px-5 py-2.5 rounded-t-2xl flex items-center justify-between gap-4 transition-all"
        >
          <div className="flex items-center gap-2.5">
            <Badge
              variant="default"
              className="w-5 h-5 p-0 justify-center rounded-full bg-[#E46E2E] text-white text-[11px] font-bold"
            >
              {selectedOrderIds.length}
            </Badge>
            <span className="text-xs font-medium">
              đơn hàng đã chọn
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="success"
              size="xs"
              onClick={onBatchConfirm}
              className="bg-emerald-600 hover:bg-emerald-500 text-white border-transparent rounded-md"
            >
              Xác nhận hàng loạt
            </Button>
            <Button
              type="button"
              variant="brand"
              size="xs"
              onClick={onBatchPrint}
              className="rounded-md"
            >
              In tem ({selectedOrderIds.length})
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => onSelectAll(false)}
              className="text-[#D4D4D8] hover:text-white hover:bg-white/10"
            >
              Bỏ chọn
            </Button>
          </div>
        </div>
      )}

      {/* Main Table Container */}
      <div className="overflow-x-auto">
        <table
          aria-label="Danh sách đơn hàng của người bán"
          className="w-full text-left border-collapse text-sm"
        >
          <thead>
            <tr className="bg-[#FAF9F5] border-b border-[#E5E2DA] text-xs font-semibold text-[#52525B] uppercase tracking-wide">
              <th scope="col" className="py-4 px-4 w-10 text-center">
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả đơn hàng trên trang"
                  checked={isAllSelected}
                  ref={(input) => {
                    if (input) input.indeterminate = isPartiallySelected;
                  }}
                  onChange={(e) => onSelectAll(e.target.checked)}
                  className="rounded border-[#DDD8CE] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer size-4"
                />
              </th>
              <th scope="col" className="py-4 px-4 min-w-[175px] whitespace-nowrap">Mã đơn hàng</th>
              <th scope="col" className="py-4 px-4 min-w-[220px] whitespace-nowrap">Khách hàng</th>
              <th scope="col" className="py-4 px-4 min-w-[270px] whitespace-nowrap">Sản phẩm</th>
              <th scope="col" className="py-4 px-4 min-w-[195px] whitespace-nowrap">Tổng thanh toán</th>
              <th scope="col" className="py-4 px-4 min-w-[240px] whitespace-nowrap">Trạng thái</th>
              <th scope="col" className="py-4 px-4 min-w-[125px] text-right whitespace-nowrap">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EBE8DF]">
            {isLoading && orders.length === 0 ? (
              <tr>
                <td colSpan="7" className="py-12 text-center text-[#52525B]">
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex flex-col items-center justify-center gap-2"
                  >
                    <div className="w-11 h-11 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E]">
                      <Icon name="sync" aria-hidden="true" className="size-5 animate-spin" />
                    </div>
                    <span className="font-semibold text-sm text-[#222222]">
                      Đang tải danh sách đơn hàng...
                    </span>
                    <span className="text-xs text-[#52525B]">
                      Hệ thống đang đồng bộ đơn hàng của shop, vui lòng chờ giây lát.
                    </span>
                  </div>
                </td>
              </tr>
            ) : paginatedOrders.length === 0 ? (
              <tr>
                <td colSpan="7" className="py-12 text-center text-[#52525B]">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <Icon name="search_off" aria-hidden="true" className="size-6 text-[#52525B]" />
                    <span className="font-medium text-sm text-[#333333]">
                      Không tìm thấy đơn hàng nào
                    </span>
                    <span className="text-xs text-[#52525B]">
                      Hãy thử điều chỉnh lại bộ lọc hoặc từ khóa tìm kiếm.
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              paginatedOrders.map((order) => {
                const isSelected = selectedOrderIds.includes(order.id);
                const badge = getStatusBadge(order.status);

                return (
                  <tr
                    key={order.id}
                    className={`hover:bg-[#FAF9F5]/70 transition-colors ${
                      isSelected ? 'bg-orange-50/40' : ''
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="py-4 px-4 text-center align-top">
                      <input
                        type="checkbox"
                        aria-label={`Chọn đơn hàng ${order.orderNumber}`}
                        checked={isSelected}
                        onChange={(e) => onSelectOrder(order.id, e.target.checked)}
                        className="rounded border-[#DDD8CE] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer size-4 mt-0.5"
                      />
                    </td>

                    {/* Order ID & Time */}
                    <td className="py-4 px-4 align-top">
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => onViewDetail(order)}
                          className="font-bold text-[#1A1A1A] hover:text-[#E46E2E] cursor-pointer tabular-nums text-sm block text-left whitespace-nowrap rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
                        >
                          {order.orderNumber}
                        </button>
                        <Badge
                          variant="secondary"
                          className={`rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${
                            order.type === 'AUCTION_WIN'
                              ? 'bg-purple-50 text-purple-800 border-purple-200'
                              : 'bg-neutral-100 text-neutral-700 border-neutral-200'
                          }`}
                        >
                          {order.typeLabel || (order.type === 'AUCTION_WIN' ? 'Đấu giá thắng' : 'Mua trực tiếp')}
                        </Badge>
                        <div className="text-xs text-[#52525B] tabular-nums whitespace-nowrap">{order.displayTime}</div>
                      </div>
                    </td>

                    {/* Buyer Information */}
                    <td className="py-4 px-4 align-top">
                      <div className="space-y-1">
                        <div className="text-sm font-semibold text-[#1A1A1A]">
                          {order.buyer.name}
                        </div>
                        <div className="text-[13px] font-medium text-[#4A4A4A] tabular-nums">
                          {order.buyer.phone}
                        </div>
                        <div
                          className="text-[13px] leading-snug text-[#52525B] line-clamp-2 max-w-[240px]"
                          title={order.buyer.address}
                        >
                          {order.buyer.address}
                        </div>
                      </div>
                    </td>

                    {/* Products details */}
                    <td className="py-4 px-4 align-top">
                      <div className="space-y-2.5">
                        {order.items.map((item, idx) => (
                          <div key={idx} className="flex items-start gap-3">
                            <OrderItemThumbnail
                              src={item.thumbnail || item.image}
                              alt={item.title}
                              isEnriching={isEnrichingImages}
                            />
                            <div className="space-y-0.5 min-w-0">
                              <p
                                className="font-semibold text-sm text-[#1A1A1A] line-clamp-1"
                                title={item.title}
                              >
                                {item.title}
                              </p>
                              <p className="text-xs text-[#52525B] line-clamp-1">
                                {item.variant || item.condition || 'Chính hãng'}
                              </p>
                              <div className="flex items-center gap-2 text-[13px] whitespace-nowrap">
                                <span className="tabular-nums text-[#E46E2E] font-semibold">
                                  {formatVND(item.unitPrice)}
                                </span>
                                <span className="text-xs font-medium text-[#52525B]">×{item.quantity}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </td>

                    {/* Financials & Payout */}
                    <td className="py-4 px-4 align-top">
                      <div className="space-y-1">
                        <div className="text-[15px] font-bold text-[#1A1A1A] tabular-nums whitespace-nowrap">
                          {formatVND(order.financials?.escrowTotal || order.financials?.totalAmount || 0)}
                        </div>
                        <div className="text-[13px] text-[#52525B] tabular-nums whitespace-nowrap">
                          Thực nhận:{' '}
                          <span className="font-semibold text-emerald-700 whitespace-nowrap">
                            {formatVND(order.financials?.sellerNet ?? order.financials?.netSellerPayout ?? order.financials?.subtotal ?? order.financials?.escrowTotal ?? 0)}
                          </span>
                        </div>
                        {(() => {
                          const pm = getPaymentMethodMeta(order.paymentMethod);
                          return (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border whitespace-nowrap ${pm.badgeClass}`}
                              title={pm.label}
                            >
                              {pm.shortLabel}
                            </span>
                          );
                        })()}
                      </div>
                    </td>

                    {/* Status & Carrier */}
                    <td className="py-4 px-4 align-top">
                      <div className="space-y-1.5">
                        <Badge
                          className={`gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full border whitespace-nowrap ${badge.bg}`}
                        >
                          <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full shrink-0 ${badge.dot}`}></span>
                          <span>{badge.label}</span>
                        </Badge>
                        <div className="text-xs font-medium text-[#52525B] whitespace-nowrap">
                          {order.fulfillment?.carrier || 'Giao Hàng Nhanh (GHN)'}
                        </div>
                        {order.fulfillment?.trackingNumber && order.fulfillment.trackingNumber !== 'Chưa tạo vận đơn' && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 bg-orange-50 border border-orange-200 rounded text-xs tabular-nums font-medium text-[#E46E2E] whitespace-nowrap">
                            <span>GHN:</span>
                            <span className="font-bold">{order.fulfillment.trackingNumber}</span>
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Actions Column */}
                    <td className="py-4 px-4 align-top text-right">
                      <div className="flex flex-col items-end gap-1.5">
                        {(order.status === 'PAID' ||
                          order.status === 'PENDING' ||
                          (String(order.paymentMethod || order.payment?.method || '').toUpperCase().includes('COD') &&
                            order.status === 'PENDING_PAYMENT')) && (
                          <Button
                            type="button"
                            variant="brand"
                            size="xs"
                            onClick={() => onConfirmOrder(order)}
                            className="h-8 px-3 text-[13px] font-semibold rounded-md shadow-2xs"
                          >
                            Xác nhận đơn
                          </Button>
                        )}

                        {(order.status === 'CONFIRMED' || order.status === 'READY_TO_SHIP') && (
                          <Button
                            type="button"
                            size="xs"
                            disabled={creatingShipmentId === order.id}
                            onClick={() =>
                              onCreateShipment
                                ? Promise.resolve(onCreateShipment(order)).catch(() => {})
                                : onViewDetail(order)
                            }
                            className="h-8 px-3 text-[13px] font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md shadow-2xs border-transparent"
                          >
                            {creatingShipmentId === order.id ? 'Đang tạo mã...' : 'Tạo vận đơn GHN'}
                          </Button>
                        )}

                        {order.status === 'PROCESSING' && (
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => onPrintLabel(order)}
                            className="h-8 px-2.5 text-[13px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border-blue-200 rounded-md"
                          >
                            In tem A5
                          </Button>
                        )}

                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => onViewDetail(order)}
                          className="h-7 px-2 text-xs text-[#52525B] hover:text-[#1A1A1A] font-medium rounded-md"
                        >
                          Chi tiết
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {orders.length > 0 && (
        <nav
          aria-label="Phân trang danh sách đơn hàng"
          className="bg-[#FAF9F5] border-t border-[#E5E2DA] px-4 py-3 rounded-b-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#52525B]"
        >
          <div className="flex items-center gap-3 flex-wrap">
            <span>
              Hiển thị{' '}
              <strong className="text-[#1A1A1A] tabular-nums">
                {Math.min((safeCurrentPage - 1) * itemsPerPage + 1, orders.length)}
              </strong>{' '}
              -{' '}
              <strong className="text-[#1A1A1A] tabular-nums">
                {Math.min(safeCurrentPage * itemsPerPage, orders.length)}
              </strong>{' '}
              trong tổng số{' '}
              <strong className="text-[#1A1A1A] tabular-nums">{orders.length}</strong> đơn hàng
            </span>
            <div className="w-32">
              <Select
                id="seller-orders-page-size"
                ariaLabel="Số đơn hàng mỗi trang"
                value={String(itemsPerPage)}
                onValueChange={(val) => {
                  const next = Number(val) || 10;
                  setItemsPerPage(next);
                  setCurrentPage(1);
                }}
                options={PAGE_SIZE_OPTIONS}
                searchable={false}
                size="sm"
                triggerClassName="bg-white border-[#E5E2DA]"
              />
            </div>
          </div>

          <div className="flex items-center gap-1 self-center sm:self-auto flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={safeCurrentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(1, Math.min(p, totalPages) - 1))}
              className="bg-white border-[#E5E2DA] text-[#3F3F46]"
            >
              Trước
            </Button>

            {buildPageNumbers(safeCurrentPage, totalPages).map((entry) =>
              typeof entry === 'string' ? (
                <span key={entry} aria-hidden="true" className="px-1.5 text-[#52525B]">
                  …
                </span>
              ) : (
                <Button
                  key={entry}
                  type="button"
                  variant={safeCurrentPage === entry ? 'brand' : 'outline'}
                  size="xs"
                  aria-label={`Trang ${entry}`}
                  aria-current={safeCurrentPage === entry ? 'page' : undefined}
                  onClick={() => setCurrentPage(entry)}
                  className={
                    safeCurrentPage === entry
                      ? 'w-7 px-0 font-semibold shadow-xs'
                      : 'w-7 px-0 border-[#E5E2DA] bg-white hover:bg-[#FAF9F5] text-[#3F3F46]'
                  }
                >
                  {entry}
                </Button>
              )
            )}

            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={safeCurrentPage === totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, Math.max(1, p) + 1))}
              className="bg-white border-[#E5E2DA] text-[#3F3F46]"
            >
              Sau
            </Button>
          </div>
        </nav>
      )}
    </Card>
  );
}
