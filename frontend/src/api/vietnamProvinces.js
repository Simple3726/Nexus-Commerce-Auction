/**
 * Vietnam Provinces Open API v2 Client
 * Public, free, no API key required.
 * Reference: https://provinces.open-api.vn/
 *
 * Endpoints:
 * - GET https://provinces.open-api.vn/api/v2/p/ : List provinces / cities
 * - GET https://provinces.open-api.vn/api/v2/w/?province={provinceCode} : List wards / communes (Phường / Xã) by province
 */

export const VIETNAM_PROVINCES_API_BASE = 'https://provinces.open-api.vn/api/v2';

/**
 * Standard fallback list of 63 Vietnamese provinces and centrally-run cities.
 * Used when offline, during network timeouts, or when the remote API is unreachable.
 */
export const FALLBACK_VIETNAM_PROVINCES = [
  { code: 1, name: 'Thành phố Hà Nội', codename: 'ha_noi', division_type: 'thành phố trung ương' },
  { code: 2, name: 'Tỉnh Hà Giang', codename: 'ha_giang', division_type: 'tỉnh' },
  { code: 4, name: 'Tỉnh Cao Bằng', codename: 'cao_bang', division_type: 'tỉnh' },
  { code: 6, name: 'Tỉnh Bắc Kạn', codename: 'bac_kan', division_type: 'tỉnh' },
  { code: 8, name: 'Tỉnh Tuyên Quang', codename: 'tuyen_quang', division_type: 'tỉnh' },
  { code: 10, name: 'Tỉnh Lào Cai', codename: 'lao_cai', division_type: 'tỉnh' },
  { code: 11, name: 'Tỉnh Điện Biên', codename: 'dien_bien', division_type: 'tỉnh' },
  { code: 12, name: 'Tỉnh Lai Châu', codename: 'lai_chau', division_type: 'tỉnh' },
  { code: 14, name: 'Tỉnh Sơn La', codename: 'son_la', division_type: 'tỉnh' },
  { code: 15, name: 'Tỉnh Yên Bái', codename: 'yen_bai', division_type: 'tỉnh' },
  { code: 17, name: 'Tỉnh Hoà Bình', codename: 'hoa_binh', division_type: 'tỉnh' },
  { code: 19, name: 'Tỉnh Thái Nguyên', codename: 'thai_nguyen', division_type: 'tỉnh' },
  { code: 20, name: 'Tỉnh Lạng Sơn', codename: 'lang_son', division_type: 'tỉnh' },
  { code: 22, name: 'Tỉnh Quảng Ninh', codename: 'quang_ninh', division_type: 'tỉnh' },
  { code: 24, name: 'Tỉnh Bắc Giang', codename: 'bac_giang', division_type: 'tỉnh' },
  { code: 25, name: 'Tỉnh Phú Thọ', codename: 'phu_tho', division_type: 'tỉnh' },
  { code: 26, name: 'Tỉnh Vĩnh Phúc', codename: 'vinh_phuc', division_type: 'tỉnh' },
  { code: 27, name: 'Tỉnh Bắc Ninh', codename: 'bac_ninh', division_type: 'tỉnh' },
  { code: 30, name: 'Tỉnh Hải Dương', codename: 'hai_duong', division_type: 'tỉnh' },
  { code: 31, name: 'Thành phố Hải Phòng', codename: 'hai_phong', division_type: 'thành phố trung ương' },
  { code: 33, name: 'Tỉnh Hưng Yên', codename: 'hung_yen', division_type: 'tỉnh' },
  { code: 34, name: 'Tỉnh Thái Bình', codename: 'thai_binh', division_type: 'tỉnh' },
  { code: 35, name: 'Tỉnh Hà Nam', codename: 'ha_nam', division_type: 'tỉnh' },
  { code: 36, name: 'Tỉnh Nam Định', codename: 'nam_dinh', division_type: 'tỉnh' },
  { code: 37, name: 'Tỉnh Ninh Bình', codename: 'ninh_binh', division_type: 'tỉnh' },
  { code: 38, name: 'Tỉnh Thanh Hóa', codename: 'thanh_hoa', division_type: 'tỉnh' },
  { code: 40, name: 'Tỉnh Nghệ An', codename: 'nghe_an', division_type: 'tỉnh' },
  { code: 42, name: 'Tỉnh Hà Tĩnh', codename: 'ha_tinh', division_type: 'tỉnh' },
  { code: 44, name: 'Tỉnh Quảng Bình', codename: 'quang_binh', division_type: 'tỉnh' },
  { code: 45, name: 'Tỉnh Quảng Trị', codename: 'quang_tri', division_type: 'tỉnh' },
  { code: 46, name: 'Tỉnh Thừa Thiên Huế', codename: 'thua_thien_hue', division_type: 'tỉnh' },
  { code: 48, name: 'Thành phố Đà Nẵng', codename: 'da_nang', division_type: 'thành phố trung ương' },
  { code: 49, name: 'Tỉnh Quảng Nam', codename: 'quang_nam', division_type: 'tỉnh' },
  { code: 51, name: 'Tỉnh Quảng Ngãi', codename: 'quang_ngai', division_type: 'tỉnh' },
  { code: 52, name: 'Tỉnh Bình Định', codename: 'binh_dinh', division_type: 'tỉnh' },
  { code: 54, name: 'Tỉnh Phú Yên', codename: 'phu_yen', division_type: 'tỉnh' },
  { code: 56, name: 'Tỉnh Khánh Hòa', codename: 'khanh_hoa', division_type: 'tỉnh' },
  { code: 58, name: 'Tỉnh Ninh Thuận', codename: 'ninh_thuan', division_type: 'tỉnh' },
  { code: 60, name: 'Tỉnh Bình Thuận', codename: 'binh_thuan', division_type: 'tỉnh' },
  { code: 62, name: 'Tỉnh Kon Tum', codename: 'kon_tum', division_type: 'tỉnh' },
  { code: 64, name: 'Tỉnh Gia Lai', codename: 'gia_lai', division_type: 'tỉnh' },
  { code: 66, name: 'Tỉnh Đắk Lắk', codename: 'dak_lak', division_type: 'tỉnh' },
  { code: 68, name: 'Tỉnh Đắk Nông', codename: 'dak_nong', division_type: 'tỉnh' },
  { code: 70, name: 'Tỉnh Lâm Đồng', codename: 'lam_dong', division_type: 'tỉnh' },
  { code: 72, name: 'Tỉnh Bình Phước', codename: 'binh_phuoc', division_type: 'tỉnh' },
  { code: 74, name: 'Tỉnh Bình Dương', codename: 'binh_duong', division_type: 'tỉnh' },
  { code: 75, name: 'Tỉnh Đồng Nai', codename: 'dong_nai', division_type: 'tỉnh' },
  { code: 77, name: 'Tỉnh Bà Rịa - Vũng Tàu', codename: 'ba_ria_vung_tau', division_type: 'tỉnh' },
  { code: 79, name: 'Thành phố Hồ Chí Minh', codename: 'ho_chi_minh', division_type: 'thành phố trung ương' },
  { code: 80, name: 'Tỉnh Long An', codename: 'long_an', division_type: 'tỉnh' },
  { code: 82, name: 'Tỉnh Tiền Giang', codename: 'tien_giang', division_type: 'tỉnh' },
  { code: 83, name: 'Tỉnh Bến Tre', codename: 'ben_tre', division_type: 'tỉnh' },
  { code: 84, name: 'Tỉnh Trà Vinh', codename: 'tra_vinh', division_type: 'tỉnh' },
  { code: 86, name: 'Tỉnh Vĩnh Long', codename: 'vinh_long', division_type: 'tỉnh' },
  { code: 87, name: 'Tỉnh Đồng Tháp', codename: 'dong_thap', division_type: 'tỉnh' },
  { code: 89, name: 'Tỉnh An Giang', codename: 'an_giang', division_type: 'tỉnh' },
  { code: 91, name: 'Tỉnh Kiên Giang', codename: 'kien_giang', division_type: 'tỉnh' },
  { code: 92, name: 'Thành phố Cần Thơ', codename: 'can_tho', division_type: 'thành phố trung ương' },
  { code: 93, name: 'Tỉnh Hậu Giang', codename: 'hau_giang', division_type: 'tỉnh' },
  { code: 94, name: 'Tỉnh Sóc Trăng', codename: 'soc_trang', division_type: 'tỉnh' },
  { code: 95, name: 'Tỉnh Bạc Liêu', codename: 'bac_lieu', division_type: 'tỉnh' },
  { code: 96, name: 'Tỉnh Cà Mau', codename: 'ca_mau', division_type: 'tỉnh' },
];

