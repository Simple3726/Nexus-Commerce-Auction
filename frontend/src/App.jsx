import { useEffect, useState } from 'react'
import LoginPage from './pages/auth/LoginPage'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'
import VerifyEmailPage from './pages/auth/VerifyEmailPage'
import { ProductListPage } from './pages/catalog/ProductListPage'
import { ProductDetailPage } from './pages/catalog/ProductDetailPage'
import { ShoppingCartPage } from './pages/cart/ShoppingCartPage'
import { OrderDetailPage } from './pages/orders/OrderDetailPage'
import SellerDashboardPage from './pages/seller/SellerDashboardPage'
import { LiveAuctionRoomPage } from './pages/auction/LiveAuctionRoomPage'

function App() {
  const [currentPath, setCurrentPath] = useState(window.location.pathname)

  useEffect(() => {
    const handlePopState = () => setCurrentPath(window.location.pathname)
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  if (
    currentPath === '/seller' ||
    currentPath === '/seller/dashboard' ||
    currentPath === '/dashboard'
  ) {
    return <SellerDashboardPage />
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