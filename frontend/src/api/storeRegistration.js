import { request } from './client';
import { getAuthUser } from '../utils/auth';

const STORAGE_KEY = 'nexus_store_registration';
const ADMIN_MOCK_STORAGE_KEY = 'nexus_admin_store_registrations';

function getLocalRegistrations() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ADMIN_MOCK_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalRegistrations(list) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ADMIN_MOCK_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

/**
 * Buyer submits application to register a new store and become a Seller.
 */
export async function submitStoreRegistration(data) {
  try {
    const res = await request('/users/store-registration', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res;
  } catch (err) {
    // Graceful offline / mock fallback
    if (err.status === 0 || err.status === 404 || err.code === 'NETWORK_ERROR') {
      const user = getAuthUser();
      const mockReg = {
        id: 'reg-' + Date.now(),
        userId: user?.id || 'mock-user-id',
        applicantName: user?.name || 'Nguyên Ngọc',
        applicantEmail: user?.email || data.email,
        applicantPhone: data.phone,
        storeName: data.store_name || data.storeName,
        phone: data.phone,
        email: data.email,
        businessType: data.business_type || data.businessType || 'INDIVIDUAL',
        identificationNumber: data.identification_number || data.identificationNumber,
        pickupAddress: data.pickup_address || data.pickupAddress,
        city: data.city,
        ward: data.ward || '',
        description: data.description || '',
        status: 'PENDING_REVIEW',
        rejectionReason: null,
        createdAt: new Date().toISOString(),
        reviewedAt: null,
      };

      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(mockReg));
        const all = getLocalRegistrations().filter((r) => r.userId !== mockReg.userId);
        all.unshift(mockReg);
        saveLocalRegistrations(all);
      }

      return {
        id: mockReg.id,
        storeName: mockReg.storeName,
        status: 'PENDING_REVIEW',
        message: 'Hồ sơ mở gian hàng đã được gửi thành công và đang chờ Admin phê duyệt.',
      };
    }
    throw err;
  }
}

/**
 * Buyer resubmits an updated application after being rejected.
 */
export async function resubmitStoreRegistration(data) {
  try {
    const res = await request('/users/store-registration/resubmit', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    return res;
  } catch (err) {
    if (err.status === 0 || err.status === 404 || err.code === 'NETWORK_ERROR') {
      return submitStoreRegistration(data);
    }
    throw err;
  }
}

/**
 * Buyer gets current status of their store application.
 */
export async function getStoreRegistrationStatus() {
  try {
    const res = await request('/users/store-registration/status');
    return res;
  } catch (err) {
    if (err.status === 0 || err.status === 404 || err.code === 'NETWORK_ERROR') {
      const user = getAuthUser();
      if (user?.role === 'SELLER') {
        return {
          hasSubmitted: true,
          status: 'APPROVED',
          storeName: user.storeName || user.name || 'NEXUS Merchant',
          submittedAt: new Date().toISOString(),
          reviewedAt: new Date().toISOString(),
        };
      }

      if (typeof window !== 'undefined') {
        try {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            return {
              hasSubmitted: true,
              status: parsed.status || 'PENDING_REVIEW',
              registrationId: parsed.id,
              storeName: parsed.storeName,
              phone: parsed.phone,
              email: parsed.email,
              businessType: parsed.businessType,
              identificationNumber: parsed.identificationNumber,
              pickupAddress: parsed.pickupAddress,
              city: parsed.city,
              ward: parsed.ward,
              description: parsed.description,
              rejectionReason: parsed.rejectionReason,
              submittedAt: parsed.createdAt,
              reviewedAt: parsed.reviewedAt,
            };
          }
        } catch {
          // ignore
        }
      }

      return {
        hasSubmitted: false,
        status: 'NONE',
      };
    }
    throw err;
  }
}

/**
 * Admin: List store registration applications.
 */
