import { cn } from './cn';

/**
 * Base Skeleton block with NEXUS warm neutral pulse animation.
 */
export function Skeleton({ className, ...props }) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn(
        'animate-pulse rounded-xl bg-[#E6E4DD]',
        className
      )}
      {...props}
    />
  );
}

/**
 * Standardized Product Card Grid Skeleton preventing Cumulative Layout Shift (CLS)
 * across Catalog, Storefront, and Home feeds (mobile 2-col, desktop 4-col).
 */
export function ProductCardSkeleton({
  count = 8,
  gridClassName = 'grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5',
  cardClassName,
}) {
  const safeCount = Math.max(1, Number(count) || 8);
  return (
    <div
      data-slot="product-card-skeleton"
      role="status"
      aria-label="Đang tải danh sách sản phẩm"
      className={gridClassName}
    >
      {Array.from({ length: safeCount }).map((_, idx) => (
        <div
          key={idx}
          className={cn(
            'bg-white border border-[#EAEAEA] rounded-2xl overflow-hidden p-3 sm:p-4 space-y-3 sm:space-y-4 h-72 sm:h-96 flex flex-col justify-between shadow-2xs',
            cardClassName
          )}
        >
          <div className="space-y-3">
            <Skeleton className="aspect-square rounded-xl w-full bg-[#E6E4DD]" />
            <Skeleton className="h-3.5 w-1/3 rounded bg-[#E6E4DD]" />
            <Skeleton className="h-4 w-3/4 rounded bg-[#E6E4DD]" />
          </div>
          <Skeleton className="h-7 sm:h-8 w-full rounded-lg bg-[#E6E4DD]" />
        </div>
      ))}
    </div>
  );
}

/**
 * Standardized Table Rows Skeleton for Seller and Admin management tables.
 */
