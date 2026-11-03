import { useState, useMemo, useRef } from 'react';

export const INITIAL_MOCK_REVIEWS = [
  {
    id: 'rev-01',
    author: 'Nguyễn Văn An',
    avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-10-28 14:22',
    rating: 5,
    variant: 'Hương Bưởi Tự Nhiên, Hũ 200g',
    comment: 'Nến thơm mùi dễ chịu, tự nhiên không bị gắt hóa chất. Đóng gói rất cẩn thận, có chống sốc dày dặn. Giao hàng nhanh!',
    media: [
      'https://images.unsplash.com/photo-1603006905003-be475563bc59?auto=format&fit=crop&w=300&q=80',
      'https://images.unsplash.com/photo-1572726729437-3732efc7429c?auto=format&fit=crop&w=300&q=80',
    ],
    sellerResponse: 'Nexus Store cảm ơn bạn An đã tin tưởng và ủng hộ sản phẩm nến thơm bưởi thiên nhiên ạ! Chúc bạn có những phút giây thư giãn tuyệt vời.',
  },
  {
    id: 'rev-02',
    author: 'Trần Thị Mai',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-10-25 09:15',
    rating: 5,
    variant: 'Tinh Dầu Bưởi 50ml',
    comment: 'Mùi hương thanh mát, đốt trong phòng làm việc rất thư giãn và dễ chịu. Sẽ tiếp tục ủng hộ shop!',
    media: [
      'https://images.unsplash.com/photo-1508746829417-e6f548d8d6ed?auto=format&fit=crop&w=300&q=80',
    ],
  },
  {
    id: 'rev-03',
    author: 'Lê Hoàng Long',
    avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-10-22 18:40',
    rating: 5,
    variant: 'Hương Bưởi Tự Nhiên, Hũ 200g',
    comment: 'Sản phẩm chính hãng chất lượng cao. Thời gian lưu hương lâu, bấc nến cotton cháy êm không khói đen.',
  },
  {
    id: 'rev-04',
    author: 'Phạm Minh Tuấn',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-10-20 11:05',
    rating: 5,
    variant: 'Set Quà Tặng Cao Cấp',
    comment: 'Mua làm quà tặng tân gia bạn bè, hộp quà rất sang xịn mịn. Bạn mình khen nức nở.',
    sellerResponse: 'Dạ shop rất vui vì món quà đã làm hài lòng người nhận ạ. Cảm ơn bạn Tuấn nhiều!',
  },
  {
    id: 'rev-05',
    author: 'Hoàng Thùy Linh',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-10-18 20:30',
    rating: 5,
    variant: 'Hương Bưởi Tự Nhiên, Hũ 200g',
    comment: 'Thơm xuất sắc luôn ạ! Nắp gỗ nhìn mộc mạc tinh tế, để trang trí phòng khách cũng xinh xắn.',
    media: [
      'https://images.unsplash.com/photo-1603006905003-be475563bc59?auto=format&fit=crop&w=300&q=80',
      'https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=300&q=80',
    ],
  },
  {
    id: 'rev-06',
    author: 'Đỗ Quốc Bảo',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-10-15 16:12',
    rating: 5,
    variant: 'Hương Bưởi Tự Nhiên, Hũ 200g',
    comment: 'Đã mua lần thứ 3 tại shop, chất lượng luôn đồng đều. Nhân viên tư vấn nhiệt tình.',
  },
  {
    id: 'rev-07',
    author: 'Vũ Thu Trang',
    avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-10-12 10:45',
    rating: 5,
    variant: 'Tinh Dầu Bưởi 50ml',
    comment: 'Mùi bưởi ngọt nhẹ, giảm stress hiệu quả sau ngày làm việc mệt mỏi. Cho shop 10 điểm phục vụ.',
    media: [
      'https://images.unsplash.com/photo-1572726729437-3732efc7429c?auto=format&fit=crop&w=300&q=80',
    ],
  },
  {
    id: 'rev-08',
    author: 'Ngô Thanh Sơn',
    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-10-09 13:50',
    rating: 5,
    variant: 'Hương Bưởi Tự Nhiên, Hũ 200g',
    comment: 'Giao hàng siêu tốc trong 24h, sản phẩm nguyên seal nguyên tem. Rất an tâm khi mua trên Nexus.',
  },
  {
    id: 'rev-09',
    author: 'Bùi Phương Thảo',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-10-05 08:20',
    rating: 5,
    variant: 'Hương Bưởi Tự Nhiên, Hũ 200g',
    comment: 'Mùi thơm tự nhiên chuẩn organic. Dùng thử thấy phòng thơm thoảng thoảng suốt cả ngày.',
    sellerResponse: 'Cảm ơn bạn Thảo đã dành thời gian đánh giá 5 sao cho shop ạ!',
  },
  {
    id: 'rev-10',
    author: 'Đinh Quang Hải',
    avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-10-01 17:15',
    rating: 5,
    variant: 'Set Quà Tặng Cao Cấp',
    comment: 'Sản phẩm đóng gói đẹp, sang trọng, tinh dầu bưởi thơm thanh khiết.',
    media: [
      'https://images.unsplash.com/photo-1508746829417-e6f548d8d6ed?auto=format&fit=crop&w=300&q=80',
    ],
  },
  {
    id: 'rev-11',
    author: 'Trịnh Khánh Vy',
    avatar: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-09-28 15:40',
    rating: 4,
    variant: 'Hương Bưởi Tự Nhiên, Hũ 200g',
    comment: 'Mùi hương rất dễ chịu nhưng hũ hơi nhỏ hơn mình tưởng tượng một chút. Nhìn chung vẫn rất đáng tiền.',
  },
  {
    id: 'rev-12',
    author: 'Lâm Gia Huy',
    avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-09-24 12:10',
    rating: 4,
    variant: 'Tinh Dầu Bưởi 50ml',
    comment: 'Chất lượng tốt, mùi thơm chuẩn bưởi tự nhiên. Shipper giao hơi chậm nửa ngày nhưng thông cảm được.',
  },
  {
    id: 'rev-13',
    author: 'Hồ Cẩm Nhung',
    avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-09-20 19:25',
    rating: 4,
    variant: 'Hương Bưởi Tự Nhiên, Hũ 200g',
    comment: 'Nến cháy đều, không bị lõm tim nến. Thiết kế hũ thủy tinh cầm đầm tay và chắc chắn.',
    media: [
      'https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=300&q=80',
    ],
  },
  {
    id: 'rev-14',
    author: 'Võ Minh Trí',
    avatar: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-09-15 14:05',
    rating: 3,
    variant: 'Hương Bưởi Tự Nhiên, Hũ 200g',
    comment: 'Mùi bưởi dịu, phù hợp phòng nhỏ khoảng 15-20m2. Phòng to hơn thì hương hơi loãng.',
  },
  {
    id: 'rev-15',
    author: 'Dương Thị Loan',
    avatar: 'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-09-10 11:30',
    rating: 3,
    variant: 'Tinh Dầu Bưởi 50ml',
    comment: 'Hương thơm ổn, đóng gói tạm được. Mong shop cải thiện tốc độ xử lý đơn hàng.',
    sellerResponse: 'Shop xin ghi nhận đóng góp của bạn Loan và sẽ nâng cấp quy trình đóng gói vận chuyển nhanh hơn ạ.',
  },
  {
    id: 'rev-16',
    author: 'Trương Vĩnh Kỳ',
    avatar: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-09-05 16:50',
    rating: 2,
    variant: 'Hương Bưởi Tự Nhiên, Hũ 200g',
    comment: 'Giao hàng bị trễ 2 ngày so với dự kiến. Vỏ hộp bên ngoài hơi móp méo dù sản phẩm bên trong không sao.',
  },
  {
    id: 'rev-17',
    author: 'Phan Tấn Lộc',
    avatar: 'https://images.unsplash.com/photo-1513956589380-bad6acb9b9d4?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-08-30 09:40',
    rating: 1,
    variant: 'Hương Bưởi Tự Nhiên, Hũ 200g',
    comment: 'Hộp carton bên ngoài bị ướt do trời mưa, may mà bên trong có túi zip chống thấm bảo vệ.',
    sellerResponse: 'Shop thành thật xin lỗi bạn Lộc vì sự cố thời tiết của đơn vị vận chuyển. Shop đã gửi tặng bạn voucher bù đắp qua tin nhắn ạ.',
  },
  {
    id: 'rev-18',
    author: 'Nguyễn Thảo Nguyên',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=120&q=80',
    role: 'Người mua đã xác thực',
    date: '2026-08-25 14:15',
    rating: 1,
    variant: 'Tinh Dầu Bưởi 50ml',
    comment: 'Mùi hương cá nhân mình thấy hơi nhẹ, mình thích mùi nồng đậm hơn. Đóng gói cẩn thận.',
  },
];

