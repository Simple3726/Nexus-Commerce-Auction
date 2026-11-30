package com.nexus.auction.interfaces.rest;

import com.nexus.auction.application.dto.BidHistoryItemResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.port.out.AuctionTimelineRepository;
import com.nexus.auction.application.service.AdminAuctionDossierService;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import java.util.List;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/auctions/{id}")
public class AdminAuctionDossierController {
    private final AdminAuctionDossierService dossier;

    public AdminAuctionDossierController(AdminAuctionDossierService dossier) {
        this.dossier = dossier;
    }

    @GetMapping
    public ApiResponse<AdminAuctionDossierService.Dossier> detail(@PathVariable UUID id) {
        return ApiResponse.ok(dossier.get(id), traceId());
    }

    @GetMapping("/bids")
    public ApiResponse<PageResponse<BidHistoryItemResponse>> bids(
            @PathVariable UUID id, @RequestParam(defaultValue = "0") int page) {
        return ApiResponse.ok(dossier.bids(id, PageRequest.of(Math.max(0, page), 20)), traceId());
    }

    @GetMapping("/deposits")
    public ApiResponse<List<AdminAuctionDossierService.DepositEntry>> deposits(@PathVariable UUID id) {
        return ApiResponse.ok(dossier.deposits(id), traceId());
    }

    @GetMapping("/timeline")
    public ApiResponse<PageResponse<AuctionTimelineRepository.Entry>> timeline(
            @PathVariable UUID id, @RequestParam(required = false) String type,
            @RequestParam(defaultValue = "0") int page) {
        return ApiResponse.ok(dossier.timeline(id, type, PageRequest.of(Math.max(0, page), 20)), traceId());
    }

    private static String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
