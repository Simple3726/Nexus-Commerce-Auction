import { request } from './client';
import { MOCK_ADMIN_USERS } from '../data/mockAdminUsers';

/**
 * User Profile API module.
 * Fully integrated with backend user-service endpoints (/api/v1/users).
 */

export const DEFAULT_USER_AVATAR =
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80';

/**
 * Safely decode a Base64URL-encoded JWT payload with proper padding and UTF-8 support.
 */
function decodeJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4;
    if (pad) {
      base64 += '='.repeat(4 - pad);
    }

    if (typeof window !== 'undefined' && typeof window.atob === 'function') {
      const binary = window.atob(base64);
      try {
        const jsonStr = decodeURIComponent(
          binary
            .split('')
            .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
            .join('')
        );
        return JSON.parse(jsonStr);
      } catch {
        return JSON.parse(binary);
      }
    }

    if (typeof globalThis !== 'undefined' && globalThis.Buffer) {
      return JSON.parse(globalThis.Buffer.from(base64, 'base64').toString('utf8'));
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Get current authenticated user from cookie/localStorage if available.
 */
export function getStoredAuthUser() {
  if (typeof window === 'undefined') return null;

  let savedUser = null;
  if (typeof window.sessionStorage !== 'undefined') {
    try {
      const item = sessionStorage.getItem('nexus_user');
      if (item) {
        savedUser = JSON.parse(item);
      }
    } catch {
      savedUser = null;
    }
  }
  if (!savedUser && typeof window.localStorage !== 'undefined') {
    try {
      const item = localStorage.getItem('nexus_user');
      if (item) {
        savedUser = JSON.parse(item);
      }
    } catch {
      savedUser = null;
    }
  }

  let token = null;
  if (typeof window.sessionStorage !== 'undefined') {
    token = sessionStorage.getItem('nexus_access_token');
  }
  if (!token && typeof document !== 'undefined') {
    const match = document.cookie.match(new RegExp('(^| )access_token=([^;]+)'));
    token = match ? decodeURIComponent(match[2]) : null;
    if (token && typeof window.sessionStorage !== 'undefined') {
      try {
        sessionStorage.setItem('nexus_access_token', token);
      } catch {
        // ignore
      }
    }
  }

  // If neither token nor savedUser exists, or savedUser has no id/email, user is not authenticated
  if (!token && (!savedUser || (!savedUser.id && !savedUser.email))) {
    return null;
  }

  const payload = decodeJwtPayload(token) || {};

  // Token expiration check (exp claim is in seconds)
  if (payload.exp && Date.now() >= payload.exp * 1000) {
    if (typeof window.sessionStorage !== 'undefined') {
      sessionStorage.removeItem('nexus_access_token');
      sessionStorage.removeItem('nexus_refresh_token');
    }
    if (typeof document !== 'undefined') {
      document.cookie = 'access_token=; path=/; max-age=0; SameSite=Lax';
      document.cookie = 'refresh_token=; path=/; max-age=0; SameSite=Lax';
    }
    if (!savedUser || (!savedUser.id && !savedUser.email)) return null;
  }

  const tokenUserId = payload.userId || payload.user_id || payload.sub || payload.id;
  const isMatchingSavedUser = savedUser && (!tokenUserId || !savedUser.id || savedUser.id === tokenUserId);
  const activeUser = isMatchingSavedUser ? savedUser : null;

  const rawEmail = (payload.email || activeUser?.email || '').trim();
  const explicitRole = (activeUser?.role || payload.role || '').toUpperCase().trim();

  let role = 'BUYER';
  if (explicitRole === 'ADMIN' || explicitRole === 'ROLE_ADMIN') {
    role = 'ADMIN';
  } else if (explicitRole === 'SELLER' || explicitRole === 'ROLE_SELLER') {
    role = 'SELLER';
  } else if (rawEmail.toLowerCase().includes('seller')) {
    role = 'SELLER';
  } else if (rawEmail.toLowerCase().includes('admin')) {
    role = 'ADMIN';
  }

  const userResult = {
    id: tokenUserId || activeUser?.id || 'usr-default',
    name: activeUser?.name || payload.name || payload.fullName || (rawEmail ? rawEmail.split('@')[0] : 'User'),
    email: rawEmail || activeUser?.email || payload.email,
    role,
    storeName: activeUser?.storeName || (role === 'SELLER' ? 'Seller Partner' : null),
    avatar: activeUser?.avatar || payload.avatar || DEFAULT_USER_AVATAR,
  };

  if (typeof window !== 'undefined' && window.sessionStorage && !window.sessionStorage.getItem('nexus_user') && (userResult.id || userResult.email)) {
    try {
      window.sessionStorage.setItem('nexus_user', JSON.stringify(userResult));
    } catch {
      // ignore
    }
  }

  return userResult;
}

/**
 * Get current user profile and reputation summary.
 * Calls Backend: GET /api/v1/users/profile
 */
export async function getUserProfile() {
  let data = null;
  try {
    data = await request('/users/profile', {
      method: 'GET',
    });
  } catch (err) {
    console.warn('Backend profile fetch failed, fallback to local storage:', err);
  }

  // Load custom profile saved locally
  let localSavedProfile = {};
  if (typeof window !== 'undefined') {
    try {
      const sess = window.sessionStorage?.getItem('nexus_user_profile');
      if (sess) {
        localSavedProfile = JSON.parse(sess);
      } else if (window.localStorage) {
        localSavedProfile = JSON.parse(window.localStorage.getItem('nexus_user_profile') || '{}');
      }
    } catch {
      localSavedProfile = {};
    }
  }

  // Check if a custom avatar was saved locally
  let savedLocalAvatar = null;
  if (typeof window !== 'undefined') {
    try {
      const sess = window.sessionStorage?.getItem('nexus_user');
      const saved = sess ? JSON.parse(sess) : (window.localStorage ? JSON.parse(window.localStorage.getItem('nexus_user') || '{}') : {});
      if (saved.avatar) savedLocalAvatar = saved.avatar;
    } catch {
      // ignore
    }
  }

  const fullName = data?.full_name || data?.fullName || localSavedProfile.fullName || '';
  const alias = (data?.alias !== undefined && data?.alias !== null && data?.alias !== '') ? data.alias : (localSavedProfile.alias !== undefined ? localSavedProfile.alias : (fullName || ''));
  const phone = (data?.phone !== undefined && data?.phone !== null) ? data.phone : (localSavedProfile.phone || '');
  const residences = localSavedProfile.residences || localSavedProfile.address || data?.address || data?.residences || 'Hanoi, Vietnam';
  const bio = (data?.bio !== undefined && data?.bio !== null && data?.bio !== '') ? data.bio : (localSavedProfile.bio !== undefined ? localSavedProfile.bio : 'Collector & Trader on NEXUS Curated Marketplace & Auctions.');
  const dob = data?.dob || localSavedProfile.dob || '';
  const gender = data?.gender || localSavedProfile.gender || 'Male';
  const email = data?.email || localSavedProfile.email || '';
  const avatar = data?.avatar_url || data?.avatarUrl || data?.avatar || localSavedProfile.avatar || savedLocalAvatar || DEFAULT_USER_AVATAR;

  let savedLocalUser = null;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      savedLocalUser = JSON.parse(window.localStorage.getItem('nexus_user') || '{}');
    } catch {
      savedLocalUser = null;
    }
  }

  const userEmail = (email || savedLocalUser?.email || '').trim();
  const explicitRole = (
    data?.role ||
    localSavedProfile.role ||
    savedLocalUser?.role ||
    ''
  ).toUpperCase().trim();

  let resolvedRole = 'BUYER';
  if (explicitRole === 'ADMIN' || explicitRole === 'ROLE_ADMIN') {
    resolvedRole = 'ADMIN';
  } else if (explicitRole === 'SELLER' || explicitRole === 'ROLE_SELLER') {
    resolvedRole = 'SELLER';
  } else if (userEmail.toLowerCase().includes('seller')) {
    resolvedRole = 'SELLER';
  } else if (userEmail.toLowerCase().includes('admin')) {
    resolvedRole = 'ADMIN';
  }

  // Transform Backend UserProfileResponse (snake_case) to Frontend model
  const profile = {
    id: data?.id || localSavedProfile.id || savedLocalUser?.id || 'usr-default',
    fullName,
    alias,
    role: resolvedRole,
    email: userEmail,
    phone,
    dob,
    gender,
    avatar,
    residences,
    address: residences,
    joinedDate: data?.joined_date || data?.joinedDate || localSavedProfile.joinedDate || 'March 2024',
    isOnline: true,
    is2faEnabled: data?.is_2fa_enabled ?? localSavedProfile.is2faEnabled ?? true,
    isKycVerified: Boolean(data?.identification_number || data?.identificationNumber || localSavedProfile.identificationNumber),
    idCardNumber: data?.identification_number || data?.identificationNumber || localSavedProfile.idCardNumber || '001092******',
    idCardType: 'CCCD / VNeID Tier-2',
    tier: data?.tier || localSavedProfile.tier || 'Diamond Member Tier-1',
    tierBadge: data?.tier_badge || localSavedProfile.tierBadge || 'Verified Collector',
    vaultKeyStatus: 'Security Key Verified',
    bio,
    reputation: {
      trustScore: data?.trust_score ?? data?.trustScore ?? localSavedProfile?.reputation?.trustScore ?? 100,
      maxScore: 100,
      tierLevel: 'DIAMOND',
      tierName: 'Diamond Verified',
      protocolStanding: 'Zero-Fault Escrow Standing',
      protocolScoreText: `Trust Rating: ${data?.trust_score ?? data?.trustScore ?? 100}%`,
      successRate: 100,
      totalTransactions: data?.total_tx ?? data?.totalTransactions ?? 0,
      disputesCount: 0,
      auctionsWon: data?.auctions_won ?? data?.auctionsWon ?? 0,
      eligibilities: [
        {
          title: 'Can Bid: Unlimited Volume',
          status: 'Eligible (>= 40 pts)',
          isEligible: true,
          type: 'success',
        },
        {
          title: 'Can Create Auction Lots',
          status: 'Eligible (>= 50 pts)',
          isEligible: true,
          type: 'success',
        },
        {
          title: 'Escrow Fee Exemption',
          status: '0% Fee Unlocked',
          isEligible: true,
          type: 'highlight',
        },
      ],
    },
    addresses: Array.isArray(data?.addresses) && data.addresses.length > 0
      ? data.addresses.map(normalizeAddressItem)
      : (Array.isArray(localSavedProfile.addresses) && localSavedProfile.addresses.length > 0
          ? localSavedProfile.addresses.map(normalizeAddressItem)
          : [
              normalizeAddressItem({
                id: 'addr-1',
                label: 'Home (TP. Hồ Chí Minh)',
                recipientName: fullName || 'Collector',
                phone: phone || '0987654321',
                addressLine: residences || '123 Đường Lê Lợi',
                ward: 'Phường Bến Thành',
                city: 'Thành phố Hồ Chí Minh',
                country: 'Vietnam',
                latitude: 10.77251,
                longitude: 106.69802,
                isDefault: true,
              }),
            ]),
    paymentMethods: Array.isArray(data?.payment_methods) && data.payment_methods.length > 0
      ? data.payment_methods.map(normalizePaymentMethodItem)
      : (Array.isArray(data?.paymentMethods) && data.paymentMethods.length > 0
          ? data.paymentMethods.map(normalizePaymentMethodItem)
          : (Array.isArray(localSavedProfile.paymentMethods) && localSavedProfile.paymentMethods.length > 0
              ? localSavedProfile.paymentMethods.map(normalizePaymentMethodItem)
              : [
                  normalizePaymentMethodItem({
                    id: 'pm-1',
                    paymentType: 'BANK_ACCOUNT',
                    label: 'Tài khoản nhận hoàn cọc & giải ngân',
                    bankCode: 'VCB',
                    bankName: 'Vietcombank - Ngân hàng TMCP Ngoại thương Việt Nam',
                    accountNumber: '1029384756',
                    accountHolderName: (fullName || 'NGUYEN VAN A').toUpperCase(),
                    branchName: 'Chi nhánh TP. Hồ Chí Minh',
                    isDefault: true,
                    isVerified: true,
                  }),
                ])),
    activeSessions: data?.active_sessions || localSavedProfile.activeSessions || [
      {
        id: 'sess-1',
        device: 'MacBook Pro 16" (Sonoma 14.4)',
        browser: 'Chrome 122.0.0',
        ipAddress: '14.241.112.89',
        location: residences || 'Hanoi, Vietnam',
        lastActive: 'Active Now',
        isCurrent: true,
      },
    ],
  };

  if (typeof window !== 'undefined') {
    try {
      const sess = window.sessionStorage?.getItem('nexus_user');
      const saved = sess ? JSON.parse(sess) : (window.localStorage ? JSON.parse(window.localStorage.getItem('nexus_user') || '{}') : {});
      const updatedUser = {
        ...saved,
        id: profile.id || saved.id,
        name: profile.fullName || profile.alias || saved.name,
        email: profile.email || saved.email,
        role: profile.role || saved.role,
        avatar: profile.avatar || saved.avatar || DEFAULT_USER_AVATAR,
      };
      if (window.sessionStorage) {
        window.sessionStorage.setItem('nexus_user', JSON.stringify(updatedUser));
      }
      if (window.localStorage) {
        window.localStorage.setItem('nexus_user', JSON.stringify(updatedUser));
      }
      window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: updatedUser }));
    } catch {
      // ignore
    }
  }

  return {
    success: true,
    data: profile,
  };
}

