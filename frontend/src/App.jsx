import { useEffect, useState, useCallback, lazy, Suspense } from 'react'
import { getAuthUser, checkRouteAccess, ROLES, getWorkspaceMode, setWorkspaceMode } from './utils/auth'
import { extractProductId } from './utils/productSlug'
import { ChatProvider } from './context/ChatContext'

// Helper for named export components
const lazyNamed = (factory, name) =>
  lazy(() => factory().then((module) => ({ default: module[name] || module.default })))

const ChatWidget = lazyNamed(() => import('./components/chat/ChatWidget'), 'ChatWidget')

// Home & Private Sales (Lazy loaded)
const HomePage = lazyNamed(() => import('./pages/home/HomePage'), 'HomePage')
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
const NotificationCenterPage = lazy(() => import('./pages/notifications/NotificationCenterPage'))

// Loading Fallback Component
function PageFallback() {
  return (
    <div className="min-h-screen bg-[#FDFBF7] flex flex-col items-center justify-center p-6 text-neutral-800">
      <div className="relative flex items-center justify-center mb-4">
        <div className="w-12 h-12 rounded-full border-4 border-[#DDD8CE] border-t-[#E46E2E] animate-spin" />
        <span className="absolute font-bold text-xs tracking-wider text-[#E46E2E]">N</span>
      </div>
      <p className="text-sm font-medium text-neutral-500 animate-pulse tracking-wide">
        Đang tải...
      </p>
    </div>
  )
}

