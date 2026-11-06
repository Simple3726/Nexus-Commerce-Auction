package com.nexus.commerce.application.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.request.CreatePromotionRequest;
import com.nexus.commerce.application.dto.request.UpdatePromotionRequest;
import com.nexus.commerce.application.dto.response.PromotionResponse;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.persistence.CouponJpaEntity;
import com.nexus.commerce.infrastructure.persistence.CouponJpaRepository;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class PromotionServiceImpl implements PromotionService {

    private final CouponJpaRepository couponRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Override
    @Transactional(readOnly = true)
    public List<PromotionResponse> getAllPromotions() {
        return couponRepository.findAllByOrderByCreatedAtDesc()
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<PromotionResponse> getAvailablePromotions() {
        return couponRepository.findByStatusIgnoreCaseOrderByCreatedAtDesc("ACTIVE")
                .stream()
                .filter(c -> c.getUsageLimit() == null || c.getUsedCount() == null || c.getUsedCount() < c.getUsageLimit())
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public PromotionResponse getPromotionById(UUID id) {
        CouponJpaEntity entity = couponRepository.findById(id)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_PROMOTION_NOT_FOUND, "Promotion campaign not found: " + id));
        return toResponse(entity);
    }

    @Override
    @Transactional
    public PromotionResponse createPromotion(CreatePromotionRequest request) {
        String cleanCode = request.getCode().trim().toUpperCase();

        if (couponRepository.existsByCodeIgnoreCase(cleanCode)) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_CODE_EXISTS, "Promotion code already exists: " + cleanCode);
        }

        String discountType = request.getDiscountType() != null && !request.getDiscountType().isBlank()
                ? request.getDiscountType().trim().toUpperCase()
                : "PERCENTAGE";

        BigDecimal discountValue = request.getDiscountValue() != null
                ? request.getDiscountValue()
                : BigDecimal.valueOf(10);

        if (("PERCENT".equals(discountType) || "PERCENTAGE".equals(discountType))
                && discountValue.compareTo(BigDecimal.valueOf(100)) > 0) {
            discountValue = BigDecimal.valueOf(100);
        }

        String discountLabel = request.getDiscountLabel() != null && !request.getDiscountLabel().isBlank()
                ? request.getDiscountLabel()
                : ("PERCENTAGE".equalsIgnoreCase(discountType) ? discountValue + "% OFF" : "$" + discountValue + " OFF");

        String categoriesJson = serializeCategories(request.getCategories());

        CouponJpaEntity entity = CouponJpaEntity.builder()
                .code(cleanCode)
                .name(request.getName().trim())
                .discountType(discountType)
                .discountValue(discountValue)
                .discountLabel(discountLabel)
                .minSpend(request.getMinSpend() != null ? request.getMinSpend() : BigDecimal.ZERO)
                .maxCap(request.getMaxCap() != null ? request.getMaxCap() : BigDecimal.valueOf(100))
                .usageLimit(request.getLimit() != null ? request.getLimit() : 500)
                .usedCount(0)
                .status(request.getStatus() != null && !request.getStatus().isBlank() ? request.getStatus().toUpperCase() : "ACTIVE")
                .dateRange(request.getDateRange() != null && !request.getDateRange().isBlank() ? request.getDateRange() : "Starts Today • Ends in 30 Days")
                .scope(request.getScope() != null && !request.getScope().isBlank() ? request.getScope().toUpperCase() : "GLOBAL")
                .targetAudience(request.getTargetAudience() != null && !request.getTargetAudience().isBlank() ? request.getTargetAudience() : "All Verified Customers")
                .categories(categoriesJson)
                .build();

        CouponJpaEntity saved = couponRepository.save(entity);
        log.info("Successfully created promotion campaign: code={}, id={}", saved.getCode(), saved.getCouponId());
        return toResponse(saved);
    }

    @Override
    @Transactional
    public PromotionResponse updatePromotion(UUID id, UpdatePromotionRequest request) {
        CouponJpaEntity entity = couponRepository.findById(id)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_PROMOTION_NOT_FOUND, "Promotion campaign not found: " + id));

        if (request.getName() != null && !request.getName().isBlank()) {
            entity.setName(request.getName().trim());
        }
        if (request.getDiscountType() != null && !request.getDiscountType().isBlank()) {
            entity.setDiscountType(request.getDiscountType().trim().toUpperCase());
        }
        if (request.getDiscountValue() != null) {
            entity.setDiscountValue(request.getDiscountValue());
        }
        if (request.getDiscountLabel() != null && !request.getDiscountLabel().isBlank()) {
            entity.setDiscountLabel(request.getDiscountLabel());
        }
        if (request.getMinSpend() != null) {
            entity.setMinSpend(request.getMinSpend());
        }
        if (request.getMaxCap() != null) {
            entity.setMaxCap(request.getMaxCap());
        }
        if (request.getLimit() != null) {
            entity.setUsageLimit(request.getLimit());
        }
        if (request.getStatus() != null && !request.getStatus().isBlank()) {
            entity.setStatus(request.getStatus().toUpperCase());
        }
        if (request.getDateRange() != null && !request.getDateRange().isBlank()) {
            entity.setDateRange(request.getDateRange());
        }
        if (request.getScope() != null && !request.getScope().isBlank()) {
            entity.setScope(request.getScope().toUpperCase());
        }
        if (request.getTargetAudience() != null && !request.getTargetAudience().isBlank()) {
            entity.setTargetAudience(request.getTargetAudience());
        }
        if (request.getCategories() != null) {
            entity.setCategories(serializeCategories(request.getCategories()));
        }

        CouponJpaEntity updated = couponRepository.save(entity);
        log.info("Updated promotion campaign: code={}, id={}", updated.getCode(), updated.getCouponId());
        return toResponse(updated);
    }

    @Override
    @Transactional
    public void deletePromotion(UUID id) {
        CouponJpaEntity entity = couponRepository.findById(id)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_PROMOTION_NOT_FOUND, "Promotion campaign not found: " + id));
        entity.setStatus("EXPIRED");
        couponRepository.save(entity);
        log.info("Deactivated promotion campaign: id={}, code={}", id, entity.getCode());
    }

    private PromotionResponse toResponse(CouponJpaEntity entity) {
        int used = entity.getUsedCount() != null ? entity.getUsedCount() : 0;
        int limit = entity.getUsageLimit() != null ? entity.getUsageLimit() : 500;
        double usagePct = limit > 0
                ? BigDecimal.valueOf((double) used / limit * 100).setScale(1, RoundingMode.HALF_UP).doubleValue()
                : 0.0;

        String minSpendStr = entity.getMinSpend() != null
                ? "$" + entity.getMinSpend().setScale(2, RoundingMode.HALF_UP)
                : "$0.00";

        String maxCapStr = entity.getMaxCap() != null
                ? "$" + entity.getMaxCap().setScale(2, RoundingMode.HALF_UP)
                : "No Cap";

        return PromotionResponse.builder()
                .id(entity.getCouponId().toString())
                .code(entity.getCode())
                .name(entity.getName())
                .discountType(entity.getDiscountType())
                .discountValue(entity.getDiscountValue())
                .discountLabel(entity.getDiscountLabel())
                .minSpend(minSpendStr)
                .maxCap(maxCapStr)
                .minSpendValue(entity.getMinSpend())
                .maxCapValue(entity.getMaxCap())
                .used(used)
                .limit(limit)
                .usagePct(usagePct)
                .status(entity.getStatus())
                .dateRange(entity.getDateRange() != null ? entity.getDateRange() : "Ongoing Campaign")
                .scope(entity.getScope() != null ? entity.getScope() : "GLOBAL")
                .categories(deserializeCategories(entity.getCategories()))
                .targetAudience(entity.getTargetAudience() != null ? entity.getTargetAudience() : "All Verified Customers")
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }

    private String serializeCategories(List<String> categories) {
        if (categories == null || categories.isEmpty()) {
            return "[\"All Global Categories\"]";
        }
        try {
            return objectMapper.writeValueAsString(categories);
        } catch (Exception e) {
            return "[\"All Global Categories\"]";
        }
    }

    private List<String> deserializeCategories(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) {
            return List.of("All Global Categories");
        }
        try {
            return objectMapper.readValue(rawJson, new TypeReference<List<String>>() {});
        } catch (Exception e) {
            return Collections.singletonList(rawJson);
        }
    }
}