export const ProductBuyerReviews = ({ product }) => {
  const reviewsContainerRef = useRef(null);
  const [selectedFilter, setSelectedFilter] = useState('ALL'); // 'ALL' | 5 | 4 | 3 | 2 | 1 | 'WITH_COMMENT' | 'WITH_MEDIA'
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedMedia, setSelectedMedia] = useState(null);

  const PAGE_SIZE = 5;

  const rawReviews = Array.isArray(product?.reviews) && product.reviews.length > 0
    ? product.reviews
    : INITIAL_MOCK_REVIEWS;

  // Calculate filter counts
  const counts = useMemo(() => {
    return {
      all: rawReviews.length,
      five: rawReviews.filter((r) => r.rating === 5).length,
      four: rawReviews.filter((r) => r.rating === 4).length,
      three: rawReviews.filter((r) => r.rating === 3).length,
      two: rawReviews.filter((r) => r.rating === 2).length,
      one: rawReviews.filter((r) => r.rating === 1).length,
      withComment: rawReviews.filter((r) => Boolean(r.comment && r.comment.trim())).length,
      withMedia: rawReviews.filter((r) => Array.isArray(r.media) && r.media.length > 0).length,
    };
  }, [rawReviews]);

  // Filter reviews
  const filteredReviews = useMemo(() => {
    if (selectedFilter === 'ALL') return rawReviews;
    if (selectedFilter === 'WITH_COMMENT') {
      return rawReviews.filter((r) => Boolean(r.comment && r.comment.trim()));
    }
    if (selectedFilter === 'WITH_MEDIA') {
      return rawReviews.filter((r) => Array.isArray(r.media) && r.media.length > 0);
    }
    return rawReviews.filter((r) => r.rating === selectedFilter);
  }, [rawReviews, selectedFilter]);

  // Pagination calculation
  const totalPages = Math.ceil(filteredReviews.length / PAGE_SIZE) || 1;
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const currentReviews = filteredReviews.slice(startIndex, startIndex + PAGE_SIZE);

  const ratingScore = product?.rating || 4.4;

  const handleSelectFilter = (filterKey) => {
    setSelectedFilter(filterKey);
    setCurrentPage(1);
  };

  const handlePageChange = (newPage) => {
    setCurrentPage(newPage);
    if (reviewsContainerRef.current && typeof reviewsContainerRef.current.scrollIntoView === 'function') {
      reviewsContainerRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const filterTabs = [
    { id: 'ALL', label: 'Tất Cả' },
    { id: 5, label: `5 Sao (${counts.five})` },
    { id: 4, label: `4 Sao (${counts.four})` },
    { id: 3, label: `3 Sao (${counts.three})` },
    { id: 2, label: `2 Sao (${counts.two})` },
    { id: 1, label: `1 Sao (${counts.one})` },
    { id: 'WITH_COMMENT', label: `Có Bình Luận (${counts.withComment})` },
    { id: 'WITH_MEDIA', label: `Có Hình Ảnh / Video (${counts.withMedia})` },
  ];

  return (
    <div ref={reviewsContainerRef} className="pt-6 space-y-6">
      {/* Redesigned Buyer Review Summary Header (matching image specifications) */}
      <div className="bg-[#fffbf8] border border-[#f8ece5] rounded-xl p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center gap-6">
        {/* Left Rating Block */}
        <div className="flex flex-col items-center justify-center min-w-[150px] sm:min-w-[180px] shrink-0 text-center">
          <div className="flex items-baseline gap-1 text-[#E46E2E]">
            <span className="text-3xl sm:text-4xl font-bold tabular-nums">
              {ratingScore}
            </span>
            <span className="text-base sm:text-lg font-medium">trên 5</span>
          </div>

          {/* Star rating representation */}
          <div className="flex items-center gap-0.5 text-[#E46E2E] mt-2">
            {[1, 2, 3, 4, 5].map((star) => {
              const diff = ratingScore - star + 1;
              const isFilled = diff >= 0.8;
              const isHalf = diff >= 0.3 && diff < 0.8;
              return (
                <span key={star} className="material-symbols-outlined text-[20px] sm:text-[22px] fill">
                  {isFilled ? 'star' : isHalf ? 'star_half' : 'star'}
                </span>
              );
            })}
          </div>
        </div>

        {/* Right Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 flex-1">
          {filterTabs.map((tab) => {
            const isActive = selectedFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectFilter(tab.id)}
                className={`px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm rounded transition-all cursor-pointer select-none ${
                  isActive
                    ? 'bg-white border-2 border-[#E46E2E] text-[#E46E2E] font-semibold shadow-2xs'
                    : 'bg-white border border-line hover:border-[#E46E2E]/60 text-ink hover:text-[#E46E2E]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Review List */}
      <div className="space-y-4">
        {currentReviews.length === 0 ? (
          <div className="py-12 text-center text-secondary bg-surface/50 rounded-xl border border-line">
            <span className="material-symbols-outlined text-4xl text-outline-variant mb-2">
              rate_review
            </span>
            <p className="text-sm font-medium">Chưa có đánh giá nào cho bộ lọc này.</p>
          </div>
        ) : (
          <div className="divide-y divide-line">
            {currentReviews.map((rev) => (
              <div key={rev.id} className="py-5 first:pt-0 space-y-3">
                {/* Reviewer Header */}
                <div className="flex items-start gap-3">
                  <img
                    src={rev.avatar}
                    alt={rev.author}
                    className="w-10 h-10 rounded-full object-cover border border-line shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-bold text-ink">{rev.author}</span>
                      {rev.role && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 font-medium bg-emerald-50 px-2 py-0.5 rounded-full">
                          <span className="material-symbols-outlined text-[12px] fill">verified</span>
                          {rev.role}
                        </span>
                      )}
                    </div>

                    {/* Star Rating */}
                    <div className="flex items-center gap-0.5 text-[#E46E2E] mt-1">
                      {[...Array(5)].map((_, idx) => (
                        <span
                          key={idx}
                          className={`material-symbols-outlined text-[15px] ${
                            idx < rev.rating ? 'fill' : 'text-line'
                          }`}
                        >
                          star
                        </span>
                      ))}
                    </div>

                    {/* Timestamp & Variant */}
                    <div className="flex items-center gap-2 text-[11px] text-secondary mt-1 flex-wrap">
                      <span>{rev.date}</span>
                      {rev.variant && (
                        <>
                          <span>|</span>
                          <span>Phân loại hàng: {rev.variant}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Comment Text */}
                {rev.comment && (
                  <p className="text-xs sm:text-sm text-ink leading-relaxed pl-13">
                    {rev.comment}
                  </p>
                )}

                {/* Media Thumbnails */}
                {Array.isArray(rev.media) && rev.media.length > 0 && (
                  <div className="flex items-center gap-2 pl-13 pt-1 flex-wrap">
                    {rev.media.map((imgUrl, mIdx) => (
                      <button
                        key={mIdx}
                        type="button"
                        onClick={() => setSelectedMedia(imgUrl)}
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-lg overflow-hidden border border-line hover:border-[#E46E2E] transition-all cursor-pointer shrink-0 relative group"
                        title="Xem ảnh phóng to"
                      >
                        <img
                          src={imgUrl}
                          alt={`Review attachment ${mIdx + 1}`}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </button>
                    ))}
                  </div>
                )}

                {/* Seller Response */}
                {rev.sellerResponse && (
                  <div className="ml-13 mt-2.5 p-3.5 bg-surface rounded-lg border border-line text-xs space-y-1">
                    <div className="font-bold text-ink flex items-center gap-1.5 text-[11px] text-[#E46E2E]">
                      <span className="material-symbols-outlined text-[14px]">storefront</span>
                      <span>Phản Hồi Của Người Bán</span>
                    </div>
                    <p className="text-secondary leading-relaxed">{rev.sellerResponse}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pagination Controls - 5 reviews per page */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-6 pb-2">
          {/* Previous Page Button */}
          <button
            type="button"
            onClick={() => handlePageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage === 1}
            aria-label="Previous page"
            className="w-9 h-9 rounded-md border border-line bg-white hover:border-[#E46E2E] hover:text-[#E46E2E] disabled:opacity-30 disabled:hover:border-line disabled:hover:text-inherit flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]">chevron_left</span>
          </button>

          {/* Page Number Buttons */}
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
            const isActive = pageNum === currentPage;
            return (
              <button
                key={pageNum}
                type="button"
                onClick={() => handlePageChange(pageNum)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-9 h-9 rounded-md text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#E46E2E] text-white shadow-2xs'
                    : 'bg-white border border-line text-ink hover:border-[#E46E2E] hover:text-[#E46E2E]'
                }`}
              >
                {pageNum}
              </button>
            );
          })}

          {/* Next Page Button */}
          <button
            type="button"
            onClick={() => handlePageChange(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage === totalPages}
            aria-label="Next page"
            className="w-9 h-9 rounded-md border border-line bg-white hover:border-[#E46E2E] hover:text-[#E46E2E] disabled:opacity-30 disabled:hover:border-line disabled:hover:text-inherit flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]">chevron_right</span>
          </button>
        </div>
      )}

      {/* Lightbox Modal for Review Media */}
      {selectedMedia && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setSelectedMedia(null)}
        >
          <div
            className="relative max-w-2xl max-h-[85vh] bg-white rounded-xl overflow-hidden p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedMedia(null)}
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center transition-colors cursor-pointer z-10"
              title="Đóng"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
            <img
              src={selectedMedia}
              alt="Review attachment preview"
              className="max-h-[80vh] w-auto max-w-full object-contain rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
};
