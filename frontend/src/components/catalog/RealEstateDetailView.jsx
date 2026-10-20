import { useState } from 'react';
import { CatalogHeader } from '../layout/CatalogHeader';
import { CatalogFooter } from '../layout/CatalogFooter';
import Icon from '../common/Icon';

/**
 * RealEstateDetailView - Specialized Chợ Tốt / Nhà Tốt detail view for Properties & Real Estate
 * Incorporates:
 * - Photo gallery with (1/N) count badge & lightbox preview
 * - Prominent price (Tỷ / Triệu) + Price per m²
 * - 9-box Property Specs Matrix (Diện tích, PN, WC, Hướng, Pháp lý, Nội thất...)
 * - Broker card with "Hiện số", "Chat ngay", "Đặt lịch xem nhà"
 * - Quick inquiry chips
 * - Mortgage installment estimator
 * - Neighborhood amenities & safety tips
 */
export const RealEstateDetailView = ({ product }) => {
  const images = product?.images?.length
    ? product.images.map((img) => (typeof img === 'string' ? img : img.url))
    : [
        product?.thumbnail ||
          'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80',
      ];

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [showPhone, setShowPhone] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showChatModal, setShowChatModal] = useState(false);
  const [selectedQuickChip, setSelectedQuickChip] = useState('');
  const [toastMessage, setToastMessage] = useState(null);
  const [isSaved, setIsSaved] = useState(false);
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);

  // Form states for scheduling
  const [scheduleData, setScheduleData] = useState({
    date: '2026-10-21',
    timeSlot: '14:00 - 16:00 (Chiều)',
    name: 'Nguyễn Văn A',
    phone: '0901234567',
    note: '',
  });

  const [chatMessage, setChatMessage] = useState('');

  const triggerToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const propertyDetails = product?.property_details || {
    area: 185,
    price_per_m2: '67.5 triệu/m²',
    bedrooms: 3,
    bathrooms: 3,
    main_direction: 'Đông Nam',
    balcony_direction: 'Đông Bắc',
    legal_status: 'Sổ hồng riêng (Đã có sổ)',
    furniture_status: 'Cao cấp đầy đủ (Full nội thất nhập khẩu)',
    floor: 'Tầng 42 (Tầng cao, view sông 360°)',
    property_type: 'Căn hộ Penthouse Duplex',
    project_name: 'Vinhomes Central Park',
    address: '208 Nguyễn Hữu Cảnh, Phường 22, Quận Bình Thạnh, TP. Hồ Chí Minh',
    monthly_installment: '34,5 triệu/tháng',
  };

  const seller = product?.seller_info || {
    name: product?.seller_name || 'Nguyễn Hoàng Nam',
    role: 'Môi giới chuyên nghiệp',
    phone: '0909 888 777',
    masked_phone: '0909 888 ***',
    rating: 4.9,
    review_count: 86,
    active_status: 'Hoạt động 12 phút trước',
    response_rate: '99%',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
    total_listings: 18,
    join_year: '4 năm trước',
  };

  const quickChips = [
    'Nhà này còn không ạ?',
    'Giá có thương lượng bớt lộc không anh/chị?',
    'Pháp lý sổ hồng đã hoàn công chưa?',
    'Hẹn xem nhà chiều nay được không?',
  ];

  const handleCopyPhone = () => {
    if (!showPhone) {
      setShowPhone(true);
    }
    navigator.clipboard?.writeText(seller.phone);
    setCopiedPhone(true);
    triggerToast(`Đã sao chép số điện thoại: ${seller.phone}`);
    setTimeout(() => setCopiedPhone(false), 2500);
  };

  const handleQuickChipClick = (chip) => {
    setSelectedQuickChip(chip);
    setChatMessage(chip);
    setShowChatModal(true);
  };

  const handleScheduleSubmit = (e) => {
    e.preventDefault();
    setShowScheduleModal(false);
    triggerToast(
      `Đã đặt lịch xem nhà thành công vào ngày ${scheduleData.date} (${scheduleData.timeSlot})!`
    );
  };

  const handleSendChat = (e) => {
    e.preventDefault();
    if (!chatMessage.trim()) return;
    setShowChatModal(false);
    triggerToast('Đã gửi tin nhắn đến người bán thành công!');
    setChatMessage('');
  };

  const formatPriceVND = (price) => {
    if (!price) return '12.5 Tỷ đ';
    if (price >= 1000000000) {
      const billions = price / 1000000000;
      return `${billions.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} Tỷ đ`;
    }
    if (price >= 1000000) {
      const millions = price / 1000000;
      return `${millions.toLocaleString('vi-VN', { maximumFractionDigits: 0 })} Triệu đ`;
    }
    return `${price.toLocaleString('vi-VN')} đ`;
  };

  const propertyHighlights = propertyDetails.highlights || [
    `Vị trí: ${propertyDetails.address || 'Khu vực trung tâm đắc địa, kết nối giao thông thuận tiện.'}`,
    `Thiết kế: ${propertyDetails.bedrooms ? `${propertyDetails.bedrooms} Phòng ngủ, ` : ''}${propertyDetails.bathrooms ? `${propertyDetails.bathrooms} Phòng tắm, ` : ''}diện tích ${propertyDetails.area}m² thoáng đãng.`,
    `Nội thất bàn giao: ${propertyDetails.furniture_status || 'Đầy đủ nội thất cao cấp'}.`,
    `Pháp lý: ${propertyDetails.legal_status || 'Sổ hồng chính chủ, sang tên công chứng ngay'}.`,
    `Tiện ích dự án: ${propertyDetails.project_name || 'Khu dân cư hiện hữu'}, an ninh 24/7, hạ tầng đồng bộ.`,
  ];

  const defaultAmenities = [
    { name: 'Hồ bơi tràn viền', icon: 'pool' },
    { name: 'Công viên cây xanh & Thể thao', icon: 'park' },
    { name: 'Trung tâm thương mại', icon: 'shopping_bag' },
    { name: 'Phòng Gym & Yoga tiêu chuẩn', icon: 'fitness_center' },
    { name: 'Trường học liên cấp quốc tế', icon: 'school' },
    { name: 'Bệnh viện & Phòng khám', icon: 'local_hospital' },
    { name: 'Hầm gửi xe thông minh', icon: 'local_parking' },
    { name: 'An ninh bảo vệ 24/7', icon: 'security' },
  ];
  const amenitiesList = propertyDetails.amenities?.length ? propertyDetails.amenities : defaultAmenities;

  const descriptionIntro =
    product?.long_description ||
    product?.description ||
    'Thông tin bất động sản chính chủ, cam kết hình ảnh và pháp lý chuẩn xác 100%.';
  const descriptionNote =
    propertyDetails.note ||
    'Liên hệ trực tiếp để xem nhà thực tế 24/7 (cam kết thông tin và hình ảnh thật 100%). Giá còn thương lượng cho khách thiện chí thanh toán nhanh.';
  const loanEstimateAmount = Math.round((product?.display_price || 12500000000) * 0.7);
  const loanFormatted = formatPriceVND(loanEstimateAmount);
  const listingCode =
    product?.sku || (product?.id ? `BDS-${product.id.slice(-5).toUpperCase()}` : 'BDS-88492');

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-[#222222] antialiased flex flex-col font-sans selection:bg-[#E46E2E]/20 selection:text-[#E46E2E]">
      <CatalogHeader />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#222222] text-white px-4 py-3 rounded-xl shadow-2xl text-xs flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <span className="w-2 h-2 rounded-full bg-[#E46E2E] animate-ping" />
          <Icon name="check_circle" className="size-4 text-emerald-400" />
          <span className="font-medium">{toastMessage}</span>
        </div>
      )}

      {/* Breadcrumb Bar */}
      <section className="w-full bg-white border-b border-[#E5E2DA]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#555555] overflow-x-auto whitespace-nowrap">
            <a href="/" className="hover:text-[#E46E2E] transition-colors flex items-center gap-1">
              <Icon name="home" className="size-3.5" />
              <span>Trang chủ</span>
            </a>
            <Icon name="chevron_right" className="size-3.5 text-[#AAAAAA]" />
            <a href="/products" className="hover:text-[#E46E2E] transition-colors">
              Bất động sản
            </a>
            <Icon name="chevron_right" className="size-3.5 text-[#AAAAAA]" />
            <span className="text-[#555555]">
              {propertyDetails.property_type || 'Căn hộ chung cư'}
            </span>
            <Icon name="chevron_right" className="size-3.5 text-[#AAAAAA]" />
            <span className="text-[#222222] font-semibold truncate max-w-xs md:max-w-md">
              {product?.name || 'Căn Hộ Penthouse Duplex'}
            </span>
          </nav>
        </div>
      </section>

      {/* Main Container */}
      <main className="w-full flex-grow max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT COLUMN: Gallery & Property Content (8 Cols) */}
          <div className="lg:col-span-8 space-y-6">
            {/* 1. Photo Showcase Gallery (Chợ Tốt Style with 1/N counter badge) */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] overflow-hidden shadow-xs">
              <div className="relative aspect-[16/10] sm:aspect-[16/9] bg-stone-900 group">
                <img
                  src={images[activeImageIndex]}
                  alt={`${product?.name} - Hình ${activeImageIndex + 1}`}
                  className="w-full h-full object-cover transition-transform duration-300"
                />

                {/* Photo Counter Pill (Chợ Tốt signature: 1/8) */}
                <div className="absolute bottom-4 left-4 bg-black/70 backdrop-blur-md text-white text-xs px-3 py-1.5 rounded-full flex items-center gap-1.5 font-medium border border-white/20 shadow-md">
                  <Icon name="photo_camera" className="size-3.5 text-amber-400" />
                  <span>
                    {activeImageIndex + 1} / {images.length}
                  </span>
                </div>

                {/* Verified Listing Badge */}
                <div className="absolute top-4 left-4 bg-emerald-600/95 backdrop-blur-md text-white text-xs px-3 py-1 rounded-full flex items-center gap-1.5 font-semibold shadow-md border border-emerald-400/30">
                  <Icon name="verified" className="size-3.5 text-white" />
                  <span>Tin đã xác thực pháp lý</span>
                </div>

                {/* Wishlist / Share top-right */}
                <div className="absolute top-4 right-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsSaved(!isSaved);
                      triggerToast(
                        !isSaved ? 'Đã lưu tin bất động sản này' : 'Đã bỏ lưu tin'
                      );
                    }}
                    className={`w-9 h-9 rounded-full backdrop-blur-md flex items-center justify-center transition-colors shadow-md cursor-pointer ${
                      isSaved
                        ? 'bg-rose-500 text-white'
                        : 'bg-black/50 text-white hover:bg-black/70'
                    }`}
                    title="Lưu tin đăng"
                  >
                    <Icon name="favorite" className="size-4" fill={isSaved} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(window.location.href);
                      triggerToast('Đã sao chép liên kết chia sẻ!');
                    }}
                    className="w-9 h-9 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md text-white flex items-center justify-center transition-colors shadow-md cursor-pointer"
                    title="Chia sẻ tin"
                  >
                    <Icon name="share" className="size-4" />
                  </button>
                </div>

                {/* Left/Right Prev/Next Buttons */}
                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImageIndex((prev) =>
                          prev === 0 ? images.length - 1 : prev - 1
                        )
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/40 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur transition-all cursor-pointer opacity-80 hover:opacity-100"
                    >
                      <Icon name="chevron_left" className="size-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImageIndex((prev) =>
                          prev === images.length - 1 ? 0 : prev + 1
                        )
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/40 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur transition-all cursor-pointer opacity-80 hover:opacity-100"
                    >
                      <Icon name="chevron_right" className="size-5" />
                    </button>
                  </>
                )}
              </div>

              {/* Thumbnail Strip */}
              <div className="p-3 bg-stone-50 border-t border-[#E5E2DA] flex items-center gap-2 overflow-x-auto scrollbar-thin">
                {images.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    className={`relative w-20 h-14 shrink-0 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                      activeImageIndex === idx
                        ? 'border-[#E46E2E] shadow-sm scale-102 ring-1 ring-[#E46E2E]'
                        : 'border-transparent opacity-65 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={img}
                      alt={`Thumbnail ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Listing Title, Price & Address Header */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-6 shadow-xs space-y-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-[#222222] tracking-tight leading-snug">
                  {product?.name ||
                    'Bán Căn Hộ Penthouse Duplex Landmark 81 View Sông Trực Diện 360°'}
                </h1>

                {/* Address line */}
                <div className="flex items-start gap-1.5 text-xs sm:text-sm text-[#555555] mt-2.5">
                  <Icon
                    name="location_on"
                    className="size-4.5 text-[#E46E2E] shrink-0 mt-0.5"
                  />
                  <span>
                    {propertyDetails.address ||
                      '208 Nguyễn Hữu Cảnh, Phường 22, Quận Bình Thạnh, TP. Hồ Chí Minh'}
                  </span>
                </div>
              </div>

              {/* Price Banner */}
              <div className="flex flex-wrap items-baseline justify-between gap-4 pt-4 border-t border-[#E5E2DA]/80">
                <div className="space-y-1">
                  <div className="flex items-baseline gap-3">
                    <span className="text-2xl sm:text-3xl font-extrabold text-[#D9381E] tracking-tight">
                      {formatPriceVND(product?.display_price || 12500000000)}
                    </span>
                    <span className="text-xs sm:text-sm font-semibold text-[#555555] bg-stone-100 px-2.5 py-1 rounded-md border border-[#E5E2DA]">
                      {propertyDetails.price_per_m2}
                    </span>
                  </div>

                  {/* Mortgage Estimator Pill */}
                  <div className="flex items-center gap-1.5 text-xs text-[#E46E2E] font-medium pt-1">
                    <Icon name="calculate" className="size-4" />
                    <span>
                      Ước tính trả góp ngân hàng ~
                      <strong className="font-bold underline">
                        {propertyDetails.monthly_installment}
                      </strong>{' '}
                      (Vay 70% trong 20 năm)
                    </span>
                  </div>
                </div>

                {/* Post Time & ID */}
                <div className="text-right text-xs text-[#777777] space-y-0.5">
                  <div>Đăng 2 giờ trước</div>
                  <div>Mã tin: <span className="font-mono font-medium text-[#222222]">{listingCode}</span></div>
                </div>
              </div>
            </div>

            {/* 3. Property Specs Matrix (Đặc điểm bất động sản) */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E2DA]">
                <h2 className="text-base font-bold text-[#222222] flex items-center gap-2">
                  <Icon name="info" className="size-5 text-[#E46E2E]" />
                  <span>Đặc điểm bất động sản</span>
                </h2>
                <span className="text-xs text-[#777777]">Thông số chuẩn kiểm duyệt</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {/* Diện tích */}
                <div className="flex items-start gap-3 p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA]/70">
                  <div className="w-9 h-9 rounded-lg bg-orange-100 text-[#E46E2E] flex items-center justify-center shrink-0">
                    <Icon name="square_foot" className="size-5" />
                  </div>
                  <div>
                    <div className="text-[11px] text-[#777777] font-medium">Diện tích</div>
                    <div className="text-sm font-bold text-[#222222] mt-0.5">
                      {propertyDetails.area} m²
                    </div>
                  </div>
                </div>

                {/* Mức giá / m² */}
                <div className="flex items-start gap-3 p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA]/70">
                  <div className="w-9 h-9 rounded-lg bg-red-100 text-[#D9381E] flex items-center justify-center shrink-0">
                    <Icon name="payments" className="size-5" />
                  </div>
                  <div>
                    <div className="text-[11px] text-[#777777] font-medium">Giá / m²</div>
                    <div className="text-sm font-bold text-[#222222] mt-0.5">
                      {propertyDetails.price_per_m2}
                    </div>
                  </div>
                </div>

                {/* Số phòng ngủ */}
                <div className="flex items-start gap-3 p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA]/70">
                  <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                    <Icon name="bed" className="size-5" />
                  </div>
                  <div>
                    <div className="text-[11px] text-[#777777] font-medium">Số phòng ngủ</div>
                    <div className="text-sm font-bold text-[#222222] mt-0.5">
                      {propertyDetails.bedrooms} Phòng ngủ
                    </div>
                  </div>
                </div>

                {/* Số phòng WC */}
                <div className="flex items-start gap-3 p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA]/70">
                  <div className="w-9 h-9 rounded-lg bg-cyan-100 text-cyan-700 flex items-center justify-center shrink-0">
                    <Icon name="bathtub" className="size-5" />
                  </div>
                  <div>
                    <div className="text-[11px] text-[#777777] font-medium">Số phòng WC</div>
                    <div className="text-sm font-bold text-[#222222] mt-0.5">
                      {propertyDetails.bathrooms} Phòng WC
                    </div>
                  </div>
                </div>

                {/* Hướng cửa chính */}
                <div className="flex items-start gap-3 p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA]/70">
                  <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Icon name="explore" className="size-5" />
                  </div>
                  <div>
                    <div className="text-[11px] text-[#777777] font-medium">Hướng cửa chính</div>
                    <div className="text-sm font-bold text-[#222222] mt-0.5">
                      {propertyDetails.main_direction}
                    </div>
                  </div>
                </div>

                {/* Hướng ban công */}
                <div className="flex items-start gap-3 p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA]/70">
                  <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <Icon name="wb_sunny" className="size-5" />
                  </div>
                  <div>
                    <div className="text-[11px] text-[#777777] font-medium">Hướng ban công</div>
                    <div className="text-sm font-bold text-[#222222] mt-0.5">
                      {propertyDetails.balcony_direction}
                    </div>
                  </div>
                </div>

                {/* Pháp lý */}
                <div className="flex items-start gap-3 p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA]/70">
                  <div className="w-9 h-9 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                    <Icon name="verified_user" className="size-5" />
                  </div>
                  <div>
                    <div className="text-[11px] text-[#777777] font-medium">Giấy tờ pháp lý</div>
                    <div className="text-sm font-bold text-[#222222] mt-0.5">
                      {propertyDetails.legal_status}
                    </div>
                  </div>
                </div>

                {/* Nội thất */}
                <div className="flex items-start gap-3 p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA]/70">
                  <div className="w-9 h-9 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                    <Icon name="chair" className="size-5" />
                  </div>
                  <div>
                    <div className="text-[11px] text-[#777777] font-medium">Tình trạng nội thất</div>
                    <div className="text-sm font-bold text-[#222222] mt-0.5 truncate max-w-[130px]">
                      {propertyDetails.furniture_status}
                    </div>
                  </div>
                </div>

                {/* Tầng số / Loại hình */}
                <div className="flex items-start gap-3 p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA]/70">
                  <div className="w-9 h-9 rounded-lg bg-stone-200 text-stone-700 flex items-center justify-center shrink-0">
                    <Icon name="apartment" className="size-5" />
                  </div>
                  <div>
                    <div className="text-[11px] text-[#777777] font-medium">Tầng / Loại hình</div>
                    <div className="text-sm font-bold text-[#222222] mt-0.5 truncate max-w-[130px]">
                      {propertyDetails.floor}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 4. Full Description (Mô tả chi tiết) */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-6 shadow-xs space-y-4">
              <h2 className="text-base font-bold text-[#222222] pb-3 border-b border-[#E5E2DA] flex items-center gap-2">
                <Icon name="description" className="size-5 text-[#E46E2E]" />
                <span>Mô tả chi tiết</span>
              </h2>

              <div
                className={`prose prose-sm text-[#444444] leading-relaxed transition-all overflow-hidden ${
                  !isDescriptionExpanded ? 'max-h-48' : 'max-h-none'
                }`}
              >
                <p>{descriptionIntro}</p>
                {propertyHighlights.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1.5 my-3">
                    {propertyHighlights.map((hl, i) => {
                      if (typeof hl === 'string' && hl.includes(':')) {
                        const colonIdx = hl.indexOf(':');
                        const label = hl.slice(0, colonIdx);
                        const rest = hl.slice(colonIdx + 1);
                        return (
                          <li key={i}>
                            <strong>{label}:</strong>
                            {rest}
                          </li>
                        );
                      }
                      return (
                        <li key={i}>
                          {typeof hl === 'string' ? hl : hl.text || hl.label}
                        </li>
                      );
                    })}
                  </ul>
                )}
                <p>{descriptionNote}</p>
              </div>

              <button
                type="button"
                onClick={() => setIsDescriptionExpanded(!isDescriptionExpanded)}
                className="text-xs font-semibold text-[#E46E2E] hover:underline flex items-center gap-1 cursor-pointer pt-2"
              >
                <span>{isDescriptionExpanded ? 'Thu gọn nội dung' : 'Xem thêm mô tả đầy đủ'}</span>
                <Icon
                  name={isDescriptionExpanded ? 'expand_less' : 'expand_more'}
                  className="size-4"
                />
              </button>
            </div>

            {/* 5. Amenities & Facilities (Tiện ích khu vực) */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-6 shadow-xs space-y-4">
              <h2 className="text-base font-bold text-[#222222] pb-3 border-b border-[#E5E2DA] flex items-center gap-2">
                <Icon name="pool" className="size-5 text-[#E46E2E]" />
                <span>Tiện ích xung quanh &amp; Dự án</span>
              </h2>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {amenitiesList.map((amenity, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl bg-stone-50 border border-[#E5E2DA]/70 text-xs font-medium text-[#333333]"
                  >
                    <Icon name={amenity.icon || 'check_circle'} className="size-4 text-[#E46E2E]" />
                    <span className="truncate">{amenity.name}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* 6. Safety Tips (Chợ Tốt safety advice) */}
            <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-5 flex items-start gap-3.5 text-xs text-amber-900">
              <Icon name="shield" className="size-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold text-amber-950">
                  Lưu ý an toàn giao dịch bất động sản từ NEXUS
                </div>
                <p className="leading-relaxed text-amber-800">
                  Không đặt cọc hay chuyển tiền trước khi gặp mặt trực tiếp chủ nhà hoặc
                  đại diện môi giới có giấy ủy quyền. Hãy luôn kiểm tra kỹ bản gốc Sổ
                  đỏ/Sổ hồng và đối chiếu thông tin quy hoạch tại văn phòng đăng ký đất
                  đai địa phương.
                </p>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Sticky Broker / Seller Panel (4 Cols) */}
          <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
            {/* Broker Contact Card */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-6 shadow-xs space-y-5">
              {/* Seller Avatar & Profile */}
              <div className="flex items-center gap-3.5 pb-4 border-b border-[#E5E2DA]">
                <div className="relative">
                  <img
                    src={seller.avatar}
                    alt={seller.name}
                    className="w-14 h-14 rounded-full object-cover border-2 border-orange-200"
                  />
                  <span className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center">
                    <Icon name="check" className="size-2.5 text-white" />
                  </span>
                </div>

                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-base font-bold text-[#222222]">
                      {seller.name}
                    </span>
                    <Icon name="verified" className="size-4 text-blue-500" />
                  </div>
                  <div className="text-xs font-semibold text-[#E46E2E] bg-orange-50 px-2 py-0.5 rounded inline-block">
                    {seller.role}
                  </div>
                  <div className="text-[11px] text-[#777777] flex items-center gap-1 pt-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>{seller.active_status}</span>
                  </div>
                </div>
              </div>

              {/* Seller Trust Stats */}
              <div className="grid grid-cols-3 gap-2 py-2 bg-stone-50 rounded-xl p-3 text-center border border-[#E5E2DA]/60">
                <div>
                  <div className="text-xs font-bold text-[#222222] flex items-center justify-center gap-0.5">
                    <span>{seller.rating}</span>
                    <Icon name="star" className="size-3.5 text-amber-500" fill />
                  </div>
                  <div className="text-[10px] text-[#777777]">({seller.review_count} đánh giá)</div>
                </div>
                <div className="border-x border-[#E5E2DA]">
                  <div className="text-xs font-bold text-[#222222]">{seller.response_rate}</div>
                  <div className="text-[10px] text-[#777777]">Phản hồi</div>
                </div>
                <div>
                  <div className="text-xs font-bold text-[#222222]">{seller.total_listings}</div>
                  <div className="text-[10px] text-[#777777]">Tin đăng</div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2.5">
                {/* 1. Reveal Phone Number (Chợ Tốt Style Orange Button) */}
                <button
                  type="button"
                  onClick={handleCopyPhone}
                  className="w-full bg-[#E46E2E] hover:bg-[#c95b20] text-white font-bold py-3 px-4 rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer text-sm"
                >
                  <Icon name="call" className="size-4.5" />
                  <span>
                    {showPhone ? seller.phone : `Hiện số ${seller.masked_phone}`}
                  </span>
                  {showPhone && (
                    <span className="text-[11px] bg-white/20 px-2 py-0.5 rounded text-white font-normal ml-1">
                      {copiedPhone ? 'Đã sao chép' : 'Sao chép'}
                    </span>
                  )}
                </button>

                {/* 2. Chat with Seller Button */}
                <button
                  type="button"
                  onClick={() => setShowChatModal(true)}
                  className="w-full bg-white hover:bg-stone-50 text-[#222222] border-2 border-[#222222] font-bold py-2.5 px-4 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-sm"
                >
                  <Icon name="chat" className="size-4.5 text-[#222222]" />
                  <span>Chat với người bán</span>
                </button>

                {/* 3. Schedule Home Viewing Modal Button */}
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(true)}
                  className="w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold py-2.5 px-4 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-xs"
                >
                  <Icon name="calendar_month" className="size-4 text-emerald-700" />
                  <span>Đặt lịch xem nhà trực tiếp</span>
                </button>
              </div>

              {/* Quick Inquiry Chips (Chợ Tốt UX) */}
              <div className="space-y-2 pt-2 border-t border-[#E5E2DA]">
                <div className="text-xs font-semibold text-[#555555]">
                  Hỏi nhanh người bán:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {quickChips.map((chip, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleQuickChipClick(chip)}
                      className={`text-xs px-2.5 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                        selectedQuickChip === chip
                          ? 'bg-orange-50 border-[#E46E2E] text-[#E46E2E] font-medium'
                          : 'bg-white border-[#E5E2DA] text-[#444444] hover:border-[#E46E2E]/60 hover:text-[#222222]'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              {/* Broker Profile Link */}
              <div className="pt-2 border-t border-[#E5E2DA] text-center">
                <a
                  href="#seller-listings"
                  onClick={(e) => {
                    e.preventDefault();
                    triggerToast(`Đang chuyển đến trang cá nhân của ${seller.name}`);
                  }}
                  className="text-xs font-semibold text-[#555555] hover:text-[#E46E2E] transition-colors inline-flex items-center gap-1"
                >
                  <span>Xem tất cả {seller.total_listings} tin đăng của người này</span>
                  <Icon name="arrow_forward" className="size-3.5" />
                </a>
              </div>
            </div>

            {/* Quick Mortgage Calculator Widget */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#222222]">
                <Icon name="account_balance" className="size-4.5 text-[#E46E2E]" />
                <span>Gói vay mua nhà ưu đãi</span>
              </div>
              <div className="text-xs text-[#555555] leading-relaxed">
                Hỗ trợ vay tới <strong>70% giá trị</strong> căn hộ, ân hạn nợ gốc 24
                tháng, lãi suất cố định từ <strong>6.8%/năm</strong>.
              </div>
              <div className="p-3 bg-stone-50 rounded-xl border border-[#E5E2DA] text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#777777]">Số tiền vay dự kiến (70%):</span>
                  <span className="font-bold text-[#222222]">{loanFormatted}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#777777]">Gốc + Lãi ước tính hàng tháng:</span>
                  <span className="font-bold text-[#D9381E]">{propertyDetails.monthly_installment || 'Đang cập nhật'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* MODAL 1: Schedule Home Viewing (Đặt lịch xem nhà) */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E5E2DA] space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E2DA]">
              <div className="flex items-center gap-2 text-base font-bold text-[#222222]">
                <Icon name="calendar_month" className="size-5 text-[#E46E2E]" />
                <span>Đặt lịch xem nhà trực tiếp</span>
              </div>
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="w-8 h-8 rounded-full hover:bg-stone-100 flex items-center justify-center text-[#777777] hover:text-[#222222] cursor-pointer"
              >
                <Icon name="close" className="size-5" />
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit} className="space-y-4">
              <div className="text-xs text-[#555555] bg-orange-50 p-3 rounded-xl border border-orange-200">
                Bất động sản: <strong className="text-[#222222]">{product?.name}</strong>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#333333] mb-1">
                  Chọn ngày hẹn xem:
                </label>
                <input
                  type="date"
                  required
                  value={scheduleData.date}
                  onChange={(e) =>
                    setScheduleData((prev) => ({ ...prev, date: e.target.value }))
                  }
                  className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#333333] mb-1">
                  Khung giờ thuận tiện:
                </label>
                <select
                  value={scheduleData.timeSlot}
                  onChange={(e) =>
                    setScheduleData((prev) => ({ ...prev, timeSlot: e.target.value }))
                  }
                  className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none"
                >
                  <option>09:00 - 11:30 (Buổi Sáng)</option>
                  <option>14:00 - 16:30 (Buổi Chiều)</option>
                  <option>17:30 - 19:30 (Buổi Tối)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#333333] mb-1">
                    Họ và tên bạn:
                  </label>
                  <input
                    type="text"
                    required
                    value={scheduleData.name}
                    onChange={(e) =>
                      setScheduleData((prev) => ({ ...prev, name: e.target.value }))
                    }
                    className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#E46E2E] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#333333] mb-1">
                    Số điện thoại:
                  </label>
                  <input
                    type="tel"
                    required
                    value={scheduleData.phone}
                    onChange={(e) =>
                      setScheduleData((prev) => ({ ...prev, phone: e.target.value }))
                    }
                    className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#E46E2E] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#333333] mb-1">
                  Ghi chú thêm cho chủ nhà/môi giới:
                </label>
                <textarea
                  rows="2"
                  value={scheduleData.note}
                  onChange={(e) =>
                    setScheduleData((prev) => ({ ...prev, note: e.target.value }))
                  }
                  placeholder="Ví dụ: Tôi muốn kiểm tra kỹ hướng nắng và view ban công..."
                  className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#E46E2E] outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E5E2DA]">
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#555555] hover:bg-stone-100 rounded-lg cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-[#E46E2E] hover:bg-[#c95b20] rounded-lg shadow-sm cursor-pointer"
                >
                  Xác nhận đặt lịch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Quick Chat With Seller */}
      {showChatModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E5E2DA] space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E2DA]">
              <div className="flex items-center gap-2.5">
                <img
                  src={seller.avatar}
                  alt={seller.name}
                  className="w-9 h-9 rounded-full object-cover"
                />
                <div>
                  <div className="text-sm font-bold text-[#222222]">{seller.name}</div>
                  <div className="text-[10px] text-emerald-600 font-medium">Đang trực tuyến</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowChatModal(false)}
                className="w-8 h-8 rounded-full hover:bg-stone-100 flex items-center justify-center text-[#777777] cursor-pointer"
              >
                <Icon name="close" className="size-5" />
              </button>
            </div>

            <form onSubmit={handleSendChat} className="space-y-3">
              <label className="block text-xs font-medium text-[#444444]">
                Nội dung câu hỏi của bạn:
              </label>
              <textarea
                rows="4"
                required
                value={chatMessage}
                onChange={(e) => setChatMessage(e.target.value)}
                placeholder="Nhập câu hỏi bạn muốn gửi tới người bán..."
                className="w-full text-xs p-3 rounded-xl border border-[#E5E2DA] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none"
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowChatModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#555555] hover:bg-stone-100 rounded-lg cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-[#E46E2E] hover:bg-[#c95b20] rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Icon name="send" className="size-3.5" />
                  <span>Gửi tin nhắn</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <CatalogFooter />
    </div>
  );
};