/**
 * Fallback list of Phường (Wards) and Xã (Communes) for major provinces.
 * Ensures users can always select both Phường and Xã even in offline or disconnected states.
 */
export const FALLBACK_VIETNAM_WARDS = {
  1: [ // Hà Nội
    { code: 1, name: 'Phường Phúc Xá', division_type: 'phường', province_code: 1 },
    { code: 2, name: 'Phường Trúc Bạch', division_type: 'phường', province_code: 1 },
    { code: 4, name: 'Phường Hàng Mã', division_type: 'phường', province_code: 1 },
    { code: 7, name: 'Phường Cửa Nam', division_type: 'phường', province_code: 1 },
    { code: 8, name: 'Phường Tràng Tiền', division_type: 'phường', province_code: 1 },
    { code: 101, name: 'Xã Bát Tràng', division_type: 'xã', province_code: 1 },
    { code: 102, name: 'Xã An Khánh', division_type: 'xã', province_code: 1 },
    { code: 103, name: 'Xã Kim Chung', division_type: 'xã', province_code: 1 },
    { code: 104, name: 'Xã Cổ Loa', division_type: 'xã', province_code: 1 },
    { code: 105, name: 'Xã Tiên Phương', division_type: 'xã', province_code: 1 },
  ],
  79: [ // TP. Hồ Chí Minh
    { code: 26842, name: 'Phường Tăng Nhơn Phú', division_type: 'phường', province_code: 79 },
    { code: 26836, name: 'Phường Tân Phú', division_type: 'phường', province_code: 79 },
    { code: 26839, name: 'Phường Hiệp Phú', division_type: 'phường', province_code: 79 },
    { code: 26800, name: 'Phường Linh Trung', division_type: 'phường', province_code: 79 },
    { code: 26815, name: 'Phường Linh Chiểu', division_type: 'phường', province_code: 79 },
    { code: 27490, name: 'Phường Tân Phong', division_type: 'phường', province_code: 79 },
    { code: 27493, name: 'Phường Phú Mỹ', division_type: 'phường', province_code: 79 },
    { code: 26734, name: 'Phường Bến Nghé', division_type: 'phường', province_code: 79 },
    { code: 26737, name: 'Phường Bến Thành', division_type: 'phường', province_code: 79 },
    { code: 26740, name: 'Phường Tân Định', division_type: 'phường', province_code: 79 },
    { code: 26881, name: 'Phường Thảo Điền', division_type: 'phường', province_code: 79 },
    { code: 27500, name: 'Xã Bình Hưng', division_type: 'xã', province_code: 79 },
    { code: 27501, name: 'Xã Phong Phú', division_type: 'xã', province_code: 79 },
    { code: 27502, name: 'Xã Củ Chi', division_type: 'xã', province_code: 79 },
    { code: 27503, name: 'Xã Thới Tam Thôn', division_type: 'xã', province_code: 79 },
  ],
  48: [ // Đà Nẵng
    { code: 20194, name: 'Phường Hải Châu 1', division_type: 'phường', province_code: 48 },
    { code: 20197, name: 'Phường Thạch Thang', division_type: 'phường', province_code: 48 },
    { code: 20200, name: 'Phường Phước Ninh', division_type: 'phường', province_code: 48 },
    { code: 20250, name: 'Xã Hòa Vang', division_type: 'xã', province_code: 48 },
    { code: 20251, name: 'Xã Hòa Tiến', division_type: 'xã', province_code: 48 },
    { code: 20252, name: 'Xã Hòa Châu', division_type: 'xã', province_code: 48 },
    { code: 20253, name: 'Xã Hòa Ninh', division_type: 'xã', province_code: 48 },
  ],
  31: [ // Hải Phòng
    { code: 11111, name: 'Phường Hoàng Văn Thụ', division_type: 'phường', province_code: 31 },
    { code: 11112, name: 'Phường Minh Khai', division_type: 'phường', province_code: 31 },
    { code: 11150, name: 'Xã An Đồng', division_type: 'xã', province_code: 31 },
    { code: 11151, name: 'Xã Thủy Đường', division_type: 'xã', province_code: 31 },
  ],
  92: [ // Cần Thơ
    { code: 31111, name: 'Phường Tân An', division_type: 'phường', province_code: 92 },
    { code: 31112, name: 'Phường Cái Khế', division_type: 'phường', province_code: 92 },
    { code: 31150, name: 'Xã Mỹ Khánh', division_type: 'xã', province_code: 92 },
    { code: 31151, name: 'Xã Giai Xuân', division_type: 'xã', province_code: 92 },
  ],
};

