import { useState, useEffect } from 'react'
import Icon from '../../common/Icon'
import { getStoredSellerProducts, getSellerProducts } from '../../../api/seller/products'

function InventoryAlertsCard({ onRestock, onReorder }) {
  const [products, setProducts] = useState(() => getStoredSellerProducts())

  useEffect(() => {
    let isMounted = true
    getSellerProducts()
      .then((res) => {
        if (isMounted && Array.isArray(res)) {
          setProducts(res)
        }
      })
      .catch(() => {})
    return () => {
      isMounted = false
    }
  }, [])

  const lowStockItems = products.filter((p) => (p.stock ?? 0) <= 5)
  const outOfStockCount = products.filter((p) => (p.stock ?? 0) === 0).length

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
          <h2 className="text-base font-bold text-[#222222]">Cảnh báo sắp hết hàng &amp; tồn kho</h2>
        </div>
        <span className={`text-xs font-semibold px-2.5 py-0.5 rounded border whitespace-nowrap ${
          outOfStockCount > 0
            ? 'text-red-600 bg-red-50 border-red-200'
            : 'text-neutral-600 bg-neutral-100 border-neutral-200'
        }`}>
          {outOfStockCount} hết hàng
        </span>
      </div>

      {lowStockItems.length === 0 ? (
        <div className="py-6 px-4 text-center">
          <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-1.5 border border-emerald-100">
            <Icon name="check" className="size-4" />
          </div>
          <p className="text-[13px] font-semibold text-[#222222]">Mức tồn kho ổn định</p>
          <p className="text-xs text-[#737373] mt-0.5">
            Không có sản phẩm nào chạm ngưỡng cảnh báo an toàn.
          </p>
        </div>
      ) : (
        <div className="space-y-2 mt-3 text-xs">
          {lowStockItems.map((item) => {
            const isOut = (item.stock ?? 0) === 0
            return (
              <div
                key={item.id || item.sku}
                className={`flex items-center justify-between gap-3 p-2.5 rounded-md ${
                  isOut
                    ? 'bg-red-50/50 border border-red-200'
                    : 'bg-[#FAF9F5] border border-[#E5E2DA]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div
                    className={`font-semibold ${
                      isOut ? 'text-red-900 flex items-center gap-1.5 flex-wrap' : 'text-[#222222]'
                    }`}
                  >
                    <span title={item.sku || undefined}>{item.name}</span>
                    {isOut && (
                      <span className="px-1.5 py-0.5 text-[9px] font-bold bg-red-600 text-white rounded whitespace-nowrap">
                        HẾT HÀNG
                      </span>
                    )}
                  </div>
                  <div className={`text-[11px] mt-0.5 ${isOut ? 'text-red-700' : 'text-[#737373]'}`}>
                    Còn {item.stock ?? 0} sản phẩm trong kho
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => (isOut ? onReorder && onReorder(item.sku) : onRestock && onRestock(item.sku))}
                  className={`text-xs font-semibold px-3 py-1.5 rounded transition cursor-pointer shrink-0 whitespace-nowrap ${
                    isOut
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'bg-white text-[#222222] border border-[#E5E2DA] hover:bg-neutral-100'
                  }`}
                >
                  {isOut ? 'Nhập hàng' : 'Nhập thêm'}
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default InventoryAlertsCard
