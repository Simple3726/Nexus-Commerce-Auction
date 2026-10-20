import { useState } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { OrderHeaderBar } from '../../components/orders/OrderHeaderBar';
import { ShipmentTrackingHero } from '../../components/orders/ShipmentTrackingHero';
import { OrderItemsCard } from '../../components/orders/OrderItemsCard';
import { OrderFinancialSummary } from '../../components/orders/OrderFinancialSummary';
import { DeliveryDestinationCard } from '../../components/orders/DeliveryDestinationCard';
import { CarrierSecurityCard } from '../../components/orders/CarrierSecurityCard';
import { SellerReviewCard } from '../../components/orders/SellerReviewCard';
import { ConsignmentBanner } from '../../components/orders/ConsignmentBanner';
import { mockOrderDetail } from '../../data/mockOrderDetail';

export const OrderDetailPage = ({ orderId }) => {
  const [order] = useState({
    ...mockOrderDetail,
    id: orderId || mockOrderDetail.id,
    orderNumber: orderId ? `#${orderId}` : mockOrderDetail.orderNumber,
  });

  return (
    <div className="bg-surface text-on-surface min-h-screen flex flex-col font-sans selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* Top Application Bar */}
      <CatalogHeader cartCount={2} />

      {/* Main Order Workspace Canvas */}
      <main className="flex-grow w-full max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10 py-8 space-y-8">
        {/* 1. Breadcrumbs & Order Header Bar */}
        <OrderHeaderBar order={order} />

        {/* 2. Hero Shipment Tracking Stepper & Carrier Telemetry Module */}
        <ShipmentTrackingHero order={order} />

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
      </main>

      {/* Master Auction House Footer */}
      <CatalogFooter />
    </div>
  );
};

export default OrderDetailPage;
