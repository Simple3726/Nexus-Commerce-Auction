import { request } from './client';

// In-memory cache for master data
let provincesCache = null;
const wardsCache = new Map();

// Standard 34 provinces & centrally-run cities under Vietnam administrative model
export const FALLBACK_GHN_PROVINCES = [
  { id: 201, name: 'Hồ Chí Minh' },
  { id: 202, name: 'Hà Nội' },
  { id: 203, name: 'Đà Nẵng' },
  { id: 204, name: 'Hải Phòng' },
  { id: 205, name: 'Cần Thơ' },
  { id: 206, name: 'Bình Dương' },
  { id: 207, name: 'Đồng Nai' },
  { id: 208, name: 'Bà Rịa - Vũng Tàu' },
  { id: 209, name: 'Long An' },
  { id: 210, name: 'Quảng Ninh' },
  { id: 211, name: 'Bắc Ninh' },
  { id: 212, name: 'Thừa Thiên Huế' },
  { id: 213, name: 'Khánh Hòa' },
  { id: 214, name: 'Lâm Đồng' },
  { id: 215, name: 'An Giang' },
  { id: 216, name: 'Bến Tre' },
  { id: 217, name: 'Bình Định' },
  { id: 218, name: 'Bình Thuận' },
  { id: 219, name: 'Cà Mau' },
  { id: 220, name: 'Đắk Lắk' },
  { id: 221, name: 'Đồng Tháp' },
  { id: 222, name: 'Gia Lai' },
  { id: 223, name: 'Hà Tĩnh' },
  { id: 224, name: 'Hải Dương' },
  { id: 225, name: 'Kiên Giang' },
  { id: 226, name: 'Nam Định' },
  { id: 227, name: 'Nghệ An' },
  { id: 228, name: 'Ninh Bình' },
  { id: 229, name: 'Phú Thọ' },
  { id: 230, name: 'Quảng Nam' },
  { id: 231, name: 'Quảng Ngãi' },
  { id: 232, name: 'Thái Nguyên' },
  { id: 233, name: 'Thanh Hóa' },
  { id: 234, name: 'Vĩnh Phúc' },
];

export const FALLBACK_GHN_WARDS = {
  201: [ // Hồ Chí Minh
    { id: 20101, name: 'Phường Sài Gòn' },
    { id: 20102, name: 'Phường Bến Nghé' },
    { id: 20103, name: 'Phường Bến Thành' },
    { id: 20104, name: 'Phường Tân Định' },
    { id: 20105, name: 'Phường Thảo Điền' },
    { id: 20106, name: 'Phường An Phú' },
    { id: 20107, name: 'Phường Tân Phong' },
    { id: 20108, name: 'Phường Tân Phú' },
    { id: 20109, name: 'Xã Bình Hưng' },
    { id: 20110, name: 'Xã Phong Phú' },
  ],
  202: [ // Hà Nội
    { id: 20201, name: 'Phường Kim Liên' },
    { id: 20202, name: 'Phường Văn Miếu - Quốc Tử Giám' },
    { id: 20203, name: 'Phường Tràng Tiền' },
    { id: 20204, name: 'Phường Hàng Mã' },
    { id: 20205, name: 'Phường Cửa Nam' },
    { id: 20206, name: 'Phường Dịch Vọng' },
    { id: 20207, name: 'Xã Bát Tràng' },
    { id: 20208, name: 'Xã Kim Chung' },
  ],
  203: [ // Đà Nẵng
    { id: 20301, name: 'Phường Hải Châu' },
    { id: 20302, name: 'Phường Thạch Thang' },
    { id: 20303, name: 'Phường Phước Ninh' },
    { id: 20304, name: 'Xã Hòa Vang' },
  ],
};

let inFlightProvincesPromise = null;
const inFlightWardsMap = new Map();

/**
 * Fetch 2-level provinces / centrally-run cities from fulfillment-service (GHN proxy).
 */
export async function getShippingProvinces({ useCache = true } = {}) {
  if (useCache && provincesCache && provincesCache.length > 0) {
    return provincesCache;
  }
  if (useCache && inFlightProvincesPromise) {
    return inFlightProvincesPromise;
  }

  inFlightProvincesPromise = (async () => {
    try {
      const res = await request('/api/v1/shipping/master-data/provinces', {
        method: 'GET',
        skipAuthRedirect: true,
      });
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      if (list.length > 0) {
        provincesCache = list;
        return list;
      }
    } catch (err) {
      console.warn('Failed to load GHN provinces from fulfillment-service, using fallback:', err?.message);
    } finally {
      inFlightProvincesPromise = null;
    }

    return FALLBACK_GHN_PROVINCES;
  })();

  return inFlightProvincesPromise;
}

