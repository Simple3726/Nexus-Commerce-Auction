import { request, getAccessToken } from './client';
import { getProductVariants } from './catalog';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function extractValidShippingAddressId(candidateId = null, addressObj = null) {
  const raw = candidateId ?? addressObj?.shippingAddressId ?? addressObj?.id ?? null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return isValidUuid(trimmed) ? trimmed : null;
}

/**
 * Generates a unique idempotency key for commerce mutations.
 */
export function generateIdempotencyKey(prefix = 'nx') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Parses combined city/district string such as "District 7, Ho Chi Minh City"
 * or "Quận 5, TP. Hồ Chí Minh" into { district, city }.
 */
export function parseDistrictAndCity(rawCity = '', rawDistrict = '') {
  const cleanDistrict = String(rawDistrict || '').trim();
  const cleanCity = String(rawCity || '').trim();

  if (cleanDistrict && cleanCity) {
    return { district: cleanDistrict, city: cleanCity };
  }

  if (cleanCity.includes(',')) {
    const parts = cleanCity.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return {
        district: cleanDistrict || parts[0],
        city: parts.slice(1).join(', '),
      };
    }
  }

  return {
    district: cleanDistrict || null,
    city: cleanCity || 'Hồ Chí Minh',
  };
}

/**
 * Maps UI shipping address state into backend ShippingAddressDto contract:
 * {
 *   fullName: @NotBlank,
 *   phone: @NotBlank,
 *   street: @NotBlank,
 *   ward: optional,
 *   district: @NotBlank,
 *   city: @NotBlank,
 *   country: defaults to "Vietnam"
 * }
 */
export function buildShippingAddressDto(raw = {}) {
  let storedUser = null;
  if (typeof window !== 'undefined') {
    try {
      const rawUser =
        window.sessionStorage?.getItem('nexus_user') ||
        window.localStorage?.getItem('nexus_user');
      if (rawUser) storedUser = JSON.parse(rawUser);
    } catch {
      storedUser = null;
    }
  }

  const fullName = String(
    raw.fullName ||
    raw.recipientName ||
    raw.recipient_name ||
    storedUser?.name ||
    storedUser?.fullName ||
    'Khách hàng NEXUS'
  ).trim();
  const phone = String(
    raw.phone ||
    raw.phoneNumber ||
    raw.phone_number ||
    storedUser?.phone ||
    storedUser?.phoneNumber ||
    '0901234567'
  ).trim();
  const street = String(
    raw.street ||
    raw.addressLine ||
    raw.streetAddress ||
    raw.street_address ||
    raw.fullAddress ||
    'Địa chỉ nhận hàng'
  ).trim();
  // Never invent an administrative unit. A missing ward must be corrected by
  // the customer, otherwise it can be paired with an unrelated province.
  const ward = String(raw.ward || '').trim();

  const parsed = parseDistrictAndCity(
    raw.city || raw.province || '',
    raw.district || '',
    ward
  );

  const district = String(
    parsed.district || raw.district || ward
  ).trim();
  const city = String(
    parsed.city || raw.city || raw.province || 'Hồ Chí Minh'
  ).trim() || 'Hồ Chí Minh';
  const country = String(raw.country || 'Vietnam').trim() || 'Vietnam';

  return {
    fullName: fullName || 'Khách hàng NEXUS',
    phone: phone || '0901234567',
    street: street || 'Địa chỉ nhận hàng',
    ward,
    district,
    city,
    country,
  };
}

/**
 * Formats a ShippingAddressDto or UI address into a single display line.
 */
export function formatShippingAddressString(addr = {}) {
  const dto = buildShippingAddressDto(addr);
  return [dto.street, dto.ward, dto.district, dto.city, dto.country]
    .filter(Boolean)
    .join(', ');
}

// =========================================================================
// 1. CART APIs (/api/v1/cart) - Commerce Service
// =========================================================================

/**
 * GET /api/v1/cart
 * Retrieves the authenticated buyer's active cart from commerce-service.
 */
