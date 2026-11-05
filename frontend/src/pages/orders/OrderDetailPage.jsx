import { useState, useEffect } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { OrderHeaderBar } from '../../components/orders/OrderHeaderBar';
import { ShipmentTrackingTimeline } from '../../components/orders/ShipmentTrackingTimeline';
import { OrderItemsCard } from '../../components/orders/OrderItemsCard';
import { OrderFinancialSummary } from '../../components/orders/OrderFinancialSummary';
import { DeliveryDestinationCard } from '../../components/orders/DeliveryDestinationCard';
import { CarrierSecurityCard } from '../../components/orders/CarrierSecurityCard';
import { SellerReviewCard } from '../../components/orders/SellerReviewCard';
import { ConsignmentBanner } from '../../components/orders/ConsignmentBanner';
import { fetchOrderDetail } from '../../api/orders';

export const OrderDetailPage = ({ orderId }) => {
  const [orderState, setOrderState] = useState({
    order: null,
    loading: true,
    error: null,
  });

  useEffect(() => {
    let active = true;

    fetchOrderDetail(orderId)
      .then((res) => {
        if (active) {
          setOrderState({
            order: res,
            loading: false,
            error: null,
          });
        }
      })
      .catch((err) => {
        if (active) {
          setOrderState({
            order: null,
            loading: false,
            error: err?.message || 'Không thể tải chi tiết đơn hàng.',
          });
        }
      });

    return () => {
      active = false;
    };
  }, [orderId]);

  const { order, loading, error } = orderState;

  return (
    <div className="bg-surface text-on-surface min-h-screen flex flex-col font-sans selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* Top Application Bar */}
      <CatalogHeader cartCount={0} />

      {/* Main Order Workspace Canvas */}
      <main className="flex-grow w-full max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10 py-8 space-y-8">
        {loading ? (
          <div className="space-y-6 animate-pulse">
            <div className="h-10 bg-neutral-200 rounded-xl w-1/3" />
            <div className="h-48 bg-neutral-200 rounded-2xl w-full" />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 h-96 bg-neutral-200 rounded-2xl" />
              <div className="lg:col-span-5 h-96 bg-neutral-200 rounded-2xl" />
            </div>
          </div>
        ) : error || !order ? (
          <div className="bg-white rounded-2xl border border-neutral-200 p-12 text-center shadow-sm space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-3xl">error_outline</span>
            </div>
            <h2 className="text-lg font-bold text-neutral-900">Không tìm thấy đơn hàng</h2>
            <p className="text-xs text-neutral-500 leading-relaxed">
              {error || 'Đơn hàng không tồn tại hoặc bạn không có quyền xem thông tin đơn hàng này.'}
            </p>
            <div className="pt-2">
              <a
                href="/orders"
                onClick={(e) => {
                  e.preventDefault();
                  if (window.nexusNavigate) window.nexusNavigate('/orders');
                  else window.location.assign('/orders');
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E46E2E] text-white text-xs font-semibold hover:bg-[#d05c1e] transition-colors"
              >
                <span>Về danh sách đơn hàng</span>
              </a>
            </div>
          </div>
        ) : (
          <>
            {/* 1. Breadcrumbs & Order Header Bar */}
            <OrderHeaderBar order={order} />

            {/* 2. Hero GHN Shipment Tracking Stepper & Carrier Telemetry Module */}
            <ShipmentTrackingTimeline orderId={order.id || order.orderId} order={order} />

            {/* 3. Two-Column Split Details (7 cols : 5 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Purchased Lots & Financial Custody Breakdown */}
              <div className="lg:col-span-7 space-y-6">
                <OrderItemsCard items={order.items} />
                <OrderFinancialSummary financials={order.financials} />
              </div>

              {/* Right Column: Destination, Carrier Security & Seller Evaluation */}
              <div className="lg:col-span-5 space-y-6">
                <DeliveryDestinationCard destination={order.destination} />
                <CarrierSecurityCard carrier={order.carrier} />
                <SellerReviewCard sellerReview={order.sellerReview} />
              </div>
            </div>

            {/* 4. Bottom Curated Consignment Portal CTA */}
            <ConsignmentBanner />
          </>
        )}
      </main>

      {/* Master Auction House Footer */}
      <CatalogFooter />
    </div>
  );
};

export default OrderDetailPage;
