import Icon from '../../common/Icon';
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
  Tabs,
  TabsList,
  TabsTrigger,
} from '../../ui';

const TYPE_OPTIONS = [
  { value: 'ALL', label: 'Tất cả hình thức' },
  { value: 'AUCTION_WIN', label: 'Đấu giá thắng' },
  { value: 'RETAIL_BUY', label: 'Mua trực tiếp' },
];

const CARRIER_OPTIONS = [
  { value: 'ALL', label: 'Tất cả ĐVVC' },
  { value: 'GHN', label: 'Giao Hàng Nhanh (GHN)' },
];

const SORT_OPTIONS = [
  { value: 'NEWEST', label: 'Mới nhất' },
  { value: 'OLDEST', label: 'Cũ nhất' },
  { value: 'PRICE_DESC', label: 'Giá trị cao nhất' },
];

export function OrdersFilterToolbar({
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  selectedType,
  onTypeChange,
  selectedCarrier,
  onCarrierChange,
  sortBy,
  onSortChange,
  stats,
}) {
  const tabs = [
    { id: 'ALL', label: 'Tất cả đơn', count: stats.totalOrders },
    {
      id: 'PENDING_PAYMENT',
      label: 'Chờ thanh toán',
      count: stats.pendingPayment || 0,
      badgeClass: 'bg-neutral-100 text-neutral-800 border-neutral-300',
    },
    {
      id: 'PAID',
      label: 'Chờ xác nhận',
      count: stats.pendingConfirmation || 0,
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
    },
    {
      id: 'CONFIRMED',
      label: 'Chờ tạo vận đơn',
      count: stats.readyToShip || 0,
      badgeClass: 'bg-blue-100 text-blue-900 border-blue-200',
    },
    {
      id: 'PROCESSING',
      label: 'Chờ GHN lấy',
      count: stats.processing || 0,
      badgeClass: 'bg-purple-100 text-purple-900 border-purple-200',
    },
    {
      id: 'SHIPPED',
      label: 'Đang giao',
      count: stats.inTransit || 0,
      badgeClass: 'bg-orange-100 text-orange-900 border-orange-200',
    },
    {
      id: 'DELIVERED',
      label: 'Đã giao',
      count: stats.delivered || 0,
      badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    },
    {
      id: 'CANCELLED',
      label: 'Đã hủy',
      count: stats.cancelledReturns || 0,
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    },
  ];

  return (
    <Card className="bg-white border-[#E5E2DA] rounded-2xl shadow-sm overflow-visible">
      {/* Primary Status Tabs */}
      <div className="border-b border-[#E5E2DA] px-4 py-2.5">
        <Tabs value={activeTab} onValueChange={onTabChange} className="w-full">
          <TabsList
            aria-label="Lọc theo trạng thái đơn hàng"
            className="bg-transparent border-0 p-0 gap-1 sm:gap-2 overflow-x-auto scrollbar-none"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <TabsTrigger
                  key={tab.id}
                  value={tab.id}
                  className="text-xs sm:text-sm font-semibold gap-2"
                >
                  <span>{tab.label}</span>
                  <Badge
                    variant={isActive ? 'default' : 'secondary'}
                    className={
                      isActive
                        ? 'bg-[#E46E2E] text-white border-transparent text-[11px] px-2 py-0'
                        : `${tab.badgeClass || 'bg-[#FAF9F5] border-[#E5E2DA] text-[#52525B]'} text-[11px] px-2 py-0`
                    }
                  >
                    {tab.count}
                  </Badge>
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>
      </div>

      {/* Filter and Search Secondary Bar */}
      <div
        role="search"
        aria-label="Tìm kiếm và lọc đơn hàng"
        className="p-3.5 sm:p-4 bg-[#FCFBF8] rounded-b-2xl flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3"
      >
        {/* Search Input */}
        <div className="relative flex-1 max-w-lg">
          <label htmlFor="seller-order-search" className="sr-only">
            Tìm kiếm đơn hàng theo mã đơn, tên khách, mã vận đơn hoặc sản phẩm
          </label>
          <Icon
            name="search"
            aria-hidden="true"
            className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#52525B] pointer-events-none"
          />
          <Input
            id="seller-order-search"
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm theo mã đơn (#NX-...), tên khách, mã vận đơn, sản phẩm..."
            className="pl-9 pr-9 text-xs sm:text-sm bg-white border-[#E5E2DA] text-[#222222] placeholder:text-[#71717A]"
          />
          {searchQuery && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => onSearchChange('')}
              aria-label="Xóa tìm kiếm"
              title="Xóa tìm kiếm"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#52525B] hover:text-[#1A1A1A]"
            >
              <Icon name="close" className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>

        {/* Filter Dropdowns */}
        <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-2 min-w-[195px]">
            <label
              htmlFor="seller-order-type"
              className="text-xs text-[#52525B] font-medium whitespace-nowrap hidden sm:inline"
            >
              Hình thức:
            </label>
            <Select
              id="seller-order-type"
              ariaLabel="Lọc theo hình thức đơn hàng"
              value={selectedType}
              onValueChange={onTypeChange}
              options={TYPE_OPTIONS}
              searchable={false}
              size="sm"
              className="flex-1"
              triggerClassName="bg-white border-[#E5E2DA]"
            />
          </div>

          <div className="flex items-center gap-2 min-w-[205px]">
            <label
              htmlFor="seller-order-carrier"
              className="text-xs text-[#52525B] font-medium whitespace-nowrap hidden sm:inline"
            >
              ĐVVC:
            </label>
            <Select
              id="seller-order-carrier"
              ariaLabel="Lọc theo đơn vị vận chuyển"
              value={selectedCarrier}
              onValueChange={onCarrierChange}
              options={CARRIER_OPTIONS}
              searchable={false}
              size="sm"
              className="flex-1"
              triggerClassName="bg-white border-[#E5E2DA]"
            />
          </div>

          <div className="flex items-center gap-2 min-w-[185px]">
            <label
              htmlFor="seller-order-sort"
              className="text-xs text-[#52525B] font-medium whitespace-nowrap hidden sm:inline"
            >
              Sắp xếp:
            </label>
            <Select
              id="seller-order-sort"
              ariaLabel="Sắp xếp đơn hàng"
              value={sortBy}
              onValueChange={onSortChange}
              options={SORT_OPTIONS}
              searchable={false}
              size="sm"
              className="flex-1"
              triggerClassName="bg-white border-[#E5E2DA]"
            />
          </div>
        </div>
      </div>
    </Card>
  );
}