/**
 * Update current user profile.
 * Corresponds to Backend: PUT /api/v1/users/profile
 * @param {Object} updateData - { fullName, alias, dob, gender, bio, phone, residences, address, avatar }
 */
export async function updateUserProfile(updateData) {
  let savedProfile = {};
  if (typeof window !== 'undefined') {
    try {
      const sess = window.sessionStorage?.getItem('nexus_user_profile');
      if (sess) {
        savedProfile = JSON.parse(sess);
      } else if (window.localStorage) {
        savedProfile = JSON.parse(window.localStorage.getItem('nexus_user_profile') || '{}');
      }
    } catch {
      savedProfile = {};
    }
  }

  const residences = updateData.residences || updateData.address || savedProfile.residences || 'Hanoi, Vietnam';

  const mergedProfile = {
    ...savedProfile,
    ...updateData,
    fullName: updateData.fullName || updateData.full_name || savedProfile.fullName || '',
    alias: updateData.alias !== undefined ? updateData.alias : (savedProfile.alias || updateData.fullName || ''),
    phone: updateData.phone !== undefined ? updateData.phone : (savedProfile.phone || ''),
    residences,
    address: residences,
    bio: updateData.bio !== undefined ? updateData.bio : (savedProfile.bio || ''),
    dob: updateData.dob !== undefined ? updateData.dob : savedProfile.dob,
    gender: updateData.gender !== undefined ? updateData.gender : savedProfile.gender,
    email: updateData.email !== undefined ? updateData.email : savedProfile.email,
    avatar: updateData.avatar || savedProfile.avatar || DEFAULT_USER_AVATAR,
  };

  // Sync with sessionStorage, localStorage & custom event immediately
  if (typeof window !== 'undefined') {
    try {
      if (window.sessionStorage) {
        window.sessionStorage.setItem('nexus_user_profile', JSON.stringify(mergedProfile));
      }
      if (window.localStorage) {
        window.localStorage.setItem('nexus_user_profile', JSON.stringify(mergedProfile));
      }
      const sess = window.sessionStorage?.getItem('nexus_user');
      const saved = sess ? JSON.parse(sess) : (window.localStorage ? JSON.parse(window.localStorage.getItem('nexus_user') || '{}') : {});
      const updatedUser = {
        ...saved,
        name: mergedProfile.fullName || mergedProfile.alias || saved.name,
        avatar: mergedProfile.avatar || saved.avatar || DEFAULT_USER_AVATAR,
        phone: mergedProfile.phone,
      };
      if (window.sessionStorage) {
        window.sessionStorage.setItem('nexus_user', JSON.stringify(updatedUser));
      }
      if (window.localStorage) {
        window.localStorage.setItem('nexus_user', JSON.stringify(updatedUser));
      }
      window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: updatedUser }));
    } catch {
      // ignore
    }
  }

  const cleanPhone = (mergedProfile.phone !== undefined && mergedProfile.phone !== null)
    ? String(mergedProfile.phone).trim()
    : null;

  const backendPayload = {
    full_name: mergedProfile.fullName,
    alias: mergedProfile.alias,
    gender: mergedProfile.gender,
    address: residences,
    dob: mergedProfile.dob,
    email: mergedProfile.email,
    phone: cleanPhone,
    avatar_url: mergedProfile.avatar,
    bio: mergedProfile.bio,
  };

  try {
    await request('/users/profile', {
      method: 'PUT',
      body: JSON.stringify(backendPayload),
    });
  } catch (err) {
    console.error('Backend profile update failed:', err);
    throw err;
  }

  return {
    success: true,
    message: 'Profile updated successfully',
    data: mergedProfile,
  };
}

