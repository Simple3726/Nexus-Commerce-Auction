package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.response.InternalDisputeSnapshotResponse;
import com.nexus.commerce.application.service.DisputeService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.security.InternalTokenAuthenticationFilter;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * Internal-only API for authoritative dispute lookup by peer services (e.g. notification-service chat).
 */
@RestController
@RequestMapping("/api/v1/internal/commerce/disputes")
@Tag(name = "Internal Commerce Disputes", description = "Internal service-to-service dispute ownership lookup")
public class InternalDisputeController {

    private final DisputeService disputeService;
    private final String expectedInternalToken;

    @Autowired
    public InternalDisputeController(
            DisputeService disputeService,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String expectedInternalToken,
            @Autowired(required = false) Environment environment
    ) {
        this.disputeService = disputeService;
        this.expectedInternalToken = expectedInternalToken;
        InternalTokenAuthenticationFilter.validateProdConfiguration(environment, expectedInternalToken);
    }

    public InternalDisputeController(DisputeService disputeService, String expectedInternalToken) {
        this(disputeService, expectedInternalToken, null);
    }

    @GetMapping("/{identifier}")
    @Operation(summary = "Resolve canonical dispute ownership snapshot by UUID or DSP code")
    public ApiResponse<InternalDisputeSnapshotResponse> getDisputeSnapshot(
            @RequestHeader(value = InternalTokenAuthenticationFilter.INTERNAL_TOKEN_HEADER, required = false) String token,
            @PathVariable String identifier
    ) {
        if (!InternalTokenAuthenticationFilter.isTokenValid(token, expectedInternalToken)) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_INVALID_INTERNAL_TOKEN);
        }
        InternalDisputeSnapshotResponse snapshot = disputeService.getInternalDisputeSnapshot(identifier);
        return ApiResponse.ok(snapshot, traceId());
    }

    private String traceId() {
        String traceId = MDC.get(TraceIdFilter.MDC_KEY);
        return traceId != null ? traceId : UUID.randomUUID().toString();
    }
}