export async function adminListStoreRegistrations({ page = 1, limit = 15, keyword = '', status = '' } = {}) {
  try {
    const res = await request('/admin/store-registrations', {
      params: { page, limit, keyword, status },
    });
    return res;
  } catch (err) {
    if (err.status === 0 || err.status === 404 || err.code === 'NETWORK_ERROR') {
      let list = getLocalRegistrations();
      if (list.length === 0) {
        // Seed default mock pending application for testing
        list = [
          {
            id: 'mock-reg-1',
            userId: 'user-ngoc-id',
            applicantName: 'Lê Nguyên Ngọc',
            applicantEmail: 'nguyenngoc2151@gmail.com',
            applicantPhone: '0916671227',
            storeName: 'NEXUS Vintage Timepieces',
            phone: '0916671227',
            email: 'nguyenngoc2151@gmail.com',
            businessType: 'INDIVIDUAL',
            identificationNumber: '001092003847',
            pickupAddress: '215 Đường 138, Phường Tăng Nhơn Phú',
            city: 'Thành phố Hồ Chí Minh',
            ward: 'Phường Tăng Nhơn Phú',
            description: 'Chuyên sưu tầm và kinh doanh đồng hồ cơ Thụy Sỹ, Nhật Bản chính hãng có giấy giám định.',
            status: 'PENDING_REVIEW',
            rejectionReason: null,
            createdAt: new Date().toISOString(),
            reviewedAt: null,
          },
        ];
        saveLocalRegistrations(list);
      }

      let filtered = [...list];
      if (status) {
        filtered = filtered.filter((r) => r.status.toUpperCase() === status.toUpperCase());
      }
      if (keyword) {
        const q = keyword.toLowerCase();
        filtered = filtered.filter(
          (r) =>
            r.storeName?.toLowerCase().includes(q) ||
            r.applicantName?.toLowerCase().includes(q) ||
            r.applicantEmail?.toLowerCase().includes(q) ||
            r.identificationNumber?.includes(q)
        );
      }

      const pendingCount = list.filter((r) => r.status === 'PENDING_REVIEW').length;
      const approvedCount = list.filter((r) => r.status === 'APPROVED').length;
      const rejectedCount = list.filter((r) => r.status === 'REJECTED').length;

      return {
        items: filtered.slice((page - 1) * limit, page * limit),
        totalItems: filtered.length,
        totalPages: Math.ceil(filtered.length / limit) || 1,
        currentPage: page,
        pendingCount,
        approvedCount,
        rejectedCount,
      };
    }
    throw err;
  }
}

/**
 * Admin: Get registration application detail.
 */
export async function adminGetStoreRegistrationDetail(id) {
  try {
    const res = await request(`/admin/store-registrations/${id}`);
    return res;
  } catch (err) {
    if (err.status === 0 || err.status === 404 || err.code === 'NETWORK_ERROR') {
      const list = getLocalRegistrations();
      const found = list.find((r) => r.id === id);
      if (found) return found;
      return list[0] || null;
    }
    throw err;
  }
}

/**
 * Admin: Approve a store registration application.
 */
export async function adminApproveStoreRegistration(id) {
  try {
    const res = await request(`/admin/store-registrations/${id}/approve`, {
      method: 'POST',
    });
    return res;
  } catch (err) {
    if (err.status === 0 || err.status === 404 || err.code === 'NETWORK_ERROR') {
      const list = getLocalRegistrations();
      const found = list.find((r) => r.id === id);
      if (found) {
        found.status = 'APPROVED';
        found.reviewedAt = new Date().toISOString();
        saveLocalRegistrations(list);

        // Update active user profile if approving current user
        if (typeof window !== 'undefined') {
          const userRaw = sessionStorage.getItem('nexus_user') || localStorage.getItem('nexus_user');
          if (userRaw) {
            try {
              const u = JSON.parse(userRaw);
              u.role = 'SELLER';
              u.storeName = found.storeName;
              sessionStorage.setItem('nexus_user', JSON.stringify(u));
              localStorage.setItem('nexus_user', JSON.stringify(u));
            } catch {
              // ignore
            }
          }
          const savedActive = localStorage.getItem(STORAGE_KEY);
          if (savedActive) {
            try {
              const parsed = JSON.parse(savedActive);
              if (parsed.id === id) {
                parsed.status = 'APPROVED';
                parsed.reviewedAt = new Date().toISOString();
                localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
              }
            } catch {
              // ignore
            }
          }
        }
      }
      return {
        id,
        status: 'APPROVED',
        message: 'Gian hàng đã được phê duyệt thành công. Tài khoản người dùng đã được nâng cấp thành Seller.',
      };
    }
    throw err;
  }
}

/**
 * Admin: Reject a store registration application with a reason.
 */
export async function adminRejectStoreRegistration(id, reason) {
  try {
    const res = await request(`/admin/store-registrations/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    return res;
  } catch (err) {
    if (err.status === 0 || err.status === 404 || err.code === 'NETWORK_ERROR') {
      const list = getLocalRegistrations();
      const found = list.find((r) => r.id === id);
      if (found) {
        found.status = 'REJECTED';
        found.rejectionReason = reason;
        found.reviewedAt = new Date().toISOString();
        saveLocalRegistrations(list);

        if (typeof window !== 'undefined') {
          const savedActive = localStorage.getItem(STORAGE_KEY);
          if (savedActive) {
            try {
              const parsed = JSON.parse(savedActive);
              if (parsed.id === id) {
                parsed.status = 'REJECTED';
                parsed.rejectionReason = reason;
                parsed.reviewedAt = new Date().toISOString();
                localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
              }
            } catch {
              // ignore
            }
          }
        }
      }
      return {
        id,
        status: 'REJECTED',
        message: 'Hồ sơ mở gian hàng đã bị từ chối.',
      };
    }
    throw err;
  }
}

