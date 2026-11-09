package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.request.CreatePromotionRequest;
import com.nexus.commerce.application.dto.request.UpdatePromotionRequest;
import com.nexus.commerce.application.dto.response.PromotionResponse;

import java.util.List;
import java.util.UUID;

public interface PromotionService {

    // Admin operations (ROLE_ADMIN) - Global scope
    List<PromotionResponse> getAdminPromotions(String scope, String status, String search);
    PromotionResponse getAdminPromotionById(UUID id);
    PromotionResponse createAdminPromotion(CreatePromotionRequest request);
    PromotionResponse updateAdminPromotion(UUID id, UpdatePromotionRequest request);
    PromotionResponse updateAdminPromotionStatus(UUID id, String status);
    void deleteAdminPromotion(UUID id);

    // Seller operations (ROLE_SELLER) - Store scope
    List<PromotionResponse> getSellerPromotions(UUID sellerId, String scopeType, String status, String search);
    PromotionResponse getSellerPromotionById(UUID sellerId, UUID id);
    PromotionResponse createSellerPromotion(UUID sellerId, CreatePromotionRequest request);
    PromotionResponse updateSellerPromotion(UUID sellerId, UUID id, UpdatePromotionRequest request);
    PromotionResponse updateSellerPromotionStatus(UUID sellerId, UUID id, String status);
    void deleteSellerPromotion(UUID sellerId, UUID id);

    // Public / Buyer operations
    List<PromotionResponse> getAvailablePromotions(UUID sellerId, String scope);

    // Backward-compatible operations
    List<PromotionResponse> getAllPromotions();
    List<PromotionResponse> getAvailablePromotions();
    PromotionResponse getPromotionById(UUID id);
    PromotionResponse createPromotion(CreatePromotionRequest request);
    PromotionResponse updatePromotion(UUID id, UpdatePromotionRequest request);
    void deletePromotion(UUID id);
}
