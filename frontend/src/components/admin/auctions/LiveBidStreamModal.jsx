export default function LiveBidStreamModal({ auction, isOpen, onClose }) {
  if (!isOpen || !auction) return null

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
    >
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-emerald-600 animate-pulse">
              sensors
            </span>
            <div>
              <h2 className="text-base font-bold text-[#222222]">
                Giám Sát Luồng Trả Giá Trực Tiếp
              </h2>
              <span className="text-[11px] text-[#434343] font-mono">
                {auction.code} • {auction.sku}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center gap-3 p-3 bg-[#FAF9F5] rounded-xl border border-[#E5E5E0]">
            <img
              src={auction.image}
              alt={auction.title}
              className="w-14 h-14 rounded-lg object-cover border border-[#E5E5E0] shrink-0"
            />
            <div className="flex-1 min-w-0">
              <h3 className="text-xs font-semibold text-[#222222] truncate">
                {auction.title}
              </h3>
              <div className="flex items-center gap-3 mt-1 text-xs">
                <div>
                  <span className="text-[#434343] text-[11px]">Giá cao nhất hiện tại:</span>{' '}
                  <strong className="text-emerald-700 font-mono font-bold">
                    {auction.currentBidFormatted}
                  </strong>
                </div>
                <div>
                  <span className="text-[#434343] text-[11px]">Tổng lượt trả giá:</span>{' '}
                  <strong className="text-[#222222] font-mono">
                    {auction.bidCount || 0}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-xs">
            <div className="flex items-center gap-2 text-amber-900">
              <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
                timelapse
              </span>
              <span>
                Bảo vệ chống săn phút chót: <strong>Tự động gia hạn cuốn chiếu 2 phút</strong>
              </span>
            </div>
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white border border-amber-300 text-amber-800">
              RFC-AUC-402
            </span>
          </div>

          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#434343] block mb-2">
              Luồng tín hiệu trả giá gần nhất (WebSocket)
            </span>
            <div className="border border-[#E5E5E0] rounded-xl overflow-hidden divide-y divide-[#E5E5E0] max-h-48 overflow-y-auto">
              {(auction.bidHistory && auction.bidHistory.length > 0 ? (
                auction.bidHistory.map((bid) => (
                  <div
                    key={bid.id}
                    className="flex items-center justify-between p-2.5 hover:bg-[#FAF9F5] text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                      <span className="font-mono font-medium text-[#222222]">
                        {bid.bidder}
                      </span>
                      {bid.verified && (
                        <span className="material-symbols-outlined text-[14px] text-emerald-600">
                          verified
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 font-mono">
                      <span className="font-bold text-[#222222]">
                        {bid.amount}
                      </span>
                      <span className="text-[#7e7576] text-[11px]">
                        {bid.time}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-4 text-center text-xs text-[#434343]">
                  Chưa ghi nhận lượt trả giá trực tuyến nào trong phiên này.
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-[#E5E5E0] bg-[#FAF9F5] flex items-center justify-between">
          <span className="text-[11px] text-[#434343] font-mono">
            Đã xác thực chữ ký đồng thuận mật mã
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#222222] text-white text-xs font-semibold hover:bg-[#000000] transition-colors cursor-pointer"
          >
            Đóng luồng theo dõi
          </button>
        </div>
      </div>
    </div>
  )
}