function App() {
  const [routePath, setRoutePath] = useState(window.location.pathname)
  const [currentUser, setCurrentUser] = useState(() => getAuthUser())

  const navigate = useCallback((path) => {
    const targetPath = path.split('?')[0].split('#')[0]
    const currentFull = window.location.pathname + window.location.search + window.location.hash
    if (path !== currentFull) {
      window.history.pushState({}, '', path)
      window.dispatchEvent(new PopStateEvent('popstate'))
    }
    setRoutePath(targetPath)
    setCurrentUser(getAuthUser())
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  useEffect(() => {
    window.nexusNavigate = navigate
    const handlePopState = () => {
      setRoutePath(window.location.pathname)
      setCurrentUser(getAuthUser())
    }
    const handleAuthChange = () => {
      const nextUser = getAuthUser();
      setCurrentUser((prevUser) => {
        if (!prevUser && !nextUser) return prevUser;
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
          return prevUser;
        }
        return nextUser;
      });
    };

    window.addEventListener('popstate', handlePopState)
    window.addEventListener('nexus_user_updated', handleAuthChange)
    window.addEventListener('nexus_auth_changed', handleAuthChange)
    window.addEventListener('nexus_workspace_mode_changed', handleAuthChange)

    return () => {
      window.removeEventListener('popstate', handlePopState)
      window.removeEventListener('nexus_user_updated', handleAuthChange)
      window.removeEventListener('nexus_auth_changed', handleAuthChange)
      window.removeEventListener('nexus_workspace_mode_changed', handleAuthChange)
      delete window.nexusNavigate
    }
  }, [navigate])

  const renderCurrentRoute = () => {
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

  // Admin Portal Routes
  if (currentPath.startsWith('/admin/users/') && currentPath !== '/admin/users') {
    const userId = currentPath.replace('/admin/users/', '')
    return <AdminUserDetailPage userId={userId} />
  }

  if (currentPath === '/admin/user-detail') {
    return <AdminUserDetailPage />
  }

  if (
    currentPath === '/admin/products' ||
    currentPath === '/admin/product-management'
  ) {
    return <AdminProductManagementPage />
  }

  if (
    currentPath === '/admin/transactions' ||
    currentPath === '/admin/transaction' ||
    currentPath === '/admin/escrow'
  ) {
    return <AdminTransactionPage />
  }

  if (
    currentPath === '/admin/commerce' ||
    currentPath === '/admin/commerce-hub'
  ) {
    return <AdminCommercePage />
  }

  if (
    currentPath === '/admin/orders' ||
    currentPath === '/admin/order-management'
  ) {
    return <AdminOrderManagementPage />
  }

  if (
    currentPath === '/admin' ||
    currentPath === '/admin/dashboard' ||
    currentPath === '/admin/overview'
  ) {
    return <AdminDashboard />
  }

  if (
    currentPath === '/admin/users' ||
    currentPath === '/admin/user-management'
  ) {
    return <AdminUserManagementPage />
  }

  if (
    currentPath === '/admin/store-approvals' ||
    currentPath === '/admin/store-registrations'
  ) {
    return <AdminStoreApprovalsPage />
  }

  if (
    currentPath === '/admin/auctions' ||
    currentPath === '/admin/auction-management'
  ) {
    return <AdminAuctionManagementPage />
  }

  if (
    currentPath === '/admin/categories' ||
    currentPath === '/admin/category-management'
  ) {
    return <AdminCategoryManagementPage />
  }

  if (
    currentPath === '/admin/promotions' ||
    currentPath === '/admin/promotion-management'
  ) {
    return <AdminPromotionManagementPage />
  }

  if (
    currentPath === '/admin/roles' ||
    currentPath === '/admin/role-management'
  ) {
    return <AdminRoleManagementPage />
  }

  if (
    currentPath === '/admin/disputes' ||
    currentPath === '/admin/dispute-management'
  ) {
    return <AdminDisputeManagementPage />
  }

  if (
    currentPath === '/admin/audit-logs' ||
    currentPath === '/admin/audit'
  ) {
    return <AdminAuditLogsPage />
  }

  if (
    currentPath === '/admin/event-logs' ||
    currentPath === '/admin/events'
  ) {
    return <AdminEventLogsPage />
  }

  if (
    currentPath === '/admin/tickets/create' ||
    currentPath === '/admin/tickets/new'
  ) {
    return <AdminCreateTicketPage />
  }

  if (
    currentPath === '/support/create' ||
    currentPath === '/support/new' ||
    currentPath === '/support/tickets/create'
  ) {
    return <CustomerSupportCreatePage />
  }

  if (
    currentPath.startsWith('/admin/tickets/') &&
    currentPath !== '/admin/tickets'
  ) {
    const ticketId = currentPath.replace('/admin/tickets/', '')
    return <AdminTicketDetailPage ticketId={ticketId} />
  }

  if (
    currentPath.startsWith('/support/tickets/') &&
    currentPath !== '/support/tickets'
  ) {
    const ticketId = currentPath.replace('/support/tickets/', '')
    if (currentUser?.role === ROLES.ADMIN) {
      return <AdminTicketDetailPage ticketId={ticketId} />
    }
    return <CustomerSupportCreatePage initialTicketId={ticketId} />
  }

  if (
    currentPath === '/admin/ticket-detail' ||
    currentPath === '/support/ticket-detail'
  ) {
    return <AdminTicketDetailPage />
  }

  if (
    currentPath === '/admin/tickets' ||
    (currentPath === '/support/tickets' && currentUser?.role === ROLES.ADMIN) ||
    (currentPath === '/support' && currentUser?.role === ROLES.ADMIN)
  ) {
    return <AdminTicketListPage />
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
    const auctionId = currentPath.replace('/auctions/', '')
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

  // Product List / Catalog Route
  if (currentPath === '/products') {
    return <ProductListPage />
  }

  // Fallback for public / unmatched routes: render Home, never force login
  if (currentUser?.role === ROLES.ADMIN) {
    return <AdminDashboard />
  }
  if (currentUser?.role === ROLES.SELLER) {
    return <SellerDashboardPage />
  }
  return <HomePage />
}

  return (
    <ChatProvider>
      <Suspense fallback={<PageFallback />}>
        {renderCurrentRoute()}
      </Suspense>
      {currentUser ? (
        <Suspense fallback={null}>
          <ChatWidget />
        </Suspense>
      ) : null}
    </ChatProvider>
  )
}

export default App