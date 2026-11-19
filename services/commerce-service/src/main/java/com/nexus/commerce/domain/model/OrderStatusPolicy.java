package com.nexus.commerce.domain.model;

/**
 * Domain policy governing valid order status transitions for different actor roles.
 */
public final class OrderStatusPolicy {

    private OrderStatusPolicy() {
    }

    /**
     * Validates whether a seller is allowed to transition an order from currentStatus to targetStatus.
     * Rules:
     * - PAID -> CONFIRMED (Seller confirms order)
     * - PAID -> PROCESSING (Seller creates carrier waybill)
     * - PAID -> CANCELLED (Seller cancels order)
     * - CONFIRMED -> PROCESSING (Seller creates carrier waybill)
     * - CONFIRMED -> CANCELLED (Seller cancels order)
     */
    public static boolean canSellerTransition(OrderStatus currentStatus, OrderStatus targetStatus) {
        return canSellerTransition(currentStatus, targetStatus, false);
    }

    public static boolean canSellerTransition(OrderStatus currentStatus, OrderStatus targetStatus, boolean isCod) {
        if (currentStatus == null || targetStatus == null) {
            return false;
        }
        if (currentStatus == targetStatus) {
            return true;
        }
        if (isCod && currentStatus == OrderStatus.PENDING_PAYMENT) {
            return targetStatus == OrderStatus.CONFIRMED
                    || targetStatus == OrderStatus.PROCESSING
                    || targetStatus == OrderStatus.CANCELLED;
        }
        if (currentStatus == OrderStatus.PAID) {
            return targetStatus == OrderStatus.CONFIRMED
                    || targetStatus == OrderStatus.PROCESSING
                    || targetStatus == OrderStatus.CANCELLED;
        }
        if (currentStatus == OrderStatus.CONFIRMED) {
            return targetStatus == OrderStatus.PROCESSING
                    || targetStatus == OrderStatus.CANCELLED;
        }
        return false;
    }

    /**
     * Admin has full arbitration authority and can transition to any valid target status.
     */
    public static boolean canAdminTransition(OrderStatus currentStatus, OrderStatus targetStatus) {
        return targetStatus != null;
    }
}

