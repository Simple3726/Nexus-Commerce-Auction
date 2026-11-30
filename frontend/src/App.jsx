import { useEffect, useState, useCallback, useRef, lazy, Suspense } from 'react'
import { getAuthUser, checkRouteAccess, ROLES, getWorkspaceMode, setWorkspaceMode } from './utils/auth'
import { shouldShowAiAssistant } from './utils/aiAssistantVisibility'
import { extractProductId } from './utils/productSlug'
import { ErrorBoundary } from './components/common/ErrorBoundary'
import { resetReduxStore } from './store'
import { clearApiCache } from './api/client'
import {
  Skeleton,
  ProductCardSkeleton,
  AuctionRoomSkeleton,
  AuctionDiscoverySkeleton,
  ShoppingCartSkeleton,
} from './components/ui/skeleton'

// Helper for named export components
const lazyNamed = (factory, name) =>
  lazy(() => factory().then((module) => ({ default: module[name] || module.default })))

const ChatProvider = lazyNamed(() => import('./context/ChatContext'), 'ChatProvider')
const AdminPortalShell = lazy(() => import('./components/layout/AdminPortalShell'))
const ChatWidget = lazyNamed(() => import('./components/chat/ChatWidget'), 'ChatWidget')
const AiShoppingAssistantWidget = lazyNamed(
  () => import('./components/catalog/AiShoppingAssistantWidget'),
  'AiShoppingAssistantWidget',
)

import { HomePage } from './pages/home/HomePage'

// Private Sales (Lazy loaded)
const PrivateSalesPage = lazyNamed(() => import('./pages/privatesales/PrivateSalesPage'), 'PrivateSalesPage')

// Auth Pages (Lazy loaded)
const LoginPage = lazy(() => import('./pages/auth/LoginPage'))
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'))
const VerifyEmailPage = lazy(() => import('./pages/auth/VerifyEmailPage'))
const SignUpPage = lazy(() => import('./pages/auth/SignUpPage'))
const AccessDeniedPage = lazy(() => import('./pages/auth/AccessDeniedPage'))

// Catalog & Shopping (Lazy loaded)
const ProductListPage = lazyNamed(() => import('./pages/catalog/ProductListPage'), 'ProductListPage')
const ProductDetailPage = lazyNamed(() => import('./pages/catalog/ProductDetailPage'), 'ProductDetailPage')
const SellerStorePage = lazyNamed(() => import('./pages/store/SellerStorePage'), 'SellerStorePage')
const ShoppingCartPage = lazyNamed(() => import('./pages/cart/ShoppingCartPage'), 'ShoppingCartPage')
const CheckoutPage = lazyNamed(() => import('./pages/checkout/CheckoutPage'), 'CheckoutPage')
const PaymentResultPage = lazyNamed(() => import('./pages/payment/PaymentResultPage'), 'PaymentResultPage')

// Orders & Bids (Lazy loaded)
const OrderDetailPage = lazyNamed(() => import('./pages/orders/OrderDetailPage'), 'OrderDetailPage')
const OrdersBidsHistoryPage = lazyNamed(() => import('./pages/orders/OrdersBidsHistoryPage'), 'OrdersBidsHistoryPage')

// Live Auction (Lazy loaded)
const AuctionDiscoveryPage = lazyNamed(() => import('./pages/auction/AuctionDiscoveryPage'), 'AuctionDiscoveryPage')
const LiveAuctionRoomPage = lazyNamed(() => import('./pages/auction/LiveAuctionRoomPage'), 'LiveAuctionRoomPage')

// User Profile & Wallet (Lazy loaded)
const UserProfilePage = lazyNamed(() => import('./pages/profile/UserProfilePage'), 'UserProfilePage')
const BuyerWalletPage = lazy(() => import('./pages/wallet/BuyerWalletPage'))
const WalletTopUpResultPage = lazy(() => import('./pages/wallet/WalletTopUpResultPage'))

