package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.request.ArbitrateDisputeRequest;
import com.nexus.commerce.application.dto.response.DisputeResponse;
import com.nexus.commerce.application.service.DisputeService;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/disputes")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminDisputeController {

    private final DisputeService disputeService;

    @GetMapping
    public ApiResponse<List<DisputeResponse>> getDisputes() {
        List<DisputeResponse> disputes = disputeService.getAllDisputes();
        return ApiResponse.ok(disputes, traceId());
    }

    @GetMapping("/{code}")
    public ApiResponse<DisputeResponse> getDispute(@PathVariable String code) {
        DisputeResponse dispute = disputeService.getDisputeByCode(code);
        return ApiResponse.ok(dispute, traceId());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.OK)
    public ApiResponse<DisputeResponse> arbitrateDispute(@Valid @RequestBody ArbitrateDisputeRequest request) {
        DisputeResponse arbitrated = disputeService.arbitrateDispute(request);
        return ApiResponse.ok("Arbitration ruling recorded successfully", arbitrated, traceId());
    }

    private String traceId() {
        String traceId = MDC.get(TraceIdFilter.MDC_KEY);
        return traceId != null ? traceId : UUID.randomUUID().toString();
    }
}

