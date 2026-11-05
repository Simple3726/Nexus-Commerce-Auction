package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.request.CreatePromotionRequest;
import com.nexus.commerce.application.dto.request.UpdatePromotionRequest;
import com.nexus.commerce.application.dto.response.PromotionResponse;

import java.util.List;
import java.util.UUID;

public interface PromotionService {
    List<PromotionResponse> getAllPromotions();
    List<PromotionResponse> getAvailablePromotions();
    PromotionResponse getPromotionById(UUID id);
    PromotionResponse createPromotion(CreatePromotionRequest request);
    PromotionResponse updatePromotion(UUID id, UpdatePromotionRequest request);
    void deletePromotion(UUID id);
}
