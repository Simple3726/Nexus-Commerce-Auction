package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.user.application.dto.AdminAuctionWalletEntry;
import com.nexus.user.infrastructure.persistence.WalletTransactionJpaRepository;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/admin/auction-wallet")
public class AdminAuctionWalletController {
    private final WalletTransactionJpaRepository transactions;

    @GetMapping("/{auctionId}")
    public ApiResponse<List<AdminAuctionWalletEntry>> list(@PathVariable UUID auctionId) {
        return ApiResponse.ok(transactions.findAuctionWalletEntries(auctionId.toString()),
                MDC.get(TraceIdFilter.MDC_KEY));
    }
}