export async function getCart() {
  const res = await request('/cart', { method: 'GET', skipAuthRedirect: true });
  const data = res?.data || res || {};
  const rawItems = Array.isArray(data.items)
    ? data.items
    : Array.isArray(data.cart_items)
      ? data.cart_items
      : Array.isArray(data.cartItems)
        ? data.cartItems
        : Array.isArray(data.lines)
          ? data.lines
          : Array.isArray(data)
            ? data
            : [];
  return {
    items: rawItems.map((item) => ({
      cartItemId: item.cart_item_id || item.cartItemId || item.id,
      productId: item.product_id || item.productId,
      quantity: Number(item.qty ?? item.quantity ?? 1),
      price: Number(item.price ?? item.unit_price ?? item.unitPrice ?? 0),
      currency: item.currency || data.currency || 'VND',
      ...(item.sku_id || item.skuId ? { skuId: item.sku_id || item.skuId } : {}),
      ...(item.sku ? { sku: item.sku } : {}),
    })),
    subtotal: Number(data.subtotal ?? 0),
    currency: data.currency || 'VND',
    totalItems: Number(data.total_items ?? data.totalItems ?? rawItems.length),
  };
}

/**
 * POST /api/v1/cart/items
 * Adds a product variant (by product_id and sku) to the buyer's active cart.
 */
export async function addCartItem({ productId, sku, quantity = 1 }) {
  const res = await request('/cart/items', {
    method: 'POST',
    skipAuthRedirect: true,
    body: JSON.stringify({
      product_id: productId,
      sku: String(sku).trim(),
      quantity: Math.max(1, Number(quantity) || 1),
    }),
  });
  const data = res?.data || res || {};
  return {
    cartCount: Number(data.cart_count ?? data.cartCount ?? 0),
  };
}

/**
 * PATCH /api/v1/cart/items/:id
 * Updates quantity of an existing cart item in commerce-service.
 */
export async function updateCartItem(cartItemId, quantity) {
  const res = await request(`/cart/items/${cartItemId}`, {
    method: 'PATCH',
    skipAuthRedirect: true,
    body: JSON.stringify({
      quantity: Math.max(1, Number(quantity) || 1),
    }),
  });
  const data = res?.data || res || {};
  return {
    subtotal: Number(data.subtotal ?? 0),
  };
}

/**
 * DELETE /api/v1/cart/items/:id
 * Removes a cart item from commerce-service.
 */
export async function removeCartItemApi(cartItemId) {
  await request(`/cart/items/${cartItemId}`, {
    method: 'DELETE',
    skipAuthRedirect: true,
  });
  return true;
}

/**
 * Resolves a valid catalog SKU for a local cart item before syncing to commerce-service.
 * If the item has a synthetic fallback SKU (e.g. "NX-..."), queries catalog-service variants.
 */
export async function resolveItemSku(item) {
  const rawSku = String(item?.sku || '').trim();
  const isSyntheticSku = !rawSku || /^NX-[A-F0-9]{8}$/i.test(rawSku) || rawSku === 'NX-ITEM-01';
  const productId = item?.id || item?.productId;

  if (!isSyntheticSku) {
    return rawSku;
  }

  if (isValidUuid(productId)) {
    try {
      const variants = await getProductVariants(productId);
      if (Array.isArray(variants) && variants.length > 0) {
        const matched =
          (item.variantId &&
            variants.find(
              (v) => String(v.id) === String(item.variantId) || v.sku === item.variantId
            )) ||
          variants.find((v) => String(v.status || 'ACTIVE').toUpperCase() === 'ACTIVE') ||
          variants[0];
        if (matched?.sku) {
          return matched.sku;
        }
      }
    } catch {
      // fall through to rawSku
    }
  }

  return rawSku || (isValidUuid(productId) ? `NX-${String(productId).slice(0, 8).toUpperCase()}` : null);
}

/**
 * Checks if a checkout session response is expired or closed.
 */
export function isCheckoutSessionInvalid(session) {
  if (!session || !session.checkoutId) return true;
  const status = String(session.status || '').toUpperCase();
  if (status === 'EXPIRED' || status === 'COMPLETED' || status === 'CANCELLED') {
    return true;
  }
  if (session.expiresAt) {
    const expMs = new Date(session.expiresAt).getTime();
    if (!Number.isNaN(expMs) && expMs <= Date.now() + 10000) {
      return true;
    }
  }
  return false;
}