/**
 * Fallback list of Districts (Quận / Huyện / Thị xã / Thành phố) for major provinces.
 */
export const FALLBACK_VIETNAM_DISTRICTS = {
  79: [ // TP. Hồ Chí Minh
    { code: 769, name: 'Thành phố Thủ Đức' },
    { code: 760, name: 'Quận 1' },
    { code: 770, name: 'Quận 3' },
    { code: 773, name: 'Quận 4' },
    { code: 774, name: 'Quận 5' },
    { code: 775, name: 'Quận 6' },
    { code: 778, name: 'Quận 7' },
    { code: 776, name: 'Quận 8' },
    { code: 771, name: 'Quận 10' },
    { code: 772, name: 'Quận 11' },
    { code: 761, name: 'Quận 12' },
    { code: 765, name: 'Quận Bình Thạnh' },
    { code: 764, name: 'Quận Gò Vấp' },
    { code: 768, name: 'Quận Phú Nhuận' },
    { code: 766, name: 'Quận Tân Bình' },
    { code: 767, name: 'Quận Tân Phú' },
    { code: 777, name: 'Quận Bình Tân' },
    { code: 785, name: 'Huyện Bình Chánh' },
    { code: 783, name: 'Huyện Củ Chi' },
    { code: 784, name: 'Huyện Hóc Môn' },
    { code: 786, name: 'Huyện Nhà Bè' },
    { code: 787, name: 'Huyện Cần Giờ' },
  ],
  1: [ // Hà Nội
    { code: 1, name: 'Quận Ba Đình' },
    { code: 2, name: 'Quận Hoàn Kiếm' },
    { code: 3, name: 'Quận Tây Hồ' },
    { code: 4, name: 'Quận Long Biên' },
    { code: 5, name: 'Quận Cầu Giấy' },
    { code: 6, name: 'Quận Đống Đa' },
    { code: 7, name: 'Quận Hai Bà Trưng' },
    { code: 8, name: 'Quận Hoàng Mai' },
    { code: 9, name: 'Quận Thanh Xuân' },
    { code: 19, name: 'Quận Nam Từ Liêm' },
    { code: 21, name: 'Quận Bắc Từ Liêm' },
    { code: 268, name: 'Quận Hà Đông' },
    { code: 269, name: 'Thị xã Sơn Tây' },
    { code: 16, name: 'Huyện Sóc Sơn' },
    { code: 17, name: 'Huyện Đông Anh' },
    { code: 18, name: 'Huyện Gia Lâm' },
    { code: 20, name: 'Huyện Thanh Trì' },
    { code: 250, name: 'Huyện Mê Linh' },
    { code: 274, name: 'Huyện Hoài Đức' },
  ],
  48: [ // Đà Nẵng
    { code: 492, name: 'Quận Hải Châu' },
    { code: 491, name: 'Quận Thanh Khê' },
    { code: 493, name: 'Quận Sơn Trà' },
    { code: 494, name: 'Quận Ngũ Hành Sơn' },
    { code: 490, name: 'Quận Liên Chiểu' },
    { code: 495, name: 'Quận Cẩm Lệ' },
    { code: 497, name: 'Huyện Hòa Vang' },
    { code: 498, name: 'Huyện Hoàng Sa' },
  ],
  31: [ // Hải Phòng
    { code: 303, name: 'Quận Hồng Bàng' },
    { code: 304, name: 'Quận Ngô Quyền' },
    { code: 305, name: 'Quận Lê Chân' },
    { code: 306, name: 'Quận Hải An' },
    { code: 307, name: 'Quận Kiến An' },
    { code: 308, name: 'Quận Đồ Sơn' },
    { code: 309, name: 'Quận Dương Kinh' },
    { code: 311, name: 'Huyện Thủy Nguyên' },
    { code: 312, name: 'Huyện An Dương' },
  ],
  92: [ // Cần Thơ
    { code: 916, name: 'Quận Ninh Kiều' },
    { code: 917, name: 'Quận Ô Môn' },
    { code: 918, name: 'Quận Bình Thủy' },
    { code: 919, name: 'Quận Cái Răng' },
    { code: 923, name: 'Quận Thốt Nốt' },
    { code: 924, name: 'Huyện Vĩnh Thạnh' },
    { code: 925, name: 'Huyện Cờ Đỏ' },
    { code: 926, name: 'Huyện Phong Điền' },
    { code: 927, name: 'Huyện Thới Lai' },
  ],
  74: [ // Bình Dương
    { code: 718, name: 'Thành phố Thủ Dầu Một' },
    { code: 721, name: 'Thành phố Thuận An' },
    { code: 722, name: 'Thành phố Dĩ An' },
    { code: 723, name: 'Thành phố Tân Uyên' },
    { code: 720, name: 'Thành phố Bến Cát' },
    { code: 719, name: 'Huyện Bàu Bàng' },
  ],
  75: [ // Đồng Nai
    { code: 731, name: 'Thành phố Biên Hòa' },
    { code: 732, name: 'Thành phố Long Khánh' },
    { code: 734, name: 'Huyện Long Thành' },
    { code: 735, name: 'Huyện Nhơn Trạch' },
    { code: 736, name: 'Huyện Trảng Bom' },
  ],
  77: [ // Bà Rịa - Vũng Tàu
    { code: 747, name: 'Thành phố Vũng Tàu' },
    { code: 748, name: 'Thành phố Bà Rịa' },
    { code: 750, name: 'Thị xã Phú Mỹ' },
    { code: 751, name: 'Huyện Châu Đức' },
  ],
};