// Seller Portal (Lazy loaded)
const SellerDashboardPage = lazy(() => import('./pages/seller/SellerDashboardPage'))
const SellerCreateProductPage = lazy(() => import('./pages/seller/SellerCreateProductPage'))
const SellerOrdersPage = lazy(() => import('./pages/seller/SellerOrdersPage'))
const SellerProductsPage = lazy(() => import('./pages/seller/SellerProductsPage'))
const SellerInventoryPage = lazy(() => import('./pages/seller/SellerInventoryPage'))
const SellerAuctionsPage = lazy(() => import('./pages/seller/SellerAuctionsPage'))
const SellerCategoriesPage = lazyNamed(() => import('./pages/seller/SellerCategoriesPage'), 'SellerCategoriesPage')
const SellerPromotionManagementPage = lazy(() => import('./pages/seller/SellerPromotionManagementPage'))
const SellerWalletPage = lazy(() => import('./pages/seller/SellerWalletPage'))
const StoreRegisterPage = lazy(() => import('./pages/seller/StoreRegisterPage'))

// Admin Portal (Lazy loaded)
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'))
const AdminUserManagementPage = lazy(() => import('./pages/admin/AdminUserManagementPage'))
const AdminStoreApprovalsPage = lazy(() => import('./pages/admin/AdminStoreApprovalsPage'))
const AdminUserDetailPage = lazy(() => import('./pages/admin/AdminUserDetailPage'))
const AdminProductManagementPage = lazy(() => import('./pages/admin/AdminProductManagementPage'))
const AdminOrderManagementPage = lazy(() => import('./pages/admin/AdminOrderManagementPage'))
const AdminTransactionPage = lazy(() => import('./pages/admin/Transaction'))
const AdminCommercePage = lazy(() => import('./pages/admin/Commerce'))
const AdminAuctionManagementPage = lazy(() => import('./pages/admin/AdminAuctionManagementPage'))
const AdminAuctionDossierPage = lazy(() => import('./pages/admin/AdminAuctionDossierPage'))
const AdminCategoryManagementPage = lazy(() => import('./pages/admin/AdminCategoryManagementPage'))
const AdminPromotionManagementPage = lazy(() => import('./pages/admin/AdminPromotionManagementPage'))
const AdminRoleManagementPage = lazy(() => import('./pages/admin/AdminRoleManagementPage'))
const AdminDisputeManagementPage = lazy(() => import('./pages/admin/AdminDisputeManagementPage'))
const AdminAuditLogsPage = lazy(() => import('./pages/admin/AdminAuditLogsPage'))
const AdminEventLogsPage = lazy(() => import('./pages/admin/AdminEventLogsPage'))
const AdminCreateTicketPage = lazy(() => import('./pages/admin/AdminCreateTicketPage'))
const CustomerSupportCreatePage = lazy(() => import('./pages/support/CustomerSupportCreatePage'))
const AdminTicketListPage = lazy(() => import('./pages/admin/AdminTicketListPage'))
const AdminTicketDetailPage = lazy(() => import('./pages/admin/AdminTicketDetailPage'))
const AdminComingSoonPage = lazy(() => import('./pages/admin/AdminComingSoonPage'))
const NotificationCenterPage = lazy(() => import('./pages/notifications/NotificationCenterPage'))

