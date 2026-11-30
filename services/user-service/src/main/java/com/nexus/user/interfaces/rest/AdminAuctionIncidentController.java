package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.request.AuctionIncidentRequest;
import com.nexus.user.application.dto.response.TicketResponse;
import com.nexus.user.application.port.AdminAuctionReferencePort;
import com.nexus.user.application.service.SupportTicketService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClientException;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/admin/tickets/auction-incidents/{auctionId}")
public class AdminAuctionIncidentController {
    private final SupportTicketService tickets;
    private final AdminAuctionReferencePort auctionReference;

    @GetMapping
    public ApiResponse<List<TicketResponse>> list(@PathVariable UUID auctionId) {
        return ApiResponse.ok(tickets.getAuctionIncidents(auctionId), MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<TicketResponse>> report(@PathVariable UUID auctionId,
                                                              @Valid @RequestBody AuctionIncidentRequest request,
                                                              JwtAuthenticationToken auth) {
        String traceId = MDC.get(TraceIdFilter.MDC_KEY);
        try {
            if (!auctionReference.exists(auctionId, auth.getToken().getTokenValue())) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND)
                        .body(ApiResponse.fail("AUCTION_NOT_FOUND", "Không tìm thấy phiên đấu giá", null, traceId));
            }
        } catch (RestClientException ex) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(ApiResponse.fail("AUCTION_UNAVAILABLE", "Chưa thể xác minh phiên đấu giá", null, traceId));
        }
        return ResponseEntity.ok(ApiResponse.ok(tickets.reportAuctionIncident(CurrentUser.id(auth), auctionId, request), traceId));
    }
}