/**
 * Fallback list of Wards (Phường / Xã) grouped by district code.
 */
export const FALLBACK_VIETNAM_DISTRICT_WARDS = {
  769: [ // Thành phố Thủ Đức
    { code: 26842, name: 'Phường Tăng Nhơn Phú A' },
    { code: 26845, name: 'Phường Tăng Nhơn Phú B' },
    { code: 26839, name: 'Phường Hiệp Phú' },
    { code: 26848, name: 'Phường Phước Long B' },
    { code: 26851, name: 'Phường Phước Long A' },
    { code: 26794, name: 'Phường Linh Xuân' },
    { code: 26797, name: 'Phường Bình Chiểu' },
    { code: 26800, name: 'Phường Linh Trung' },
    { code: 26803, name: 'Phường Tam Bình' },
    { code: 26806, name: 'Phường Tam Phú' },
    { code: 26809, name: 'Phường Hiệp Bình Phước' },
    { code: 26812, name: 'Phường Hiệp Bình Chánh' },
    { code: 26815, name: 'Phường Linh Chiểu' },
    { code: 26818, name: 'Phường Linh Tây' },
    { code: 26821, name: 'Phường Linh Đông' },
    { code: 26824, name: 'Phường Bình Thọ' },
    { code: 26827, name: 'Phường Trường Thọ' },
    { code: 26830, name: 'Phường Long Bình' },
    { code: 26833, name: 'Phường Long Thạnh Mỹ' },
    { code: 26836, name: 'Phường Tân Phú' },
    { code: 26854, name: 'Phường Trường Thạnh' },
    { code: 26857, name: 'Phường Long Phước' },
    { code: 26860, name: 'Phường Long Trường' },
    { code: 26863, name: 'Phường Phước Bình' },
    { code: 26866, name: 'Phường Phú Hữu' },
    { code: 27088, name: 'Phường Thảo Điền' },
    { code: 27091, name: 'Phường An Phú' },
    { code: 27094, name: 'Phường An Khánh' },
    { code: 27097, name: 'Phường Bình Trưng Đông' },
    { code: 27100, name: 'Phường Bình Trưng Tây' },
    { code: 27109, name: 'Phường Cát Lái' },
    { code: 27112, name: 'Phường Thạnh Mỹ Lợi' },
    { code: 27115, name: 'Phường An Lợi Đông' },
    { code: 27118, name: 'Phường Thủ Thiêm' },
  ],
  760: [ // Quận 1
    { code: 26734, name: 'Phường Tân Định' },
    { code: 26737, name: 'Phường Đa Kao' },
    { code: 26740, name: 'Phường Bến Nghé' },
    { code: 26743, name: 'Phường Bến Thành' },
    { code: 26746, name: 'Phường Nguyễn Thái Bình' },
    { code: 26749, name: 'Phường Phạm Ngũ Lão' },
    { code: 26752, name: 'Phường Cầu Ông Lãnh' },
    { code: 26755, name: 'Phường Cô Giang' },
    { code: 26758, name: 'Phường Nguyễn Cư Trinh' },
    { code: 26761, name: 'Phường Cầu Kho' },
  ],
  778: [ // Quận 7
    { code: 27466, name: 'Phường Tân Thuận Đông' },
    { code: 27469, name: 'Phường Tân Thuận Tây' },
    { code: 27472, name: 'Phường Tân Kiểng' },
    { code: 27475, name: 'Phường Tân Hưng' },
    { code: 27478, name: 'Phường Bình Thuận' },
    { code: 27481, name: 'Phường Tân Quy' },
    { code: 27484, name: 'Phường Phú Thuận' },
    { code: 27487, name: 'Phường Tân Phú' },
    { code: 27490, name: 'Phường Tân Phong' },
    { code: 27493, name: 'Phường Phú Mỹ' },
  ],
  1: [ // Quận Ba Đình
    { code: 1, name: 'Phường Phúc Xá' },
    { code: 4, name: 'Phường Trúc Bạch' },
    { code: 6, name: 'Phường Vĩnh Phúc' },
    { code: 7, name: 'Phường Cống Vị' },
    { code: 8, name: 'Phường Liễu Giai' },
    { code: 13, name: 'Phường Quán Thánh' },
    { code: 16, name: 'Phường Ngọc Hà' },
    { code: 19, name: 'Phường Điện Biên' },
    { code: 22, name: 'Phường Đội Cấn' },
    { code: 25, name: 'Phường Ngọc Khánh' },
    { code: 28, name: 'Phường Kim Mã' },
    { code: 31, name: 'Phường Giảng Võ' },
    { code: 34, name: 'Phường Thành Công' },
  ],
  2: [ // Quận Hoàn Kiếm
    { code: 37, name: 'Phường Phúc Tân' },
    { code: 40, name: 'Phường Đồng Xuân' },
    { code: 43, name: 'Phường Hàng Mã' },
    { code: 46, name: 'Phường Hàng Buồm' },
    { code: 49, name: 'Phường Hàng Đào' },
    { code: 52, name: 'Phường Hàng Bồ' },
    { code: 55, name: 'Phường Cửa Đông' },
    { code: 58, name: 'Phường Lý Thái Tổ' },
    { code: 61, name: 'Phường Hàng Bạc' },
    { code: 64, name: 'Phường Hàng Gai' },
    { code: 67, name: 'Phường Chương Dương' },
    { code: 70, name: 'Phường Hàng Trống' },
    { code: 73, name: 'Phường Cửa Nam' },
    { code: 76, name: 'Phường Hàng Bông' },
    { code: 79, name: 'Phường Tràng Tiền' },
    { code: 82, name: 'Phường Trần Hưng Đạo' },
    { code: 85, name: 'Phường Phan Chu Trinh' },
    { code: 88, name: 'Phường Hàng Bài' },
  ],
  492: [ // Quận Hải Châu
    { code: 20227, name: 'Phường Thanh Bình' },
    { code: 20230, name: 'Phường Thuận Phước' },
    { code: 20233, name: 'Phường Thạch Thang' },
    { code: 20236, name: 'Phường Hải Châu' },
    { code: 20242, name: 'Phường Phước Ninh' },
    { code: 20245, name: 'Phường Hòa Thuận Tây' },
    { code: 20254, name: 'Phường Bình Thuận' },
    { code: 20257, name: 'Phường Hòa Cường Bắc' },
    { code: 20258, name: 'Phường Hòa Cường Nam' },
  ],
};

