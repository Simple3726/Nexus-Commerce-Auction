import { useEffect, useState, useCallback, lazy, Suspense } from 'react'
import LoginPage from './pages/auth/LoginPage'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'
import VerifyEmailPage from './pages/auth/VerifyEmailPage'
import SignUpPage from './pages/auth/SignUpPage'
import { ProductListPage } from './pages/catalog/ProductListPage'
import { HomePage } from './pages/home/HomePage'
import { PrivateSalesPage } from './pages/privatesales/PrivateSalesPage'
import { ProductDetailPage } from './pages/catalog/ProductDetailPage'
import { ShoppingCartPage } from './pages/cart/ShoppingCartPage'
import { OrderDetailPage } from './pages/orders/OrderDetailPage'
import { OrdersBidsHistoryPage } from './pages/orders/OrdersBidsHistoryPage'
import SellerDashboardPage from './pages/seller/SellerDashboardPage'
import SellerCreateProductPage from './pages/seller/SellerCreateProductPage'
import SellerOrdersPage from './pages/seller/SellerOrdersPage'
import SellerProductsPageSkeleton from './components/seller/products/SellerProductsSkeleton'
const SellerProductsPage = lazy(() => import('./pages/seller/SellerProductsPage'))
import SellerInventoryPage from './pages/seller/SellerInventoryPage'
import SellerAuctionsPage from './pages/seller/SellerAuctionsPage'
import { SellerCategoriesPage } from './pages/seller/SellerCategoriesPage'
import { LiveAuctionRoomPage } from './pages/auction/LiveAuctionRoomPage'
import AdminUserManagementPage from './pages/admin/AdminUserManagementPage'
import AdminUserDetailPage from './pages/admin/AdminUserDetailPage'
import AdminProductManagementPage from './pages/admin/AdminProductManagementPage'
import AdminOrderManagementPage from './pages/admin/AdminOrderManagementPage'
import AdminAuctionManagementPage from './pages/admin/AdminAuctionManagementPage'
import AdminCategoryManagementPage from './pages/admin/AdminCategoryManagementPage'
import AdminPromotionManagementPage from './pages/admin/AdminPromotionManagementPage'
import AdminRoleManagementPage from './pages/admin/AdminRoleManagementPage'
import AdminDisputeManagementPage from './pages/admin/AdminDisputeManagementPage'
import AdminAuditLogsPage from './pages/admin/AdminAuditLogsPage'
import AdminEventLogsPage from './pages/admin/AdminEventLogsPage'
import { UserProfilePage } from './pages/profile/UserProfilePage'
import AdminCreateTicketPage from './pages/admin/AdminCreateTicketPage'
import AdminTicketListPage from './pages/admin/AdminTicketListPage'
import AdminTicketDetailPage from './pages/admin/AdminTicketDetailPage'
import AccessDeniedPage from './pages/auth/AccessDeniedPage'
import { getAuthUser, checkRouteAccess } from './utils/auth'

function App() {
  const [routePath, setRoutePath] = useState(window.location.pathname)
  const [currentUser, setCurrentUser] = useState(() => getAuthUser())

  const navigate = useCallback((path) => {
    const targetPath = path.split('?')[0].split('#')[0]
    const currentFull = window.location.pathname + window.location.search + window.location.hash
    if (path !== currentFull) {
      window.history.pushState({}, '', path)
      setRoutePath(targetPath)
      setCurrentUser(getAuthUser())
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [])

  useEffect(() => {
    window.nexusNavigate = navigate
    const handlePopState = () => {
      setRoutePath(window.location.pathname)
      setCurrentUser(getAuthUser())
    }
    const handleAuthChange = () => {
      setCurrentUser(getAuthUser())
    }

    window.addEventListener('popstate', handlePopState)
    window.addEventListener('nexus_user_updated', handleAuthChange)
    window.addEventListener('nexus_auth_changed', handleAuthChange)

    return () => {
      window.removeEventListener('popstate', handlePopState)
      window.removeEventListener('nexus_user_updated', handleAuthChange)
      window.removeEventListener('nexus_auth_changed', handleAuthChange)
      delete window.nexusNavigate
    }
  }, [navigate])

  // =========================================================================
  // RBAC ROUTE GUARD (SRS 3.1.1, 3.1.2)
  // Enforce role-based page protection across Admin, Seller, Buyer, and Guest
  // =========================================================================

  // When url is /login or /signin, always stay on LoginPage without redirecting away
  if (routePath === '/login' || routePath === '/signin') {
    return <LoginPage />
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

  const currentPath =
    !access.allowed && access.reason === 'ALREADY_AUTHENTICATED' && access.redirectTo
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
    currentPath === '/admin/orders' ||
    currentPath === '/admin/order-management'
  ) {
    return <AdminOrderManagementPage />
  }

  if (
    currentPath === '/admin/users' ||
    currentPath === '/admin/user-management' ||
    currentPath === '/admin'
  ) {
    return <AdminUserManagementPage />
  }

  if (currentPath === '/seller/products/create') {
    window.history.replaceState({}, '', '/seller/product/create')
    return <SellerCreateProductPage />
  }

  if (currentPath === '/seller/product/create') {
    return <SellerCreateProductPage />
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
    return <AdminTicketDetailPage ticketId={ticketId} />
  }

  if (
    currentPath === '/admin/ticket-detail' ||
    currentPath === '/support/ticket-detail'
  ) {
    return <AdminTicketDetailPage />
  }

  if (
    currentPath === '/support/tickets' ||
    currentPath === '/support' ||
    currentPath === '/admin/tickets'
  ) {
    return <AdminTicketListPage />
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
    return (
      <Suspense fallback={<SellerProductsPageSkeleton />}>
        <SellerProductsPage />
      </Suspense>
    )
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
    currentPath === '/seller' ||
    currentPath === '/seller/dashboard' ||
    currentPath === '/seller/products' ||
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

  // User Profile & Reputation Center Route
  if (
    currentPath === '/profile' ||
    currentPath === '/account' ||
    currentPath === '/user/profile'
  ) {
    return <UserProfilePage />
  }

  // Live Auction Room Route
  if (currentPath.startsWith('/auctions/') && currentPath !== '/auctions') {
    const auctionId = currentPath.replace('/auctions/', '')
    return <LiveAuctionRoomPage auctionId={auctionId} />
  }

  if (
    currentPath === '/auctions' ||
    currentPath === '/live-auction' ||
    currentPath === '/live'
  ) {
    return <LiveAuctionRoomPage />
  }

  // Shopping Cart & Escrow Checkout Route
  if (currentPath === '/cart' || currentPath === '/checkout') {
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

  // Product Detail Route
  if (currentPath.startsWith('/products/') && currentPath !== '/products') {
    const productId = currentPath.replace('/products/', '')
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

  return <LoginPage />
}

export default App