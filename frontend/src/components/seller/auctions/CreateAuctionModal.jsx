import { useState, useEffect } from 'react'
import Icon from '../../common/Icon'
import { AUCTION_CATEGORIES } from '../../../api/seller/auctions'
import { getSellerProducts } from '../../../api/seller/products'
import { formatAuctionCategoryVi } from './AuctionsFilterToolbar'

export function CreateAuctionModal({ isOpen, onClose, onCreateAuction }) {
  const [inventoryProducts, setInventoryProducts] = useState([])
  const [selectedProductId, setSelectedProductId] = useState('')
  const [title, setTitle] = useState('')
  const [sku, setSku] = useState('')
  const [category, setCategory] = useState('Watches')
  const [image, setImage] = useState(
    'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=400&q=80'
  )
  const [startingPrice, setStartingPrice] = useState(50000000)
  const [reservePrice, setReservePrice] = useState(70000000)
  const [bidIncrement, setBidIncrement] = useState(2000000)
  const [durationHours, setDurationHours] = useState(24)
  const [antiSniping, setAntiSniping] = useState(true)

  useEffect(() => {
    let isMounted = true
    if (isOpen) {
      getSellerProducts()
        .then((items) => {
          if (isMounted && Array.isArray(items)) {
            setInventoryProducts(items)
          }
        })
        .catch(() => {
          if (isMounted) setInventoryProducts([])
        })
    }
    return () => {
      isMounted = false
    }
  }, [isOpen])

  const handleSelectProduct = (productId) => {
    setSelectedProductId(productId)
    if (!productId) return

    const product = inventoryProducts.find((p) => String(p.id) === String(productId))
    if (product) {
      setTitle(product.title || product.name || '')
      setSku(product.sku || '')
      if (product.category) {
        setCategory(product.category)
      }
      if (product.image || product.thumbnail) {
        setImage(product.image || product.thumbnail)
      }
      const basePrice = Number(product.price) || 50000000
      setStartingPrice(basePrice)
      setReservePrice(Math.round(basePrice * 1.2))
      setBidIncrement(Math.max(500000, Math.round(basePrice * 0.05)))
    }
  }

  if (!isOpen) return null

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!title.trim()) return

    const newAuction = {
      id: `auc-${Date.now()}`,
      lotNumber: `LÔ #${Math.floor(1000 + Math.random() * 9000)}`,
      sku: sku.trim() || `NEX-${Math.floor(100000 + Math.random() * 900000)}`,
      title: title.trim(),
      category,
      image,
      startingPrice: Number(startingPrice),
      currentBid: 0,
      reservePrice: Number(reservePrice),
      isReserveMet: false,
      bidIncrement: Number(bidIncrement),
      totalBids: 0,
      uniqueBidders: 0,
      status: 'LIVE',
      timeRemainingSeconds: Number(durationHours) * 3600,
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + Number(durationHours) * 3600 * 1000).toISOString(),
      topBidder: null,
      bids: [],
    }

    onCreateAuction(newAuction)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#E5E2DA] overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E2DA] flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#E46E2E] flex items-center justify-center text-white">
              <Icon name="gavel" className="size-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#1A1A1A]">Tạo phiên đấu giá mới</h2>
              <p className="text-[11px] text-[#737373]">
                Mở phiên trả giá cạnh tranh trực tiếp trên sàn đấu giá NEXUS
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ tạo đấu giá"
            className="p-1 text-[#737373] hover:text-[#1A1A1A] hover:bg-neutral-100 rounded-lg transition cursor-pointer"
          >
            <Icon name="close" className="size-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Select from Inventory */}
          {inventoryProducts.length > 0 && (
            <div className="p-3 bg-amber-50/60 border border-amber-200/80 rounded-xl">
              <label className="text-xs font-bold text-amber-900 mb-1 flex items-center gap-1.5">
                <Icon name="inventory_2" className="size-4 text-[#E46E2E]" />
                Chọn sản phẩm có sẵn từ kho
              </label>
              <select
                value={selectedProductId}
                onChange={(e) => handleSelectProduct(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition"
              >
                <option value="">-- Chọn từ kho của bạn hoặc tự nhập bên dưới --</option>
                {inventoryProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title || p.name} ({p.sku || 'Chưa có SKU'}) - {Number(p.price || 0).toLocaleString('vi-VN')} đ
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Title */}
          <div>
            <label className="text-xs font-semibold text-[#333333] block mb-1">
              Tiêu đề lô đấu giá *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Đồng hồ Rolex Submariner Date 126610LN (Mới 100% 2024)"
              className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition"
            />
          </div>

          {/* SKU & Category */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-[#333333] block mb-1">
                Mã SKU / Mã tham chiếu
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="VD: RLX-126610"
                className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#333333] block mb-1">
                Danh mục
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition"
              >
                {AUCTION_CATEGORIES.filter((c) => c !== 'All Categories').map((c) => (
                  <option key={c} value={c}>
                    {formatAuctionCategoryVi(c)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Starting Price & Reserve Price */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-[#333333] block mb-1">
                Giá khởi điểm (VNĐ) *
              </label>
              <input
                type="number"
                min="1000000"
                step="500000"
                required
                value={startingPrice}
                onChange={(e) => setStartingPrice(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#333333] block mb-1">
                Giá sàn (Giá bán tối thiểu - VNĐ) *
              </label>
              <input
                type="number"
                min={startingPrice}
                step="500000"
                required
                value={reservePrice}
                onChange={(e) => setReservePrice(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition"
              />
            </div>
          </div>

          {/* Bid Increment & Duration */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-[#333333] block mb-1">
                Bước giá tối thiểu (VNĐ)
              </label>
              <input
                type="number"
                min="500000"
                step="100000"
                value={bidIncrement}
                onChange={(e) => setBidIncrement(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#333333] block mb-1">
                Thời lượng đấu giá
              </label>
              <select
                value={durationHours}
                onChange={(e) => setDurationHours(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition"
              >
                <option value={1}>1 giờ (Đấu giá nhanh)</option>
                <option value={6}>6 giờ (Trong ngày)</option>
                <option value={24}>24 giờ (1 ngày)</option>
                <option value={48}>48 giờ (2 ngày)</option>
                <option value={72}>72 giờ (3 ngày)</option>
              </select>
            </div>
          </div>

          {/* Anti-Sniping Protection Toggle */}
          <div className="p-3 bg-[#FAF9F5] border border-[#EBE8DF] rounded-xl flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-[#1A1A1A] block">
                Tự động gia hạn thời gian (Chống trả giá phút chót)
              </span>
              <span className="text-[11px] text-[#737373] block">
                Tự động cộng thêm 2 phút nếu có lượt đặt giá mới trong 60 giây cuối cùng
              </span>
            </div>
            <input
              type="checkbox"
              checked={antiSniping}
              onChange={(e) => setAntiSniping(e.target.checked)}
              className="accent-[#E46E2E] size-4 cursor-pointer"
            />
          </div>

          {/* Image URL preview */}
          <div>
            <label className="text-xs font-semibold text-[#333333] block mb-1">
              Đường dẫn ảnh sản phẩm đấu giá
            </label>
            <input
              type="url"
              value={image}
              onChange={(e) => setImage(e.target.value)}
              className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition"
            />
          </div>

          {/* Action Footer */}
          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-[#555555] hover:text-[#1A1A1A] bg-[#FAF9F5] hover:bg-neutral-100 border border-[#E5E2DA] rounded-lg transition cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-bold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg shadow-sm transition cursor-pointer"
            >
              Mở phiên đấu giá
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