export function TableRowsSkeleton({
  rows = 5,
  columns = 5,
  className,
}) {
  const safeRows = Math.max(1, Number(rows) || 5);
  const safeCols = Math.max(1, Number(columns) || 5);
  return (
    <div
      data-slot="table-rows-skeleton"
      role="status"
      aria-label="Đang tải dữ liệu bảng"
      className={cn('divide-y divide-[#E5E5E0] bg-white rounded-2xl border border-[#E5E5E0] overflow-hidden', className)}
    >
      {Array.from({ length: safeRows }).map((_, rIdx) => (
        <div
          key={rIdx}
          className="px-4 py-3.5 flex items-center justify-between gap-4"
        >
          {Array.from({ length: safeCols }).map((__, cIdx) => (
            <Skeleton
              key={cIdx}
              className={cn(
                'h-4 rounded-md bg-surface-container-low',
                cIdx === 0 ? 'w-28 sm:w-40' : cIdx === safeCols - 1 ? 'w-16' : 'flex-1 max-w-[140px]'
              )}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Standardized Card List Skeleton for Orders, Bids, Vouchers, or Shipping Quotes.
 */
export function CardListSkeleton({
  count = 3,
  className,
  itemClassName,
}) {
  const safeCount = Math.max(1, Number(count) || 3);
  return (
    <div
      data-slot="card-list-skeleton"
      role="status"
      aria-label="Đang tải danh sách"
      className={cn('space-y-3', className)}
    >
      {Array.from({ length: safeCount }).map((_, idx) => (
        <div
          key={idx}
          className={cn(
            'p-4 rounded-xl border border-neutral-200 bg-neutral-50/80 flex items-center justify-between gap-4',
            itemClassName
          )}
        >
          <div className="space-y-2 flex-1">
            <Skeleton className="h-4 w-1/3 rounded bg-neutral-200" />
            <Skeleton className="h-3 w-1/2 rounded bg-neutral-200" />
          </div>
          <Skeleton className="h-5 w-20 rounded bg-neutral-200 shrink-0" />
        </div>
      ))}
    </div>
  );
}

/**
 * Dedicated Skeleton for LiveAuctionRoomPage (/auctions/:id)
 * Matches Section 1 (AuctionMediaViewer with vertical thumbnails, title overlay, and price card)
 * and Section 2 (2-column 5-Spec Card + Bidding Console).
 */
export function AuctionRoomSkeleton({ withHeader = false, className }) {
  return (
    <div
      data-slot="auction-room-skeleton"
      role="status"
      aria-live="polite"
      aria-label="Đang tải thông tin phòng đấu giá"
      className={cn('min-h-screen bg-[#FAF9F5] flex flex-col', className)}
    >
      <span className="sr-only">Đang tải thông tin phòng đấu giá...</span>
      {withHeader && (
        <header className="h-16 sm:h-20 bg-white border-b border-[#E5E5E0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <Skeleton className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl" />
            <Skeleton className="w-24 sm:w-28 h-5 rounded-lg" />
          </div>
          <Skeleton className="hidden md:block flex-1 max-w-md h-10 rounded-full" />
          <div className="flex items-center gap-2.5">
            <Skeleton className="w-9 h-9 rounded-full" />
            <Skeleton className="w-9 h-9 rounded-full" />
            <Skeleton className="hidden sm:block w-28 h-9 rounded-full" />
          </div>
        </header>
      )}

      <div className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10 py-4 sm:py-6 space-y-6 flex-1">
        {/* Section 1: AuctionMediaViewer Full Showcase Skeleton */}
        <div className="relative w-full h-[64vh] min-h-[420px] max-h-[640px] rounded-3xl bg-white border border-[#E5E5E0] p-5 sm:p-7 flex flex-col justify-between overflow-hidden shadow-xs">
          {/* Top bar: Live badge & viewer/bidder counters */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Skeleton className="h-7 w-32 rounded-full" />
              <Skeleton className="h-7 w-24 rounded-full" />
            </div>
            <Skeleton className="h-8 w-8 rounded-full" />
          </div>

          {/* Middle: Left vertical thumbnail rail + center artwork placeholder */}
          <div className="flex items-center justify-between gap-6 my-auto">
            <div className="hidden sm:flex flex-col gap-2.5">
              {[0, 1, 2, 3].map((idx) => (
                <Skeleton key={idx} className="w-14 h-14 rounded-xl" />
              ))}
            </div>
            <Skeleton className="w-full max-w-xl h-52 sm:h-64 mx-auto rounded-2xl" />
            <div className="hidden sm:block w-14" />
          </div>

          {/* Bottom: Left Title & Description + Right Current Bid Glass Card */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-4">
            <div className="space-y-2.5 flex-1 max-w-xl">
              <Skeleton className="h-4 w-36 rounded-md" />
              <Skeleton className="h-7 sm:h-8 w-4/5 rounded-xl" />
              <Skeleton className="h-4 w-2/3 rounded-md" />
            </div>
            <div className="w-full sm:w-72 rounded-2xl bg-[#FAF9F5] border border-[#E5E5E0] p-4 space-y-2 shrink-0">
              <div className="flex items-center justify-between">
                <Skeleton className="h-3.5 w-24 rounded" />
                <Skeleton className="h-4 w-16 rounded-full" />
              </div>
              <Skeleton className="h-8 w-44 rounded-lg" />
              <Skeleton className="h-3 w-32 rounded" />
            </div>
          </div>
        </div>

        {/* Section 2: 2-Column Spec Card (Left) + Bidding Console & Countdown (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left 6 cols: Spec overlay card skeleton */}
          <div className="lg:col-span-6 rounded-2xl bg-white border border-[#E5E5E0] min-h-[340px] p-5 sm:p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <Skeleton className="h-3.5 w-32 rounded" />
              <Skeleton className="h-6 w-3/4 rounded-lg" />
            </div>
            <Skeleton className="w-full flex-1 min-h-[140px] rounded-xl" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="rounded-xl bg-[#FAF9F5] border border-[#EAEAEA] p-2.5 space-y-1.5">
                  <Skeleton className="h-3 w-14 rounded" />
                  <Skeleton className="h-4 w-20 rounded" />
                </div>
              ))}
            </div>
          </div>

          {/* Right 6 cols: Live Bidding Console Skeleton */}
          <div className="lg:col-span-6 rounded-2xl bg-white border border-[#E5E5E0] p-5 sm:p-6 flex flex-col justify-between space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-1.5">
                <Skeleton className="h-3.5 w-28 rounded" />
                <Skeleton className="h-8 w-48 rounded-lg" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="w-12 h-12 rounded-xl" />
                <Skeleton className="w-12 h-12 rounded-xl" />
                <Skeleton className="w-12 h-12 rounded-xl" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <Skeleton className="h-9 rounded-xl" />
              <Skeleton className="h-9 rounded-xl" />
              <Skeleton className="h-9 rounded-xl" />
            </div>

            <div className="flex items-center gap-3">
              <Skeleton className="h-12 flex-1 rounded-xl" />
              <Skeleton className="h-12 w-36 rounded-xl" />
            </div>

            <div className="pt-3 border-t border-[#EAEAEA] space-y-2.5">
              <Skeleton className="h-4 w-40 rounded" />
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Dedicated Skeleton for AuctionDiscoveryPage (/auctions)
 */
export function AuctionDiscoverySkeleton({ withHeader = false, count = 6 }) {
  const safeCount = Math.max(1, Number(count) || 6);
  return (
    <div
      data-slot="auction-discovery-skeleton"
      role="status"
      aria-live="polite"
      aria-label="Đang tải danh sách phiên đấu giá"
      className="min-h-screen bg-[#FAF9F5] flex flex-col"
    >
      {withHeader && (
        <header className="h-16 sm:h-20 bg-white border-b border-[#E5E5E0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <Skeleton className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl" />
            <Skeleton className="w-24 sm:w-28 h-5 rounded-lg" />
          </div>
          <Skeleton className="hidden md:block flex-1 max-w-md h-10 rounded-full" />
          <div className="flex items-center gap-2.5">
            <Skeleton className="w-9 h-9 rounded-full" />
            <Skeleton className="w-9 h-9 rounded-full" />
            <Skeleton className="hidden sm:block w-28 h-9 rounded-full" />
          </div>
        </header>
      )}
      <div className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div className="bg-white border border-[#EAEAEA] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2">
              <Skeleton className="h-5 w-36 rounded-full" />
              <Skeleton className="h-8 w-64 rounded-xl" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-9 w-28 rounded-xl" />
              <Skeleton className="h-9 w-28 rounded-xl" />
              <Skeleton className="h-9 w-28 rounded-xl" />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-7">
          {Array.from({ length: safeCount }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-[#EAEAEA] bg-white overflow-hidden shadow-2xs"
            >
              <Skeleton className="aspect-[4/3] w-full rounded-none" />
              <div className="p-5 space-y-4">
                <Skeleton className="h-3.5 w-24 rounded-full" />
                <Skeleton className="h-6 w-3/4 rounded-full" />
                <div className="pt-4 border-t border-[#EAEAEA] flex items-center justify-between">
                  <Skeleton className="h-5 w-28 rounded-full" />
                  <Skeleton className="h-8 w-24 rounded-xl" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Dedicated Skeleton for ShoppingCartPage (/cart)
 * Mirrors the 12-column Cart Workspace:
 * - Left 8 cols: Select-all bar + Store-grouped item cards (checkbox, thumbnail, variant pill, price, quantity stepper)
 * - Right 4 cols: Sticky Order Summary card (breakdown rows, voucher selector, total amount, checkout button)
 */
export function ShoppingCartSkeleton({ withHeader = false }) {
  return (
    <div
      data-slot="shopping-cart-skeleton"
      role="status"
      aria-live="polite"
      aria-label="Đang tải giỏ hàng của bạn"
      className={cn(
        'bg-[#FAF9F5] flex flex-col text-neutral-800',
        withHeader ? 'min-h-screen' : 'w-full'
      )}
    >
      <span className="sr-only">Đang tải giỏ hàng của bạn...</span>

      {withHeader && (
        <header className="h-16 sm:h-20 bg-white border-b border-[#E5E5E0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <Skeleton className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl" />
            <Skeleton className="w-24 sm:w-28 h-5 rounded-lg" />
          </div>
          <Skeleton className="hidden md:block flex-1 max-w-md h-10 rounded-full" />
          <div className="flex items-center gap-2.5">
            <Skeleton className="w-9 h-9 rounded-full" />
            <Skeleton className="w-9 h-9 rounded-full" />
            <Skeleton className="hidden sm:block w-28 h-9 rounded-full" />
          </div>
        </header>
      )}

      <div
        className={cn(
          'w-full max-w-[1360px] mx-auto',
          withHeader ? 'px-4 sm:px-8 py-8 lg:py-12' : ''
        )}
      >
        {withHeader && (
          <div className="flex items-center gap-2 mb-6">
            <Skeleton className="h-3.5 w-32 rounded" />
            <Skeleton className="h-3.5 w-24 rounded" />
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left 8 Columns: Select-All Bar + Store Item Cards */}
          <div className="lg:col-span-8 space-y-5">
            {/* Top Selection & Bulk Action Bar */}
            <div className="bg-white border border-[#E5E5E0] rounded-2xl px-5 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Skeleton className="w-5 h-5 rounded-md" />
                <Skeleton className="h-4 w-44 rounded-md" />
              </div>
              <Skeleton className="h-8 w-28 rounded-xl" />
            </div>

            {/* Store Group Cards */}
            {[0, 1].map((groupIdx) => (
              <div
                key={groupIdx}
                className="bg-white border border-[#E5E5E0] rounded-2xl overflow-hidden"
              >
                {/* Store Header */}
                <div className="px-5 py-3.5 border-b border-[#E5E5E0] bg-[#FAF9F5]/60 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Skeleton className="w-5 h-5 rounded-md" />
                    <Skeleton className="w-6 h-6 rounded-full" />
                    <Skeleton className="h-4 w-36 rounded-md" />
                  </div>
                  <Skeleton className="h-6 w-24 rounded-full" />
                </div>

                {/* Product Line Items */}
                {[0, 1].map((itemIdx) => (
                  <div
                    key={itemIdx}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b last:border-b-0 border-[#F2F1EC]"
                  >
                    <div className="flex items-start sm:items-center gap-3.5 flex-1 min-w-0">
                      <Skeleton className="w-5 h-5 rounded-md shrink-0 mt-1 sm:mt-0" />
                      <Skeleton className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl shrink-0" />
                      <div className="space-y-2.5 flex-1 min-w-0">
                        <Skeleton className="h-5 w-4/5 rounded-lg" />
                        <Skeleton className="h-4 w-36 rounded-md" />
                        <Skeleton className="h-5 w-28 rounded-md" />
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 pl-8 sm:pl-0">
                      <Skeleton className="h-9 w-28 rounded-xl" />
                      <Skeleton className="w-8 h-8 rounded-lg" />
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* Right 4 Columns: Sticky Order Summary Skeleton */}
          <div className="lg:col-span-4">
            <div className="bg-white border border-[#E5E5E0] rounded-2xl p-6 sm:p-7 space-y-6">
              {/* Summary Header */}
              <div className="pb-4 border-b border-[#E5E5E0] space-y-2">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-5 w-36 rounded-md" />
                  <Skeleton className="h-5 w-20 rounded-full" />
                </div>
                <Skeleton className="h-3.5 w-56 rounded" />
              </div>

              {/* Price Breakdown Rows */}
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-3.5 w-20 rounded" />
                  <Skeleton className="h-4 w-28 rounded" />
                </div>
                <div className="flex items-center justify-between">
                  <Skeleton className="h-3.5 w-24 rounded" />
                  <Skeleton className="h-3.5 w-32 rounded" />
                </div>
              </div>

              {/* Voucher Selector Block */}
              <div className="pt-4 border-t border-[#E5E5E0] space-y-2.5">
                <Skeleton className="h-3.5 w-28 rounded" />
                <div className="flex items-center gap-2">
                  <Skeleton className="h-10 flex-1 rounded-xl" />
                  <Skeleton className="h-10 w-24 rounded-xl" />
                </div>
              </div>

              {/* Total Due Row */}
              <div className="pt-4 border-t border-[#E5E5E0] flex items-baseline justify-between">
                <div className="space-y-1.5">
                  <Skeleton className="h-3.5 w-28 rounded" />
                  <Skeleton className="h-3 w-20 rounded" />
                </div>
                <Skeleton className="h-8 w-36 rounded-lg" />
              </div>

              {/* Proceed to Checkout CTA */}
              <Skeleton className="h-12 w-full rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Skeleton;