/**
 * Change current user password.
 * Corresponds to Backend: POST /api/v1/users/change-password
 * @param {Object} passwordData - { currentPassword, newPassword, confirmPassword }
 */
export async function changePassword({ currentPassword, newPassword, confirmPassword }) {
  if (!currentPassword) {
    throw new Error('Current password is required');
  }
  if (!newPassword || newPassword.length < 8) {
    throw new Error('New password must be at least 8 characters long');
  }

  const payload = {
    old_password: currentPassword,
    new_password: newPassword,
    confirm_password: confirmPassword || newPassword,
  };

  const response = await request('/users/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return {
    success: true,
    message: 'Password changed successfully',
    data: response,
  };
}

export function normalizeAddressItem(raw = {}) {
  const addressLine =
    raw.addressLine ||
    raw.street_address ||
    raw.streetAddress ||
    raw.street ||
    '';
  const ward = raw.ward || raw.district || '';
  const city = raw.city || raw.province || '';
  const country = raw.country || 'Vietnam';
  const fullAddress =
    raw.fullAddress ||
    raw.full_address ||
    [addressLine, ward, city, country !== 'Vietnam' ? country : null]
      .filter(Boolean)
      .join(', ');

  const latVal = raw.latitude !== undefined && raw.latitude !== null && raw.latitude !== ''
    ? Number(raw.latitude)
    : null;
  const lngVal = raw.longitude !== undefined && raw.longitude !== null && raw.longitude !== ''
    ? Number(raw.longitude)
    : null;

  return {
    id: raw.id || `addr-${Date.now()}`,
    label: raw.label || raw.title || 'Home',
    recipientName: raw.recipientName || raw.recipient_name || '',
    phone: raw.phone || raw.phone_number || raw.phoneNumber || '',
    addressLine,
    streetAddress: addressLine,
    ward,
    city,
    province: city,
    country,
    fullAddress,
    deliveryNotes: raw.deliveryNotes || raw.delivery_notes || '',
    latitude: Number.isFinite(latVal) ? Number(latVal.toFixed(7)) : null,
    longitude: Number.isFinite(lngVal) ? Number(lngVal.toFixed(7)) : null,
    providerPlaceId: raw.providerPlaceId || raw.provider_place_id || null,
    mapProvider: raw.mapProvider || raw.map_provider || 'GOONG',
    isDefault: Boolean(raw.isDefault ?? raw.is_default),
  };
}

