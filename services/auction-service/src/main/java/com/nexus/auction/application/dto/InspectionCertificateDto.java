package com.nexus.auction.application.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.nexus.auction.domain.model.AuctionCertificate;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.Collections;
import java.util.List;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
@JsonInclude(JsonInclude.Include.NON_NULL)
public record InspectionCertificateDto(
        @Size(max = 100, message = "certificateCode tối đa 100 ký tự")
        @JsonAlias({"certificateCode", "certificate_code", "code"})
        String certificateCode,

        @Size(max = 255, message = "inspector tối đa 255 ký tự")
        @JsonAlias({"inspector", "inspectorName", "inspector_name"})
        String inspector,

        @JsonAlias({"inspectionDate", "inspection_date", "issuedAt", "issued_at"})
        LocalDate inspectionDate,

        @Size(max = 100, message = "statusBadge tối đa 100 ký tự")
        @JsonAlias({"statusBadge", "status_badge", "status"})
        String statusBadge,

        @Size(max = 5000, message = "summary tối đa 5000 ký tự")
        @JsonAlias({"summary", "conclusion"})
        String summary,

        @Size(max = 50, message = "findings tối đa 50 mục")
        @JsonAlias({"findings"})
        List<@Valid FindingItemDto> findings
) {
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record FindingItemDto(
            @NotBlank(message = "label không được để trống")
            @Size(max = 100, message = "label tối đa 100 ký tự")
            @JsonAlias({"label", "name", "key"})
            String label,

            @NotBlank(message = "value không được để trống")
            @Size(max = 1000, message = "value tối đa 1000 ký tự")
            @JsonAlias({"value", "val", "detail", "description"})
            String value
    ) {
        public static FindingItemDto fromDomain(AuctionCertificate.FindingItem item) {
            if (item == null) return null;
            return new FindingItemDto(item.label(), item.value());
        }

        public AuctionCertificate.FindingItem toDomain() {
            return new AuctionCertificate.FindingItem(label, value);
        }
    }

    public boolean isEmpty() {
        return (certificateCode == null || certificateCode.isBlank())
                && (inspector == null || inspector.isBlank())
                && inspectionDate == null
                && (statusBadge == null || statusBadge.isBlank())
                && (summary == null || summary.isBlank())
                && (findings == null || findings.isEmpty());
    }

    public AuctionCertificate toDomain() {
        if (isEmpty()) {
            return null;
        }
        List<AuctionCertificate.FindingItem> domainFindings = findings != null
                ? findings.stream()
                        .filter(f -> f != null && f.label() != null && f.value() != null)
                        .map(FindingItemDto::toDomain)
                        .toList()
                : Collections.emptyList();
        return new AuctionCertificate(
                certificateCode != null ? certificateCode.trim() : null,
                inspector != null ? inspector.trim() : null,
                inspectionDate,
                statusBadge != null ? statusBadge.trim() : null,
                summary != null ? summary.trim() : null,
                domainFindings
        );
    }

    public static InspectionCertificateDto fromDomain(AuctionCertificate domain) {
        if (domain == null || domain.isEmpty()) {
            return null;
        }
        List<FindingItemDto> findingDtos = domain.findings() != null
                ? domain.findings().stream().map(FindingItemDto::fromDomain).toList()
                : Collections.emptyList();
        return new InspectionCertificateDto(
                domain.certificateCode(),
                domain.inspector(),
                domain.inspectionDate(),
                domain.statusBadge(),
                domain.summary(),
                findingDtos
        );
    }
}