/**
 * Synchronizes local cart items into the authenticated buyer's backend cart
 * so that POST /api/v1/checkout/initialize has an active server cart.
 * If replaceServerCart is true (e.g., direct single-item Buy Now), removes other items first.
 */
export async function syncLocalCartToBackend(localItems = [], { replaceServerCart = false } = {}) {
  if (!getAccessToken()) return null;

  const validLocalItems = (Array.isArray(localItems) ? localItems : []).filter((item) =>
    isValidUuid(item?.id || item?.productId)
  );

  let serverCart;
  try {
    serverCart = await getCart();
  } catch {
    serverCart = { items: [], subtotal: 0, currency: 'VND' };
  }

  if (validLocalItems.length === 0) {
    // Only remove backend cart items if caller explicitly requested replacement/clearing
    if (replaceServerCart) {
      for (const serverItem of serverCart.items || []) {
        if (serverItem.cartItemId) {
          try {
            await removeCartItemApi(serverItem.cartItemId);
          } catch {
            // ignore
          }
        }
      }
      return { items: [], subtotal: 0, currency: 'VND' };
    }
    return serverCart;
  }

  const localProductIds = new Set(
    validLocalItems.map((li) => String(li.id || li.productId).trim().toLowerCase())
  );

  let hasMutations = false;

  // Remove any stale/orphan items from server cart that are no longer in local items
  if (Array.isArray(serverCart.items) && serverCart.items.length > 0) {
    const staleItems = serverCart.items.filter((si) => {
      const spid = String(si.productId || '').trim().toLowerCase();
      return si.cartItemId && spid && !localProductIds.has(spid);
    });

    if (staleItems.length > 0) {
      hasMutations = true;
      for (const si of staleItems) {
        try {
          await removeCartItemApi(si.cartItemId);
        } catch {
          // ignore removal error
        }
      }
      const staleIdSet = new Set(staleItems.map((si) => si.cartItemId));
      serverCart = {
        ...serverCart,
        items: serverCart.items.filter((si) => !staleIdSet.has(si.cartItemId)),
      };
    }
  }

  const serverItemsByProduct = new Map(
    (serverCart.items || []).map((si) => [String(si.productId).toLowerCase(), si])
  );

  for (const localItem of validLocalItems) {
    const productId = String(localItem.id || localItem.productId).trim();
    const quantity = Math.max(1, Number(localItem.quantity) || 1);
    const existingServerItem = serverItemsByProduct.get(productId.toLowerCase());

    try {
      if (!existingServerItem) {
        const sku = await resolveItemSku(localItem);
        if (sku) {
          hasMutations = true;
          try {
            await addCartItem({ productId, sku, quantity });
          } catch {
            // If local SKU wasn't recognized by catalog, query catalog variants and retry with first active variant SKU
            const variants = await getProductVariants(productId);
            const fallbackSku =
              variants?.find((v) => String(v.status || 'ACTIVE').toUpperCase() === 'ACTIVE')?.sku ||
              variants?.[0]?.sku;
            if (fallbackSku && fallbackSku !== sku) {
              await addCartItem({ productId, sku: fallbackSku, quantity });
            }
          }
        }
      } else if (existingServerItem.quantity !== quantity && existingServerItem.cartItemId) {
        hasMutations = true;
        await updateCartItem(existingServerItem.cartItemId, quantity);
      }
    } catch {
      // Continue syncing remaining items if one item fails catalog validation
    }
  }

  if (!hasMutations) {
    return serverCart;
  }

  try {
    return await getCart();
  } catch {
    return serverCart;
  }
}

// =========================================================================
// 2. CHECKOUT APIs (/api/v1/checkout) - Commerce Service
// =========================================================================