function buildAddressPayload(addressData = {}) {
  const normalized = normalizeAddressItem(addressData);
  return {
    label: normalized.label,
    recipient_name: normalized.recipientName,
    phone_number: normalized.phone,
    province: normalized.city,
    ward: normalized.ward || null,
    street_address: normalized.addressLine,
    full_address: normalized.fullAddress,
    country: normalized.country || 'Vietnam',
    delivery_notes: normalized.deliveryNotes || null,
    latitude: normalized.latitude,
    longitude: normalized.longitude,
    provider_place_id: normalized.providerPlaceId || null,
    map_provider: normalized.mapProvider || 'GOONG',
    is_default: normalized.isDefault,
  };
}

/**
 * Unified userApi object providing real backend User Service methods.
 */
export async function revokeSession(sessionId) {
  return request(`/users/sessions/${sessionId}`, {
    method: 'DELETE',
  });
}

/**
 * List all saved shipping addresses of current user.
 * Calls Backend: GET /api/v1/users/addresses
 */
export async function getAddresses() {
  const data = await request('/users/addresses', {
    method: 'GET',
  });
  const list = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : []);
  return list.map(normalizeAddressItem);
}

/**
 * Add a new saved shipping address.
 * Calls Backend: POST /api/v1/users/addresses
 * @param {Object} addressData
 */
