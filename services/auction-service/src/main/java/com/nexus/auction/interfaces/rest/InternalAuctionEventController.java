package com.nexus.auction.interfaces.rest;

import com.nexus.auction.application.port.out.AuctionDepositRepository;
import com.nexus.auction.application.service.AuctionInboxEventService;
import com.nexus.auction.domain.model.AuctionDeposit;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.infrastructure.persistence.repository.AuctionJpaRepository;
import com.nexus.auction.infrastructure.persistence.repository.BidJpaRepository;
import com.nexus.auction.interfaces.rest.dto.InternalEventRequest;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Internal REST Controller nhận các sự kiện miền từ {@code commerce-service} và {@code catalog-service}
 * (Transactional Outbox -> Inbox Pattern) và cung cấp thông tin cọc đấu giá nội bộ.
 */
@RestController
@RequestMapping("/api/v1/internal")
public class InternalAuctionEventController {

    private final AuctionInboxEventService inboxEventService;
    private final String internalApiToken;
    private final AuctionDepositRepository depositRepository;

    @Autowired(required = false)
    private AuctionJpaRepository auctionJpaRepository;

    @Autowired(required = false)
    private BidJpaRepository bidJpaRepository;

    @Autowired
    public InternalAuctionEventController(
            AuctionInboxEventService inboxEventService,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalApiToken,
            @Autowired(required = false) AuctionDepositRepository depositRepository
    ) {
        this.inboxEventService = inboxEventService;
        this.internalApiToken = internalApiToken;
        this.depositRepository = depositRepository;
    }

    public InternalAuctionEventController(
            AuctionInboxEventService inboxEventService,
            String internalApiToken
    ) {
        this(inboxEventService, internalApiToken, null);
    }

    @PostMapping("/events")
    public ResponseEntity<Map<String, Object>> ingestEvent(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @Valid @RequestBody InternalEventRequest request
    ) {
        if (token == null || !token.equals(internalApiToken)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of(
                            "status", "UNAUTHORIZED",
                            "message", "Invalid or missing X-Internal-Token"
                    ));
        }

        boolean processedNow = inboxEventService.processEvent(request);
        return ResponseEntity.ok(Map.of(
                "status", processedNow ? "PROCESSED" : "ALREADY_PROCESSED",
                "eventId", request.eventId()
        ));
    }

    @GetMapping("/auctions/{auctionId}/deposits/{bidderId}")
    public ResponseEntity<Map<String, Object>> getBidderDeposit(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable UUID auctionId,
            @PathVariable UUID bidderId
    ) {
        if (token == null || !token.equals(internalApiToken)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of(
                            "status", "UNAUTHORIZED",
                            "message", "Invalid or missing X-Internal-Token"
                    ));
        }

        if (depositRepository == null) {
            return ResponseEntity.ok(Map.of(
                    "found", false,
                    "status", "NONE",
                    "amount", BigDecimal.ZERO
            ));
        }

        Optional<AuctionDeposit> opt = depositRepository.findByAuctionIdAndBidderId(auctionId, bidderId);
        if (opt.isEmpty()) {
            return ResponseEntity.ok(Map.of(
                    "found", false,
                    "status", "NONE",
                    "amount", BigDecimal.ZERO
            ));
        }

        AuctionDeposit dep = opt.get();
        return ResponseEntity.ok(Map.of(
                "found", true,
                "depositId", dep.getId().toString(),
                "auctionId", dep.getAuctionId().toString(),
                "bidderId", dep.getBidderId().toString(),
                "status", dep.getStatus().name(),
                "amount", dep.getAmount()
        ));
    }

    @GetMapping("/users/{userId}/auction-stats")
    public ResponseEntity<Map<String, Object>> getUserAuctionStats(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable UUID userId
    ) {
        if (token == null || !token.equals(internalApiToken)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of(
                            "status", "UNAUTHORIZED",
                            "message", "Invalid or missing X-Internal-Token"
                    ));
        }

        long auctionsWon = auctionJpaRepository != null
                ? auctionJpaRepository.countByWinnerIdAndStatusIn(
                        userId,
                        List.of(AuctionStatus.SETTLED, AuctionStatus.COMPLETED))
                : 0L;
        long totalAuctionsJoined = bidJpaRepository != null
                ? bidJpaRepository.countDistinctAuctionsByBidderId(userId)
                : 0L;

        return ResponseEntity.ok(Map.of(
                "userId", userId.toString(),
                "auctionsWon", auctionsWon,
                "totalAuctionsJoined", totalAuctionsJoined
        ));
    }
}
