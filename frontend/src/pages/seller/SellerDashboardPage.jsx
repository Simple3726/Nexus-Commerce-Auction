import { useState } from 'react'
import SellerHeader from '../../components/layout/SellerHeader'
import SellerFooter from '../../components/layout/SellerFooter'
import WelcomeSection from '../../components/seller/dashboard/WelcomeSection'
import KpiSummaryGrid from '../../components/seller/dashboard/KpiSummaryGrid'
import RevenueAnalyticsCard from '../../components/seller/dashboard/RevenueAnalyticsCard'
import OrdersOverviewCard from '../../components/seller/dashboard/OrdersOverviewCard'
import TopProductsTable from '../../components/seller/dashboard/TopProductsTable'
import AuctionPerformanceCard from '../../components/seller/dashboard/AuctionPerformanceCard'
import OrdersAttentionCard from '../../components/seller/dashboard/OrdersAttentionCard'
import InventoryAlertsCard from '../../components/seller/dashboard/InventoryAlertsCard'
import RecentActivityFeed from '../../components/seller/dashboard/RecentActivityFeed'
import QuickActionsBar from '../../components/seller/dashboard/QuickActionsBar'
import { navigate } from '../../utils/navigation'
import { toSellerEditProductPath } from '../../utils/productSlug'

function SellerDashboardPage() {
  const [activeTab, setActiveTab] = useState('dashboard')
  const [toastMessage, setToastMessage] = useState(null)

  const showToast = (message) => {
    setToastMessage(message)
    setTimeout(() => {
      setToastMessage(null)
    }, 3500)
  }

  return (
    <div className="bg-[#FAF9F5] text-[#222222] antialiased min-h-screen flex flex-col font-sans">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#222222] text-white px-4 py-2.5 rounded-lg shadow-xl text-xs flex items-center gap-2 animate-bounce">
          <span className="w-2 h-2 rounded-full bg-[#E46E2E]"></span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Navigation */}
      <SellerHeader
        activeTab={activeTab}
        onTabChange={(tabId) => {
          setActiveTab(tabId)
          if (tabId === 'dashboard') {
            navigate('/seller')
          } else if (tabId === 'products') {
            navigate('/seller/products')
          } else if (tabId === 'categories') {
            navigate('/seller/categories')
          } else if (tabId === 'inventory') {
            navigate('/seller/inventory')
          } else if (tabId === 'orders') {
            navigate('/seller/orders')
          } else if (tabId === 'auctions') {
            navigate('/seller/auctions')
          }
        }}
      />

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-screen-2xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5 sm:space-y-6">
        {/* Welcome Section */}
        <WelcomeSection
          onAddProduct={() => navigate('/seller/product/create')}
          onCreateAuction={() => navigate('/seller/auctions')}
          onExportReport={() => showToast('Đang xuất báo cáo doanh thu hằng ngày...')}
        />

        {/* 6-Card KPI Summary */}
        <KpiSummaryGrid />

        {/* Section: Revenue & Orders Analytics */}
        <section
          className="grid grid-cols-1 lg:grid-cols-12 gap-6"
          data-purpose="charts-and-orders-analytics"
        >
          <RevenueAnalyticsCard />
          <OrdersOverviewCard
            onProcessOrders={() => navigate('/seller/orders')}
          />
        </section>

        {/* Section: Top Products & Auction Performance */}
        <section
          className="grid grid-cols-1 lg:grid-cols-12 gap-6"
          data-purpose="top-products-and-auctions"
        >
          <TopProductsTable
            onEditProduct={(p) => navigate(toSellerEditProductPath(p))}
            onAddProduct={() => navigate('/seller/product/create')}
          />
          <AuctionPerformanceCard
            onLaunchAuction={() => navigate('/seller/auctions')}
          />
        </section>

        {/* Section: Orders Attention & Operational Activity */}
        <section
          className="grid grid-cols-1 lg:grid-cols-12 gap-6"
          data-purpose="orders-attention-and-alerts"
        >
          <OrdersAttentionCard />
          <div className="lg:col-span-5 flex flex-col gap-6">
            <InventoryAlertsCard
              onRestock={(sku) => {
                showToast(`Đang mở kho để nhập thêm cho mã SKU: ${sku}`)
                navigate('/seller/inventory')
              }}
              onReorder={(sku) => {
                showToast(`Đang mở kho để đặt nhập lại cho mã SKU: ${sku}`)
                navigate('/seller/inventory')
              }}
            />
            <RecentActivityFeed />
          </div>
        </section>

        {/* Section: Seller Quick Actions Utility Bar */}
        <QuickActionsBar
          onAction={(actId) => {
            if (actId === 'add-product') {
              navigate('/seller/product/create')
            } else if (actId === 'inventory') {
              navigate('/seller/products')
            } else if (actId === 'orders') {
              navigate('/seller/orders')
            } else if (actId === 'auction') {
              navigate('/seller/auctions')
            } else {
              showToast('Đang chuyển hướng thao tác nhanh...')
            }
          }}
        />
      </main>

      {/* Main Footer */}
      <SellerFooter />
    </div>
  )
}

export default SellerDashboardPage
