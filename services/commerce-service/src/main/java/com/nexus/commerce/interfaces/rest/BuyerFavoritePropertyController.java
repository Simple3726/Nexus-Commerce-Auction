package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.realestate.AddFavoritePropertyRequest;
import com.nexus.commerce.application.dto.realestate.AddFavoritePropertyResponse;
import com.nexus.commerce.application.dto.realestate.FavoritePropertyListResponse;
import com.nexus.commerce.application.dto.realestate.RemoveFavoritePropertyResponse;
import com.nexus.commerce.application.service.BuyerFavoritePropertyService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/buyer/real-estate/favorites")
@RequiredArgsConstructor
@Tag(name = "Buyer Real Estate Favorites", description = "Buyer Real Estate Favorite Properties Management APIs")
public class BuyerFavoritePropertyController {

    private final BuyerFavoritePropertyService favoritePropertyService;

    @GetMapping
    @Operation(summary = "Get list of buyer favorite properties with pagination, search and sort")
    public ApiResponse<FavoritePropertyListResponse> getFavorites(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "9") int limit,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) String search,
            Authentication auth
    ) {
        UUID buyerId = requireBuyer(auth);
        FavoritePropertyListResponse data = favoritePropertyService.getFavorites(buyerId, page, limit, sort, search);
        return ApiResponse.ok(data, traceId());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add a property to buyer favorites")
    public ApiResponse<AddFavoritePropertyResponse> addFavorite(
            @Valid @RequestBody AddFavoritePropertyRequest request,
            Authentication auth
    ) {
        UUID buyerId = requireBuyer(auth);
        AddFavoritePropertyResponse data = favoritePropertyService.addFavorite(buyerId, request);
        return ApiResponse.ok("Property added to favorites", data, traceId());
    }

    @DeleteMapping("/{propertyId}")
    @Operation(summary = "Remove a property from buyer favorites")
    public ApiResponse<RemoveFavoritePropertyResponse> removeFavorite(
            @PathVariable("propertyId") String propertyId,
            Authentication auth
    ) {
        UUID buyerId = requireBuyer(auth);
        RemoveFavoritePropertyResponse data = favoritePropertyService.removeFavorite(buyerId, propertyId);
        return ApiResponse.ok("Removed from favorites", data, traceId());
    }

    private UUID requireBuyer(Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Authentication is required");
        }
        if (!CurrentUser.canBuy(auth)) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Only BUYER or SELLER role is authorized for favorite operations");
        }
        return CurrentUser.id(auth);
    }

    private String traceId() {
        String trace = MDC.get(TraceIdFilter.MDC_KEY);
        return trace != null ? trace : UUID.randomUUID().toString();
    }
}
