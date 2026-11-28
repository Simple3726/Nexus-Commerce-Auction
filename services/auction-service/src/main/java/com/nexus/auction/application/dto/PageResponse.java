package com.nexus.auction.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import java.util.List;
import org.springframework.data.domain.Page;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record PageResponse<T>(
        List<T> items,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean hasNext,
        @JsonInclude(JsonInclude.Include.NON_NULL)
        AdminAuctionSummaryDto summary
) {
    public PageResponse(
            List<T> items,
            int page,
            int size,
            long totalElements,
            int totalPages,
            boolean hasNext
    ) {
        this(items, page, size, totalElements, totalPages, hasNext, null);
    }

    public static <T> PageResponse<T> from(Page<T> p) {
        return from(p, null);
    }

    public static <T> PageResponse<T> from(Page<T> p, AdminAuctionSummaryDto summary) {
        return new PageResponse<>(
                p.getContent(),
                p.getNumber() + 1,
                p.getSize(),
                p.getTotalElements(),
                p.getTotalPages(),
                p.hasNext(),
                summary
        );
    }
}