export function normalizeCheckoutResponse(raw = {}) {
  const data = raw?.data || raw || {};
  const rawItems = Array.isArray(data.items) ? data.items : [];

  return {
    checkoutId: data.checkoutId || data.checkout_id || null,
    cartId: data.cartId || data.cart_id || null,
    userId: data.userId || data.user_id || null,
    status: data.status || 'OPEN',
    expiresAt: data.expiresAt || data.expires_at || null,
    currency: data.currency || 'VND',
    subtotal: Number(data.subtotal ?? 0),
    taxAmount: Number(data.taxAmount ?? data.tax_amount ?? 0),
    discountAmount: Number(data.discountAmount ?? data.discount_amount ?? 0),
    shippingFee: data.shippingFee !== null && data.shippingFee !== undefined ? Number(data.shippingFee) : null,
    totalAmount: Number(data.totalAmount ?? data.total_amount ?? 0),
    items: rawItems.map((item) => ({
      checkoutItemId: item.checkoutItemId || item.checkout_item_id,
      productId: item.productId || item.product_id,
      skuId: item.skuId || item.sku_id,
      sellerId: item.sellerId || item.seller_id,
      productName: item.productName || item.product_name || 'Nexus Product',
      skuCode: item.skuCode || item.sku_code || '',
      variantName: item.variantName || item.variant_name || '',
      quantity: Number(item.quantity ?? 1),
      unitPrice: Number(item.unitPrice ?? item.unit_price ?? 0),
      subtotal: Number(item.subtotal ?? 0),
    })),
    shippingAddress: data.shippingAddress || data.shipping_address || null,
    carrierCode: data.carrierCode || data.carrier_code || null,
    carrierServiceCode: data.carrierServiceCode || data.carrier_service_code || null,
    estimatedDeliveryAt: data.estimatedDeliveryAt || data.estimated_delivery_at || null,
    createdAt: data.createdAt || data.created_at || null,
    updatedAt: data.updatedAt || data.updated_at || null,
  };
}

export function normalizeShippingOption(raw = {}, index = 0) {
  const quoteId = raw.quoteId || raw.quote_id || `quote-${index}`;
  const carrierCode = raw.carrierCode || raw.carrier_code || 'GHN';
  const carrierName =
    raw.carrierName ||
    raw.carrier_name ||
    (carrierCode === 'GHN' ? 'Giao Hàng Nhanh (GHN Express)' : carrierCode);
  const serviceTypeCode = raw.serviceTypeCode || raw.service_type_code || 'STANDARD';
  const serviceTypeName =
    raw.serviceTypeName ||
    raw.service_type_name ||
    (String(serviceTypeCode) === '5' ? 'Giao hàng nặng GHN' : 'Giao hàng tiêu chuẩn GHN');
  const customerShippingFee = Number(raw.customerShippingFee ?? raw.customer_shipping_fee ?? raw.price ?? 0);
  const estimatedDeliveryDays = raw.estimatedDeliveryDays ?? raw.estimated_delivery_days ?? null;
  const estimatedDeliveryAt = raw.estimatedDeliveryAt || raw.estimated_delivery_at || null;
  const isDefault = Boolean(raw.isDefault ?? raw.is_default ?? index === 0);

  let etaLabel = '';
  if (estimatedDeliveryAt) {
    try {
      const d = new Date(estimatedDeliveryAt);
      if (!Number.isNaN(d.getTime())) {
        etaLabel = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
      }
    } catch {
      etaLabel = '';
    }
  }

  return {
    id: `${carrierCode}_${serviceTypeCode}`.toLowerCase(),
    quoteId,
    carrierCode,
    carrierName,
    serviceTypeCode,
    serviceTypeName,
    customerShippingFee,
    estimatedDeliveryDays,
    estimatedDeliveryAt,
    isDefault,
    // UI display fields compatible with CheckoutStepForm
    name: `${carrierName} - ${serviceTypeName}`,
    estimate: etaLabel
      ? `Dự kiến giao ${etaLabel}`
      : estimatedDeliveryDays
        ? `${estimatedDeliveryDays} ngày làm việc`
        : '2–4 ngày làm việc',
    price: customerShippingFee,
    carrier: carrierName,
    description: `Vận chuyển bảo hiểm chính hãng qua ${carrierName} (Mã dịch vụ: ${serviceTypeCode}) kết hợp bảo chứng ký quỹ NEXUS Escrow.`,
  };
}

