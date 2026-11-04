package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.UserAddressRequest;
import com.nexus.user.application.dto.UserAddressResponse;
import com.nexus.user.application.service.UserAddressService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/users/addresses")
@RequiredArgsConstructor
@Tag(name = "User Addresses", description = "Shipping & Warehouse Address Management with Interactive Map GPS Coordinates")
public class UserAddressController {

    private final UserAddressService userAddressService;

    @GetMapping
    @Operation(summary = "List user addresses", description = "Retrieve all saved shipping addresses of the authenticated user, ordered by default status and creation time")
    public ApiResponse<List<UserAddressResponse>> getAddresses(Authentication auth) {
        UUID userId = CurrentUser.id(auth);
        List<UserAddressResponse> addresses = userAddressService.getAddresses(userId);
        return ApiResponse.ok(addresses, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get address detail", description = "Retrieve details of a specific saved address")
    public ApiResponse<UserAddressResponse> getAddressById(Authentication auth,
                                                           @PathVariable("id") UUID addressId) {
        UUID userId = CurrentUser.id(auth);
        UserAddressResponse address = userAddressService.getAddressById(userId, addressId);
        return ApiResponse.ok(address, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add new shipping address", description = "Create a new shipping address with optional GPS coordinates (latitude/longitude) and map provider place ID")
    public ApiResponse<UserAddressResponse> createAddress(Authentication auth,
                                                          @Valid @RequestBody UserAddressRequest request) {
        UUID userId = CurrentUser.id(auth);
        UserAddressResponse created = userAddressService.createAddress(userId, request);
        return ApiResponse.ok("Shipping address added successfully", created, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update shipping address", description = "Update an existing shipping address and its GPS coordinates")
    public ApiResponse<UserAddressResponse> updateAddress(Authentication auth,
                                                          @PathVariable("id") UUID addressId,
                                                          @Valid @RequestBody UserAddressRequest request) {
        UUID userId = CurrentUser.id(auth);
        UserAddressResponse updated = userAddressService.updateAddress(userId, addressId, request);
        return ApiResponse.ok("Shipping address updated successfully", updated, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @RequestMapping(value = "/{id}/default", method = {RequestMethod.PUT, RequestMethod.PATCH})
    @Operation(summary = "Set default shipping address", description = "Mark a saved address as the primary default shipping address")
    public ApiResponse<UserAddressResponse> setDefaultAddress(Authentication auth,
                                                              @PathVariable("id") UUID addressId) {
        UUID userId = CurrentUser.id(auth);
        UserAddressResponse updated = userAddressService.setDefaultAddress(userId, addressId);
        return ApiResponse.ok("Default shipping address updated", updated, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete shipping address", description = "Remove a saved shipping address; automatically promotes another address if the deleted one was default")
    public ApiResponse<Void> deleteAddress(Authentication auth,
                                           @PathVariable("id") UUID addressId) {
        UUID userId = CurrentUser.id(auth);
        userAddressService.deleteAddress(userId, addressId);
        return ApiResponse.okMsg("Shipping address removed successfully", MDC.get(TraceIdFilter.MDC_KEY));
    }
}