// Loading Fallback Component (Route-aware Full Page Skeleton preventing wrong layout on Slow 4G)
function PageFallback({ routePath = '' }) {
  const currentPath =
    routePath || (typeof window !== 'undefined' ? window.location.pathname : '')

  if (currentPath.startsWith('/auctions/') && currentPath !== '/auctions') {
    return <AuctionRoomSkeleton withHeader />
  }

  if (currentPath === '/auctions') {
    return <AuctionDiscoverySkeleton withHeader />
  }

  if (currentPath === '/cart' || currentPath.startsWith('/cart/')) {
    return <ShoppingCartSkeleton withHeader />
  }

  if (currentPath.startsWith('/products/') && currentPath !== '/products/') {
    return (
      <div
        role="status"
        aria-label="Đang tải chi tiết sản phẩm"
        className="min-h-screen bg-[#FAF9F5] flex flex-col text-neutral-800"
      >
        <span className="sr-only">Đang tải chi tiết sản phẩm...</span>
        <header className="h-16 sm:h-20 bg-white border-b border-[#E5E5E0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Skeleton className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl" />
            <Skeleton className="w-24 sm:w-28 h-5 rounded-lg" />
          </div>
          <Skeleton className="hidden md:block flex-1 max-w-md h-10 rounded-full" />
          <div className="flex items-center gap-2.5">
            <Skeleton className="w-9 h-9 rounded-full" />
            <Skeleton className="w-9 h-9 rounded-full" />
            <Skeleton className="hidden sm:block w-28 h-9 rounded-full" />
          </div>
        </header>
        <div className="hidden sm:flex items-center w-full h-11 bg-[#F4F2EC] border-b border-[#E5E5E0]">
          <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8">
            <Skeleton className="h-4 w-64 rounded" />
          </div>
        </div>
        <main className="w-full flex-grow max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 lg:py-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <div className="lg:col-span-6 space-y-4">
              <Skeleton className="aspect-square max-h-[420px] sm:max-h-[460px] rounded-2xl w-full" />
              <div className="flex gap-3">
                {[0, 1, 2, 3].map((idx) => (
                  <Skeleton key={idx} className="w-20 h-20 rounded-xl shrink-0" />
                ))}
              </div>
            </div>
            <div className="lg:col-span-6 space-y-5">
              <Skeleton className="h-5 rounded-full w-32" />
              <Skeleton className="h-8 rounded-lg w-4/5" />
              <Skeleton className="h-4 rounded w-2/5" />
              <Skeleton className="h-20 rounded-2xl w-full" />
              <Skeleton className="h-28 rounded-2xl w-full" />
              <div className="grid grid-cols-2 gap-3 pt-1">
                <Skeleton className="h-12 rounded-xl" />
                <Skeleton className="h-12 rounded-xl" />
              </div>
            </div>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div
      role="status"
      aria-label="Đang tải giao diện"
      className="min-h-screen bg-[#FAF9F5] flex flex-col text-neutral-800"
    >
      <span className="sr-only">Đang tải...</span>
      {/* Sticky Header Skeleton */}
      <header className="h-16 sm:h-20 bg-white border-b border-[#E5E5E0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Skeleton className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl" />
          <Skeleton className="w-24 sm:w-28 h-5 rounded-lg" />
        </div>
        <Skeleton className="hidden md:block flex-1 max-w-md h-10 rounded-full" />
        <div className="flex items-center gap-2.5">
          <Skeleton className="w-9 h-9 rounded-full" />
          <Skeleton className="w-9 h-9 rounded-full" />
          <Skeleton className="hidden sm:block w-28 h-9 rounded-full" />
        </div>
      </header>

      {/* Main Content Skeleton */}
      <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
        {/* Hero Banner Skeleton */}
        <Skeleton className="w-full h-56 sm:h-80 lg:h-96 rounded-3xl" />

        {/* 4-Card Strip Skeleton (Vouchers / Highlights) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="bg-white border border-[#EAEAEA] rounded-2xl p-4 space-y-3 shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-20 rounded-md" />
                <Skeleton className="h-3.5 w-16 rounded-md" />
              </div>
              <Skeleton className="h-6 w-2/3 rounded-lg" />
              <Skeleton className="h-3.5 w-full rounded-md" />
              <Skeleton className="h-9 w-full rounded-xl mt-2" />
            </div>
          ))}
        </div>

        {/* Product Grid Skeleton */}
        <ProductCardSkeleton count={8} />
      </div>
    </div>
  )
}

function getAuthAccountKey(user) {
  if (!user) return null
  if (user.id) return String(user.id)
  if (user.email) return String(user.email).toLowerCase().trim()
  return null
}

function App() {
  const [routePath, setRoutePath] = useState(window.location.pathname)
  const [routeSearch, setRouteSearch] = useState(() =>
    typeof window !== 'undefined' ? window.location.search : ''
  )
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  )
  const [currentUser, setCurrentUser] = useState(() => getAuthUser())
  const lastAccountKeyRef = useRef(getAuthAccountKey(currentUser))

  const syncAuthUser = useCallback(() => {
    const nextUser = getAuthUser()
    const nextKey = getAuthAccountKey(nextUser)
    if (nextKey !== lastAccountKeyRef.current) {
      lastAccountKeyRef.current = nextKey
      clearApiCache()
      resetReduxStore()
    }
    setCurrentUser((prevUser) => {
      if (!prevUser && !nextUser) return prevUser
      if (
        prevUser &&
        nextUser &&
        prevUser.id === nextUser.id &&
        prevUser.email === nextUser.email &&
        prevUser.role === nextUser.role &&
        prevUser.name === nextUser.name &&
        prevUser.avatar === nextUser.avatar &&
        prevUser.storeName === nextUser.storeName
      ) {
        return prevUser
      }
      return nextUser
    })
  }, [])

  const navigate = useCallback((path) => {
    const targetPath = path.split('?')[0].split('#')[0]
    const currentFull = window.location.pathname + window.location.search + window.location.hash
    if (path !== currentFull) {
      window.history.pushState({}, '', path)
      window.dispatchEvent(new PopStateEvent('popstate'))
    }
    setRoutePath(targetPath)
    setRouteSearch(typeof window !== 'undefined' ? window.location.search : '')
    syncAuthUser()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [syncAuthUser])

  useEffect(() => {
    window.nexusNavigate = navigate
    const handlePopState = () => {
      setRoutePath(window.location.pathname)
      setRouteSearch(window.location.search)
      syncAuthUser()
    }
    const handleOffline = () => setIsOffline(true)
    const handleOnline = () => setIsOffline(false)
    const handleAuthChange = () => {
      syncAuthUser()
    };

    window.addEventListener('popstate', handlePopState)
    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    window.addEventListener('nexus_user_updated', handleAuthChange)
    window.addEventListener('nexus_auth_changed', handleAuthChange)
    window.addEventListener('nexus_workspace_mode_changed', handleAuthChange)

    return () => {
      window.removeEventListener('popstate', handlePopState)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('nexus_user_updated', handleAuthChange)
      window.removeEventListener('nexus_auth_changed', handleAuthChange)
      window.removeEventListener('nexus_workspace_mode_changed', handleAuthChange)
      delete window.nexusNavigate
    }
  }, [navigate, syncAuthUser])

  const renderCurrentRoute = () => {
    if (isOffline) {
      throw new Error(
        'Mất kết nối mạng (Offline). Không thể tải dữ liệu và tài nguyên trang.'
      )
    }

    if (routeSearch) {
      const params = new URLSearchParams(routeSearch)
      const testErr = params.get('test_error')
      if (testErr === 'chunk') {
        throw new Error(
          'Failed to fetch dynamically imported module: Mô phỏng lỗi tải gói tài nguyên (ChunkLoadError)'
        )
      }
      if (testErr) {
        throw new Error(
          'Mô phỏng sự cố hiển thị giao diện (ErrorBoundary Test Mode).'
        )
      }
    }

    // =========================================================================
    // RBAC ROUTE GUARD (SRS 3.1.1, 3.1.2)
    // Enforce role-based page protection across Admin, Seller, Buyer, and Guest
    // =========================================================================

    // When url is /login or /signin, always stay on LoginPage without redirecting away
    if (routePath === '/login' || routePath === '/signin') {
      return <LoginPage />
    }

    // Store Registration for Buyer / Onboarding: always accessible to logged-in buyers and guests
    if (
      routePath === '/seller/register' ||
      routePath === '/register-store' ||
      routePath === '/seller/store-register' ||
      routePath === '/seller-register'
    ) {
      if (!currentUser) {
        window.history.replaceState({}, '', `/login?redirect=${encodeURIComponent(routePath)}`)
        return <LoginPage />
      }
      return <StoreRegisterPage />
    }

    const access = checkRouteAccess(routePath, currentUser)

    // 1. If user is already authenticated and visits guest-only routes (/signup, /register)
    if (!access.allowed && access.reason === 'ALREADY_AUTHENTICATED' && access.redirectTo) {
      if (routePath !== access.redirectTo) {
        window.history.replaceState({}, '', access.redirectTo)
      }
    }

    // 2. If unauthenticated user attempts to visit protected route
    if (!access.allowed && access.reason === 'UNAUTHENTICATED' && access.redirectTo) {
      window.history.replaceState({}, '', access.redirectTo)
      return <LoginPage />
    }

    // 3. If authenticated user attempts to access route without sufficient role permission
    if (!access.allowed && access.reason === 'FORBIDDEN') {
      return (
        <AccessDeniedPage
          currentRole={currentUser?.role}
          requiredRole={access.requiredRole}
          currentPath={routePath}
          userEmail={currentUser?.email}
        />
      )
    }

    // 4. Admin accounts are confined to the Admin Portal (no Buyer pages)
    if (!access.allowed && access.reason === 'ADMIN_PORTAL_ONLY' && access.redirectTo) {
      if (routePath !== access.redirectTo) {
        window.history.replaceState({}, '', access.redirectTo)
      }
    }

    const currentPath =
      !access.allowed &&
      (access.reason === 'ALREADY_AUTHENTICATED' || access.reason === 'ADMIN_PORTAL_ONLY') &&
      access.redirectTo
        ? access.redirectTo
        : routePath

  // Admin Portal Routes (rendered inside persistent AdminPortalShell so navbar never reloads)
  const adminRoute = (() => {
    if (currentPath.startsWith('/admin/users/') && currentPath !== '/admin/users') {
      const userId = currentPath.replace('/admin/users/', '')
      return { activeNav: 'users', element: <AdminUserDetailPage userId={userId} /> }
    }
    if (currentPath === '/admin/user-detail') {
      return { activeNav: 'users', element: <AdminUserDetailPage /> }
    }
    if (currentPath === '/admin/products' || currentPath === '/admin/product-management') {
      return { activeNav: 'products', element: <AdminProductManagementPage /> }
    }
    if (currentPath === '/admin/transactions' || currentPath === '/admin/transaction' || currentPath === '/admin/escrow') {
      const statusParam = new URLSearchParams(routeSearch || '').get('status')?.toUpperCase()
      return {
        activeNav: statusParam === 'ESCROW_HELD' ? 'settlements' : 'transactions',
        element: <AdminTransactionPage />,
      }
    }
    if (currentPath === '/admin/commerce' || currentPath === '/admin/commerce-hub') {
      return { activeNav: 'commerce', element: <AdminCommercePage /> }
    }
    if (currentPath === '/admin/orders' || currentPath === '/admin/order-management') {
      return { activeNav: 'orders', element: <AdminOrderManagementPage /> }
    }
    if (currentPath === '/admin' || currentPath === '/admin/dashboard' || currentPath === '/admin/overview') {
      return { activeNav: 'dashboard', element: <AdminDashboard /> }
    }
    if (currentPath === '/admin/users' || currentPath === '/admin/user-management') {
      return { activeNav: 'users', element: <AdminUserManagementPage /> }
    }
    if (currentPath === '/admin/store-approvals' || currentPath === '/admin/store-registrations') {
      return { activeNav: 'store-approvals', element: <AdminStoreApprovalsPage /> }
    }
    if (currentPath === '/admin/auctions' || currentPath === '/admin/auction-management') {
      return { activeNav: 'auctions', element: <AdminAuctionManagementPage /> }
    }
    if (/^\/admin\/auctions\/[\da-f-]{36}$/i.test(currentPath)) {
      const auctionId = currentPath.split('/').at(-1)
      return { activeNav: 'auctions', element: <AdminAuctionDossierPage key={auctionId} auctionId={auctionId} search={routeSearch} /> }
    }
    if (currentPath === '/admin/categories' || currentPath === '/admin/category-management') {
      return { activeNav: 'categories', element: <AdminCategoryManagementPage /> }
    }
    if (currentPath === '/admin/promotions' || currentPath === '/admin/promotion-management') {
      return { activeNav: 'promotions', element: <AdminPromotionManagementPage /> }
    }
    if (currentPath === '/admin/roles' || currentPath === '/admin/role-management') {
      return { activeNav: 'roles', element: <AdminRoleManagementPage /> }
    }
    if (currentPath === '/admin/disputes' || currentPath === '/admin/dispute-management') {
      return { activeNav: 'disputes', element: <AdminDisputeManagementPage /> }
    }
    if (currentPath === '/admin/audit-logs' || currentPath === '/admin/audit') {
      return { activeNav: 'audit-logs', element: <AdminAuditLogsPage /> }
    }
    if (currentPath === '/admin/event-logs' || currentPath === '/admin/events') {
      return { activeNav: 'event-logs', element: <AdminEventLogsPage /> }
    }
    if (currentPath === '/admin/tickets/create' || currentPath === '/admin/tickets/new') {
      return { activeNav: 'tickets', element: <AdminCreateTicketPage /> }
    }
    if (currentPath.startsWith('/admin/tickets/') && currentPath !== '/admin/tickets') {
      const ticketId = currentPath.replace('/admin/tickets/', '')
      return { activeNav: 'tickets', element: <AdminTicketDetailPage ticketId={ticketId} /> }
    }
    if (currentPath.startsWith('/support/tickets/') && currentPath !== '/support/tickets' && currentUser?.role === ROLES.ADMIN) {
      const ticketId = currentPath.replace('/support/tickets/', '')
      return { activeNav: 'tickets', element: <AdminTicketDetailPage ticketId={ticketId} /> }
    }
    if (currentPath === '/admin/ticket-detail' || currentPath === '/support/ticket-detail') {
      return { activeNav: 'tickets', element: <AdminTicketDetailPage /> }
    }
    if (currentPath === '/admin/coming-soon') {
      return { activeNav: 'coming-soon', element: <AdminComingSoonPage /> }
    }
    if (
      currentPath === '/admin/tickets' ||
      (currentPath === '/support/tickets' && currentUser?.role === ROLES.ADMIN) ||
      (currentPath === '/support' && currentUser?.role === ROLES.ADMIN)
    ) {
      return { activeNav: 'tickets', element: <AdminTicketListPage /> }
    }
    return null
  })()

  if (adminRoute) {
    return (
      <AdminPortalShell activeNav={adminRoute.activeNav} currentUrl={`${currentPath}${routeSearch}`}>
        {adminRoute.element}
      </AdminPortalShell>
    )
  }

  if (
    currentPath === '/support/create' ||
    currentPath === '/support/new' ||
    currentPath === '/support/tickets/create'
  ) {
    return <CustomerSupportCreatePage />
  }

  if (currentPath.startsWith('/support/tickets/') && currentPath !== '/support/tickets') {
    const ticketId = currentPath.replace('/support/tickets/', '')
    return <CustomerSupportCreatePage initialTicketId={ticketId} />
  }

  if (
    currentPath === '/support/tickets' ||
    currentPath === '/support'
  ) {
    return <CustomerSupportCreatePage />
  }

  // Seamless Seller <-> Buyer workspace synchronization:
  // When a SELLER accesses seller hub routes, activate SELLER mode.
  // When a SELLER accesses marketplace/buyer routes, activate BUYER mode.
  if (currentUser?.role === ROLES.SELLER) {
    const isSellerPath =
      (currentPath.startsWith('/seller') &&
        currentPath !== '/seller/register' &&
        currentPath !== '/seller/store-register' &&
        currentPath !== '/register-store' &&
        currentPath !== '/seller-register') ||
      currentPath === '/dashboard'

    const activeMode = getWorkspaceMode(currentUser)

    if (isSellerPath && activeMode !== ROLES.SELLER) {
      setWorkspaceMode(ROLES.SELLER)
    } else if (!isSellerPath && activeMode !== ROLES.BUYER) {
      setWorkspaceMode(ROLES.BUYER)
    }
  }

  // Store Registration for Buyer
  if (
    currentPath === '/seller/register' ||
    currentPath === '/register-store' ||
    currentPath === '/seller/store-register' ||
    currentPath === '/seller-register'
  ) {
    return <StoreRegisterPage />
  }

  if (
    currentPath === '/seller/products/create' ||
    currentPath === '/seller/product/create' ||
    currentPath.startsWith('/seller/product/edit') ||
    currentPath.startsWith('/seller/products/edit')
  ) {
    return <SellerCreateProductPage />
  }

  if (
    currentPath.startsWith('/seller/products/') &&
    currentPath !== '/seller/products' &&
    currentPath !== '/seller/products/create' &&
    !currentPath.startsWith('/seller/products/edit')
  ) {
    const productId = currentPath.replace('/seller/products/', '')
    return <ProductDetailPage productId={productId} />
  }

  if (
    currentPath === '/seller/orders' ||
    currentPath === '/seller/order-management'
  ) {
    return <SellerOrdersPage />
  }

  if (
    currentPath === '/seller/inventory' ||
    currentPath === '/seller/inventory-management' ||
    currentPath === '/seller/stock'
  ) {
    return <SellerInventoryPage />
  }

  if (
    currentPath === '/seller/products' ||
    currentPath === '/seller/product-list' ||
    currentPath === '/seller/products-management'
  ) {
    return <SellerProductsPage />
  }

  if (
    currentPath === '/seller/categories' ||
    currentPath === '/seller/category' ||
    currentPath === '/seller/category-management'
  ) {
    return <SellerCategoriesPage />
  }

  if (
    currentPath === '/seller/auctions' ||
    currentPath === '/seller/auction' ||
    currentPath === '/seller/auction-management' ||
    currentPath === '/seller/auctions-management'
  ) {
    return <SellerAuctionsPage />
  }

  if (
    currentPath === '/seller/promotions' ||
    currentPath === '/seller/vouchers' ||
    currentPath === '/seller/coupons' ||
    currentPath === '/seller/promotion-management'
  ) {
    return <SellerPromotionManagementPage />
  }

  if (
    currentPath === '/seller/wallet' ||
    currentPath === '/seller/wallets' ||
    currentPath === '/seller/revenue-wallet'
  ) {
    return <SellerWalletPage />
  }

  if (
    currentPath === '/seller' ||
    currentPath === '/seller/dashboard' ||
    currentPath === '/dashboard'
  ) {
    return <SellerDashboardPage />
  }

  if (currentPath === '/signup' || currentPath === '/register') {
    return <SignUpPage />
  }

  if (currentPath === '/forgot-password') {
    return <ForgotPasswordPage />
  }

  if (currentPath === '/reset-password') {
    return <ResetPasswordPage />
  }

  if (currentPath === '/verify-email') {
    return <VerifyEmailPage />
  }

  // Notification Center Route
  if (
    currentPath === '/notifications' ||
    currentPath === '/notification-center' ||
    currentPath === '/notification'
  ) {
    return <NotificationCenterPage />
  }

  // User Profile & Reputation Center Route
  if (
    currentPath === '/profile' ||
    currentPath === '/account' ||
    currentPath === '/user/profile'
  ) {
    return <UserProfilePage />
  }

  // Buyer Wallet Route
  if (
    currentPath === '/wallet' ||
    currentPath === '/wallets' ||
    currentPath === '/user/wallet' ||
    currentPath === '/my-wallet'
  ) {
    return <BuyerWalletPage />
  }

  // Wallet Top-up Result Route (VNPAY return / redirect)
  if (
    currentPath === '/wallet/top-up-result' ||
    currentPath === '/wallet/result' ||
    currentPath === '/wallet/payment/result' ||
    currentPath.startsWith('/wallet/top-up-result')
  ) {
    return <WalletTopUpResultPage />
  }

  // Live Auction Room Route
  if (currentPath.startsWith('/auctions/') && currentPath !== '/auctions') {
    const rawParam = currentPath.replace('/auctions/', '').replace(/\/+$/, '')
    let auctionId = rawParam
    try {
      auctionId = decodeURIComponent(rawParam)
    } catch {
      // keep raw param if malformed percent-encoding
    }
    return <LiveAuctionRoomPage auctionId={auctionId} />
  }

  // Auction Discovery Hub (/auctions)
  if (
    currentPath === '/auctions' ||
    currentPath === '/auction-discovery' ||
    currentPath === '/auctions-discovery'
  ) {
    return <AuctionDiscoveryPage />
  }

  // Live Auction Room Direct Route
  if (
    currentPath === '/live-auction' ||
    currentPath === '/live'
  ) {
    return <LiveAuctionRoomPage />
  }

  // Dedicated Commerce Checkout & Payment Flow
  if (
    currentPath === '/checkout' ||
    currentPath === '/commerce/checkout' ||
    currentPath === '/payment/qr'
  ) {
    return <CheckoutPage />
  }

  // Payment Result Route (VNPAY return / redirect)
  if (currentPath === '/payment/result' || currentPath.startsWith('/payment/result')) {
    return <PaymentResultPage />
  }

  // Shopping Cart & Escrow Checkout Route
  if (currentPath === '/cart') {
    return <ShoppingCartPage />
  }

  // Nexus Orders & Bids History Route
  if (
    currentPath === '/orders' ||
    currentPath === '/order' ||
    currentPath === '/orders/history' ||
    currentPath === '/bids' ||
    currentPath === '/collector/orders'
  ) {
    return <OrdersBidsHistoryPage />
  }

  // Order Detail & Shipment Tracking Route
  if (
    (currentPath.startsWith('/orders/') && currentPath !== '/orders') ||
    (currentPath.startsWith('/order/') && currentPath !== '/order')
  ) {
    const orderId = currentPath.replace(/^\/orders?\//, '')
    return <OrderDetailPage orderId={orderId} />
  }

  if (
    currentPath === '/order-tracking' ||
    currentPath === '/order-detail'
  ) {
    return <OrderDetailPage />
  }

  // Seller Store Front Route
  if (
    currentPath.startsWith('/stores/') ||
    currentPath.startsWith('/store/') ||
    currentPath.startsWith('/shop/') ||
    currentPath === '/stores' ||
    currentPath === '/store' ||
    currentPath === '/shop'
  ) {
    const storeId = currentPath.replace(/^\/(?:stores|store|shop)\/?/, '')
    return <SellerStorePage sellerId={storeId} />
  }

  // Product Detail Route
  if (currentPath.startsWith('/products/') && currentPath !== '/products') {
    const rawParam = currentPath.replace('/products/', '')
    const productId = extractProductId(rawParam)
    return <ProductDetailPage productId={productId} />
  }

  if (currentPath === '/product-detail') {
    return <ProductDetailPage />
  }

  // Convenient direct routes for Real Estate & Jobs
  if (currentPath === '/real-estate' || currentPath === '/bat-dong-san') {
    return <ProductDetailPage productId="bds-biet-thu-thao-dien-riverside" />
  }

  if (currentPath === '/jobs' || currentPath === '/viec-lam') {
    return <ProductDetailPage productId="job-senior-java-microservices-architect" />
  }

  // Login routes
  if (currentPath === '/login' || currentPath === '/signin') {
    return <LoginPage />
  }

  // Home / Landing Page Route
  if (currentPath === '/' || currentPath === '/home') {
    return <HomePage />
  }

  // Private Sales & Private Treaty Route
  if (currentPath === '/private-sales' || currentPath === '/private-treaty') {
    return <PrivateSalesPage />
  }

  // Canonical redirect: /marketplace -> /products
  if (currentPath === '/marketplace') {
    window.history.replaceState({}, '', '/products')
    return <ProductListPage />
  }

  // SEO Category Route: /danh-muc/:slug
  const categorySlugMatch = currentPath.match(/^\/danh-muc\/([^/]+)\/?$/)
  if (categorySlugMatch) {
    let decodedSlug = categorySlugMatch[1]
    try {
      decodedSlug = decodeURIComponent(categorySlugMatch[1])
    } catch {
      // keep raw slug if malformed percent-encoding
    }
    return <ProductListPage categorySlug={decodedSlug} />
  }

  // Product List / Catalog Route
  if (currentPath === '/products') {
    return <ProductListPage />
  }

  // Fallback for public / unmatched routes: render Home, never force login
  if (currentUser?.role === ROLES.ADMIN) {
    return (
      <AdminPortalShell activeNav="dashboard" currentUrl={`${currentPath}${routeSearch}`}>
        <AdminDashboard />
      </AdminPortalShell>
    )
  }
  if (currentUser?.role === ROLES.SELLER) {
    return <SellerDashboardPage />
  }
  return <HomePage />
}

  const appShell = (
    <>
      <ErrorBoundary
        variant="page"
        resetKey={`${routePath}:${isOffline ? 'offline' : 'online'}:${routeSearch}`}
        onReset={() => {
          setIsOffline(typeof navigator !== 'undefined' && navigator.onLine === false)
          setRouteSearch(typeof window !== 'undefined' ? window.location.search : '')
        }}
      >
        <Suspense fallback={<PageFallback routePath={routePath} />}>
          {renderCurrentRoute()}
        </Suspense>
      </ErrorBoundary>
      {currentUser &&
      !['/login', '/signin', '/signup', '/register', '/forgot-password', '/reset-password', '/verify-email'].includes(
        routePath.replace(/\/+$/, '') || '/'
      ) ? (
        <ErrorBoundary variant="widget" resetKey={routePath}>
          <Suspense fallback={null}>
            <ChatWidget />
          </Suspense>
        </ErrorBoundary>
      ) : shouldShowAiAssistant(routePath, currentUser, isOffline) ? (
        <ErrorBoundary variant="widget" resetKey="ai-assistant-widget">
          <Suspense fallback={null}>
            <AiShoppingAssistantWidget />
          </Suspense>
        </ErrorBoundary>
      ) : null}
    </>
  )

  if (currentUser) {
    return (
      <Suspense fallback={<PageFallback routePath={routePath} />}>
        <ChatProvider>{appShell}</ChatProvider>
      </Suspense>
    )
  }

  return appShell
}

export default App
