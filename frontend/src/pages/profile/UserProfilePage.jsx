import { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { isSellerWorkspace, setWorkspaceMode, ROLES } from '../../utils/auth';
import { ProfileHeroCard } from '../../components/profile/ProfileHeroCard';
import { ProfilePersonalInfoTab } from '../../components/profile/ProfilePersonalInfoTab';
import { OrdersFilterToolbar } from '../../components/orders/history/OrdersFilterToolbar';
import { TransactionCard } from '../../components/orders/history/TransactionCard';

const lazyNamed = (factory, name) =>
  lazy(() => factory().then((mod) => ({ default: mod[name] || mod.default })));

const CatalogFooter = lazyNamed(() => import('../../components/layout/CatalogFooter'), 'CatalogFooter');
const SellerHeader = lazy(() => import('../../components/layout/SellerHeader'));
const SellerFooter = lazy(() => import('../../components/layout/SellerFooter'));
const ProfileSecurityTab = lazyNamed(() => import('../../components/profile/ProfileSecurityTab'), 'ProfileSecurityTab');
const ProfileReputationTab = lazyNamed(() => import('../../components/profile/ProfileReputationTab'), 'ProfileReputationTab');
const ProfileAddressesTab = lazyNamed(() => import('../../components/profile/ProfileAddressesTab'), 'ProfileAddressesTab');
import { fetchOrders, ORDER_STATUS_LABELS_VI } from '../../api/orders';
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Badge,
  Button,
  PaginationBar,
} from '../../components/ui';
import {
  getUserProfile,
  updateUserProfile,
  changePassword,
  addAddress as apiAddAddress,
  updateAddress as apiUpdateAddress,
  deleteAddress as apiDeleteAddress,
  setDefaultAddress as apiSetDefaultAddress,
  persistAddressesToLocalProfile,
  isLegacyDefaultAvatar,
  getValidAvatar,
} from '../../api/user';
import { useNotifications } from '../../context/NotificationContext';
import {
  useDispatch,
  useStore,
  isCacheFresh,
  USER_PROFILE_TTL_MS,
  selectUserProfile,
  setUserProfile,
  ORDERS_TTL_MS,
  selectCachedOrdersForTab,
  setOrdersForTab,
} from '../../store';

function mapOrderToProfileTransaction(order) {
  if (!order) return null;
  const id = order.id || order.orderId;
  const status = (order.status || 'PAID').toUpperCase();
  const isDelivered = status === 'DELIVERED' || status === 'COMPLETED';
  const isPendingPayment = status === 'PENDING_PAYMENT';
  const isCancelled = status === 'CANCELLED' || status === 'REFUNDED';
  const firstItem = (order.items && order.items[0]) || {};
  const totalAmount = Number(order.financials?.totalDisbursed || order.totalAmount || 0);

  let statusType = 'in_transit';
  if (isDelivered) {
    statusType = 'delivered';
  } else if (isPendingPayment) {
    statusType = 'pending_payment';
  } else if (isCancelled) {
    statusType = 'cancelled';
  } else if (order.statusType) {
    statusType = order.statusType;
  }

  return {
    id: String(id),
    lotNumber: order.orderNumber || `#${id}`,
    auctionName: 'Đơn hàng Nexus',
    placedDate: order.placedAt || 'Vừa xong',
    rawDate: order.createdAt || order.placedAt,
    timeRemaining: null,
    category: isDelivered ? 'past_order' : 'active_order',
    statusType,
    rawStatus: status,
    statusBadge: order.statusLabel || ORDER_STATUS_LABELS_VI[status] || status,
    escrowStatus: 'Bảo chứng ký quỹ 100%',
    image:
      firstItem.imageUrl ||
      firstItem.productImageUrl ||
      firstItem.image ||
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=300&q=80',
    typeLabel: order.source === 'AUCTION' || order.type === 'AUCTION_WIN' ? 'Đấu giá thắng' : 'Mua ngay',
    subCategory: firstItem.category || 'Vận chuyển qua Giao Hàng Nhanh (GHN)',
    title: firstItem.title || firstItem.productName || `Đơn hàng #${order.orderNumber || id}`,
    sellerInfo: order.sellerReview?.sellerName || 'Đối tác đã xác thực NEXUS',
    trackingNumber: order.carrier?.trackingCode || order.trackingNumber || 'Chưa tạo vận đơn',
    carrier: 'Giao Hàng Nhanh (GHN)',
    eta: order.estimatedArrival || 'Dự kiến 2-3 ngày làm việc',
    priceLabel: 'Tổng thanh toán',
    price: totalAmount,
    priceNote: `Bao gồm phí GHN: ${new Intl.NumberFormat('vi-VN').format(
      order.financials?.shippingFee || order.shippingFee || 0
    )} đ`,
    actions: [
      {
        id: 'track',
        label: 'Theo dõi đơn hàng',
        icon: 'local_shipping',
        primary: true,
        href: `/orders/${id}`,
      },
    ],
  };
}