let inFlightInitializeCheckoutPromise = null;

export function clearCachedCheckoutIdempotencyKey() {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    sessionStorage.removeItem('nexus_chk_idemp_active');
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith('nexus_chk_idemp_')) {
        sessionStorage.removeItem(key);
      }
    }
  } catch {
    // ignore
  }
}

/**
 * POST /api/v1/checkout/initialize
 * Initializes a checkout session from the authenticated buyer's active cart.
 * Generates a fresh idempotency key per initialization and deduplicates concurrent in-flight requests.
 */
export async function initializeCheckout({
  cartId = null,
  cartItemIds = null,
  selective = false,
  idempotencyKey = null,
  forceNew = false,
} = {}) {
  if (inFlightInitializeCheckoutPromise && !forceNew) {
    return inFlightInitializeCheckoutPromise;
  }

  clearCachedCheckoutIdempotencyKey();
  const resolvedIdempKey = idempotencyKey || generateIdempotencyKey('chk');
  const normalizedCartItemIds = Array.isArray(cartItemIds)
    ? cartItemIds.map((id) => String(id || '').trim()).filter(Boolean)
    : null;

  const payload = {};
  if (cartId) payload.cartId = cartId;
  if (normalizedCartItemIds !== null) {
    payload.cartItemIds = normalizedCartItemIds;
  }
  if (selective) {
    payload.selective = true;
  }
  payload.idempotencyKey = resolvedIdempKey;

  inFlightInitializeCheckoutPromise = (async () => {
    try {
      const res = await request('/checkout/initialize', {
        method: 'POST',
        skipAuthRedirect: true,
        body: JSON.stringify(payload),
      });

      const normalized = normalizeCheckoutResponse(res);
      if (!idempotencyKey && isCheckoutSessionInvalid(normalized)) {
        const retryPayload = {
          ...(cartId ? { cartId } : {}),
          ...(normalizedCartItemIds !== null ? { cartItemIds: normalizedCartItemIds } : {}),
          ...(selective ? { selective: true } : {}),
          idempotencyKey: generateIdempotencyKey('chk'),
        };
        const retryRes = await request('/checkout/initialize', {
          method: 'POST',
          skipAuthRedirect: true,
          body: JSON.stringify(retryPayload),
        });
        return normalizeCheckoutResponse(retryRes);
      }

      return normalized;
    } finally {
      inFlightInitializeCheckoutPromise = null;
    }
  })();

  return inFlightInitializeCheckoutPromise;
}

const inFlightShippingOptionsMap = new Map();

/**
 * POST /api/v1/checkout/:checkoutId/shipping-options
 * Queries carrier shipping quotes for a checkout session.
 * Note: commerce-service delegates quote calculation to fulfillment-service.
 */
export async function getShippingOptions(
  checkoutId,
  shippingAddress,
  parcelMetrics = null,
  shippingAddressId = null
) {
  if (!checkoutId) {
    throw new Error('checkoutId is required to query shipping options');
  }

  const validShippingAddressId = extractValidShippingAddressId(shippingAddressId, shippingAddress);
  const addressDto = buildShippingAddressDto(shippingAddress);
  const payload = {
    shippingAddress: addressDto,
    ...(validShippingAddressId ? { shippingAddressId: validShippingAddressId } : {}),
  };
  if (parcelMetrics?.totalWeightGrams) {
    payload.totalWeightGrams = parcelMetrics.totalWeightGrams;
  }
  if (parcelMetrics?.lengthCm) {
    payload.lengthCm = parcelMetrics.lengthCm;
  }
  if (parcelMetrics?.widthCm) {
    payload.widthCm = parcelMetrics.widthCm;
  }
  if (parcelMetrics?.heightCm) {
    payload.heightCm = parcelMetrics.heightCm;
  }

  const bodyStr = JSON.stringify(payload);
  const inflightKey = `${checkoutId}:${bodyStr}`;
  if (inFlightShippingOptionsMap.has(inflightKey)) {
    return inFlightShippingOptionsMap.get(inflightKey);
  }

  const reqPromise = (async () => {
    try {
      const res = await request(`/checkout/${checkoutId}/shipping-options`, {
        method: 'POST',
        skipAuthRedirect: true,
        body: bodyStr,
      });

      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      return list.map((item, idx) => normalizeShippingOption(item, idx));
    } finally {
      inFlightShippingOptionsMap.delete(inflightKey);
    }
  })();

  inFlightShippingOptionsMap.set(inflightKey, reqPromise);
  return reqPromise;
}

