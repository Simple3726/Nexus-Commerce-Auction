import { useEffect, useState, useCallback } from 'react'
import LoginPage from './pages/auth/LoginPage'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'
import VerifyEmailPage from './pages/auth/VerifyEmailPage'
import SignUpPage from './pages/auth/SignUpPage'
import { ProductListPage } from './pages/catalog/ProductListPage'
import { ProductDetailPage } from './pages/catalog/ProductDetailPage'
import { ShoppingCartPage } from './pages/cart/ShoppingCartPage'
import { OrderDetailPage } from './pages/orders/OrderDetailPage'
import SellerDashboardPage from './pages/seller/SellerDashboardPage'
import SellerCreateProductPage from './pages/seller/SellerCreateProductPage'
import { LiveAuctionRoomPage } from './pages/auction/LiveAuctionRoomPage'
import AdminUserManagementPage from './pages/admin/AdminUserManagementPage'
import AdminUserDetailPage from './pages/admin/AdminUserDetailPage'
import AdminProductManagementPage from './pages/admin/AdminProductManagementPage'
import AdminAuctionManagementPage from './pages/admin/AdminAuctionManagementPage'
import AdminCategoryManagementPage from './pages/admin/AdminCategoryManagementPage'
import AdminPromotionManagementPage from './pages/admin/AdminPromotionManagementPage'
import AdminRoleManagementPage from './pages/admin/AdminRoleManagementPage'
import { UserProfilePage } from './pages/profile/UserProfilePage'

function App() {
  const [currentPath, setCurrentPath] = useState(window.location.pathname)

  const navigate = useCallback((path) => {
    const targetPath = path.split('?')[0].split('#')[0]
    const currentFull = window.location.pathname + window.location.search + window.location.hash
    if (path !== currentFull) {
      window.history.pushState({}, '', path)
      setCurrentPath(targetPath)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [])

  useEffect(() => {
    window.nexusNavigate = navigate
    const handlePopState = () => setCurrentPath(window.location.pathname)
    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener('popstate', handlePopState)
      delete window.nexusNavigate
    }
  }, [navigate])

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
    currentPath === '/admin/users' ||
    currentPath === '/admin/user-management' ||
    currentPath === '/admin'
  ) {
    return <AdminUserManagementPage />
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

  if (currentPath === '/seller/products/create') {
    window.history.replaceState({}, '', '/seller/product/create')
    return <SellerCreateProductPage />
  }

  if (currentPath === '/seller/product/create') {
    return <SellerCreateProductPage />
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

  // Order Detail & Shipment Tracking Route
  if (currentPath.startsWith('/orders/') && currentPath !== '/orders') {
    const orderId = currentPath.replace('/orders/', '')
    return <OrderDetailPage orderId={orderId} />
  }

  if (
    currentPath === '/orders' ||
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

  // Product List / Catalog Route
  if (
    currentPath === '/products' ||
    currentPath === '/' ||
    currentPath === '/marketplace'
  ) {
    return <ProductListPage />
  }

  return <LoginPage />
}

export default App