// In-memory cache for API calls to minimize redundant network traffic
let provincesCache = null;
const wardsCache = new Map();
const districtsCache = new Map();
const districtWardsCache = new Map();

/**
 * Fetch list of all provinces and centrally-run cities.
 * @param {Object} options
 * @param {boolean} [options.useCache=true] - Whether to return cached results if available
 * @param {AbortSignal} [options.signal] - Optional AbortSignal
 * @returns {Promise<Array<{ code: number, name: string, codename?: string, division_type?: string }>>}
 */
export async function fetchProvinces({ useCache = true, signal } = {}) {
  if (useCache && provincesCache && provincesCache.length > 0) {
    return provincesCache;
  }

  try {
    const response = await fetch(`${VIETNAM_PROVINCES_API_BASE}/p/`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal,
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch provinces: HTTP ${response.status}`);
    }

    const data = await response.json();
    if (Array.isArray(data) && data.length > 0) {
      provincesCache = data;
      return data;
    }

    return FALLBACK_VIETNAM_PROVINCES;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw error;
    }
    return provincesCache || FALLBACK_VIETNAM_PROVINCES;
  }
}

/**
 * Fetch wards / communes (Phường / Xã) for a specific province by provinceCode.
 * @param {number|string} provinceCode - Province code (e.g. 1 for Hanoi, 79 for HCMC)
 * @param {Object} options
 * @param {boolean} [options.useCache=true] - Whether to return cached results
 * @param {AbortSignal} [options.signal] - Optional AbortSignal
 * @returns {Promise<Array<{ code: number, name: string, codename?: string, division_type?: string, province_code: number }>>}
 */
export async function fetchWardsByProvince(provinceCode, { useCache = true, signal } = {}) {
  if (!provinceCode) return [];

  const key = String(provinceCode);
  if (useCache && wardsCache.has(key)) {
    return wardsCache.get(key);
  }

  try {
    // Official v2 query format: /api/v2/w/?province={provinceCode}
    const response = await fetch(
      `${VIETNAM_PROVINCES_API_BASE}/w/?province=${encodeURIComponent(provinceCode)}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal,
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to fetch wards for province ${provinceCode}: HTTP ${response.status}`);
    }

    const data = await response.json();
    let wards = [];

    if (Array.isArray(data)) {
      wards = data;
    } else if (data && Array.isArray(data.wards)) {
      wards = data.wards;
    }

    if (wards.length === 0 && FALLBACK_VIETNAM_WARDS[key]) {
      wards = FALLBACK_VIETNAM_WARDS[key];
    }

    if (useCache && wards.length > 0) {
      wardsCache.set(key, wards);
    }

    return wards;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw error;
    }
    const fallback = FALLBACK_VIETNAM_WARDS[key] || [];
    return wardsCache.get(key) || fallback;
  }
}

/**
 * Clear in-memory caches (useful for testing or cache revalidation).
 */
export function clearProvincesCache() {
  provincesCache = null;
  wardsCache.clear();
  districtsCache.clear();
  districtWardsCache.clear();
}

/**
 * Fetch districts for a province by code or name.
 * Uses official Open API v1 endpoint (depth=2) with fast in-memory caching and comprehensive fallbacks.
 * @param {number|string} provinceCodeOrName
 * @param {Object} options
 * @returns {Promise<Array<{ code: number, name: string }>>}
 */
export async function fetchDistrictsByProvince(provinceCodeOrName, { useCache = true, signal } = {}) {
  if (!provinceCodeOrName) return [];

  let code = provinceCodeOrName;
  if (isNaN(Number(code))) {
    const prov = findProvince(FALLBACK_VIETNAM_PROVINCES, provinceCodeOrName);
    if (prov) code = prov.code;
  }
  const key = String(code);
  if (useCache && districtsCache.has(key)) {
    return districtsCache.get(key);
  }

  try {
    const response = await fetch(`https://provinces.open-api.vn/api/p/${encodeURIComponent(key)}?depth=2`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch districts: HTTP ${response.status}`);
    }
    const data = await response.json();
    let districts = data?.districts || [];
    if (districts.length === 0 && FALLBACK_VIETNAM_DISTRICTS[key]) {
      districts = FALLBACK_VIETNAM_DISTRICTS[key];
    }
    if (useCache && districts.length > 0) {
      districtsCache.set(key, districts);
    }
    return districts;
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    const fallback = FALLBACK_VIETNAM_DISTRICTS[key] || [];
    return districtsCache.get(key) || fallback;
  }
}

