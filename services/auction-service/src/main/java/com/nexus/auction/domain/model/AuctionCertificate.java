package com.nexus.auction.domain.model;

import java.time.LocalDate;
import java.util.Collections;
import java.util.List;

/**
 * Domain Value Object đại diện cho Chứng chỉ kiểm định của phiên đấu giá.
 * Thuộc phạm vi Domain Model, độc lập hoàn toàn với Framework/JPA.
 */
public record AuctionCertificate(
        String certificateCode,
        String inspector,
        LocalDate inspectionDate,
        String statusBadge,
        String summary,
        List<FindingItem> findings
) {
    public record FindingItem(String label, String value) {
        public FindingItem {
            if (label != null) {
                label = label.trim();
            }
            if (value != null) {
                value = value.trim();
            }
        }
    }

    public AuctionCertificate {
        if (certificateCode != null) {
            certificateCode = certificateCode.trim();
        }
        if (inspector != null) {
            inspector = inspector.trim();
        }
        if (statusBadge != null) {
            statusBadge = statusBadge.trim();
        }
        if (summary != null) {
            summary = summary.trim();
        }
        findings = findings != null ? List.copyOf(findings) : Collections.emptyList();
    }

    public boolean isEmpty() {
        return (certificateCode == null || certificateCode.isBlank())
                && (inspector == null || inspector.isBlank())
                && inspectionDate == null
                && (statusBadge == null || statusBadge.isBlank())
                && (summary == null || summary.isBlank())
                && (findings == null || findings.isEmpty());
    }

    /**
     * Hỗ trợ cập nhật từng phần (partial update):
     * Giữ nguyên các trường hiện tại nếu giá trị trong update là null/empty.
     */
    public AuctionCertificate merge(AuctionCertificate update) {
        if (update == null) {
            return this;
        }
        String mergedCode = (update.certificateCode() != null && !update.certificateCode().isBlank())
                ? update.certificateCode() : this.certificateCode;
        String mergedInspector = (update.inspector() != null && !update.inspector().isBlank())
                ? update.inspector() : this.inspector;
        LocalDate mergedDate = update.inspectionDate() != null
                ? update.inspectionDate() : this.inspectionDate;
        String mergedBadge = (update.statusBadge() != null && !update.statusBadge().isBlank())
                ? update.statusBadge() : this.statusBadge;
        String mergedSummary = (update.summary() != null && !update.summary().isBlank())
                ? update.summary() : this.summary;
        List<FindingItem> mergedFindings = (update.findings() != null && !update.findings().isEmpty())
                ? update.findings() : this.findings;

        return new AuctionCertificate(mergedCode, mergedInspector, mergedDate, mergedBadge, mergedSummary, mergedFindings);
    }
}
