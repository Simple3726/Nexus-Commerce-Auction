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

// In-memory cache for API calls to minimize redundant network traffic
let provincesCache = null;
const wardsCache = new Map();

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