/**
 * Fetch wards / communes for a specific district.
 * @param {number|string} districtCodeOrName
 * @param {number|string} [provinceCodeOrName]
 * @param {Object} options
 * @returns {Promise<Array<{ code: number, name: string }>>}
 */
export async function fetchWardsByDistrict(districtCodeOrName, provinceCodeOrName, { useCache = true, signal } = {}) {
  if (!districtCodeOrName) return [];

  let code = districtCodeOrName;
  if (isNaN(Number(code))) {
    let provCode = provinceCodeOrName;
    if (provCode && isNaN(Number(provCode))) {
      const p = findProvince(FALLBACK_VIETNAM_PROVINCES, provCode);
      if (p) provCode = p.code;
    }
    const candidateDistricts = districtsCache.get(String(provCode)) || FALLBACK_VIETNAM_DISTRICTS[String(provCode)] || [];
    const matched = findDistrict(candidateDistricts, districtCodeOrName);
    if (matched) code = matched.code;
  }

  const key = String(code);
  if (useCache && districtWardsCache.has(key)) {
    return districtWardsCache.get(key);
  }

  try {
    const response = await fetch(`https://provinces.open-api.vn/api/d/${encodeURIComponent(key)}?depth=2`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch wards: HTTP ${response.status}`);
    }
    const data = await response.json();
    let wards = data?.wards || [];
    if (wards.length === 0 && FALLBACK_VIETNAM_DISTRICT_WARDS[key]) {
      wards = FALLBACK_VIETNAM_DISTRICT_WARDS[key];
    }
    if (useCache && wards.length > 0) {
      districtWardsCache.set(key, wards);
    }
    return wards;
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    const fallback = FALLBACK_VIETNAM_DISTRICT_WARDS[key] || [];
    return districtWardsCache.get(key) || fallback;
  }
}

/**
 * Find district by code or name match.
 * @param {Array} districts
 * @param {string|number} identifier - Code or district name
 * @returns {Object|null}
 */
export function findDistrict(districts, identifier) {
  if (!districts || !identifier) return null;
  const strId = String(identifier).trim().toLowerCase();

  return (
    districts.find(
      (d) =>
        String(d.code) === strId ||
        d.name?.toLowerCase() === strId ||
        d.codename?.toLowerCase() === strId ||
        d.name?.toLowerCase().includes(strId)
    ) || null
  );
}

/**
 * Find province by code or name match.
 * @param {Array} provinces
 * @param {string|number} identifier - Code or province name
 * @returns {Object|null}
 */
export function findProvince(provinces, identifier) {
  if (!provinces || !identifier) return null;
  const strId = String(identifier).trim().toLowerCase();

  return (
    provinces.find(
      (p) =>
        String(p.code) === strId ||
        p.name?.toLowerCase() === strId ||
        p.codename?.toLowerCase() === strId ||
        p.name?.toLowerCase().includes(strId)
    ) || null
  );
}

/**
 * Format address parts into a clean display string.
 * @param {Object} addr
 * @param {string} addr.addressLine
 * @param {string} [addr.ward]
 * @param {string} addr.city
 * @param {string} [addr.country]
 * @returns {string}
 */
export function formatAddressDisplay({ addressLine, ward, city, country }) {
  const parts = [];
  if (addressLine) parts.push(addressLine.trim());
  if (ward) parts.push(ward.trim());
  if (city) parts.push(city.trim());
  if (country && country !== 'Vietnam') parts.push(country.trim());
  return parts.join(', ');
}