/**
 * POST /api/v1/checkout/:checkoutId/confirm-shipping
 * Confirms the selected carrier shipping quote, applies optional couponCode,
 * and recalculates checkout totals.
 */
export async function confirmShipping(
  checkoutId,
  { quoteId, carrierCode, serviceTypeCode, shippingAddress, couponCode = null, shippingAddressId = null }
) {
  if (!checkoutId) {
    throw new Error('checkoutId is required to confirm shipping');
  }

  const validShippingAddressId = extractValidShippingAddressId(shippingAddressId, shippingAddress);
  const addressDto = buildShippingAddressDto(shippingAddress);
  const payload = {
    quoteId: String(quoteId).trim(),
    carrierCode: String(carrierCode).trim(),
    serviceTypeCode: String(serviceTypeCode).trim(),
    shippingAddress: addressDto,
    ...(validShippingAddressId ? { shippingAddressId: validShippingAddressId } : {}),
    ...(couponCode ? { couponCode: String(couponCode).trim() } : {}),
  };

  const res = await request(`/checkout/${checkoutId}/confirm-shipping`, {
    method: 'POST',
    skipAuthRedirect: true,
    body: JSON.stringify(payload),
  });

  return normalizeCheckoutResponse(res);
}

// =========================================================================
// 3. ORDER APIs (/api/v1/orders) - Commerce Service
// =========================================================================

/**
 * Maps UI paymentMethod ('OTP_PAY' | 'QR_PAY' | 'COD' | 'VNPAY' | 'WALLET') to backend-supported value.
 * Backend OrderApplicationService supports: "COD", "VNPAY", "QR_PAY", "WALLET".
 */
export function mapPaymentMethodToBackend(uiMethod = 'COD') {
  const clean = String(uiMethod || 'COD').trim().toUpperCase();
  if (clean === 'OTP_PAY' || clean === 'VNPAY') return 'VNPAY';
  if (clean === 'QR_PAY') return 'QR_PAY';
  if (clean === 'WALLET' || clean === 'NEXUS_WALLET' || clean === 'ESCROW_WALLET') return 'WALLET';
  return 'COD';
}

export function normalizeOrderResponse(raw = {}) {
  const data = raw?.data || raw || {};
  const rawItems = Array.isArray(data.items) ? data.items : [];

  return {
    orderId: data.orderId || data.order_id || null,
    orderNumber: data.orderNumber || data.order_number || null,
    checkoutId: data.checkoutId || data.checkout_id || null,
    userId: data.userId || data.user_id || null,
    source: data.source || 'CART_CHECKOUT',
    status: data.status || 'PENDING_PAYMENT',
    currency: data.currency || 'VND',
    subtotal: Number(data.subtotal ?? 0),
    taxAmount: Number(data.taxAmount ?? data.tax_amount ?? 0),
    discountAmount: Number(data.discountAmount ?? data.discount_amount ?? 0),
    shippingFee: Number(data.shippingFee ?? data.shipping_fee ?? 0),
    totalAmount: Number(data.totalAmount ?? data.total_amount ?? 0),
    shippingAddress: data.shippingAddress || data.shipping_address || '',
    items: rawItems.map((item) => ({
      orderItemId: item.orderItemId || item.order_item_id,
      productId: item.productId || item.product_id,
      skuId: item.skuId || item.sku_id,
      sellerId: item.sellerId || item.seller_id,
      productName: item.productName || item.product_name,
      skuCode: item.skuCode || item.sku_code,
      variantName: item.variantName || item.variant_name,
      productImageUrl: item.productImageUrl || item.product_image_url,
      quantity: Number(item.quantity ?? 1),
      unitPrice: Number(item.unitPrice ?? item.unit_price ?? 0),
      discountAmount: Number(item.discountAmount ?? item.discount_amount ?? 0),
      subtotal: Number(item.subtotal ?? 0),
    })),
    paymentDeadlineAt: data.paymentDeadlineAt || data.payment_deadline_at || null,
    paidAt: data.paidAt || data.paid_at || null,
    createdAt: data.createdAt || data.created_at || null,
    paymentUrl: data.paymentUrl || data.payment_url || null,
  };
}

