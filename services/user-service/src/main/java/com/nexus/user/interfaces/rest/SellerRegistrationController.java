package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.CheckSlugResponse;
import com.nexus.user.application.dto.SellerRegistrationResponse;
import com.nexus.user.application.dto.SubmitSellerRegistrationRequest;
import com.nexus.user.application.dto.UpdateSellerRegistrationRequest;
import com.nexus.user.application.service.SellerRegistrationService;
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
@RequestMapping("/api/v1/seller-registrations")
@RequiredArgsConstructor
@Tag(name = "Seller Registrations", description = "Store & Seller KYC Application Flow for Buyers")
public class SellerRegistrationController {

    private final SellerRegistrationService sellerRegistrationService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Submit seller registration application", description = "Buyer submits store profile, citizen identity card (CCCD), selfie portrait, and tax code for Admin review")
    public ApiResponse<SellerRegistrationResponse> submitRegistration(
            Authentication auth,
            @Valid @RequestBody SubmitSellerRegistrationRequest request
    ) {
        UUID userId = CurrentUser.id(auth);
        SellerRegistrationResponse response = sellerRegistrationService.submitRegistration(userId, request);
        return ApiResponse.ok("Seller registration submitted successfully. Please wait for admin approval.", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/me")
    @Operation(summary = "Get current seller registration application", description = "Retrieve current user's latest store registration status and details")
    public ApiResponse<SellerRegistrationResponse> getCurrentRegistration(Authentication auth) {
        UUID userId = CurrentUser.id(auth);
        SellerRegistrationResponse response = sellerRegistrationService.getCurrentRegistration(userId);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update and re-submit rejected registration", description = "Allows buyer to update and re-submit a previously rejected store application")
    public ApiResponse<SellerRegistrationResponse> updateRegistration(
            Authentication auth,
            @PathVariable("id") UUID registrationId,
            @Valid @RequestBody UpdateSellerRegistrationRequest request
    ) {
        UUID userId = CurrentUser.id(auth);
        SellerRegistrationResponse response = sellerRegistrationService.updateRegistration(userId, registrationId, request);
        return ApiResponse.ok("Seller registration resubmitted successfully for review", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/check-slug")
    @Operation(summary = "Check store slug availability", description = "Verifies if the requested store URL slug is available")
    public ApiResponse<CheckSlugResponse> checkSlug(@RequestParam("slug") String slug) {
        CheckSlugResponse response = sellerRegistrationService.checkSlugAvailability(slug);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }
}

