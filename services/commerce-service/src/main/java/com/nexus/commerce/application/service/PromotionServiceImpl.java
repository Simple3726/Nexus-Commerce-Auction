package com.nexus.commerce.application.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.request.CreatePromotionRequest;
import com.nexus.commerce.application.dto.request.UpdatePromotionRequest;
import com.nexus.commerce.application.dto.response.PromotionResponse;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.persistence.CouponJpaEntity;
import com.nexus.commerce.infrastructure.persistence.CouponJpaRepository;
import com.nexus.commerce.infrastructure.persistence.OrderDiscountJpaRepository;
import com.nexus.commerce.infrastructure.persistence.repository.CheckoutSpringDataRepository;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.text.NumberFormat;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class PromotionServiceImpl implements PromotionService {

    private final CouponJpaRepository couponRepository;
    private final OrderDiscountJpaRepository orderDiscountRepository;
    private final CheckoutSpringDataRepository checkoutSpringDataRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    // =========================================================================
    // ADMIN OPERATIONS (Global Promotion Management)
    // =========================================================================

    @Override
    @Transactional(readOnly = true)
    public List<PromotionResponse> getAdminPromotions(String scope, String status, String search) {
        List<CouponJpaEntity> entities = couponRepository.findByCreatorRoleOrderByCreatedAtDesc("ADMIN");

        return entities.stream()
                .filter(c -> scope == null || scope.isBlank() || "ALL".equalsIgnoreCase(scope) || scope.equalsIgnoreCase(c.getScope()))
                .filter(c -> status == null || status.isBlank() || "ALL".equalsIgnoreCase(status) || status.equalsIgnoreCase(c.getStatus()))
                .filter(c -> {
                    if (search == null || search.isBlank()) return true;
                    String q = search.trim().toLowerCase(Locale.ROOT);
                    return (c.getCode() != null && c.getCode().toLowerCase(Locale.ROOT).contains(q))
                            || (c.getName() != null && c.getName().toLowerCase(Locale.ROOT).contains(q));
                })
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public PromotionResponse getAdminPromotionById(UUID id) {
        CouponJpaEntity entity = couponRepository.findById(id)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_PROMOTION_NOT_FOUND, "Promotion campaign not found: " + id));

        if (!"ADMIN".equalsIgnoreCase(entity.getCreatorRole()) || entity.getSellerId() != null) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_FORBIDDEN,
                    "Access denied: Admin endpoints only manage Global promotions");
        }

        return toResponse(entity);
    }

    @Override
    @Transactional
    public PromotionResponse createAdminPromotion(CreatePromotionRequest request) {
        String cleanCode = request.getCode().trim().toUpperCase(Locale.ROOT);

        if (couponRepository.existsByCodeIgnoreCase(cleanCode)) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_CODE_EXISTS,
                    "Promotion code already exists: " + cleanCode);
        }

        String rawScope = request.getScope() != null && !request.getScope().isBlank()
                ? request.getScope().trim().toUpperCase(Locale.ROOT)
                : "GLOBAL";

        if ("SHOP_ALL".equalsIgnoreCase(rawScope) || "SHOP_PRODUCT".equalsIgnoreCase(rawScope)) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Admin promotions only support GLOBAL, CATEGORY, or SHIPPING scope");
        }

        String discountType = request.getDiscountType() != null && !request.getDiscountType().isBlank()
                ? request.getDiscountType().trim().toUpperCase(Locale.ROOT)
                : "PERCENTAGE";

        BigDecimal discountValue = request.getDiscountValue() != null
                ? request.getDiscountValue()
                : BigDecimal.valueOf(10);

        validateDiscountValue(discountType, discountValue);

        Instant startsAt = parseDateTime(request.getStartDate(), false);
        Instant endsAt = parseDateTime(request.getEndDate(), true);
        if (startsAt != null && endsAt != null && endsAt.isBefore(startsAt)) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "End date must be on or after start date");
        }

        String discountLabel = resolveDiscountLabel(discountType, discountValue, request.getDiscountLabel());

        CouponJpaEntity entity = CouponJpaEntity.builder()
                .code(cleanCode)
                .name(request.getName().trim())
                .description(request.getDescription())
                .creatorRole("ADMIN")
                .sellerId(null)
                .storeId(null)
                .discountType(discountType)
                .discountValue(discountValue)
                .discountLabel(discountLabel)
                .minSpend(request.getMinSpend() != null ? request.getMinSpend() : BigDecimal.ZERO)
                .maxCap(request.getMaxCap())
                .usageLimit(resolveUsageLimit(request.getLimit()))
                .usageLimitPerUser(resolveUsageLimitPerUser(request.getUsageLimitPerUser()))
                .usedCount(0)
                .isPublic(request.getIsPublic() != null ? request.getIsPublic() : true)
                .status(request.getStatus() != null && !request.getStatus().isBlank()
                        ? request.getStatus().trim().toUpperCase(Locale.ROOT)
                        : "ACTIVE")
                .startsAt(startsAt)
                .endsAt(endsAt)
                .dateRange(request.getDateRange() != null ? request.getDateRange() : "Ongoing Campaign")
                .scope(rawScope)
                .categories(serializeJson(request.getCategories(), "[\"All Global Categories\"]"))
                .categoryIdsJson(serializeJson(request.getCategoryIds(), "[]"))
                .shippingOptionsJson(serializeJson(request.getShippingOptions(), null))
                .targetAudience(request.getTargetAudience() != null ? request.getTargetAudience() : "All Verified Customers")
                .build();

        CouponJpaEntity saved = couponRepository.save(entity);
        log.info("Created Admin Global promotion: id={}, code={}", saved.getCouponId(), saved.getCode());
        return toResponse(saved);
    }

    @Override
    @Transactional
    public PromotionResponse updateAdminPromotion(UUID id, UpdatePromotionRequest request) {
        CouponJpaEntity entity = couponRepository.findById(id)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_PROMOTION_NOT_FOUND, "Promotion campaign not found: " + id));

        if (!"ADMIN".equalsIgnoreCase(entity.getCreatorRole()) || entity.getSellerId() != null) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_FORBIDDEN,
                    "Access denied: Admin endpoints only manage Global promotions");
        }

        if (request.getName() != null && !request.getName().isBlank()) {
            entity.setName(request.getName().trim());
        }
        if (request.getDescription() != null) {
            entity.setDescription(request.getDescription());
        }
        if (request.getDiscountType() != null && !request.getDiscountType().isBlank()) {
            entity.setDiscountType(request.getDiscountType().trim().toUpperCase(Locale.ROOT));
        }
        if (request.getDiscountValue() != null) {
            validateDiscountValue(entity.getDiscountType(), request.getDiscountValue());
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
            entity.setUsageLimit(resolveUsageLimit(request.getLimit()));
        }
        if (request.getUsageLimitPerUser() != null) {
            entity.setUsageLimitPerUser(resolveUsageLimitPerUser(request.getUsageLimitPerUser()));
        }
        if (request.getIsPublic() != null) {
            entity.setIsPublic(request.getIsPublic());
        }
        if (request.getStatus() != null && !request.getStatus().isBlank()) {
            entity.setStatus(request.getStatus().trim().toUpperCase(Locale.ROOT));
        }
        if (request.getDateRange() != null && !request.getDateRange().isBlank()) {
            entity.setDateRange(request.getDateRange());
        }
        if (request.getStartDate() != null && !request.getStartDate().isBlank()) {
            entity.setStartsAt(parseDateTime(request.getStartDate(), false));
        }
        if (request.getEndDate() != null && !request.getEndDate().isBlank()) {
            entity.setEndsAt(parseDateTime(request.getEndDate(), true));
        }
        if (entity.getStartsAt() != null && entity.getEndsAt() != null && entity.getEndsAt().isBefore(entity.getStartsAt())) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "End date must be on or after start date");
        }
        if (request.getScope() != null && !request.getScope().isBlank()) {
            String sc = request.getScope().trim().toUpperCase(Locale.ROOT);
            if ("SHOP_ALL".equalsIgnoreCase(sc) || "SHOP_PRODUCT".equalsIgnoreCase(sc)) {
                throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                        "Admin promotions only support GLOBAL, CATEGORY, or SHIPPING scope");
            }
            entity.setScope(sc);
        }
        if (request.getCategories() != null) {
            entity.setCategories(serializeJson(request.getCategories(), "[\"All Global Categories\"]"));
        }
        if (request.getCategoryIds() != null) {
            entity.setCategoryIdsJson(serializeJson(request.getCategoryIds(), "[]"));
        }
        if (request.getShippingOptions() != null) {
            entity.setShippingOptionsJson(serializeJson(request.getShippingOptions(), null));
        }
        if (request.getTargetAudience() != null && !request.getTargetAudience().isBlank()) {
            entity.setTargetAudience(request.getTargetAudience());
        }

        CouponJpaEntity updated = couponRepository.save(entity);
        log.info("Updated Admin Global promotion: id={}, code={}", updated.getCouponId(), updated.getCode());
        return toResponse(updated);
    }

    @Override
    @Transactional
    public PromotionResponse updateAdminPromotionStatus(UUID id, String status) {
        if (status == null || status.isBlank()) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Status cannot be empty");
        }
        CouponJpaEntity entity = couponRepository.findById(id)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_PROMOTION_NOT_FOUND, "Promotion campaign not found: " + id));

        if (!"ADMIN".equalsIgnoreCase(entity.getCreatorRole()) || entity.getSellerId() != null) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_FORBIDDEN,
                    "Access denied: Admin endpoints only manage Global promotions");
        }

        entity.setStatus(status.trim().toUpperCase(Locale.ROOT));
        CouponJpaEntity saved = couponRepository.save(entity);
        log.info("Updated Admin promotion status: id={}, status={}", id, entity.getStatus());
        return toResponse(saved);
    }

    @Override
    @Transactional
    public void deleteAdminPromotion(UUID id) {
        CouponJpaEntity entity = couponRepository.findById(id)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_PROMOTION_NOT_FOUND, "Promotion campaign not found: " + id));

        if (!"ADMIN".equalsIgnoreCase(entity.getCreatorRole()) || entity.getSellerId() != null) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_FORBIDDEN,
                    "Access denied: Admin endpoints only manage Global promotions");
        }

        executeSafeDelete(entity);
    }

    // =========================================================================
    // SELLER OPERATIONS (Store Promotion Management)
    // =========================================================================

    @Override
    @Transactional(readOnly = true)
    public List<PromotionResponse> getSellerPromotions(UUID sellerId, String scopeType, String status, String search) {
        if (sellerId == null) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_FORBIDDEN, "Seller authentication is required");
        }

        List<CouponJpaEntity> entities = couponRepository.findByCreatorRoleAndSellerIdOrderByCreatedAtDesc("SELLER", sellerId);

        return entities.stream()
                .filter(c -> scopeType == null || scopeType.isBlank() || "ALL".equalsIgnoreCase(scopeType) || scopeType.equalsIgnoreCase(c.getScope()))
                .filter(c -> status == null || status.isBlank() || "ALL".equalsIgnoreCase(status) || status.equalsIgnoreCase(c.getStatus()))
                .filter(c -> {
                    if (search == null || search.isBlank()) return true;
                    String q = search.trim().toLowerCase(Locale.ROOT);
                    return (c.getCode() != null && c.getCode().toLowerCase(Locale.ROOT).contains(q))
                            || (c.getName() != null && c.getName().toLowerCase(Locale.ROOT).contains(q));
                })
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public PromotionResponse getSellerPromotionById(UUID sellerId, UUID id) {
        if (sellerId == null) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_FORBIDDEN, "Seller authentication is required");
        }

        CouponJpaEntity entity = couponRepository.findById(id)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_PROMOTION_NOT_FOUND, "Promotion campaign not found: " + id));

        validateSellerOwnership(entity, sellerId);
        return toResponse(entity);
    }

    @Override
    @Transactional
    public PromotionResponse createSellerPromotion(UUID sellerId, CreatePromotionRequest request) {
        if (sellerId == null) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_FORBIDDEN, "Seller authentication is required");
        }

        String cleanCode = request.getCode().trim().toUpperCase(Locale.ROOT);

        if (couponRepository.existsByCodeIgnoreCase(cleanCode)) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_CODE_EXISTS,
                    "Promotion code already exists: " + cleanCode);
        }

        String rawScope = request.getScope() != null && !request.getScope().isBlank()
                ? request.getScope().trim().toUpperCase(Locale.ROOT)
                : "SHOP_ALL";

        if ("GLOBAL".equalsIgnoreCase(rawScope) || "CATEGORY".equalsIgnoreCase(rawScope) || "SHIPPING".equalsIgnoreCase(rawScope)) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Seller promotions only support SHOP_ALL or SHOP_PRODUCT scope");
        }

        if ("SHOP_PRODUCT".equalsIgnoreCase(rawScope)) {
            boolean hasTargetProducts = request.getTargetProducts() != null && !(request.getTargetProducts() instanceof Collection<?> c && c.isEmpty());
            boolean hasTargetIds = request.getTargetProductIds() != null && !request.getTargetProductIds().isEmpty();
            if (!hasTargetProducts && !hasTargetIds) {
                throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                        "Target products are required for SHOP_PRODUCT scope");
            }
        }

        String discountType = request.getDiscountType() != null && !request.getDiscountType().isBlank()
                ? request.getDiscountType().trim().toUpperCase(Locale.ROOT)
                : "PERCENTAGE";

        BigDecimal discountValue = request.getDiscountValue() != null
                ? request.getDiscountValue()
                : BigDecimal.valueOf(10);

        validateDiscountValue(discountType, discountValue);

        Instant startsAt = parseDateTime(request.getStartDate(), false);
        Instant endsAt = parseDateTime(request.getEndDate(), true);
        if (startsAt != null && endsAt != null && endsAt.isBefore(startsAt)) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "End date must be on or after start date");
        }

        String discountLabel = resolveDiscountLabel(discountType, discountValue, request.getDiscountLabel());

        Object targets = request.getTargetProducts() != null ? request.getTargetProducts() : request.getTargetProductIds();
        String targetsJson = serializeJson(targets, "[]");

        CouponJpaEntity entity = CouponJpaEntity.builder()
                .code(cleanCode)
                .name(request.getName().trim())
                .description(request.getDescription())
                .creatorRole("SELLER")
                .sellerId(sellerId) // Authoritative: strictly from authenticated JWT sub!
                .storeId(request.getStoreId())
                .discountType(discountType)
                .discountValue(discountValue)
                .discountLabel(discountLabel)
                .minSpend(request.getMinSpend() != null ? request.getMinSpend() : BigDecimal.ZERO)
                .maxCap(request.getMaxCap())
                .usageLimit(resolveUsageLimit(request.getLimit()))
                .usageLimitPerUser(resolveUsageLimitPerUser(request.getUsageLimitPerUser()))
                .usedCount(0)
                .isPublic(request.getIsPublic() != null ? request.getIsPublic() : true)
                .status(request.getStatus() != null && !request.getStatus().isBlank()
                        ? request.getStatus().trim().toUpperCase(Locale.ROOT)
                        : "ACTIVE")
                .startsAt(startsAt)
                .endsAt(endsAt)
                .dateRange(request.getDateRange() != null ? request.getDateRange() : "Shop Voucher Campaign")
                .scope(rawScope)
                .targetProductsJson(targetsJson)
                .targetAudience(request.getTargetAudience() != null ? request.getTargetAudience() : "Store Customers")
                .build();

        CouponJpaEntity saved = couponRepository.save(entity);
        log.info("Created Seller Store promotion: id={}, sellerId={}, code={}", saved.getCouponId(), sellerId, saved.getCode());
        return toResponse(saved);
    }

    @Override
    @Transactional
    public PromotionResponse updateSellerPromotion(UUID sellerId, UUID id, UpdatePromotionRequest request) {
        if (sellerId == null) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_FORBIDDEN, "Seller authentication is required");
        }

        CouponJpaEntity entity = couponRepository.findById(id)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_PROMOTION_NOT_FOUND, "Promotion campaign not found: " + id));

        validateSellerOwnership(entity, sellerId);

        if (request.getName() != null && !request.getName().isBlank()) {
            entity.setName(request.getName().trim());
        }
        if (request.getDescription() != null) {
            entity.setDescription(request.getDescription());
        }
        if (request.getDiscountType() != null && !request.getDiscountType().isBlank()) {
            entity.setDiscountType(request.getDiscountType().trim().toUpperCase(Locale.ROOT));
        }
        if (request.getDiscountValue() != null) {
            validateDiscountValue(entity.getDiscountType(), request.getDiscountValue());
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
            entity.setUsageLimit(resolveUsageLimit(request.getLimit()));
        }
        if (request.getUsageLimitPerUser() != null) {
            entity.setUsageLimitPerUser(resolveUsageLimitPerUser(request.getUsageLimitPerUser()));
        }
        if (request.getIsPublic() != null) {
            entity.setIsPublic(request.getIsPublic());
        }
        if (request.getStatus() != null && !request.getStatus().isBlank()) {
            entity.setStatus(request.getStatus().trim().toUpperCase(Locale.ROOT));
        }
        if (request.getDateRange() != null && !request.getDateRange().isBlank()) {
            entity.setDateRange(request.getDateRange());
        }
        if (request.getStartDate() != null && !request.getStartDate().isBlank()) {
            entity.setStartsAt(parseDateTime(request.getStartDate(), false));
        }
        if (request.getEndDate() != null && !request.getEndDate().isBlank()) {
            entity.setEndsAt(parseDateTime(request.getEndDate(), true));
        }
        if (entity.getStartsAt() != null && entity.getEndsAt() != null && entity.getEndsAt().isBefore(entity.getStartsAt())) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "End date must be on or after start date");
        }
        if (request.getScope() != null && !request.getScope().isBlank()) {
            String sc = request.getScope().trim().toUpperCase(Locale.ROOT);
            if ("GLOBAL".equalsIgnoreCase(sc) || "CATEGORY".equalsIgnoreCase(sc) || "SHIPPING".equalsIgnoreCase(sc)) {
                throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                        "Seller promotions only support SHOP_ALL or SHOP_PRODUCT scope");
            }
            entity.setScope(sc);
        }
        if (request.getTargetProducts() != null || request.getTargetProductIds() != null) {
            Object targets = request.getTargetProducts() != null ? request.getTargetProducts() : request.getTargetProductIds();
            entity.setTargetProductsJson(serializeJson(targets, "[]"));
        }

        CouponJpaEntity updated = couponRepository.save(entity);
        log.info("Updated Seller Store promotion: id={}, sellerId={}, code={}", updated.getCouponId(), sellerId, updated.getCode());
        return toResponse(updated);
    }

    @Override
    @Transactional
    public PromotionResponse updateSellerPromotionStatus(UUID sellerId, UUID id, String status) {
        if (sellerId == null) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_FORBIDDEN, "Seller authentication is required");
        }
        if (status == null || status.isBlank()) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Status cannot be empty");
        }

        CouponJpaEntity entity = couponRepository.findById(id)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_PROMOTION_NOT_FOUND, "Promotion campaign not found: " + id));

        validateSellerOwnership(entity, sellerId);

        entity.setStatus(status.trim().toUpperCase(Locale.ROOT));
        CouponJpaEntity saved = couponRepository.save(entity);
        log.info("Updated Seller promotion status: id={}, sellerId={}, status={}", id, sellerId, entity.getStatus());
        return toResponse(saved);
    }

    @Override
    @Transactional
    public void deleteSellerPromotion(UUID sellerId, UUID id) {
        if (sellerId == null) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_FORBIDDEN, "Seller authentication is required");
        }

        CouponJpaEntity entity = couponRepository.findById(id)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_PROMOTION_NOT_FOUND, "Promotion campaign not found: " + id));

        validateSellerOwnership(entity, sellerId);
        executeSafeDelete(entity);
    }

    // =========================================================================
    // PUBLIC / BUYER OPERATIONS
    // =========================================================================

    @Override
    @Transactional(readOnly = true)
    public List<PromotionResponse> getAvailablePromotions(UUID sellerId, String scope) {
        Instant now = Instant.now();
        List<CouponJpaEntity> entities = couponRepository.findByStatusIgnoreCaseOrderByCreatedAtDesc("ACTIVE");

        return entities.stream()
                .filter(c -> Boolean.TRUE.equals(c.getIsPublic()))
                .filter(c -> c.getStartsAt() == null || !now.isBefore(c.getStartsAt()))
                .filter(c -> c.getEndsAt() == null || !now.isAfter(c.getEndsAt()))
                .filter(c -> c.getUsageLimit() == null || c.getUsedCount() == null || c.getUsedCount() < c.getUsageLimit())
                .filter(c -> {
                    if (sellerId != null) {
                        return "ADMIN".equalsIgnoreCase(c.getCreatorRole()) || sellerId.equals(c.getSellerId());
                    }
                    return true;
                })
                .filter(c -> {
                    if (scope != null && !scope.isBlank() && !"ALL".equalsIgnoreCase(scope)) {
                        String s = scope.trim().toUpperCase(Locale.ROOT);
                        if ("GLOBAL".equals(s)) {
                            return "ADMIN".equalsIgnoreCase(c.getCreatorRole());
                        }
                        if ("STORE".equals(s)) {
                            return "SELLER".equalsIgnoreCase(c.getCreatorRole());
                        }
                        return s.equalsIgnoreCase(c.getScope());
                    }
                    return true;
                })
                .map(this::toResponse)
                .toList();
    }

    // =========================================================================
    // BACKWARD-COMPATIBLE OPERATIONS
    // =========================================================================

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
        return getAvailablePromotions(null, null);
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
        if ("SELLER".equalsIgnoreCase(request.getCreatorRole()) && request.getSellerId() != null) {
            return createSellerPromotion(request.getSellerId(), request);
        }
        return createAdminPromotion(request);
    }

    @Override
    @Transactional
    public PromotionResponse updatePromotion(UUID id, UpdatePromotionRequest request) {
        CouponJpaEntity entity = couponRepository.findById(id)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_PROMOTION_NOT_FOUND, "Promotion campaign not found: " + id));

        if ("SELLER".equalsIgnoreCase(entity.getCreatorRole())) {
            return updateSellerPromotion(entity.getSellerId(), id, request);
        }
        return updateAdminPromotion(id, request);
    }

    @Override
    @Transactional
    public void deletePromotion(UUID id) {
        CouponJpaEntity entity = couponRepository.findById(id)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_PROMOTION_NOT_FOUND, "Promotion campaign not found: " + id));

        executeSafeDelete(entity);
    }

    // =========================================================================
    // HELPER & VALIDATION METHODS
    // =========================================================================

    private void validateSellerOwnership(CouponJpaEntity entity, UUID sellerId) {
        if (!"SELLER".equalsIgnoreCase(entity.getCreatorRole())
                || entity.getSellerId() == null
                || !entity.getSellerId().equals(sellerId)) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_FORBIDDEN,
                    "You do not have permission to access or modify this promotion");
        }
    }

    private void validateDiscountValue(String discountType, BigDecimal discountValue) {
        if (discountValue == null || discountValue.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Discount value must be greater than zero");
        }
        if (("PERCENT".equalsIgnoreCase(discountType) || "PERCENTAGE".equalsIgnoreCase(discountType))
                && discountValue.compareTo(BigDecimal.valueOf(100)) > 0) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Percentage discount value cannot exceed 100%");
        }
    }

    private void executeSafeDelete(CouponJpaEntity entity) {
        UUID id = entity.getCouponId();
        boolean hasUsage = entity.getUsedCount() != null && entity.getUsedCount() > 0;
        boolean inOrders = orderDiscountRepository.existsByCouponId(id);
        boolean inCheckouts = checkoutSpringDataRepository.existsByCouponId(id);

        if (hasUsage || inOrders || inCheckouts) {
            entity.setStatus("INACTIVE");
            entity.setIsPublic(false);
            couponRepository.save(entity);
            log.info("Soft-deactivated promotion with historical references: id={}, code={}", id, entity.getCode());
            return;
        }

        couponRepository.delete(entity);
        couponRepository.flush();
        log.info("Physically deleted unused promotion: id={}, code={}", id, entity.getCode());
    }

    private String resolveDiscountLabel(String discountType, BigDecimal discountValue, String customLabel) {
        if (customLabel != null && !customLabel.isBlank()) {
            return customLabel.trim();
        }
        if ("FREE_SHIPPING".equalsIgnoreCase(discountType)) {
            return "Miá»…n phÃ­ váº­n chuyá»ƒn (Free Ship)";
        }
        if ("PERCENTAGE".equalsIgnoreCase(discountType) || "PERCENT".equalsIgnoreCase(discountType)) {
            return discountValue.stripTrailingZeros().toPlainString() + "% OFF";
        }
        return formatVnd(discountValue) + " Flat OFF";
    }

    private String formatVnd(BigDecimal val) {
        if (val == null) return "0 â‚«";
        DecimalFormat formatter = (DecimalFormat) NumberFormat.getInstance(Locale.GERMANY);
        return formatter.format(val) + " â‚«";
    }

    private Instant parseDateTime(String input, boolean endOfDay) {
        if (input == null || input.isBlank()) return null;
        String raw = input.trim();
        try {
            return Instant.parse(raw);
        } catch (DateTimeParseException ignored) {
        }
        try {
            LocalDate date = LocalDate.parse(raw);
            return endOfDay
                    ? date.atTime(23, 59, 59, 999_000_000).toInstant(ZoneOffset.UTC)
                    : date.atStartOfDay().toInstant(ZoneOffset.UTC);
        } catch (DateTimeParseException e) {
            log.warn("Could not parse date string: {}", raw);
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Invalid date format: " + raw + ". Expected ISO-8601 or YYYY-MM-DD.");
        }
    }

    private PromotionResponse toResponse(CouponJpaEntity entity) {
        int used = entity.getUsedCount() != null ? entity.getUsedCount() : 0;
        Integer limit = entity.getUsageLimit();
        double usagePct = (limit != null && limit > 0)
                ? BigDecimal.valueOf((double) used / limit * 100).setScale(1, RoundingMode.HALF_UP).doubleValue()
                : 0.0;

        String minSpendStr = entity.getMinSpend() != null
                ? formatVnd(entity.getMinSpend())
                : "0 â‚«";

        String maxCapStr = entity.getMaxCap() != null
                ? formatVnd(entity.getMaxCap())
                : "KhÃ´ng giá»›i háº¡n";

        String scope = entity.getScope() != null ? entity.getScope() : "GLOBAL";
        String scopeLabel = "SHOP_PRODUCT".equalsIgnoreCase(scope) ? "Sáº£n pháº©m cá»¥ thá»ƒ"
                : "SHOP_ALL".equalsIgnoreCase(scope) ? "ToÃ n bá»™ Shop"
                : "CATEGORY".equalsIgnoreCase(scope) ? "Danh má»¥c Ã¡p dá»¥ng"
                : "SHIPPING".equalsIgnoreCase(scope) ? "Váº­n chuyá»ƒn toÃ n sÃ n"
                : "ToÃ n sÃ n";

        String startDateIso = entity.getStartsAt() != null ? entity.getStartsAt().toString() : null;
        String endDateIso = entity.getEndsAt() != null ? entity.getEndsAt().toString() : null;

        Object targetProducts = deserializeJson(entity.getTargetProductsJson());
        Object shippingOptions = deserializeJson(entity.getShippingOptionsJson());

        return PromotionResponse.builder()
                .id(entity.getCouponId().toString())
                .code(entity.getCode())
                .name(entity.getName())
                .description(entity.getDescription())
                .creatorRole(entity.getCreatorRole())
                .sellerId(entity.getSellerId() != null ? entity.getSellerId().toString() : null)
                .storeId(entity.getStoreId() != null ? entity.getStoreId().toString() : null)
                .discountType(entity.getDiscountType())
                .discountValue(entity.getDiscountValue())
                .discountLabel(entity.getDiscountLabel())
                .minSpend(minSpendStr)
                .maxCap(maxCapStr)
                .minSpendValue(entity.getMinSpend())
                .maxCapValue(entity.getMaxCap())
                .minOrderValue(entity.getMinSpend())
                .maxDiscountAmount(entity.getMaxCap())
                .used(used)
                .usedCount(used)
                .limit(limit)
                .usageLimitTotal(limit)
                .usageLimitPerUser(entity.getUsageLimitPerUser())
                .usagePct(usagePct)
                .isPublic(entity.getIsPublic())
                .status(entity.getStatus())
                .dateRange(entity.getDateRange() != null ? entity.getDateRange() : "Ongoing Campaign")
                .startDate(startDateIso)
                .endDate(endDateIso)
                .startTime(startDateIso)
                .endTime(endDateIso)
                .scope(scope)
                .scopeType(scope)
                .scopeLabel(scopeLabel)
                .categories(deserializeCategories(entity.getCategories()))
                .categoryIds(deserializeStringList(entity.getCategoryIdsJson()))
                .targetProducts(targetProducts)
                .shippingOptions(shippingOptions)
                .targetAudience(entity.getTargetAudience() != null ? entity.getTargetAudience() : "All Verified Customers")
                .audience(entity.getTargetAudience())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }

    private String serializeJson(Object obj, String defaultVal) {
        if (obj == null) return defaultVal;
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception e) {
            return defaultVal;
        }
    }

    private Object deserializeJson(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) return null;
        try {
            return objectMapper.readValue(rawJson, Object.class);
        } catch (Exception e) {
            return null;
        }
    }

    private List<String> deserializeStringList(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) return List.of();
        try {
            return objectMapper.readValue(rawJson, new TypeReference<List<String>>() {});
        } catch (Exception e) {
            return List.of();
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

    private Integer resolveUsageLimit(Integer limit) {
        if (limit != null && limit < 1) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Total usage limit must be at least 1 (or omitted/null for unlimited)");
        }
        return limit;
    }

    private Integer resolveUsageLimitPerUser(Integer limitPerUser) {
        if (limitPerUser != null && limitPerUser < 1) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Usage limit per user must be at least 1");
        }
        return limitPerUser != null ? limitPerUser : 1;
    }
}