/**
 * Fetch 2-level wards / communes for a province from fulfillment-service (GHN proxy).
 */
export async function getShippingWards(provinceId, { useCache = true } = {}) {
  if (!provinceId) return [];

  const key = String(provinceId);
  if (useCache && wardsCache.has(key)) {
    return wardsCache.get(key);
  }
  if (useCache && inFlightWardsMap.has(key)) {
    return inFlightWardsMap.get(key);
  }

  const reqPromise = (async () => {
    try {
      const res = await request(`/api/v1/shipping/master-data/provinces/${provinceId}/wards`, {
        method: 'GET',
        skipAuthRedirect: true,
      });
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      if (list.length > 0) {
        wardsCache.set(key, list);
        return list;
      }
    } catch (err) {
      console.warn(`Failed to load GHN wards for province ${provinceId}, using fallback:`, err?.message);
    } finally {
      inFlightWardsMap.delete(key);
    }

    const fallback = FALLBACK_GHN_WARDS[key] || [
      { id: `${key}01`, name: 'Phường Trung Tâm' },
      { id: `${key}02`, name: 'Phường 1' },
      { id: `${key}03`, name: 'Phường 2' },
    ];
    return fallback;
  })();

  inFlightWardsMap.set(key, reqPromise);
  return reqPromise;
}

/**
 * Calculate parcel weight and standard dimensions based on checkout items.
 * Uses each item's configured weight_grams / length_cm / width_cm / height_cm
 * (defaulting to 500g and 20x15x10 cm per item if not set).
 */
export function calculateParcelMetrics(items = []) {
  const safeItems = Array.isArray(items) ? items : [];
  if (safeItems.length === 0) {
    return {
      totalWeightGrams: 500,
      lengthCm: 20,
      widthCm: 15,
      heightCm: 10,
      weightKgText: '0.5 kg',
      dimensionsText: '20 × 15 × 10 cm',
    };
  }

  let totalWeightGrams = 0;
  let maxLengthCm = 10;
  let maxWidthCm = 10;
  let totalHeightCm = 0;
  let totalQty = 0;
  let hasExplicitHeight = false;

  for (const it of safeItems) {
    const qty = Math.max(1, Number(it?.quantity) || 1);
    totalQty += qty;
    const itemWeight = Math.max(50, Number(it?.weightGrams ?? it?.weight_grams) || 500);
    const itemLength = Math.max(5, Number(it?.lengthCm ?? it?.length_cm) || 20);
    const itemWidth = Math.max(5, Number(it?.widthCm ?? it?.width_cm) || 15);
    const rawHeight = Number(it?.heightCm ?? it?.height_cm);
    if (Number.isFinite(rawHeight) && rawHeight > 0) {
      hasExplicitHeight = true;
    }
    const itemHeight = Math.max(2, rawHeight || 10);

    totalWeightGrams += itemWeight * qty;
    if (itemLength > maxLengthCm) maxLengthCm = itemLength;
    if (itemWidth > maxWidthCm) maxWidthCm = itemWidth;
    totalHeightCm += itemHeight * qty;
  }

  const computedHeight = hasExplicitHeight
    ? totalHeightCm
    : Math.round(10 + Math.max(0, totalQty - 1) * 2.5);

  const finalWeight = Math.max(100, Math.round(totalWeightGrams));
  const finalLength = Math.min(150, Math.round(maxLengthCm));
  const finalWidth = Math.min(150, Math.round(maxWidthCm));
  const finalHeight = Math.min(150, Math.max(5, Math.round(computedHeight)));
  const kgVal = finalWeight / 1000;

  return {
    totalWeightGrams: finalWeight,
    lengthCm: finalLength,
    widthCm: finalWidth,
    heightCm: finalHeight,
    weightKgText: `${Number.isInteger(kgVal * 10) ? kgVal.toFixed(1) : kgVal.toFixed(2)} kg`,
    dimensionsText: `${finalLength} × ${finalWidth} × ${finalHeight} cm`,
  };
}

/**
 * Information about the single central warehouse in Nexus.
 */
export const CENTRAL_WAREHOUSE = {
  code: 'WH_001',
  name: 'Kho Trung Tâm Nexus',
  address: '72 Lê Thánh Tôn',
  ward: 'Phường Sài Gòn',
  province: 'Hồ Chí Minh',
  fullDisplay: '72 Lê Thánh Tôn, Phường Sài Gòn, TP. Hồ Chí Minh',
};

// =========================================================================
// Seller Shipment APIs (commerce-service -> fulfillment-service GHN)
// =========================================================================

