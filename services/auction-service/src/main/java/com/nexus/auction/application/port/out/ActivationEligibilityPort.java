package com.nexus.auction.application.port.out;

import com.nexus.auction.domain.model.Auction;

/**
 * Port kiểm tra tính hợp lệ (Eligibility) của SKU và Seller ngay trước thời điểm kích hoạt phiên (SRS 3.5.1.5 / BR-06).
 */
@FunctionalInterface
public interface ActivationEligibilityPort {

    EligibilityResult checkEligibility(Auction auction);

    record EligibilityResult(boolean eligible, String reason) {
        public static EligibilityResult ok() {
            return new EligibilityResult(true, null);
        }

        public static EligibilityResult ineligible(String reason) {
            return new EligibilityResult(false, reason);
        }
    }
}