/**
 * POST /api/v1/orders
 * Places a new order from a CONFIRMED checkout session.
 */
export async function placeOrder({
  checkoutId,
  idempotencyKey = null,
  shippingAddress = null,
  paymentMethod = 'COD',
  note = '',
}) {
  if (!checkoutId) {
    throw new Error('checkoutId is required to place an order');
  }

  const formattedAddress =
    typeof shippingAddress === 'object' && shippingAddress !== null
      ? JSON.stringify(buildShippingAddressDto(shippingAddress))
      : typeof shippingAddress === 'string' && shippingAddress.trim()
        ? shippingAddress.trim()
        : null;

  const payload = {
    checkoutId,
    idempotencyKey: idempotencyKey || generateIdempotencyKey('ord'),
    ...(formattedAddress ? { shippingAddress: formattedAddress } : {}),
    paymentMethod: mapPaymentMethodToBackend(paymentMethod),
    note: note ? String(note).trim() : null,
  };

  const res = await request('/orders', {
    method: 'POST',
    skipAuthRedirect: true,
    body: JSON.stringify(payload),
  });

  return normalizeOrderResponse(res);
}

// =========================================================================
// 4. PAYMENT APIs (/api/v1/payments) - Commerce Service
// =========================================================================

/**
 * POST /api/v1/payments
 * Initiates a payment attempt for an existing order.
 */
export async function initiatePayment({
  orderId,
  provider = 'VNPAY',
  returnUrl = null,
  cancelUrl = null,
  idempotencyKey = null,
}) {
  const payload = {
    orderId,
    provider,
    idempotencyKey: idempotencyKey || generateIdempotencyKey('pay'),
    ...(returnUrl ? { returnUrl } : {}),
    ...(cancelUrl ? { cancelUrl } : {}),
  };

  const res = await request('/payments', {
    method: 'POST',
    skipAuthRedirect: true,
    body: JSON.stringify(payload),
  });

  return res?.data || res;
}

/**
 * GET /api/v1/payments/:paymentId
 * Retrieves payment details by paymentId.
 */
export async function getPaymentById(paymentId) {
  const res = await request(`/payments/${paymentId}`, {
    method: 'GET',
    skipAuthRedirect: true,
  });
  return res?.data || res;
}

/**
 * GET /api/v1/payments/order/:orderId/latest
 * Retrieves the latest payment attempt for an orderId.
 */
export async function getLatestPaymentByOrderId(orderId) {
  const res = await request(`/payments/order/${orderId}/latest`, {
    method: 'GET',
    skipAuthRedirect: true,
  });
  return res?.data || res;
}

// =========================================================================
// 5. BUYER PROMOTIONS / VOUCHERS APIs (/api/v1/promotions) - Commerce Service
// =========================================================================

/**
 * GET /api/v1/promotions
 * Fetches all active, public, non-expired promotions for buyers.
 */
export async function getAvailablePromotions({ sellerId = null, scope = null } = {}) {
  const params = new URLSearchParams();
  if (sellerId) params.set('sellerId', String(sellerId));
  if (scope) params.set('scope', String(scope));
  const query = params.toString() ? `?${params.toString()}` : '';

  const res = await request(`/promotions${query}`, {
    method: 'GET',
    skipAuthRedirect: true,
  });
  const list = Array.isArray(res?.data)
    ? res.data
    : Array.isArray(res)
      ? res
      : res?.items || res?.data?.items || [];
  return Array.isArray(list) ? list : [];
}

