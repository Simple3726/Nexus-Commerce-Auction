package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.StoreRegistrationRequest;
import com.nexus.user.application.dto.StoreRegistrationResponse;
import com.nexus.user.application.dto.StoreRegistrationStatusResponse;
import com.nexus.user.application.service.StoreRegistrationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/users/store-registration")
@RequiredArgsConstructor
@Tag(name = "Store Registration", description = "Buyer Store Registration / Become Seller APIs")
public class StoreRegistrationController {

    private final StoreRegistrationService storeRegistrationService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Submit store registration", description = "Buyer submits an application to register a store and become a Seller")
    public ApiResponse<StoreRegistrationResponse> submitRegistration(
            Authentication auth,
            @Valid @RequestBody StoreRegistrationRequest request) {
        UUID userId = CurrentUser.id(auth);
        StoreRegistrationResponse response = storeRegistrationService.submitRegistration(userId, request);
        return ApiResponse.ok("Hồ sơ mở gian hàng đã được gửi thành công", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PutMapping("/resubmit")
    @Operation(summary = "Resubmit store registration", description = "Buyer resubmits an updated store application after being rejected")
    public ApiResponse<StoreRegistrationResponse> resubmitRegistration(
            Authentication auth,
            @Valid @RequestBody StoreRegistrationRequest request) {
        UUID userId = CurrentUser.id(auth);
        StoreRegistrationResponse response = storeRegistrationService.resubmitRegistration(userId, request);
        return ApiResponse.ok("Hồ sơ mở gian hàng đã được nộp lại thành công", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/status")
    @Operation(summary = "Get store registration status", description = "Buyer checks current status of their store application")
    public ApiResponse<StoreRegistrationStatusResponse> getRegistrationStatus(Authentication auth) {
        UUID userId = CurrentUser.id(auth);
        StoreRegistrationStatusResponse response = storeRegistrationService.getRegistrationStatus(userId);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }
}