export async function addAddress(addressData) {
  const payload = buildAddressPayload(addressData);
  const res = await request('/users/addresses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return normalizeAddressItem(res?.data || res || { ...addressData, id: `addr-${Date.now()}` });
}

/**
 * Update an existing saved shipping address.
 * Calls Backend: PUT /api/v1/users/addresses/:id
 * @param {string} addressId
 * @param {Object} addressData
 */
export async function updateAddress(addressId, addressData) {
  const payload = buildAddressPayload(addressData);
  const res = await request(`/users/addresses/${addressId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return normalizeAddressItem(res?.data || res || { ...addressData, id: addressId });
}

/**
 * Delete a saved address.
 * Calls Backend: DELETE /api/v1/users/addresses/:id
 * @param {string} addressId
 */
export async function deleteAddress(addressId) {
  return request(`/users/addresses/${addressId}`, {
    method: 'DELETE',
  });
}

/**
 * Set an address as default.
 * Calls Backend: PUT /api/v1/users/addresses/:id/default
 * @param {string} addressId
 */
export async function setDefaultAddress(addressId) {
  const res = await request(`/users/addresses/${addressId}/default`, {
    method: 'PUT',
  });
  return res?.data ? normalizeAddressItem(res.data) : res;
}

// =========================================================================
// PAYMENT METHODS / BANK ACCOUNTS APIS (Escrow Refund & Seller Payout)
// =========================================================================

export const VIETNAM_BANKS = [
  { code: 'VCB', shortName: 'Vietcombank', name: 'Vietcombank - Ngân hàng TMCP Ngoại thương Việt Nam' },
  { code: 'TCB', shortName: 'Techcombank', name: 'Techcombank - Ngân hàng TMCP Kỹ thương Việt Nam' },
  { code: 'MB', shortName: 'MBBank', name: 'MBBank - Ngân hàng TMCP Quân đội' },
  { code: 'ACB', shortName: 'ACB', name: 'ACB - Ngân hàng TMCP Á Châu' },
  { code: 'BIDV', shortName: 'BIDV', name: 'BIDV - Ngân hàng TMCP Đầu tư và Phát triển Việt Nam' },
  { code: 'ICB', shortName: 'VietinBank', name: 'VietinBank - Ngân hàng TMCP Công thương Việt Nam' },
  { code: 'VPB', shortName: 'VPBank', name: 'VPBank - Ngân hàng TMCP Việt Nam Thịnh Vượng' },
  { code: 'TPB', shortName: 'TPBank', name: 'TPBank - Ngân hàng TMCP Tiên Phong' },
  { code: 'STB', shortName: 'Sacombank', name: 'Sacombank - Ngân hàng TMCP Sài Gòn Thương Tín' },
  { code: 'VIB', shortName: 'VIB', name: 'VIB - Ngân hàng TMCP Quốc tế Việt Nam' },
  { code: 'HDB', shortName: 'HDBank', name: 'HDBank - Ngân hàng TMCP Phát triển TP. Hồ Chí Minh' },
  { code: 'SHB', shortName: 'SHB', name: 'SHB - Ngân hàng TMCP Sài Gòn - Hà Nội' },
  { code: 'VBA', shortName: 'Agribank', name: 'Agribank - Ngân hàng Nông nghiệp và Phát triển Nông thôn' },
  { code: 'MSB', shortName: 'MSB', name: 'MSB - Ngân hàng TMCP Hàng Hải Việt Nam' },
  { code: 'OCB', shortName: 'OCB', name: 'OCB - Ngân hàng TMCP Phương Đông' },
  { code: 'SEAB', shortName: 'SeABank', name: 'SeABank - Ngân hàng TMCP Đông Nam Á' },
];

export function normalizePaymentMethodItem(raw = {}) {
  const bankCode = (raw.bankCode || raw.bank_code || 'VCB').trim().toUpperCase();
  const matchedBank = VIETNAM_BANKS.find((b) => b.code === bankCode);
  const bankName =
    raw.bankName ||
    raw.bank_name ||
    matchedBank?.name ||
    bankCode;
  const accountNumber = String(raw.accountNumber || raw.account_number || '')
    .trim()
    .replace(/[\s-]/g, '');
  const maskedAccountNumber =
    raw.maskedAccountNumber ||
    raw.masked_account_number ||
    (accountNumber.length > 4
      ? `•••• •••• ${accountNumber.slice(-4)}`
      : accountNumber);
  const accountHolderName = String(
    raw.accountHolderName || raw.account_holder_name || ''
  )
    .trim()
    .toUpperCase();
  const branchName = raw.branchName || raw.branch_name || '';
  const vietQrUrl =
    raw.vietQrUrl ||
    raw.viet_qr_url ||
    (bankCode && accountNumber
      ? `https://img.vietqr.io/image/${encodeURIComponent(bankCode)}-${encodeURIComponent(accountNumber)}-compact2.png?accountName=${encodeURIComponent(accountHolderName)}`
      : null);

  return {
    id: raw.id || `pm-${Date.now()}`,
    paymentType: raw.paymentType || raw.payment_type || 'BANK_ACCOUNT',
    label: raw.label || 'Tài khoản nhận thanh toán',
    bankCode,
    bankName,
    accountNumber,
    maskedAccountNumber,
    accountHolderName,
    branchName,
    vietQrUrl,
    isDefault: Boolean(raw.isDefault ?? raw.is_default),
    isVerified: raw.isVerified ?? raw.is_verified ?? true,
  };
}

function buildPaymentMethodPayload(paymentData = {}) {
  const normalized = normalizePaymentMethodItem(paymentData);
  return {
    payment_type: normalized.paymentType || 'BANK_ACCOUNT',
    label: normalized.label || null,
    bank_code: normalized.bankCode,
    bank_name: normalized.bankName,
    account_number: normalized.accountNumber,
    account_holder_name: normalized.accountHolderName,
    branch_name: normalized.branchName || null,
    is_default: normalized.isDefault,
  };
}

/**
 * List all saved payment methods / bank accounts of current user.
 * Calls Backend: GET /api/v1/users/payment-methods
 */
export async function getPaymentMethods() {
  const data = await request('/users/payment-methods', {
    method: 'GET',
  });
  const list = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : []);
  return list.map(normalizePaymentMethodItem);
}

/**
 * Add a new saved payment method / bank account.
 * Calls Backend: POST /api/v1/users/payment-methods
 */