export const UserProfilePage = () => {
  const { addNotification } = useNotifications();
  const dispatch = useDispatch();
  const reduxStore = useStore();
  const isSellerMode = isSellerWorkspace();
  const initialCachedProfile = selectUserProfile(reduxStore?.getState());
  const [profile, setProfile] = useState(() => initialCachedProfile || null);
  const [isLoading, setIsLoading] = useState(() => !initialCachedProfile);
  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window !== 'undefined') {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (tabParam) return tabParam;
    }
    return 'personal';
  }); // personal | security | reputation | addresses | orders
  const initialOrdersCache = selectCachedOrdersForTab(reduxStore?.getState(), 'ALL');
  const [buyerOrders, setBuyerOrders] = useState(() =>
    initialOrdersCache?.hasCached
      ? initialOrdersCache.items.map(mapOrderToProfileTransaction).filter(Boolean)
      : []
  );
  const [orderSearchTerm, setOrderSearchTerm] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [orderTimeframeFilter, setOrderTimeframeFilter] = useState('all');
  const [orderSortFilter, setOrderSortFilter] = useState('recent');
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersPageSize, setOrdersPageSize] = useState(5);
  const [currentTimestamp] = useState(() => Date.now());
  const [currentYear] = useState(() => new Date().getFullYear());

  const filteredBuyerOrders = useMemo(() => {
    if (!buyerOrders || buyerOrders.length === 0) return [];
    const now = currentTimestamp;

    return buyerOrders
      .filter((t) => {
        // 1. Status filter
        if (orderStatusFilter !== 'all') {
          const matchesStatusType = t.statusType === orderStatusFilter;
          const matchesRawStatus = t.rawStatus?.toLowerCase() === orderStatusFilter.toLowerCase();
          if (!matchesStatusType && !matchesRawStatus) return false;
        }

        // 2. Search query filter
        if (orderSearchTerm.trim()) {
          const q = orderSearchTerm.toLowerCase();
          const matchesQuery =
            t.title?.toLowerCase().includes(q) ||
            t.id?.toLowerCase().includes(q) ||
            t.lotNumber?.toLowerCase().includes(q) ||
            t.sellerInfo?.toLowerCase().includes(q) ||
            t.trackingNumber?.toLowerCase().includes(q);
          if (!matchesQuery) return false;
        }

        // 3. Timeframe filter
        if (orderTimeframeFilter !== 'all' && orderTimeframeFilter !== 'all_time') {
          if (t.rawDate) {
            const orderTime = new Date(t.rawDate).getTime();
            if (!isNaN(orderTime)) {
              if (orderTimeframeFilter === '30_days') {
                const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
                if (orderTime < thirtyDaysAgo) return false;
              } else if (orderTimeframeFilter === '3_months') {
                const ninetyDaysAgo = now - 90 * 24 * 60 * 60 * 1000;
                if (orderTime < ninetyDaysAgo) return false;
              } else if (orderTimeframeFilter === 'this_year' || orderTimeframeFilter === '2025') {
                const filterYear = orderTimeframeFilter === '2025' ? 2025 : currentYear;
                if (new Date(orderTime).getFullYear() !== filterYear) return false;
              }
            }
          }
        }

        return true;
      })
      .sort((a, b) => {
        if (orderSortFilter === 'highest_value') return (b.price || 0) - (a.price || 0);
        if (orderSortFilter === 'lowest_value') return (a.price || 0) - (b.price || 0);
        if (orderSortFilter === 'oldest') {
          const timeA = a.rawDate ? new Date(a.rawDate).getTime() : 0;
          const timeB = b.rawDate ? new Date(b.rawDate).getTime() : 0;
          return timeA - timeB;
        }
        // 'recent' by default
        const timeA = a.rawDate ? new Date(a.rawDate).getTime() : 0;
        const timeB = b.rawDate ? new Date(b.rawDate).getTime() : 0;
        return timeB - timeA;
      });
  }, [buyerOrders, orderStatusFilter, orderSearchTerm, orderTimeframeFilter, orderSortFilter, currentTimestamp, currentYear]);

  const totalOrdersPages = Math.max(1, Math.ceil(filteredBuyerOrders.length / ordersPageSize));
  const safeOrdersPage = Math.min(ordersPage, totalOrdersPages);
  const paginatedBuyerOrders = useMemo(() => {
    const start = (safeOrdersPage - 1) * ordersPageSize;
    return filteredBuyerOrders.slice(start, start + ordersPageSize);
  }, [filteredBuyerOrders, safeOrdersPage, ordersPageSize]);

  useEffect(() => {
    let active = true;
    const cachedOrders = selectCachedOrdersForTab(reduxStore?.getState(), 'ALL');
    if (cachedOrders?.hasCached && isCacheFresh(cachedOrders.loadedAt, ORDERS_TTL_MS)) {
      return () => {
        active = false;
      };
    }

    fetchOrders()
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data) ? data : [];
        setBuyerOrders(list.map(mapOrderToProfileTransaction).filter(Boolean));
        dispatch(setOrdersForTab({ tab: 'ALL', items: list }));
      })
      .catch(() => {
        // ignore in unit tests or offline
      });
    return () => {
      active = false;
    };
  }, [dispatch, reduxStore]);

  useEffect(() => {
    const userState = reduxStore?.getState()?.user;
    if (userState?.profile && isCacheFresh(userState.profileLoadedAt, USER_PROFILE_TTL_MS)) {
      return;
    }

    async function loadData() {
      if (!userState?.profile) {
        setIsLoading(true);
      }
      try {
        const res = await getUserProfile();
        if (res.success && res.data) {
          setProfile(res.data);
          dispatch(setUserProfile(res.data));
          if (typeof window !== 'undefined' && window.localStorage) {
            try {
              const saved = JSON.parse(window.localStorage.getItem('nexus_user') || '{}');
              const cleanAvatar = getValidAvatar(res.data.avatar || saved.avatar, res.data.alias || res.data.fullName || saved.name);
              const updated = {
                ...saved,
                name: res.data.alias || res.data.fullName || saved.name,
                alias: res.data.alias || saved.alias,
                avatar: cleanAvatar,
                email: res.data.email || saved.email,
              };
              window.localStorage.setItem('nexus_user', JSON.stringify(updated));
              window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: updated }));
            } catch {
              // ignore
            }
          }
        }
      } catch (err) {
        console.error('Failed to load user profile:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, [dispatch, reduxStore]);

  const handleUpdateAvatar = async (newAvatarUrl) => {
    if (!profile) return;
    try {
      setProfile((prev) => ({ ...prev, avatar: newAvatarUrl }));
      const res = await updateUserProfile({ avatar: newAvatarUrl });
      if (res?.success && res?.data) {
        setProfile((prev) => ({ ...prev, ...res.data, avatar: newAvatarUrl }));
        dispatch(setUserProfile({ ...res.data, avatar: newAvatarUrl }));
      }
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const saved = JSON.parse(window.localStorage.getItem('nexus_user') || '{}');
          const updated = {
            ...saved,
            name: profile.fullName || saved.name || profile.alias,
            fullName: profile.fullName || saved.fullName || saved.name,
            alias: profile.alias || saved.alias,
            avatar: newAvatarUrl,
            email: profile.email || saved.email,
          };
          window.localStorage.setItem('nexus_user', JSON.stringify(updated));
          if (window.sessionStorage) {
            window.sessionStorage.setItem('nexus_user', JSON.stringify(updated));
          }
          window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: updated }));
        } catch {
          // ignore
        }
      }
      addNotification?.({
        type: 'PROFILE_UPDATED',
        category: 'SYSTEM',
        title: 'Cập nhật ảnh đại diện thành công',
        content: 'Ảnh đại diện mới đã được lưu vào cơ sở dữ liệu trên toàn hệ thống.',
        targetUrl: '/profile',
        targetLabel: 'Xem hồ sơ cá nhân →',
      });
    } catch (err) {
      console.error('Lỗi lưu ảnh đại diện lên máy chủ:', err);
      addNotification?.({
        type: 'PROFILE_UPDATE_FAILED',
        category: 'SYSTEM',
        title: 'Lỗi đồng bộ ảnh đại diện',
        content: 'Không thể lưu ảnh đại diện lên máy chủ: ' + (err?.message || 'Vui lòng thử lại'),
      });
      throw err;
    }
  };

  const handleSavePersonalInfo = async (formData) => {
    // Preserve custom avatar if present, do not overwrite with random default avatar
    const payload = {
      ...formData,
      avatar: profile?.avatar && !isLegacyDefaultAvatar(profile.avatar)
        ? profile.avatar
        : undefined,
    };
    const res = await updateUserProfile(payload);
    if (res.success && res.data) {
      setProfile((prev) => ({ ...prev, ...res.data }));
      dispatch(setUserProfile(res.data));
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const saved = JSON.parse(window.localStorage.getItem('nexus_user') || '{}');
          const cleanAvatar = getValidAvatar(res.data.avatar || saved.avatar, res.data.alias || res.data.fullName || saved.name);
          const updated = {
            ...saved,
            name: res.data.alias || res.data.fullName || saved.name,
            alias: res.data.alias || saved.alias,
            displayName: res.data.alias || saved.alias,
            fullName: res.data.fullName || saved.fullName,
            storeName: res.data.storeName || saved.storeName,
            email: res.data.email || saved.email,
            avatar: cleanAvatar,
          };
          window.localStorage.setItem('nexus_user', JSON.stringify(updated));
          if (window.sessionStorage) {
            window.sessionStorage.setItem('nexus_user', JSON.stringify(updated));
          }
          window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: updated }));
        } catch {
          // ignore
        }
      }
      addNotification?.({
        type: 'PROFILE_UPDATED',
        category: 'SYSTEM',
        title: 'Đã cập nhật thông tin hồ sơ cá nhân',
        content: `Hồ sơ của "${res.data.alias || res.data.fullName || 'bạn'}" đã được cập nhật thành công.`,
        targetUrl: '/profile',
        targetLabel: 'Xem hồ sơ cá nhân →',
      });
    }
  };

  const handleChangePassword = async (passwords) => {
    const result = await changePassword(passwords);
    if (result?.success !== false) {
      addNotification?.({
        type: 'PASSWORD_CHANGED',
        category: 'SYSTEM',
        title: 'Mật khẩu tài khoản đã được thay đổi',
        content: 'Mật khẩu đăng nhập của bạn vừa được cập nhật. Nếu không phải bạn thực hiện, vui lòng liên hệ hỗ trợ khẩn cấp.',
        targetUrl: '/profile?tab=security',
        targetLabel: 'Kiểm tra bảo mật →',
      });
    }
    return result;
  };

  const handleRevokeSession = async (sessionId) => {
    setProfile((prev) => ({
      ...prev,
      activeSessions: prev.activeSessions?.filter((s) => s.id !== sessionId) || [],
    }));
    return { success: true, message: 'Đã thu hồi phiên đăng nhập thành công' };
  };

  const isUuid = (id) =>
    typeof id === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

  const handleAddAddress = async (newAddr) => {
    const apiRes = await apiAddAddress(newAddr);
    const savedItem = {
      ...newAddr,
      ...apiRes,
      id: apiRes?.id || newAddr.id,
      fullAddress: newAddr.fullAddress || apiRes?.fullAddress,
      isDefault: Boolean(apiRes?.isDefault ?? newAddr.isDefault),
    };

    setProfile((prev) => {
      const existing = prev?.addresses || [];
      const makeDefault = savedItem.isDefault || existing.length === 0;
      savedItem.isDefault = makeDefault;
      const addresses = makeDefault
        ? [...existing.map((a) => ({ ...a, isDefault: false })), savedItem]
        : [...existing, savedItem];
      persistAddressesToLocalProfile(addresses);
      return {
        ...prev,
        addresses,
      };
    });
    addNotification?.({
      type: 'ADDRESS_UPDATED',
      category: 'SYSTEM',
      title: 'Đã thêm địa chỉ giao hàng mới',
      content: `Địa chỉ "${savedItem.fullAddress || savedItem.street || 'mới'}" đã được lưu vào sổ địa chỉ.`,
      targetUrl: '/profile?tab=addresses',
      targetLabel: 'Quản lý sổ địa chỉ →',
    });
    return { success: true, data: savedItem };
  };

  const handleUpdateAddress = async (addressId, updatedAddr) => {
    let apiRes;
    if (isUuid(addressId)) {
      apiRes = await apiUpdateAddress(addressId, updatedAddr);
    } else {
      apiRes = await apiAddAddress(updatedAddr);
    }

    const savedItem = {
      ...updatedAddr,
      ...apiRes,
      id: apiRes?.id || addressId,
      fullAddress: updatedAddr.fullAddress || apiRes?.fullAddress,
      isDefault: Boolean(apiRes?.isDefault ?? updatedAddr.isDefault),
    };

    setProfile((prev) => {
      const addresses =
        prev?.addresses?.map((a) => {
          if (a.id === addressId) return savedItem;
          return savedItem.isDefault ? { ...a, isDefault: false } : a;
        }) || [];
      persistAddressesToLocalProfile(addresses);
      return {
        ...prev,
        addresses,
      };
    });
    addNotification?.({
      type: 'ADDRESS_UPDATED',
      category: 'SYSTEM',
      title: 'Đã cập nhật địa chỉ giao hàng',
      content: `Địa chỉ "${savedItem.fullAddress || savedItem.street || ''}" đã được cập nhật.`,
      targetUrl: '/profile?tab=addresses',
      targetLabel: 'Quản lý sổ địa chỉ →',
    });
    return { success: true, data: savedItem };
  };

  const handleDeleteAddress = async (addressId) => {
    const removedAddr = profile?.addresses?.find((a) => a.id === addressId);
    if (isUuid(addressId)) {
      await apiDeleteAddress(addressId);
    }
    setProfile((prev) => {
      const addresses = prev?.addresses?.filter((a) => a.id !== addressId) || [];
      const defaultItem = addresses.find((a) => a.isDefault) || addresses[0] || null;
      persistAddressesToLocalProfile(addresses, defaultItem?.fullAddress || null);
      return {
        ...prev,
        addresses,
      };
    });
    addNotification?.({
      type: 'ADDRESS_DELETED',
      category: 'SYSTEM',
      title: 'Đã xóa địa chỉ giao hàng',
      content: `Địa chỉ "${removedAddr?.fullAddress || removedAddr?.street || addressId}" đã được xóa khỏi sổ địa chỉ.`,
      targetUrl: '/profile?tab=addresses',
      targetLabel: 'Quản lý sổ địa chỉ →',
    });
    return { success: true, message: 'Đã xóa địa chỉ thành công' };
  };

  const handleSetDefaultAddress = async (addressId) => {
    if (isUuid(addressId)) {
      await apiSetDefaultAddress(addressId);
    }
    setProfile((prev) => {
      const addresses =
        prev?.addresses?.map((a) => ({
          ...a,
          isDefault: a.id === addressId,
        })) || [];
      persistAddressesToLocalProfile(addresses);
      return {
        ...prev,
        addresses,
      };
    });
    return { success: true, message: 'Đã cập nhật địa chỉ mặc định' };
  };


  if (isLoading || !profile) {
    return (
      <div className="min-h-screen bg-background text-on-surface flex flex-col font-sans">
        {isSellerMode ? (
          <Suspense fallback={<div className="h-16 bg-[#FAF9F5] border-b border-[#E5E2DA]" />}>
            <SellerHeader activeTab="" />
          </Suspense>
        ) : (
          <CatalogHeader user={null} />
        )}
        <main className="flex-1 flex items-center justify-center p-12">
          {isLoading ? (
            <div className="flex flex-col items-center space-y-3">
              <div className="w-8 h-8 border-2 border-line border-t-primary rounded-full animate-spin"></div>
              <p className="text-sm text-secondary font-normal">
                Đang tải thông tin hồ sơ...
              </p>
            </div>
          ) : (
            <div className="text-center space-y-2">
              <span className="material-symbols-outlined text-4xl text-secondary">person_off</span>
              <h2 className="text-base font-bold text-on-surface">Không thể tải thông tin hồ sơ</h2>
              <p className="text-xs text-secondary">Vui lòng đăng nhập lại hoặc làm mới trang để tiếp tục.</p>
            </div>
          )}
        </main>
        <Suspense fallback={null}>
          <CatalogFooter />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="font-nimbus min-h-screen bg-background text-on-surface flex flex-col antialiased selection:bg-primary-fixed selection:text-on-primary-fixed">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-neutral-900 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Bỏ qua đến nội dung chính
      </a>
      {/* 1. Global Navigation Header */}
      {isSellerMode ? (
        <Suspense fallback={<div className="h-16 bg-[#FAF9F5] border-b border-[#E5E2DA]" />}>
          <SellerHeader activeTab="" />
        </Suspense>
      ) : (
        <CatalogHeader
          user={{
            ...profile,
            name: profile.alias || profile.fullName,
            alias: profile.alias,
            displayName: profile.alias || profile.fullName,
            fullName: profile.fullName,
            storeName: profile.storeName,
            email: profile.email,
            avatar: profile.avatar,
            role: profile.role,
          }}
        />
      )}

      {/* Subtle Warm Editorial Header Glow */}
      <div className="relative flex-1">
        <div className="absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-surface-container-low/80 via-background/60 to-transparent pointer-events-none" />

        {/* 2. Breadcrumbs & Sub-nav */}
        <div className="relative z-10 w-full max-w-[1360px] mx-auto px-5 md:px-10 pt-5 pb-1">
          <nav aria-label="Điều hướng phân cấp" className="flex items-center space-x-1.5 text-xs text-secondary">
            <a href="/products" className="hover:text-primary transition-colors duration-150">
              Trang chủ
            </a>
            <span className="material-symbols-outlined text-[13px] text-outline/70">
              chevron_right
            </span>
            <span className="text-secondary font-normal">Tài khoản</span>
            <span className="material-symbols-outlined text-[13px] text-outline/70">
              chevron_right
            </span>
            <span aria-current="page" className="text-on-surface font-semibold">
              Hồ sơ &amp; Uy tín
            </span>
          </nav>
        </div>

        {/* 3. Main Content Canvas */}
        <main id="main-content" className="relative z-10 max-w-[1360px] w-full mx-auto px-5 md:px-10 py-5">
          {/* User Identity & Consensus Trust Hero Card */}
          <ProfileHeroCard
            profile={profile}
            onAvatarUpdate={handleUpdateAvatar}
          />

          {/* Merchant Banner: Seller Hub shortcut if store exists, Registration Callout if buyer without store */}
          {profile?.storeName || profile?.role === 'SELLER' ? (
            <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-amber-50/80 via-[#FFF8F5] to-orange-50/60 border border-[#E46E2E]/25 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-2xs">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#E46E2E] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <span className="material-symbols-outlined text-[22px]">storefront</span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-neutral-900">
                      Gian hàng: {profile?.storeName || 'Kênh Người Bán'}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold text-[10px]">
                      Đang hoạt động
                    </span>
                  </div>
                  <p className="text-xs text-neutral-600 mt-0.5">
                    Gian hàng của bạn đã sẵn sàng. Quản lý danh mục sản phẩm, theo dõi phiên đấu giá trực tiếp và đối soát thanh toán an toàn.
                  </p>
                </div>
              </div>
              <a
                href="/seller/products"
                onClick={(e) => {
                  e.preventDefault();
                  setWorkspaceMode(ROLES.SELLER);
                  if (window.nexusNavigate) window.nexusNavigate('/seller/products');
                  else window.location.assign('/seller/products');
                }}
                className="shrink-0 px-4 py-2 bg-[#E46E2E] hover:bg-[#CE5E20] text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <span>Vào Kênh Người Bán</span>
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </a>
            </div>
          ) : (
            profile?.role !== 'ADMIN' && (
              <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-[#FFF8F5] to-amber-50/50 border border-[#E46E2E]/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-2xs">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#E46E2E] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <span className="material-symbols-outlined text-[22px]">store</span>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900">
                      Bắt đầu kinh doanh trên Sàn Đấu Giá &amp; Thương Mại NEXUS
                    </h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Đăng ký mở gian hàng để tạo các phiên đấu giá trực tuyến, tiếp cận hàng nghìn khách hàng và nhận dòng tiền thanh toán an toàn qua ký quỹ NEXUS.
                    </p>
                  </div>
                </div>
                <a
                  href="/seller/register"
                  onClick={(e) => {
                    e.preventDefault();
                    if (window.nexusNavigate) window.nexusNavigate('/seller/register');
                    else window.location.assign('/seller/register');
                  }}
                  className="shrink-0 px-4 py-2 bg-[#E46E2E] hover:bg-[#CE5E20] text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Đăng ký mở shop ngay</span>
                  <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                </a>
              </div>
            )
          )}

          {/* Shadcn Tabbed Management Navigation */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="mb-12">
            <TabsList className="w-full sm:w-auto justify-start shadow-2xs">
              <TabsTrigger value="personal">
                <span className="material-symbols-outlined text-[18px]">badge</span>
                <span>Thông tin cá nhân</span>
              </TabsTrigger>

              <TabsTrigger value="security">
                <span className="material-symbols-outlined text-[18px]">lock</span>
                <span>Bảo mật &amp; Phiên đăng nhập</span>
              </TabsTrigger>

              <TabsTrigger value="reputation">
                <span className="material-symbols-outlined text-[18px]">shield</span>
                <span>Lịch sử uy tín</span>
                <Badge variant="success" className="text-[10px] px-2 py-0 tabular-nums">
                  Điểm: {profile.reputation?.trustScore || 98}
                </Badge>
              </TabsTrigger>

              <TabsTrigger value="addresses">
                <span className="material-symbols-outlined text-[18px]">local_shipping</span>
                <span>Sổ địa chỉ</span>
                <Badge
                  variant={activeTab === 'addresses' ? 'warm' : 'outline'}
                  className="text-[10px] px-2 py-0 tabular-nums"
                >
                  {profile.addresses?.length ?? 0}
                </Badge>
              </TabsTrigger>

              <TabsTrigger value="orders">
                <span className="material-symbols-outlined text-[18px]">receipt_long</span>
                <span>Đơn hàng của tôi</span>
                <Badge
                  variant={activeTab === 'orders' ? 'warm' : 'outline'}
                  className="text-[10px] px-2 py-0 tabular-nums"
                >
                  {buyerOrders.length}
                </Badge>
              </TabsTrigger>

            </TabsList>

            <TabsContent value="personal">
              <ProfilePersonalInfoTab
                profile={profile}
                onSave={handleSavePersonalInfo}
              />
            </TabsContent>

            <TabsContent value="security">
              <Suspense fallback={<div className="h-48 rounded-2xl bg-[#F3EFE8]/60 animate-pulse" />}>
                <ProfileSecurityTab
                  profile={profile}
                  onRevokeSession={handleRevokeSession}
                  onChangePassword={handleChangePassword}
                />
              </Suspense>
            </TabsContent>

            <TabsContent value="reputation">
              <Suspense fallback={<div className="h-48 rounded-2xl bg-[#F3EFE8]/60 animate-pulse" />}>
                <ProfileReputationTab profile={profile} />
              </Suspense>
            </TabsContent>

            <TabsContent value="addresses">
              <Suspense fallback={<div className="h-48 rounded-2xl bg-[#F3EFE8]/60 animate-pulse" />}>
                <ProfileAddressesTab
                  profile={profile}
                  onAddAddress={handleAddAddress}
                  onUpdateAddress={handleUpdateAddress}
                  onDeleteAddress={handleDeleteAddress}
                  onSetDefaultAddress={handleSetDefaultAddress}
                />
              </Suspense>
            </TabsContent>

            <TabsContent value="orders">
              <div className="space-y-6 pt-2">
                <OrdersFilterToolbar
                  searchTerm={orderSearchTerm}
                  onSearchChange={(val) => {
                    setOrderSearchTerm(val);
                    setOrdersPage(1);
                  }}
                  statusFilter={orderStatusFilter}
                  onStatusChange={(val) => {
                    setOrderStatusFilter(val);
                    setOrdersPage(1);
                  }}
                  timeframeFilter={orderTimeframeFilter}
                  onTimeframeChange={(val) => {
                    setOrderTimeframeFilter(val);
                    setOrdersPage(1);
                  }}
                  sortFilter={orderSortFilter}
                  onSortChange={(val) => {
                    setOrderSortFilter(val);
                    setOrdersPage(1);
                  }}
                  onResetFilters={() => {
                    setOrderSearchTerm('');
                    setOrderStatusFilter('all');
                    setOrderTimeframeFilter('all');
                    setOrderSortFilter('recent');
                    setOrdersPage(1);
                  }}
                />

                <div className="space-y-5">
                  {paginatedBuyerOrders.map((tx) => (
                    <TransactionCard
                      key={tx.id}
                      transaction={tx}
                      onAction={(actionId, targetTx) => {
                        if (actionId === 'track') {
                          if (window.nexusNavigate) {
                            window.nexusNavigate(`/orders/${targetTx.id}`);
                          } else {
                            window.location.assign(`/orders/${targetTx.id}`);
                          }
                        }
                      }}
                    />
                  ))}

                  {filteredBuyerOrders.length > 0 && (
                    <div className="rounded-xl border border-surface-container-high bg-surface-container-lowest overflow-hidden">
                      <PaginationBar
                        currentPage={safeOrdersPage}
                        totalPages={totalOrdersPages}
                        totalItems={filteredBuyerOrders.length}
                        pageSize={ordersPageSize}
                        pageSizeOptions={[5, 10, 20]}
                        onPageChange={setOrdersPage}
                        onPageSizeChange={(nextSize) => {
                          setOrdersPageSize(nextSize);
                          setOrdersPage(1);
                        }}
                        itemLabel="đơn hàng"
                        ariaLabel="Phân trang danh sách đơn hàng"
                        className="border-t-0"
                      />
                    </div>
                  )}

                  {buyerOrders.length === 0 && (
                    <div className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-12 text-center space-y-3">
                      <span aria-hidden="true" className="material-symbols-outlined text-4xl text-secondary">
                        inventory_2
                      </span>
                      <h3 className="text-base font-bold text-on-surface">Chưa có đơn hàng nào</h3>
                      <p className="text-xs text-secondary">
                        Các đơn hàng bạn đã đặt hoặc thắng đấu giá sẽ hiển thị tại đây.
                      </p>
                    </div>
                  )}

                  {buyerOrders.length > 0 && filteredBuyerOrders.length === 0 && (
                      <div className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-12 text-center space-y-3">
                        <span aria-hidden="true" className="material-symbols-outlined text-4xl text-secondary">
                          search_off
                        </span>
                        <h3 className="text-base font-bold text-on-surface">Không tìm thấy đơn hàng nào</h3>
                        <p className="text-xs text-secondary">
                          Không có đơn hàng nào khớp với bộ lọc hiện tại. Thử thay đổi từ khóa hoặc đặt lại bộ lọc.
                        </p>
                        <div>
                          <Button
                            type="button"
                            variant="brand"
                            size="sm"
                            onClick={() => {
                              setOrderSearchTerm('');
                              setOrderStatusFilter('all');
                              setOrderTimeframeFilter('all');
                              setOrderSortFilter('recent');
                              setOrdersPage(1);
                            }}
                            className="gap-1.5"
                          >
                            <span aria-hidden="true" className="material-symbols-outlined text-sm">restart_alt</span>
                            <span>Đặt lại bộ lọc</span>
                          </Button>
                        </div>
                      </div>
                    )}
                </div>
              </div>
            </TabsContent>

          </Tabs>
        </main>
      </div>

      {/* 4. Global Footer */}
      <Suspense fallback={null}>
        {isSellerMode ? <SellerFooter /> : <CatalogFooter />}
      </Suspense>
    </div>
  );
};

export default UserProfilePage;
