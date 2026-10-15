import Icon from '../../common/Icon'
import { INVENTORY_ALERTS_DATA } from '../../../api/seller/dashboard.mock'

function InventoryAlertsCard({ onRestock, onReorder }) {
  const { outOfStockCount, summary, items } = INVENTORY_ALERTS_DATA

  return (
    <div
      className="bg-white border border-[#E5E2DA] rounded-lg p-5 shadow-sm"
      data-purpose="inventory-alerts-card"
    >
      <div className="flex items-center justify-between pb-3 border-b border-[#FAF9F5]">
        <div className="flex items-center gap-2">
          <span className="p-1 bg-amber-100 text-amber-700 rounded flex items-center justify-center">
            <Icon name="warning" className="size-4" />
          </span>
          <h2 className="text-sm font-bold text-[#222222]">Low Stock & Inventory Alerts</h2>
        </div>
        <span className="text-xs text-red-600 font-semibold bg-red-50 px-2 py-0.5 rounded border border-red-200">
          {outOfStockCount} Out of Stock
        </span>
      </div>

      {/* Alert summary banner */}
      <p className="text-xs text-[#434343] mt-2">{summary}</p>

      {/* List of low stock products */}
      <div className="space-y-2 mt-3 text-xs">
        {items.map((item) => (
          <div
            key={item.sku}
            className={`flex items-center justify-between p-2 rounded-md ${
              item.isOutOfStock
                ? 'bg-red-50/50 border border-red-200'
                : 'bg-[#FAF9F5] border border-[#E5E2DA]'
            }`}
          >
            <div>
              <div
                className={`font-semibold ${
                  item.isOutOfStock
                    ? 'text-red-900 flex items-center gap-1.5 flex-wrap'
                    : 'text-[#222222]'
                }`}
              >
                <span>
                  {item.name} ({item.sku})
                </span>
                {item.isOutOfStock && (
                  <span className="px-1.5 py-0.2 text-[9px] font-bold bg-red-600 text-white rounded">
                    OUT OF STOCK
                  </span>
                )}
              </div>
              <div
                className={`text-[11px] ${
                  item.isOutOfStock ? 'text-red-700' : 'text-[#737373]'
                }`}
              >
                {item.detail}
              </div>
            </div>

            {item.isOutOfStock ? (
              <button
                type="button"
                onClick={() => onReorder && onReorder(item.sku)}
                className="px-2.5 py-1 text-xs font-semibold bg-red-600 text-white hover:bg-red-700 rounded transition cursor-pointer"
              >
                {item.action}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onRestock && onRestock(item.sku)}
                className="px-2.5 py-1 text-xs font-semibold bg-white border border-[#E5E2DA] hover:border-[#E46E2E] hover:text-[#E46E2E] text-[#222222] rounded transition cursor-pointer"
              >
                {item.action}
              </button>
            )}
          </div>
        ))}
      </div>

      <a
        className="inline-block mt-3 text-xs font-semibold text-[#E46E2E] hover:underline"
        href="#supply-chain"
      >
        Manage Inventory & Supply Chain â†’
      </a>
    </div>
  )
}

export default InventoryAlertsCard