/**
 * POST /api/v1/seller/orders/:orderId/shipment
 * Seller creates carrier (GHN) waybill for a paid order.
 */
export async function createSellerShipment(orderId) {
  if (!orderId) throw new Error('orderId is required');
  const res = await request(`/seller/orders/${orderId}/shipment`, {
    method: 'POST',
    skipAuthRedirect: true,
  });
  return res?.data || res;
}

/**
 * GET /api/v1/seller/orders/:orderId/shipment
 * Seller queries shipment details and tracking events.
 */
export async function getSellerShipment(orderId) {
  if (!orderId) throw new Error('orderId is required');
  const res = await request(`/seller/orders/${orderId}/shipment`, {
    method: 'GET',
    skipAuthRedirect: true,
  });
  return res?.data || res;
}

/**
 * POST /api/v1/seller/orders/:orderId/shipment/sync
 * Seller forcefully syncs latest waybill status from GHN.
 */
export async function syncSellerShipment(orderId) {
  if (!orderId) throw new Error('orderId is required');
  const res = await request(`/seller/orders/${orderId}/shipment/sync`, {
    method: 'POST',
    skipAuthRedirect: true,
  });
  return res?.data || res;
}

/**
 * GET /api/v1/seller/orders/:orderId/shipment/label?size=A5
 * Seller gets official GHN print URL (A5, 80X80, 52X70).
 */
export async function getSellerShipmentLabel(orderId, size = 'A5') {
  if (!orderId) throw new Error('orderId is required');
  const res = await request(`/seller/orders/${orderId}/shipment/label?size=${encodeURIComponent(size)}`, {
    method: 'GET',
    skipAuthRedirect: true,
  });
  return res?.data || res;
}

/**
 * POST /api/v1/seller/orders/:orderId/shipment/cancel
 * Seller cancels GHN shipment before driver picks up.
 */
export async function cancelSellerShipment(orderId) {
  if (!orderId) throw new Error('orderId is required');
  const res = await request(`/seller/orders/${orderId}/shipment/cancel`, {
    method: 'POST',
    skipAuthRedirect: true,
  });
  return res?.data || res;
}

// =========================================================================
// Buyer Order Tracking APIs
// =========================================================================

/**
 * GET /api/v1/orders/:orderId/tracking
 * Buyer tracks carrier parcel timeline and events.
 */
export async function getBuyerOrderTracking(orderId) {
  if (!orderId) throw new Error('orderId is required');
  const res = await request(`/orders/${orderId}/tracking`, {
    method: 'GET',
    skipAuthRedirect: true,
  });
  return res?.data || res;
}

/**
 * Translate raw GHN / fulfillment-service error payloads (including embedded JSON strings)
 * into clean Vietnamese messages for UI toasts and inline alerts.
 */
export function formatShipmentErrorMessage(
  err,
  fallback = 'Không thể thực hiện thao tác vận đơn GHN.'
) {
  const raw =
    typeof err === 'string'
      ? err
      : err?.message || err?.error?.message || '';

  let extractedCode = err?.error?.code || err?.code || '';
  let extractedMessage = raw;

  const firstBrace = raw.indexOf('{');
  const lastBrace = raw.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      const parsed = JSON.parse(raw.slice(firstBrace, lastBrace + 1));
      extractedCode = parsed?.error?.code || parsed?.code || extractedCode;
      extractedMessage = parsed?.error?.message || parsed?.message || extractedMessage;
    } catch {
      // Ignore malformed JSON substrings
    }
  }

  const combined = `${extractedCode} ${extractedMessage} ${raw}`;
  if (combined.includes('TO_ADDRESS_CONFLICT')) {
    return 'GHN từ chối tạo vận đơn: Tên đường người nhận không khớp với Phường/Xã đã chọn trên bản đồ GHN (TO_ADDRESS_CONFLICT).';
  }
  if (combined.includes('FROM_ADDRESS_CONFLICT')) {
    return 'GHN từ chối tạo vận đơn: Địa chỉ kho gửi hàng không khớp với Phường/Xã trên bản đồ GHN (FROM_ADDRESS_CONFLICT).';
  }
  if (combined.includes('INVALID_SHIPPING_ADDRESS')) {
    return 'Địa chỉ giao hàng của người nhận chưa hợp lệ hoặc thiếu Phường/Xã, Tỉnh/Thành phố theo chuẩn GHN.';
  }
  if (combined.includes('GHN_UNAVAILABLE')) {
    return 'Cổng vận chuyển GHN tạm thời không phản hồi. Vui lòng thử lại sau ít phút.';
  }

  return extractedMessage || fallback;
}


