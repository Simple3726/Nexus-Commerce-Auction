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
    timeSlot: '14:00 - 16:30 (Afternoon)',
    name: 'Alex Johnson',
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
    price_per_m2: '67.5M VND/m²',
    bedrooms: 3,
    bathrooms: 3,
    main_direction: 'Southeast',
    balcony_direction: 'Northeast',
    legal_status: 'Individual Pink Book (Completed)',
    furniture_status: 'Fully furnished with luxury Italian imports',
    floor: '42nd Floor (High floor, 360° river view)',
    property_type: 'Penthouse Duplex Apartment',
    project_name: 'Vinhomes Central Park',
    address: '208 Nguyen Huu Canh, Ward 22, Binh Thanh District, Ho Chi Minh City',
    monthly_installment: '34.5M VND/month',
  };

  const seller = product?.seller_info || {
    name: product?.seller_name || 'Nguyen Hoang Nam',
    role: 'Professional Broker',
    phone: '0909 888 777',
    masked_phone: '0909 888 ***',
    rating: 4.9,
    review_count: 86,
    active_status: 'Active 12 mins ago',
    response_rate: '99%',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
    total_listings: 18,
    join_year: '4 years ago',
  };

  const quickChips = [
    'Is this property still available?',
    'Is the price negotiable?',
    'Are ownership documents verified?',
    'Can I schedule a viewing this afternoon?',
  ];

  const handleCopyPhone = () => {
    if (!showPhone) {
      setShowPhone(true);
    }
    navigator.clipboard?.writeText(seller.phone);
    setCopiedPhone(true);
    triggerToast(`Copied phone number: ${seller.phone}`);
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
      `Viewing scheduled successfully for ${scheduleData.date} (${scheduleData.timeSlot})!`
    );
  };

  const handleSendChat = (e) => {
    e.preventDefault();
    if (!chatMessage.trim()) return;
    setShowChatModal(false);
    triggerToast('Message sent to seller successfully!');
    setChatMessage('');
  };

  const formatPriceVND = (price) => {
    if (!price) return '12.5B VND';
    if (price >= 1000000000) {
      const billions = price / 1000000000;
      return `${billions.toLocaleString('en-US', { maximumFractionDigits: 1 })}B VND`;
    }
    if (price >= 1000000) {
      const millions = price / 1000000;
      return `${millions.toLocaleString('en-US', { maximumFractionDigits: 0 })}M VND`;
    }
    return `${price.toLocaleString('en-US')} VND`;
  };

  const formatPricePerM2 = (val) => {
    if (!val) return '67.5M VND/m²';
    return String(val)
      .replace(/triệu\/m²/gi, 'M VND/m²')
      .replace(/tỷ\/m²/gi, 'B VND/m²')
      .replace(/đ\/m²/gi, ' VND/m²');
  };

  const formatMonthlyInstallment = (val) => {
    if (!val) return '34.5M VND / month';
    return String(val)
      .replace(/triệu\/tháng/gi, 'M VND / month')
      .replace(/triệu/gi, 'M VND')
      .replace(/,/g, '.');
  };

  const formatDirection = (val) => {
    if (!val) return 'Southeast';
    const str = String(val);
    if (str.includes('Đông Nam')) return 'Southeast';
    if (str.includes('Đông Bắc')) return 'Northeast';
    if (str.includes('Tây Nam')) return 'Southwest';
    if (str.includes('Tây Bắc')) return 'Northwest';
    if (str.includes('Đông')) return 'East';
    if (str.includes('Tây')) return 'West';
    if (str.includes('Nam')) return 'South';
    if (str.includes('Bắc')) return 'North';
    return str;
  };

  const formatLegalStatus = (val) => {
    if (!val) return 'Individual Pink Book (Completed)';
    const str = String(val);
    if (str.includes('Sổ hồng riêng (Đã có sổ)') || str.includes('Sổ hồng riêng')) return 'Individual Pink Book (Completed)';
    if (str.includes('hoàn công đầy đủ') || str.includes('hoàn công')) return 'Individual Pink Book, fully completed certification';
    if (str.includes('Sổ đỏ cá nhân') || str.includes('Sổ đỏ')) return 'Individual Red Book title, immediate construction approval';
    if (str.includes('sang tên ngay')) return 'Individual Pink Book, immediate title transfer';
    if (str.includes('Sổ hồng lâu dài')) return 'Long-term ownership title (Initial issuance phase)';
    if (str.includes('Sở hữu lâu dài')) return 'Completed Individual Pink Book (Freehold)';
    return str.replace(/Sổ hồng/gi, 'Pink Book').replace(/Sổ đỏ/gi, 'Red Book');
  };

  const formatFurniture = (val) => {
    if (!val) return 'Fully furnished with luxury Italian imports';
    const str = String(val);
    if (str.includes('Full nội thất Ý') || str.includes('nội thất Ý')) return 'Fully furnished with luxury Italian imports';
    if (str.includes('nội thất gỗ')) return 'Fully furnished with premium natural hardwood';
    if (str.includes('Hafele & Kohler')) return 'Fully fitted with imported Hafele & Kohler amenities';
    if (str.includes('Thang máy Mitsubishi')) return 'High-end basic handover + Mitsubishi elevator';
    if (str.includes('Indochine')) return 'Full bespoke Indochine luxury furnishings';
    if (str.includes('Đất trống')) return 'Vacant land parcel with demarcated boundaries';
    if (str.includes('Đầy đủ nội thất')) return 'Fully furnished with luxury imports';
    return str;
  };

  const formatFloor = (val) => {
    if (!val) return '42nd Floor (High floor, 360° river view)';
    const str = String(val);
    if (str.includes('Tầng 42')) return '42nd Floor (High floor, 360° river view)';
    if (str.includes('3 tầng + Sân thượng')) return '3 Floors + Rooftop Terrace';
    if (str.includes('Tầng 18')) return '18th Floor (Tower A, 36ha park view)';
    if (str.includes('1 Hầm + Trệt + 3 Lầu')) return '1 Basement + Ground + 3 Upper Floors + Attic';
    if (str.includes('Tầng 8')) return '8th Floor (Keycard elevator access)';
    if (str.includes('Được phép xây 1 Hầm + 3 Tầng')) return 'Permitted building height: 1 Basement + 3 Upper Levels';
    return str.replace(/Tầng\s*(\d+)/gi, 'Floor $1').replace(/Tầng/gi, 'Floor');
  };

  const formatPropertyType = (val) => {
    if (!val) return 'Penthouse Duplex Apartment';
    const str = String(val);
    if (str.includes('Penthouse')) return 'Penthouse Duplex Apartment';
    if (str.includes('Biệt thự đơn lập') || str.includes('Biệt thự')) return 'Detached Luxury Villa';
    if (str.includes('Căn hộ chung cư') || str.includes('chung cư')) return 'Condominium Apartment';
    if (str.includes('Shophouse') || str.includes('Nhà phố')) return 'Commercial Townhouse / Shophouse';
    if (str.includes('Căn hộ dịch vụ')) return 'Luxury Serviced Apartment';
    if (str.includes('Đất nền')) return 'Residential Villa Land Plot';
    return str;
  };

  const formatAddress = (addr) => {
    if (!addr) return '208 Nguyen Huu Canh St, Ward 22, Binh Thanh District, Ho Chi Minh City';
    const s = String(addr);
    if (s.includes('208') && s.includes('Nguyễn Hữu Cảnh')) {
      return '208 Nguyen Huu Canh St, Ward 22, Binh Thanh District, Ho Chi Minh City';
    }
    return s
      .replace(/Đường Nguyễn Văn Hưởng/gi, 'Nguyen Van Huong St')
      .replace(/Đường Nguyễn Xiển/gi, 'Nguyen Xien St')
      .replace(/Mặt tiền Mai Chí Thọ/gi, 'Mai Chi Tho Blvd Frontage')
      .replace(/Đường Đồng Khởi/gi, 'Dong Khoi St')
      .replace(/Đường số 10/gi, 'Street No. 10')
      .replace(/Đường\s+/gi, '')
      .replace(/Phường Thảo Điền/gi, 'Thao Dien Ward')
      .replace(/Phường Long Bình/gi, 'Long Binh Ward')
      .replace(/Phường An Lợi Đông/gi, 'An Loi Dong Ward')
      .replace(/Phường Bến Nghé/gi, 'Ben Nghe Ward')
      .replace(/Phường Tân Phong/gi, 'Tan Phong Ward')
      .replace(/Phường\s*(\d+)/gi, 'Ward $1')
      .replace(/Phường\s+/gi, 'Ward ')
      .replace(/P\.\s*(\d+)/gi, 'Ward $1')
      .replace(/P\.\s*/gi, 'Ward ')
      .replace(/Quận Bình Thạnh/gi, 'Binh Thanh District')
      .replace(/Quận 1/gi, 'District 1')
      .replace(/Quận 2/gi, 'District 2')
      .replace(/Quận 7/gi, 'District 7')
      .replace(/Quận\s*(\d+)/gi, 'District $1')
      .replace(/Quận\s+/gi, 'District ')
      .replace(/TP\.\s*Thủ Đức/gi, 'Thu Duc City')
      .replace(/TP\.\s*Hồ Chí Minh/gi, 'Ho Chi Minh City')
      .replace(/TP\s*Hồ Chí Minh/gi, 'Ho Chi Minh City')
      .replace(/\(Quận 2 cũ\)/gi, '(Former District 2)');
  };

  const formatSellerName = (name) => {
    if (!name) return 'Nguyen Hoang Nam';
    const s = String(name);
    if (s.includes('Nguyễn Hoàng Nam')) return 'Nguyen Hoang Nam';
    if (s.includes('Trần Minh Quang')) return 'Tran Minh Quang';
    if (s.includes('Lê Minh Tuấn')) return 'Le Minh Tuan';
    if (s.includes('Võ Quốc Cường')) return 'Vo Quoc Cuong';
    if (s.includes('Đặng Thùy Dung')) return 'Dang Thuy Dung';
    if (s.includes('Ngô Thanh Phong')) return 'Ngo Thanh Phong';
    return s;
  };

  const formatSellerRole = (role) => {
    if (!role) return 'Professional Broker';
    const s = String(role);
    if (s.includes('Môi giới chuyên nghiệp')) return 'Professional Broker';
    if (s.includes('Chủ nhà đăng bán')) return 'Direct Property Owner';
    if (s.includes('Chuyên viên tư vấn Masterise')) return 'Masterise Property Consultant';
    if (s.includes('Chuyên viên BĐS Thủ Thiêm')) return 'Thu Thiem Prime Property Specialist';
    if (s.includes('Chủ sở hữu đăng tin')) return 'Direct Owner';
    if (s.includes('Chủ đất trực tiếp giao dịch') || s.includes('Chủ đất')) return 'Direct Landowner';
    return s;
  };

  const formatActiveStatus = (status) => {
    if (!status) return 'Active 12 mins ago';
    const s = String(status);
    return s
      .replace(/Hoạt động\s*(\d+)\s*phút trước/gi, 'Active $1 mins ago')
      .replace(/Hoạt động\s*(\d+)\s*giờ trước/gi, 'Active $1 hour ago')
      .replace(/Hoạt động/gi, 'Active');
  };

  const formatTitle = (title) => {
    if (!title) return 'Penthouse Duplex Landmark 81 Panoramic 360° River View Fully Furnished with Italian Imports';
    const s = String(title);
    if (s.includes('Căn Hộ Penthouse Duplex Landmark 81')) {
      return 'Penthouse Duplex Landmark 81 Panoramic 360° River View Fully Furnished with Italian Imports';
    }
    if (s.includes('Biệt Thự Đơn Lập Thảo Điền Quận 2')) {
      return 'Thao Dien Riverfront Luxury Villa District 2 - Private Swimming Pool & Tropical Garden';
    }
    if (s.includes('Căn Hộ Masteri Centre Point')) {
      return 'Masteri Centre Point 2BR Luxury Apartment - Panoramic View of 36ha Light Park & White Sand Lake';
    }
    if (s.includes('Shophouse Mặt Tiền Đại Lộ Mai Chí Thọ')) {
      return 'Prime Mai Chi Tho Boulevard Shophouse - Sala Dai Quang Minh Thu Thiem Urban Area';
    }
    if (s.includes('Căn Hộ Dịch Vụ Cao Cấp Trung Tâm Bến Nghé')) {
      return 'Luxury Serviced Boutique Apartment Ben Nghe Central District 1 - 65M VND/Month Rental Revenue';
    }
    if (s.includes('Đất Nền Biệt Thự Ven Sông Sài Gòn')) {
      return 'Saigon Riverfront Villa Land Plot - Sadeco Tan Phong Gated Compound District 7';
    }
    return s;
  };

  const formatDescription = (desc) => {
    if (!desc) return '';
    const s = String(desc);
    if (s.includes('Gia chủ cần vốn tái đầu tư nhượng lại căn hộ Penthouse Duplex')) {
      return 'Owner seeks capital reallocation and offers this exclusive Duplex Penthouse at Landmark 81. Situated on the 42nd floor, offering uninterrupted 360° Saigon River views, prime fireworks vantage, and the dazzling District 1 skyline at night. Features 3 expansive master suites, 6.5m soaring double-height living room, luxury island kitchen, and custom walk-in closet. Complete with premium imported Italian furnishings.';
    }
    if (s.includes('Cơ hội sở hữu biệt thự đơn lập sân vườn hồ bơi')) {
      return 'Rare opportunity to acquire a secluded detached garden villa with private swimming pool in central Thao Dien Ward. Open-concept tropical architecture, 5 en-suite bedrooms, spacious indoor multi-car garage, and luxurious natural hardwood appointments. Completed ownership title deeds.';
    }
    if (s.includes('Cần bán căn hộ 2 phòng ngủ tại phân khu compound khép kín Masteri Centre Point')) {
      return 'For sale: 2-bedroom residence inside the exclusive gated compound of Masteri Centre Point at Vinhomes Grand Park. 18th floor Tower A, commanding unobstructed panoramic vistas toward the 36-hectare central park and white-sand lake. Optimized spatial efficiency, fully equipped with international 5-star furnishings.';
    }
    if (s.includes('Bán shophouse thương mại thuộc khu đô thị sinh thái kiểu mẫu Sala Đại Quang Minh')) {
      return 'Commercial shophouse for sale in the premier eco-urban community of Sala Dai Quang Minh, Thu Thiem. Situated directly on bustling Mai Chi Tho Boulevard with an 8-meter sidewalk, ideal for banking branches, luxury showrooms, or multinational corporate headquarters. Includes an active, stable long-term tenancy contract.';
    }
    if (s.includes('Bán căn hộ dịch vụ cao cấp ngay lõi trung tâm Bến Nghé')) {
      return 'High-end boutique serviced apartment located in the prime core of Ben Nghe Ward, District 1. Coveted address just 200m from Nguyen Hue Walking Street and the Saigon Opera House. Styled with timeless Indochine aesthetic, maintaining over 92% continuous occupancy across international booking platforms.';
    }
    if (s.includes('Cần chuyển nhượng nền biệt thự ven sông thuộc khu compound khép kín tại Phường Tân Phong')) {
      return 'Prime riverfront villa plot available in the prestigious Sadeco Tan Phong gated compound, Tan Phong Ward, District 7. Prime feng-shui riverfront orientation on the Rach Dia River with 100% completed underground utilities, 16m paved roadway, and lush tree-lined sidewalks. Free design construction permitted according to master planning (1 basement, 1 ground floor, 2 upper floors).';
    }
    return s;
  };

  const formatNote = (note) => {
    if (!note) return '';
    const s = String(note);
    if (s.includes('Liên hệ trực tiếp để xem nhà thực tế 24/7')) {
      return 'Contact directly for 24/7 in-person viewings (guaranteed 100% genuine photos & title deeds). Price negotiable for serious buyers with immediate settlement.';
    }
    if (s.includes('Chủ nhà định cư nước ngoài')) {
      return 'Owner relocating abroad and motivated to settle with qualified buyers. Complimentary inclusion of mature bonsai collection and bespoke interior decor.';
    }
    if (s.includes('Nhà mới 100% chưa qua sử dụng')) {
      return 'Brand new 100% turnkey condition, pristine Japandi aesthetic decor transferred directly with sale.';
    }
    if (s.includes('Giá bán có thương lượng trực tiếp')) {
      return 'Direct price discussion available for well-capitalized buyers. Seamless transfer of current corporate lease agreement.';
    }
    if (s.includes('Chủ nhà định cư châu Âu cần bán gấp')) {
      return 'Owner relocating to Europe and offering full operational handoff plus 3 months complimentary business mentorship.';
    }
    if (s.includes('Giá tốt nhất khu vực, chủ đất thiện chí bán nhanh')) {
      return 'Best competitive price in the area, motivated seller. Brokerage commission provided for introduction.';
    }
    return s;
  };

  const formatHighlight = (hl) => {
    if (!hl) return '';
    const s = typeof hl === 'string' ? hl : hl.text || hl.label || '';
    if (s.includes('Tầng cao 42 Landmark 81')) {
      return 'Location: High 42nd floor of Landmark 81, unobstructed Saigon River and vibrant fireworks panorama.';
    }
    if (s.includes('3 Phòng ngủ master lớn, phòng khách thông tầng')) {
      return 'Architecture: 3 grand master bedrooms, 6.5m soaring double-height ceiling living room, designer island kitchen.';
    }
    if (s.includes('Toàn bộ nội thất cao cấp nhập khẩu trực tiếp từ Ý')) {
      return 'Furnishings: Fully appointed with ultra-luxury Italian imports (Poliform, Minotti, Kohler).';
    }
    if (s.includes('Sổ hồng chính chủ, sang tên công chứng ngay trong ngày')) {
      return 'Legal: Verified individual ownership certificate (Pink Book), immediate notarized title transfer, up to 70% bank mortgage support.';
    }
    if (s.includes('Sảnh lễ tân riêng biệt, thang máy siêu tốc')) {
      return 'Exclusive Amenities: Private VIP reception lounge, dedicated high-speed elevators, and designated valet parking.';
    }
    return s
      .replace(/^Vị trí:\s*/i, 'Location: ')
      .replace(/^Thiết kế:\s*/i, 'Design: ')
      .replace(/^Nội thất bàn giao:\s*/i, 'Handover Furnishings: ')
      .replace(/^Pháp lý:\s*/i, 'Legal Status: ')
      .replace(/^Tiện ích cư dân:\s*/i, 'Resident Amenities: ')
      .replace(/^Tiện ích dự án:\s*/i, 'Project Amenities: ')
      .replace(/^Tiện ích riêng:\s*/i, 'Private Amenities: ')
      .replace(/^Tầm view:\s*/i, 'View: ')
      .replace(/^Bàn giao:\s*/i, 'Handover: ')
      .replace(/^Chính sách hỗ trợ:\s*/i, 'Financing Support: ')
      .replace(/^Dịch vụ đặc quyền:\s*/i, 'Privileged Services: ')
      .replace(/^Quy mô:\s*/i, 'Dimensions & Scale: ')
      .replace(/^Trang bị:\s*/i, 'Equipment: ')
      .replace(/^Dòng tiền:\s*/i, 'Cash Flow: ')
      .replace(/^Mô hình khai thác:\s*/i, 'Operating Model: ')
      .replace(/^Tặng kèm:\s*/i, 'Inclusions: ')
      .replace(/^Nội thất:\s*/i, 'Interior Finishes: ')
      .replace(/^Kích thước:\s*/i, 'Dimensions: ')
      .replace(/^Hạ tầng:\s*/i, 'Infrastructure: ')
      .replace(/^Môi trường sống:\s*/i, 'Neighborhood Community: ');
  };

  const formatAmenityName = (name) => {
    if (!name) return '';
    const s = String(name);
    const mapping = {
      'Hồ bơi vô cực': 'Infinity Swimming Pool',
      'Công viên ven sông 14ha': '14-Hectare Riverside Central Park',
      'TTTM Vincom Center': 'Vincom Center Shopping Mall',
      'Phòng Gym & Yoga': 'Gym & Yoga Fitness Center',
      'Trường học Vinschool': 'Vinschool International Campus',
      'Bệnh viện Vinmec': 'Vinmec International Hospital',
      'Bến du thuyền 5 sao': '5-Star Marina Yacht Club',
      'An ninh camera 24/7': '24/7 Security & High-Tech CCTV',
      'Hồ bơi riêng muối khoáng': 'Private Mineral Salt Pool',
      'Sân vườn nhiệt đới': 'Tropical Landscaped Garden',
      'Gara ô tô trong nhà': 'Enclosed Indoor Car Garage',
      'Hệ thống điện thông minh': 'Smart Home Automation',
      'Trường quốc tế BIS & ISHCMC': 'BIS & ISHCMC International Schools',
      'Nhà hàng ven sông The Deck': 'The Deck Riverside Dining',
      'Bến đậu cano cá nhân': 'Private Speedboat Dock',
      'Bảo vệ tuần tra 24/7': '24/7 Gated Security Patrol',
      'Hồ bơi phi thuyền 2 tầng': '2-Tier Spaceship Swimming Pool',
      'Công viên ánh sáng 36ha': '36-Hectare Grand Light Park',
      'Vincom Mega Mall': 'Vincom Mega Mall',
      'Xe buýt điện VinBus': 'VinBus Electric Transit',
      'Khu vui chơi trẻ em': "Children's Creative Playground",
      'Sân thể thao pickleball & tennis': 'Pickleball & Tennis Courts',
      'Phòng gym chuẩn quốc tế': 'World-Class Fitness Center',
      'Kiểm soát ra vào FaceID': 'FaceID Access Control',
      'Tuyến phố thương mại sầm uất': 'Vibrant Commercial Boulevard',
      'Công viên sinh thái Sala 5ha': '5-Hectare Sala Eco Park',
      'Hầm để xe thông suốt': 'Seamless Underground Parking',
      'Hệ thống thang máy riêng': 'Private Internal Elevator',
      'PCCC kiểm định tiêu chuẩn': 'Certified Fire Safety System',
      'Bảo vệ KĐT Sala tuần tra': 'Dedicated 24/7 Security Patrol',
      'Trường quốc tế Việt Úc (VAS)': 'Vietnam Australia International School (VAS)',
      'Liền kề cầu Thủ Thiêm 1 & 2': 'Adjacent to Thu Thiem Bridges 1 & 2',
      'Phố đi bộ Nguyễn Huệ 200m': 'Nguyen Hue Walking Street (200m)',
      'TTTM Vincom Đồng Khởi': 'Vincom Dong Khoi Shopping Mall',
      'Khóa cửa thông minh vân tay': 'Biometric Smart Door Locks',
      'Thang máy thẻ từ phân tầng': 'Keycard-Secured Elevator Access',
      'Rooftop cafe ngắm thành phố': 'Rooftop City Skyline Cafe',
      'Camera giám sát hành lang': 'Corridor Surveillance Cameras',
      'Dịch vụ dọn phòng hàng ngày': 'Daily Housekeeping Service',
      'Lễ tân hỗ trợ 24/7': '24/7 Concierge Support',
      'Công viên bờ kè ven sông': 'Riverfront Promenade Park',
      'Bến du thuyền nội khu': 'Internal Yacht Marina',
      'TTTM Crescent Mall 5 phút': 'Crescent Mall (5 mins)',
      'Bệnh viện FV & Tâm Đức': 'FV & Tam Duc International Hospitals',
      'Trường Quốc tế Nam Sài Gòn (SSIS)': 'Saigon South International School (SSIS)',
      'Sân thể thao tennis & golf': 'Tennis & Golf Training Center',
      'Chốt bảo vệ kiểm soát 24/7': '24/7 Guarded Gated Checkpoint',
      'Hệ thống camera an ninh vòng ngoài': 'Perimeter Security Camera System',
    };
    return mapping[s] || s;
  };

  const rawHighlights = propertyDetails.highlights || [
    `Location: ${propertyDetails.address || 'Prime central location with convenient arterial transit connectivity.'}`,
    `Architecture: ${propertyDetails.bedrooms ? `${propertyDetails.bedrooms} Bedrooms, ` : ''}${propertyDetails.bathrooms ? `${propertyDetails.bathrooms} Bathrooms, ` : ''}airy and expansive ${propertyDetails.area}m² usable area.`,
    `Handover Furnishings: ${propertyDetails.furniture_status || 'Fully furnished with luxury imports'}.`,
    `Legal Status: ${propertyDetails.legal_status || 'Verified title deed, immediate notarized conveyance'}.`,
    `Project Amenities: ${propertyDetails.project_name || 'Established residential community'}, 24/7 security, comprehensive modern infrastructure.`,
  ];
  const propertyHighlights = rawHighlights.map((hl) => formatHighlight(hl));

  const defaultAmenities = [
    { name: 'Infinity Swimming Pool', icon: 'pool' },
    { name: 'Green Park & Sports Area', icon: 'park' },
    { name: 'Shopping Mall & Supermarket', icon: 'shopping_bag' },
    { name: 'Gym & Yoga Fitness Center', icon: 'fitness_center' },
    { name: 'International School System', icon: 'school' },
    { name: 'Hospital & Healthcare Clinic', icon: 'local_hospital' },
    { name: 'Smart Underground Parking', icon: 'local_parking' },
    { name: '24/7 Security & CCTV', icon: 'security' },
  ];
  const amenitiesList = propertyDetails.amenities?.length ? propertyDetails.amenities : defaultAmenities;

  const descriptionIntro =
    product?.long_description ||
    product?.description ||
    'Verified direct property listing with 100% genuine photos and authenticated legal ownership.';
  const descriptionNote =
    propertyDetails.note ||
    'Contact directly for 24/7 in-person viewings (guaranteed 100% genuine photos & title deeds). Price negotiable for serious buyers with immediate settlement.';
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
              <span>Home</span>
            </a>
            <Icon name="chevron_right" className="size-3.5 text-[#AAAAAA]" />
            <a href="/products" className="hover:text-[#E46E2E] transition-colors">
              Real Estate
            </a>
            <Icon name="chevron_right" className="size-3.5 text-[#AAAAAA]" />
            <span className="text-[#555555]">
              {formatPropertyType(propertyDetails.property_type) || 'Apartments & Condos'}
            </span>
            <Icon name="chevron_right" className="size-3.5 text-[#AAAAAA]" />
            <span className="text-[#222222] font-semibold truncate max-w-xs md:max-w-md">
              {formatTitle(product?.name) || 'Penthouse Duplex Apartment'}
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
                  alt={`${formatTitle(product?.name)} - Photo ${activeImageIndex + 1}`}
                  className="w-full h-full object-cover transition-transform duration-300"
                  loading="lazy"
                  decoding="async"
                />

                {/* Photo Counter Pill */}
                <div className="absolute bottom-4 left-4 bg-black/70 backdrop-blur-md text-white text-xs px-3 py-1.5 rounded-full flex items-center gap-1.5 font-medium border border-white/20 shadow-md">
                  <Icon name="photo_camera" className="size-3.5 text-amber-400" />
                  <span>
                    {activeImageIndex + 1} / {images.length}
                  </span>
                </div>

                {/* Verified Listing Badge */}
                <div className="absolute top-4 left-4 bg-emerald-600/95 backdrop-blur-md text-white text-xs px-3 py-1 rounded-full flex items-center gap-1.5 font-semibold shadow-md border border-emerald-400/30">
                  <Icon name="verified" className="size-3.5 text-white" />
                  <span>Verified Legal Listing</span>
                </div>

                {/* Wishlist / Share top-right */}
                <div className="absolute top-4 right-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsSaved(!isSaved);
                      triggerToast(
                        !isSaved ? 'Property saved to favorites' : 'Removed from favorites'
                      );
                    }}
                    className={`w-9 h-9 rounded-full backdrop-blur-md flex items-center justify-center transition-colors shadow-md cursor-pointer ${
                      isSaved
                        ? 'bg-rose-500 text-white'
                        : 'bg-black/50 text-white hover:bg-black/70'
                    }`}
                    title="Save listing"
                  >
                    <Icon name="favorite" className="size-4" fill={isSaved} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(window.location.href);
                      triggerToast('Share link copied to clipboard!');
                    }}
                    className="w-9 h-9 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md text-white flex items-center justify-center transition-colors shadow-md cursor-pointer"
                    title="Share listing"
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
                      loading="lazy"
                      decoding="async"
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Listing Title, Price & Address Header */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-6 shadow-xs space-y-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-[#222222] tracking-tight leading-snug">
                  {formatTitle(product?.name) ||
                    'Penthouse Duplex Apartment Landmark 81 Panoramic 360° River View'}
                </h1>

                {/* Address line */}
                <div className="flex items-start gap-1.5 text-xs sm:text-sm text-[#555555] mt-2.5">
                  <Icon
                    name="location_on"
                    className="size-4.5 text-[#E46E2E] shrink-0 mt-0.5"
                  />
                  <span>
                    {formatAddress(propertyDetails.address) ||
                      '208 Nguyen Huu Canh St, Ward 22, Binh Thanh District, Ho Chi Minh City'}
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
                      {formatPricePerM2(propertyDetails.price_per_m2)}
                    </span>
                  </div>

                  {/* Mortgage Estimator Pill */}
                  <div className="flex items-center gap-1.5 text-xs text-[#E46E2E] font-medium pt-1">
                    <Icon name="calculate" className="size-4" />
                    <span>
                      Est. monthly mortgage ~
                      <strong className="font-bold underline">
                        {formatMonthlyInstallment(propertyDetails.monthly_installment)}
                      </strong>{' '}
                      (70% loan over 20 yrs)
                    </span>
                  </div>
                </div>

                {/* Post Time & ID */}
                <div className="text-right text-xs text-[#777777] space-y-0.5">
                  <div>Posted 2 hours ago</div>
                  <div>Listing ID: <span className="font-mono font-medium text-[#222222]">{listingCode}</span></div>
                </div>
              </div>
            </div>

            {/* 3. Property Specs (Property Specifications) */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E2DA]">
                <h2 className="text-base font-bold text-[#222222] flex items-center gap-2">
                  <Icon name="info" className="size-5 text-[#E46E2E]" />
                  <span>Property Specifications</span>
                </h2>
                <span className="text-xs text-[#777777]">Verified Standard Specifications</span>
              </div>

              {/* Vertical list of property specs */}
              <div className="flex flex-col gap-2.5">
                {[
                  {
                    label: 'Usable Area',
                    value: propertyDetails.area ? `${propertyDetails.area} m²` : 'Updating',
                    icon: 'square_foot',
                    bg: 'bg-orange-100 text-[#E46E2E]',
                  },
                  {
                    label: 'Price / m²',
                    value: formatPricePerM2(propertyDetails.price_per_m2) || 'Updating',
                    icon: 'payments',
                    bg: 'bg-red-100 text-[#D9381E]',
                  },
                  {
                    label: 'Bedrooms',
                    value: propertyDetails.bedrooms
                      ? `${propertyDetails.bedrooms} Bedrooms`
                      : 'To be confirmed',
                    icon: 'bed',
                    bg: 'bg-blue-100 text-blue-700',
                  },
                  {
                    label: 'Bathrooms',
                    value: propertyDetails.bathrooms
                      ? `${propertyDetails.bathrooms} Bathrooms`
                      : 'To be confirmed',
                    icon: 'bathtub',
                    bg: 'bg-cyan-100 text-cyan-700',
                  },
                  {
                    label: 'Main Door Direction',
                    value: formatDirection(propertyDetails.main_direction) || 'Updating',
                    icon: 'explore',
                    bg: 'bg-emerald-100 text-emerald-700',
                  },
                  {
                    label: 'Balcony Direction',
                    value: formatDirection(propertyDetails.balcony_direction) || 'Updating',
                    icon: 'wb_sunny',
                    bg: 'bg-amber-100 text-amber-700',
                  },
                  {
                    label: 'Legal Ownership Status',
                    value: formatLegalStatus(propertyDetails.legal_status) || 'Updating',
                    icon: 'verified_user',
                    bg: 'bg-indigo-100 text-indigo-700',
                  },
                  {
                    label: 'Furnishing Condition',
                    value: formatFurniture(propertyDetails.furniture_status) || 'Updating',
                    icon: 'chair',
                    bg: 'bg-purple-100 text-purple-700',
                  },
                  {
                    label: 'Floor Level / Type',
                    value: formatFloor(propertyDetails.floor) || 'Updating',
                    icon: 'apartment',
                    bg: 'bg-stone-200 text-stone-700',
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between p-3 sm:px-4 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA]/70 hover:border-[#E46E2E]/40 hover:bg-[#F5F3EC] transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg ${item.bg} flex items-center justify-center shrink-0 shadow-2xs`}
                      >
                        <Icon name={item.icon} className="size-5" />
                      </div>
                      <span className="text-xs sm:text-sm font-medium text-[#666666]">
                        {item.label}
                      </span>
                    </div>

                    <div className="text-xs sm:text-sm font-bold text-[#222222] text-right ml-4">
                      {item.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 4. Full Description (Detailed Description) */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-6 shadow-xs space-y-4">
              <h2 className="text-base font-bold text-[#222222] pb-3 border-b border-[#E5E2DA] flex items-center gap-2">
                <Icon name="description" className="size-5 text-[#E46E2E]" />
                <span>Detailed Description</span>
              </h2>

              <div
                className={`prose prose-sm text-[#444444] leading-relaxed transition-all overflow-hidden ${
                  !isDescriptionExpanded ? 'max-h-48' : 'max-h-none'
                }`}
              >
                <p>{formatDescription(descriptionIntro)}</p>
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
                <p>{formatNote(descriptionNote)}</p>
              </div>

              <button
                type="button"
                onClick={() => setIsDescriptionExpanded(!isDescriptionExpanded)}
                className="text-xs font-semibold text-[#E46E2E] hover:underline flex items-center gap-1 cursor-pointer pt-2"
              >
                <span>{isDescriptionExpanded ? 'Show less' : 'Read full description'}</span>
                <Icon
                  name={isDescriptionExpanded ? 'expand_less' : 'expand_more'}
                  className="size-4"
                />
              </button>
            </div>

            {/* 5. Amenities & Facilities */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-6 shadow-xs space-y-4">
              <h2 className="text-base font-bold text-[#222222] pb-3 border-b border-[#E5E2DA] flex items-center gap-2">
                <Icon name="pool" className="size-5 text-[#E46E2E]" />
                <span>Surrounding Amenities & Facilities</span>
              </h2>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {amenitiesList.map((amenity, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl bg-stone-50 border border-[#E5E2DA]/70 text-xs font-medium text-[#333333]"
                  >
                    <Icon name={amenity.icon || 'check_circle'} className="size-4 text-[#E46E2E]" />
                    <span className="truncate">{formatAmenityName(amenity.name)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* 6. Safety Tips */}
            <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-5 flex items-start gap-3.5 text-xs text-amber-900">
              <Icon name="shield" className="size-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold text-amber-950">
                  NEXUS Real Estate Safety Advisory
                </div>
                <p className="leading-relaxed text-amber-800">
                  Never place a deposit or transfer funds prior to meeting the verified owner or
                  authorized broker in person. Always verify original title deed documents (Red/Pink Book)
                  and check official zoning plans at the local land registration office.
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
                    alt={formatSellerName(seller.name)}
                    className="w-14 h-14 rounded-full object-cover border-2 border-orange-200"
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center">
                    <Icon name="check" className="size-2.5 text-white" />
                  </span>
                </div>

                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-base font-bold text-[#222222]">
                      {formatSellerName(seller.name)}
                    </span>
                    <Icon name="verified" className="size-4 text-blue-500" />
                  </div>
                  <div className="text-xs font-semibold text-[#E46E2E] bg-orange-50 px-2 py-0.5 rounded inline-block">
                    {formatSellerRole(seller.role)}
                  </div>
                  <div className="text-[11px] text-[#777777] flex items-center gap-1 pt-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>{formatActiveStatus(seller.active_status)}</span>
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
                  <div className="text-[10px] text-[#777777]">({seller.review_count} reviews)</div>
                </div>
                <div className="border-x border-[#E5E2DA]">
                  <div className="text-xs font-bold text-[#222222]">{seller.response_rate}</div>
                  <div className="text-[10px] text-[#777777]">Response</div>
                </div>
                <div>
                  <div className="text-xs font-bold text-[#222222]">{seller.total_listings}</div>
                  <div className="text-[10px] text-[#777777]">Listings</div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2.5">
                {/* 1. Reveal Phone Number */}
                <button
                  type="button"
                  onClick={handleCopyPhone}
                  className="w-full bg-[#E46E2E] hover:bg-[#c95b20] text-white font-bold py-3 px-4 rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer text-sm"
                >
                  <Icon name="call" className="size-4.5" />
                  <span>
                    {showPhone ? seller.phone : `Show phone ${seller.masked_phone}`}
                  </span>
                  {showPhone && (
                    <span className="text-[11px] bg-white/20 px-2 py-0.5 rounded text-white font-normal ml-1">
                      {copiedPhone ? 'Copied' : 'Copy'}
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
                  <span>Chat with Seller</span>
                </button>

                {/* 3. Schedule Home Viewing Modal Button */}
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(true)}
                  className="w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold py-2.5 px-4 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-xs"
                >
                  <Icon name="calendar_month" className="size-4 text-emerald-700" />
                  <span>Schedule a Viewing</span>
                </button>
              </div>

              {/* Quick Inquiry Chips */}
              <div className="space-y-2 pt-2 border-t border-[#E5E2DA]">
                <div className="text-xs font-semibold text-[#555555]">
                  Quick questions for seller:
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
                    triggerToast(`Navigating to profile of ${formatSellerName(seller.name)}`);
                  }}
                  className="text-xs font-semibold text-[#555555] hover:text-[#E46E2E] transition-colors inline-flex items-center gap-1"
                >
                  <span>View all {seller.total_listings} listings from this seller</span>
                  <Icon name="arrow_forward" className="size-3.5" />
                </a>
              </div>
            </div>

            {/* Quick Mortgage Calculator Widget */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#222222]">
                <Icon name="account_balance" className="size-4.5 text-[#E46E2E]" />
                <span>Preferential Home Loan Package</span>
              </div>
              <div className="text-xs text-[#555555] leading-relaxed">
                Borrow up to <strong>70% of property value</strong>, 24-month principal
                grace period, fixed interest from <strong>6.8%/year</strong>.
              </div>
              <div className="p-3 bg-stone-50 rounded-xl border border-[#E5E2DA] text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#777777]">Est. loan amount (70%):</span>
                  <span className="font-bold text-[#222222]">{loanFormatted}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#777777]">Est. monthly principal & interest:</span>
                  <span className="font-bold text-[#D9381E]">{formatMonthlyInstallment(propertyDetails.monthly_installment) || 'Updating'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* MODAL 1: Schedule Home Viewing */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E5E2DA] space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E2DA]">
              <div className="flex items-center gap-2 text-base font-bold text-[#222222]">
                <Icon name="calendar_month" className="size-5 text-[#E46E2E]" />
                <span>Schedule a Viewing</span>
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
                Property: <strong className="text-[#222222]">{formatTitle(product?.name)}</strong>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#333333] mb-1">
                  Select viewing date:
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
                  Convenient time slot:
                </label>
                <select
                  value={scheduleData.timeSlot}
                  onChange={(e) =>
                    setScheduleData((prev) => ({ ...prev, timeSlot: e.target.value }))
                  }
                  className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none"
                >
                  <option>09:00 - 11:30 (Morning)</option>
                  <option>14:00 - 16:30 (Afternoon)</option>
                  <option>17:30 - 19:30 (Evening)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#333333] mb-1">
                    Your full name:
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
                    Phone number:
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
                  Additional notes for owner/broker:
                </label>
                <textarea
                  rows="2"
                  value={scheduleData.note}
                  onChange={(e) =>
                    setScheduleData((prev) => ({ ...prev, note: e.target.value }))
                  }
                  placeholder="e.g. I would like to check the sunlight orientation and balcony view..."
                  className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#E46E2E] outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E5E2DA]">
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#555555] hover:bg-stone-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-[#E46E2E] hover:bg-[#c95b20] rounded-lg shadow-sm cursor-pointer"
                >
                  Confirm Schedule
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
                  alt={formatSellerName(seller.name)}
                  className="w-9 h-9 rounded-full object-cover"
                  loading="lazy"
                  decoding="async"
                />
                <div>
                  <div className="text-sm font-bold text-[#222222]">{formatSellerName(seller.name)}</div>
                  <div className="text-[10px] text-emerald-600 font-medium">Online</div>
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
                Your message:
              </label>
              <textarea
                rows="4"
                required
                value={chatMessage}
                onChange={(e) => setChatMessage(e.target.value)}
                placeholder="Type your question for the seller..."
                className="w-full text-xs p-3 rounded-xl border border-[#E5E2DA] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none"
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowChatModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#555555] hover:bg-stone-100 rounded-lg cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-[#E46E2E] hover:bg-[#c95b20] rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Icon name="send" className="size-3.5" />
                  <span>Send Message</span>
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