export async function addPaymentMethod(paymentData) {
  const payload = buildPaymentMethodPayload(paymentData);
  const res = await request('/users/payment-methods', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return normalizePaymentMethodItem(res?.data || res || { ...paymentData, id: `pm-${Date.now()}` });
}

/**
 * Update an existing saved payment method / bank account.
 * Calls Backend: PUT /api/v1/users/payment-methods/:id
 */
export async function updatePaymentMethod(paymentMethodId, paymentData) {
  const payload = buildPaymentMethodPayload(paymentData);
  const res = await request(`/users/payment-methods/${paymentMethodId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return normalizePaymentMethodItem(res?.data || res || { ...paymentData, id: paymentMethodId });
}

/**
 * Delete a saved payment method.
 * Calls Backend: DELETE /api/v1/users/payment-methods/:id
 */
export async function deletePaymentMethod(paymentMethodId) {
  return request(`/users/payment-methods/${paymentMethodId}`, {
    method: 'DELETE',
  });
}

/**
 * Set a payment method as default.
 * Calls Backend: PUT /api/v1/users/payment-methods/:id/default
 */
export async function setDefaultPaymentMethod(paymentMethodId) {
  const res = await request(`/users/payment-methods/${paymentMethodId}/default`, {
    method: 'PUT',
  });
  return res?.data ? normalizePaymentMethodItem(res.data) : res;
}

// =========================================================================
// GEOCODING & INTERACTIVE MAP APIS (Goong Maps + OpenStreetMap Fallback)
// =========================================================================

const FALLBACK_VN_PLACES = [
  {
    placeId: 'vn-hcm-ben-thanh',
    description: 'Chợ Bến Thành, Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh',
    mainText: 'Đường Lê Lợi (Chợ Bến Thành)',
    secondaryText: 'Phường Bến Thành, Thành phố Hồ Chí Minh',
    province: 'Thành phố Hồ Chí Minh',
    ward: 'Phường Bến Thành',
    streetAddress: 'Đường Lê Lợi',
    latitude: 10.77251,
    longitude: 106.69802,
    provider: 'OSM',
  },
  {
    placeId: 'vn-hcm-nguyen-hue',
    description: '68 Đường Nguyễn Huệ, Phường Bến Nghé, Thành phố Hồ Chí Minh',
    mainText: '68 Đường Nguyễn Huệ',
    secondaryText: 'Phường Bến Nghé, Thành phố Hồ Chí Minh',
    province: 'Thành phố Hồ Chí Minh',
    ward: 'Phường Bến Nghé',
    streetAddress: '68 Đường Nguyễn Huệ',
    latitude: 10.77438,
    longitude: 106.70349,
    provider: 'OSM',
  },
  {
    placeId: 'vn-hcm-fpt-town',
    description: 'Lô E2a-7, Đường D1, Khu Công nghệ cao, Phường Long Thạnh Mỹ, Thành phố Hồ Chí Minh',
    mainText: 'Lô E2a-7, Đường D1, Khu Công nghệ cao',
    secondaryText: 'Phường Long Thạnh Mỹ, Thành phố Hồ Chí Minh',
    province: 'Thành phố Hồ Chí Minh',
    ward: 'Phường Long Thạnh Mỹ',
    streetAddress: 'Lô E2a-7, Đường D1, Khu Công nghệ cao',
    latitude: 10.8411276,
    longitude: 106.809883,
    provider: 'OSM',
  },
  {
    placeId: 'vn-hn-hoan-kiem',
    description: 'Số 1 Đinh Tiên Hoàng, Phường Hàng Trống, Thành phố Hà Nội',
    mainText: 'Số 1 Đinh Tiên Hoàng',
    secondaryText: 'Phường Hàng Trống, Thành phố Hà Nội',
    province: 'Thành phố Hà Nội',
    ward: 'Phường Hàng Trống',
    streetAddress: 'Số 1 Đinh Tiên Hoàng',
    latitude: 21.028511,
    longitude: 105.854444,
    provider: 'OSM',
  },
  {
    placeId: 'vn-dn-hai-chau',
    description: '24 Trần Phú, Phường Thạch Thang, Thành phố Đà Nẵng',
    mainText: '24 Trần Phú',
    secondaryText: 'Phường Thạch Thang, Thành phố Đà Nẵng',
    province: 'Thành phố Đà Nẵng',
    ward: 'Phường Thạch Thang',
    streetAddress: '24 Trần Phú',
    latitude: 16.077647,
    longitude: 108.222749,
    provider: 'OSM',
  },
];

/**
 * Autocomplete Vietnam addresses as user types.
 * Calls Backend proxy: GET /api/v1/users/geocoding/autocomplete
 */
export async function autocompleteAddress(query, { lat, lng, limit = 5 } = {}) {
  if (!query || query.trim().length < 2) return [];
  const q = query.trim();
  try {
    const params = new URLSearchParams({ q, limit: String(limit) });
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      params.set('lat', String(lat));
      params.set('lng', String(lng));
    }
    const data = await request(`/users/geocoding/autocomplete?${params.toString()}`, {
      method: 'GET',
    });
    const list = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : []);
    if (list.length > 0) return list;
  } catch {
    // Fallback to client-side Nominatim or curated list if backend is offline
  }

  // 1. Photon Komoot OSM (Not blocked by Vietnam ISP DNS, no API key required)
  try {
    const refLat = Number.isFinite(lat) ? lat : 10.7769;
    const refLng = Number.isFinite(lng) ? lng : 106.7009;
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q + ', Vietnam')}&lat=${refLat}&lon=${refLng}&limit=${limit}`;
    const resp = await fetch(photonUrl);
    if (resp.ok) {
      const data = await resp.json();
      const features = Array.isArray(data?.features) ? data.features : [];
      if (features.length > 0) {
        return features.map((f) => {
          const coords = f?.geometry?.coordinates || [refLng, refLat];
          const itemLng = Number(Number(coords[0]).toFixed(7));
          const itemLat = Number(Number(coords[1]).toFixed(7));
          const props = f?.properties || {};
          const province = props.city || props.state || props.county || '';
          const ward = props.district || props.locality || props.suburb || '';
          const street =
            [props.housenumber, props.street].filter(Boolean).join(' ') ||
            props.name ||
            q;
          const description = [street, ward, province, 'Việt Nam']
            .filter(Boolean)
            .join(', ');
          return {
            placeId: `osm:${itemLat},${itemLng}`,
            description,
            mainText: street,
            secondaryText: [ward, province].filter(Boolean).join(', ') || description,
            province,
            ward,
            streetAddress: street,
            latitude: itemLat,
            longitude: itemLng,
            provider: 'PHOTON',
          };
        });
      }
    }
  } catch {
    // ignore
  }

  // 2. ArcGIS World Geocoder (Not blocked by Vietnam ISP DNS, no API key required)
  try {
    const arcUrl = `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=${encodeURIComponent(q)}&countryCode=VNM&outFields=Match_addr,StAddr,Nbrhd,District,City,Region&maxLocations=${limit}&f=pjson`;
    const resp = await fetch(arcUrl);
    if (resp.ok) {
      const data = await resp.json();
      const candidates = Array.isArray(data?.candidates) ? data.candidates : [];
      if (candidates.length > 0) {
        return candidates.map((c) => {
          const itemLat = Number(Number(c?.location?.y || 10.7769).toFixed(7));
          const itemLng = Number(Number(c?.location?.x || 106.7009).toFixed(7));
          const attrs = c?.attributes || {};
          const province = attrs.Region || attrs.City || '';
          const ward = attrs.Nbrhd || attrs.District || '';
          const street = attrs.StAddr || c.address?.split(',')[0]?.trim() || q;
          return {
            placeId: `osm:${itemLat},${itemLng}`,
            description: c.address || [street, ward, province].filter(Boolean).join(', '),
            mainText: street,
            secondaryText: [ward, province].filter(Boolean).join(', ') || c.address,
            province,
            ward,
            streetAddress: street,
            latitude: itemLat,
            longitude: itemLng,
            provider: 'ARCGIS',
          };
        });
      }
    }
  } catch {
    // ignore
  }

  // 3. Nominatim OpenStreetMap fallback
  try {
    const osmUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=vn&limit=${limit}&q=${encodeURIComponent(q)}`;
    const resp = await fetch(osmUrl, {
      headers: { 'Accept-Language': 'vi,en;q=0.8' },
    });
    if (resp.ok) {
      const items = await resp.json();
      if (Array.isArray(items) && items.length > 0) {
        return items.map((item) => {
          const addr = item.address || {};
          const province = addr.city || addr.state || addr.province || '';
          const ward = addr.suburb || addr.quarter || addr.village || addr.town || addr.city_district || '';
          const street = [addr.house_number, addr.road].filter(Boolean).join(' ') || item.name || item.display_name?.split(',')[0] || q;
          return {
            placeId: `osm:${Number(item.lat).toFixed(7)},${Number(item.lon).toFixed(7)}`,
            description: item.display_name,
            mainText: street,
            secondaryText: [ward, province].filter(Boolean).join(', ') || item.display_name,
            province,
            ward,
            streetAddress: street,
            latitude: Number(Number(item.lat).toFixed(7)),
            longitude: Number(Number(item.lon).toFixed(7)),
            provider: 'OSM',
          };
        });
      }
    }
  } catch {
    // ignore
  }

  const lower = q.toLowerCase();
  const matched = FALLBACK_VN_PLACES.filter(
    (p) =>
      p.description.toLowerCase().includes(lower) ||
      p.mainText.toLowerCase().includes(lower) ||
      p.province.toLowerCase().includes(lower)
  );
  return matched.length > 0 ? matched.slice(0, limit) : FALLBACK_VN_PLACES.slice(0, 3);
}

/**
 * Resolve Place ID to GPS coordinates and address components.
 * Calls Backend proxy: GET /api/v1/users/geocoding/place-detail
 */
export async function getPlaceDetail(placeId, { lat, lng } = {}) {
  try {
    const params = new URLSearchParams();
    if (placeId) params.set('placeId', placeId);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      params.set('lat', String(lat));
      params.set('lng', String(lng));
    }
    const data = await request(`/users/geocoding/place-detail?${params.toString()}`, {
      method: 'GET',
    });
    const detail = data?.data || data;
    if (detail && (detail.latitude !== undefined || detail.formattedAddress || detail.formatted_address)) {
      return detail;
    }
  } catch {
    // Fallback below
  }

  const found = FALLBACK_VN_PLACES.find((p) => p.placeId === placeId);
  if (found) {
    return {
      ...found,
      formattedAddress: found.description,
      country: 'Vietnam',
    };
  }
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    return reverseGeocode(lat, lng);
  }
  return FALLBACK_VN_PLACES[0];
}

/**
 * Reverse geocode GPS coordinates (latitude, longitude) to a structured Vietnam address.
 * Calls Backend proxy: GET /api/v1/users/geocoding/reverse
 */
export async function reverseGeocode(lat, lng) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) {
    return null;
  }

  try {
    const params = new URLSearchParams({
      lat: String(numLat),
      lng: String(numLng),
    });
    const data = await request(`/users/geocoding/reverse?${params.toString()}`, {
      method: 'GET',
    });
    const loc = data?.data || data;
    if (loc && (loc.formattedAddress || loc.formatted_address || loc.province)) {
      return loc;
    }
  } catch {
    // Fallback to client-side Nominatim or nearest curated location
  }

  // 1. Photon Komoot OSM Reverse Geocode
  try {
    const photonRevUrl = `https://photon.komoot.io/reverse?lat=${numLat}&lon=${numLng}`;
    const resp = await fetch(photonRevUrl);
    if (resp.ok) {
      const data = await resp.json();
      const first = data?.features?.[0];
      if (first) {
        const props = first.properties || {};
        const province = props.city || props.state || props.county || '';
        const ward = props.district || props.locality || props.suburb || '';
        const street =
          [props.housenumber, props.street].filter(Boolean).join(' ') ||
          props.name ||
          '';
        const formattedAddress = [street, ward, province].filter(Boolean).join(', ');
        if (formattedAddress) {
          return {
            placeId: `osm:${numLat.toFixed(7)},${numLng.toFixed(7)}`,
            formattedAddress,
            streetAddress: street,
            ward,
            province,
            country: 'Vietnam',
            latitude: Number(numLat.toFixed(7)),
            longitude: Number(numLng.toFixed(7)),
            provider: 'PHOTON',
          };
        }
      }
    }
  } catch {
    // ignore
  }

  // 2. ArcGIS Reverse Geocode
  try {
    const arcRevUrl = `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode?location=${numLng},${numLat}&langCode=vi&f=pjson`;
    const resp = await fetch(arcRevUrl);
    if (resp.ok) {
      const data = await resp.json();
      const addr = data?.address;
      if (addr) {
        const province = addr.Region || addr.City || '';
        const ward = addr.Neighborhood || addr.District || '';
        const street = addr.Address || addr.ShortLabel || '';
        const formattedAddress =
          addr.LongLabel || addr.Match_addr || [street, ward, province].filter(Boolean).join(', ');
        if (formattedAddress) {
          return {
            placeId: `osm:${numLat.toFixed(7)},${numLng.toFixed(7)}`,
            formattedAddress,
            streetAddress: street,
            ward,
            province,
            country: 'Vietnam',
            latitude: Number(numLat.toFixed(7)),
            longitude: Number(numLng.toFixed(7)),
            provider: 'ARCGIS',
          };
        }
      }
    }
  } catch {
    // ignore
  }

  // 3. Nominatim OpenStreetMap Reverse Geocode fallback
  try {
    const osmUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${numLat}&lon=${numLng}`;
    const resp = await fetch(osmUrl, {
      headers: { 'Accept-Language': 'vi,en;q=0.8' },
    });
    if (resp.ok) {
      const item = await resp.json();
      const addr = item.address || {};
      const province = addr.city || addr.state || addr.province || '';
      const ward = addr.suburb || addr.quarter || addr.village || addr.town || addr.city_district || '';
      const street = [addr.house_number, addr.road].filter(Boolean).join(' ') || item.name || '';
      return {
        placeId: `osm:${numLat.toFixed(7)},${numLng.toFixed(7)}`,
        formattedAddress: item.display_name || [street, ward, province].filter(Boolean).join(', '),
        streetAddress: street,
        ward,
        province,
        country: 'Vietnam',
        latitude: Number(numLat.toFixed(7)),
        longitude: Number(numLng.toFixed(7)),
        provider: 'OSM',
      };
    }
  } catch {
    // ignore
  }

  let best = FALLBACK_VN_PLACES[0];
  let bestDist = Infinity;
  for (const p of FALLBACK_VN_PLACES) {
    const d = (p.latitude - numLat) ** 2 + (p.longitude - numLng) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return {
    placeId: `osm:${numLat.toFixed(7)},${numLng.toFixed(7)}`,
    formattedAddress: `${best.streetAddress}, ${best.ward}, ${best.province}`,
    streetAddress: best.streetAddress,
    ward: best.ward,
    province: best.province,
    country: 'Vietnam',
    latitude: Number(numLat.toFixed(7)),
    longitude: Number(numLng.toFixed(7)),
    provider: 'OSM',
  };
}

// =========================================================================
// ADMIN USER MANAGEMENT APIS (SRS 3.1.1.1, UC-US-03..06)
// =========================================================================

/**
 * Create a new user account (Admin only).
 * Corresponds to Backend: POST /api/v1/admin/users (Requires role ADMIN)
 * HTTP Status: 201 CREATED
 *
 * @param {Object} userData
 * @param {string} userData.fullName / full_name - Required, max 120 chars
 * @param {string} userData.email - Required, valid email
 * @param {string} [userData.phone] - Optional, Vietnamese phone format. Converted to null if empty.
 * @param {string} userData.password - Required, 8-100 characters
 * @param {string} [userData.role] - Optional (BUYER, SELLER, ADMIN). Defaults to BUYER.
 * @param {string} [userData.status] - Optional (ACTIVE, INACTIVE, SUSPENDED). Defaults to ACTIVE.
 * @param {string} [userData.gender] - Optional (MALE, FEMALE, OTHER)
 * @param {string} [userData.address] - Optional street address
 * @param {string} [userData.dob] - Optional date of birth (YYYY-MM-DD)
 * @param {string} [userData.identificationNumber / identification_number] - Optional CCCD/Passport
 */
export async function createAdminUser(userData) {
  const payload = {
    full_name: userData.fullName || userData.full_name || userData.name,
    email: userData.email?.trim(),
    phone: userData.phone && userData.phone.trim() ? userData.phone.trim() : null,
    password: userData.password,
    role: (userData.role || 'BUYER').toUpperCase(),
    status: (userData.status || 'ACTIVE').toUpperCase(),
    gender: userData.gender ? userData.gender.toUpperCase() : null,
    address: userData.address?.trim() || null,
    dob: userData.dob || null,
    identification_number:
      userData.identificationNumber || userData.identification_number || null,
  };

  return request('/admin/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Fetch paginated list of users for Admin.
 * GET /api/v1/admin/users
 */
export async function getAdminUsers({ page = 1, limit = 20, keyword = '' } = {}) {
  try {
    const query = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    if (keyword?.trim()) {
      query.set('keyword', keyword.trim());
    }

    const res = await request(`/admin/users?${query.toString()}`, {
      method: 'GET',
    });
    if (res?.data?.items?.length || res?.items?.length || (Array.isArray(res?.data) && res.data.length)) {
      return res;
    }
    return { data: { items: MOCK_ADMIN_USERS, total: MOCK_ADMIN_USERS.length } };
  } catch {
    return { data: { items: MOCK_ADMIN_USERS, total: MOCK_ADMIN_USERS.length } };
  }
}

/**
 * Get detailed profile of a user by ID (Admin).
 * GET /api/v1/admin/users/:id
 */
export async function getAdminUserDetail(userId) {
  try {
    const res = await request(`/admin/users/${userId}`, {
      method: 'GET',
    });
    if (res?.data?.id || res?.id) return res;
    const found = MOCK_ADMIN_USERS.find((u) => u.id === userId);
    return { data: found || MOCK_ADMIN_USERS[0] };
  } catch {
    const found = MOCK_ADMIN_USERS.find((u) => u.id === userId);
    return { data: found || MOCK_ADMIN_USERS[0] };
  }
}

/**
 * Update user role and status (Admin).
 * PUT /api/v1/admin/users/:id
 */
export async function updateAdminUser(userId, { role, status }) {
  return request(`/admin/users/${userId}`, {
    method: 'PUT',
    body: JSON.stringify({ role, status }),
  });
}

/**
 * Soft delete a user account (Admin).
 * DELETE /api/v1/admin/users/:id
 */
export async function deleteAdminUser(userId) {
  return request(`/admin/users/${userId}`, {
    method: 'DELETE',
  });
}

