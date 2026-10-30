package com.nexus.catalog.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.catalog.application.dto.request.CreateProductVariantRequest;
import com.nexus.catalog.application.dto.request.UpdateProductVariantRequest;
import com.nexus.catalog.application.dto.request.VariantAttributeRequest;
import com.nexus.catalog.application.dto.response.ProductVariantResponse;
import com.nexus.catalog.application.dto.response.VariantAttributeResponse;
import com.nexus.catalog.application.policy.CategoryHierarchyPolicy;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.*;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Variant write/read rules shared by product creation (batch variants) and the
 * {@code /api/v1/products/{productId}/variants} endpoints.
 *
 * <p>This component does NOT perform authorization; callers must resolve and authorize the
 * owning product first. All methods must run inside the caller's transaction.</p>
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class ProductVariantManager {

    public static final String AGGREGATE_TYPE = "PRODUCT_VARIANT";
    public static final String VARIANT_CREATED_EVENT = "catalog.product_variant_created.v1";
    public static final String VARIANT_UPDATED_EVENT = "catalog.product_variant_updated.v1";
    public static final String VARIANT_DELETED_EVENT = "catalog.product_variant_deleted.v1";

    public static final String STATUS_ACTIVE = "ACTIVE";
    public static final String STATUS_INACTIVE = "INACTIVE";

    private static final ObjectMapper JSON = new ObjectMapper();

    private final ProductVariantJpaRepository variantRepository;
    private final VariantAttributeValueJpaRepository variantAttributeRepository;
    private final CategoryAttributeJpaRepository categoryAttributeRepository;
    private final CategoryJpaRepository categoryRepository;
    private final ProductCategoryMembershipJpaRepository membershipRepository;
    private final StoreCategoryGlobalMappingJpaRepository mappingRepository;
    private final CatalogOutboxPublisher outboxPublisher;

    // ------------------------------------------------------------------ create

    /**
     * Validates and persists a batch of variants for {@code product}, then publishes one
     * {@code catalog.product_variant_created.v1} event per variant (carrying initialStock).
     */
    public List<ProductVariantResponse> createVariants(ProductJpaEntity product, List<CreateProductVariantRequest> requests) {
        if (requests == null || requests.isEmpty()) {
            return List.of();
        }
        if (requests.stream().anyMatch(Objects::isNull)) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "variants cannot contain null values");
        }

        // 1. SKU uniqueness: inside the payload first, then against the whole system.
        Set<String> payloadSkus = new HashSet<>();
        for (CreateProductVariantRequest request : requests) {
            String sku = requireSku(request.sku());
            if (!payloadSkus.add(sku)) {
                throw new BusinessException(CatalogErrorCode.VARIANT_SKU_DUPLICATE,
                        "SKU '" + sku + "' is duplicated in the request");
            }
        }
        for (String sku : payloadSkus) {
            requireSkuAvailable(sku);
        }

        // 2. Attribute rules + combination uniqueness (against existing variants and the payload).
        boolean hasAttributes = requests.stream().anyMatch(r -> r.attributes() != null && !r.attributes().isEmpty());
        Map<UUID, CategoryAttributeJpaEntity> variantAttributes = loadVariantAttributeDefinitions(product);
        Set<String> combinations = new HashSet<>(hasAttributes ? existingCombinations(product.getId(), null) : Set.of());
        for (CreateProductVariantRequest request : requests) {
            validateAttributes(request.attributes(), variantAttributes);
            String combination = combinationKey(request.attributes());
            if (!combination.isEmpty() && !combinations.add(combination)) {
                throw new BusinessException(CatalogErrorCode.VARIANT_COMBINATION_DUPLICATE,
                        "Variant '" + request.variantName() + "' duplicates the attribute combination of another variant");
            }
        }

        // 3. Persist + outbox.
        List<ProductVariantResponse> responses = new ArrayList<>(requests.size());
        for (CreateProductVariantRequest request : requests) {
            responses.add(persistNewVariant(product, request));
        }
        log.info("Created {} variant(s) for product {}", responses.size(), product.getId());
        return responses;
    }

    private ProductVariantResponse persistNewVariant(ProductJpaEntity product, CreateProductVariantRequest request) {
        Instant now = Instant.now();
        ProductVariantJpaEntity variant = variantRepository.save(ProductVariantJpaEntity.builder()
                .productId(product.getId())
                .sku(requireSku(request.sku()))
                .variantName(requireVariantName(request.variantName()))
                .price(requirePrice(request.price()))
                .status(normalizeStatus(request.status(), STATUS_ACTIVE))
                .createdAt(now)
                .updatedAt(now)
                .build());

        List<VariantAttributeValueJpaEntity> attributes = saveAttributes(variant.getId(), request.attributes());
        int initialStock = request.initialStock() != null ? request.initialStock() : 0;
        if (initialStock < 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "initialStock must be non-negative");
        }

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("productId", product.getId());
        payload.put("variantId", variant.getId());
        payload.put("sku", variant.getSku());
        payload.put("sellerId", product.getSellerId());
        payload.put("initialStock", initialStock);
        payload.put("warehouseId", request.warehouseId());
        payload.put("createdAt", variant.getCreatedAt().toString());
        outboxPublisher.publish(AGGREGATE_TYPE, VARIANT_CREATED_EVENT, variant.getId(), payload);

        return toResponse(variant, attributes, initialStock);
    }

    // ------------------------------------------------------------------ read

    public List<ProductVariantResponse> listVariants(UUID productId, Set<String> statuses) {
        List<ProductVariantJpaEntity> variants = variantRepository.findByProductIdAndDeletedAtIsNull(productId).stream()
                .filter(v -> statuses == null || statuses.contains(v.getStatus()))
                .sorted(Comparator.comparing(ProductVariantJpaEntity::getCreatedAt,
                                Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(ProductVariantJpaEntity::getSku))
                .toList();
        if (variants.isEmpty()) {
            return List.of();
        }
        Map<UUID, List<VariantAttributeValueJpaEntity>> attributesByVariant = variantAttributeRepository == null
                ? Map.of()
                : variantAttributeRepository
                        .findByVariantIdIn(variants.stream().map(ProductVariantJpaEntity::getId).toList()).stream()
                        .collect(Collectors.groupingBy(VariantAttributeValueJpaEntity::getVariantId));
        return variants.stream()
                .map(v -> toResponse(v, attributesByVariant.getOrDefault(v.getId(), List.of()), null))
                .toList();
    }

    public ProductVariantJpaEntity requireVariant(UUID productId, UUID variantId) {
        return variantRepository.findByIdAndProductIdAndDeletedAtIsNull(variantId, productId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.VARIANT_NOT_FOUND));
    }

    // ------------------------------------------------------------------ update / delete

    public ProductVariantResponse updateVariant(ProductJpaEntity product, ProductVariantJpaEntity variant,
                                                UpdateProductVariantRequest request) {
        if (request.variantName() != null) {
            variant.setVariantName(requireVariantName(request.variantName()));
        }
        if (request.price() != null) {
            variant.setPrice(requirePrice(request.price()));
        }
        if (request.status() != null) {
            variant.setStatus(normalizeStatus(request.status(), variant.getStatus()));
        }

        List<VariantAttributeValueJpaEntity> attributes;
        if (request.attributes() != null) {
            validateAttributes(request.attributes(), loadVariantAttributeDefinitions(product));
            String combination = combinationKey(request.attributes());
            if (!combination.isEmpty() && existingCombinations(product.getId(), variant.getId()).contains(combination)) {
                throw new BusinessException(CatalogErrorCode.VARIANT_COMBINATION_DUPLICATE);
            }
            if (variantAttributeRepository != null) {
                variantAttributeRepository.deleteByVariantId(variant.getId());
            }
            attributes = saveAttributes(variant.getId(), request.attributes());
        } else {
            attributes = variantAttributeRepository == null
                    ? List.of()
                    : variantAttributeRepository.findByVariantId(variant.getId());
        }

        variant.setUpdatedAt(Instant.now());
        ProductVariantJpaEntity saved = variantRepository.save(variant);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("productId", product.getId());
        payload.put("variantId", saved.getId());
        payload.put("sku", saved.getSku());
        payload.put("variantName", saved.getVariantName());
        payload.put("price", saved.getPrice());
        payload.put("status", saved.getStatus());
        payload.put("updatedAt", saved.getUpdatedAt().toString());
        outboxPublisher.publish(AGGREGATE_TYPE, VARIANT_UPDATED_EVENT, saved.getId(), payload);

        return toResponse(saved, attributes, null);
    }

    public void softDeleteVariant(ProductJpaEntity product, ProductVariantJpaEntity variant) {
        Instant now = Instant.now();
        variant.setDeletedAt(now);
        variant.setUpdatedAt(now);
        variantRepository.save(variant);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("productId", product.getId());
        payload.put("variantId", variant.getId());
        payload.put("sku", variant.getSku());
        payload.put("deletedAt", now.toString());
        outboxPublisher.publish(AGGREGATE_TYPE, VARIANT_DELETED_EVENT, variant.getId(), payload);
    }

    /** Lowest price among ACTIVE, non-deleted variants of the product, if any. */
    public Optional<BigDecimal> lowestActivePrice(UUID productId) {
        return variantRepository.findByProductIdAndDeletedAtIsNull(productId).stream()
                .filter(v -> STATUS_ACTIVE.equalsIgnoreCase(v.getStatus()))
                .map(ProductVariantJpaEntity::getPrice)
                .filter(Objects::nonNull)
                .min(BigDecimal::compareTo);
    }

    // ------------------------------------------------------------------ validation helpers

    private void requireSkuAvailable(String sku) {
        if (variantRepository.existsBySku(sku)) {
            throw new BusinessException(CatalogErrorCode.VARIANT_SKU_DUPLICATE,
                    "SKU '" + sku + "' already exists in the system");
        }
    }

    private String requireSku(String sku) {
        if (sku == null || sku.isBlank()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "SKU is required");
        }
        String normalized = sku.trim();
        if (normalized.length() > 100) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "SKU must be at most 100 characters");
        }
        return normalized;
    }

    private String requireVariantName(String name) {
        if (name == null || name.isBlank()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Variant name is required");
        }
        return name.trim();
    }

    private BigDecimal requirePrice(BigDecimal price) {
        if (price == null || price.signum() < 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Variant price must be non-negative");
        }
        return price;
    }

    private String normalizeStatus(String status, String fallback) {
        if (status == null || status.isBlank()) {
            return fallback;
        }
        String normalized = status.trim().toUpperCase(Locale.ROOT);
        if (!STATUS_ACTIVE.equals(normalized) && !STATUS_INACTIVE.equals(normalized)) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Variant status must be ACTIVE or INACTIVE");
        }
        return normalized;
    }

    /**
     * Validates variant attributes against the VARIANT-scoped attribute definitions of the
     * product's category tree (store categories, their approved global mapping and ancestors).
     */
    private void validateAttributes(List<VariantAttributeRequest> attributes,
                                    Map<UUID, CategoryAttributeJpaEntity> definitions) {
        List<VariantAttributeRequest> safeAttributes = attributes == null ? List.of() : attributes;
        Set<UUID> seen = new HashSet<>();
        for (VariantAttributeRequest attribute : safeAttributes) {
            if (attribute == null || attribute.attributeId() == null) {
                throw new BusinessException(CatalogErrorCode.ATTRIBUTE_INVALID, "attributeId is required");
            }
            if (!seen.add(attribute.attributeId())) {
                throw new BusinessException(CatalogErrorCode.ATTRIBUTE_INVALID,
                        "Attribute '" + attribute.attributeId() + "' is duplicated in the variant");
            }
            CategoryAttributeJpaEntity definition = definitions.get(attribute.attributeId());
            if (definition == null) {
                throw new BusinessException(CatalogErrorCode.ATTRIBUTE_INVALID,
                        "Attribute '" + attribute.attributeId() + "' does not belong to the product category tree");
            }
            if (!CategoryAttributeJpaEntity.SCOPE_VARIANT.equalsIgnoreCase(definition.getScope())) {
                throw new BusinessException(CatalogErrorCode.ATTRIBUTE_INVALID,
                        "Attribute '" + definition.getCode() + "' is not a VARIANT attribute");
            }
            validateAttributeValue(definition, attribute.value());
        }

        definitions.values().stream()
                .filter(d -> CategoryAttributeJpaEntity.SCOPE_VARIANT.equalsIgnoreCase(d.getScope()))
                .filter(CategoryAttributeJpaEntity::isRequired)
                .filter(d -> !seen.contains(d.getId()))
                .findFirst()
                .ifPresent(d -> {
                    throw new BusinessException(CatalogErrorCode.ATTRIBUTE_INVALID,
                            "Required variant attribute '" + d.getCode() + "' is missing");
                });
    }

    private void validateAttributeValue(CategoryAttributeJpaEntity definition, String rawValue) {
        if (rawValue == null || rawValue.isBlank()) {
            throw new BusinessException(CatalogErrorCode.ATTRIBUTE_VALUE_INVALID,
                    "Value of attribute '" + definition.getCode() + "' is required");
        }
        String value = rawValue.trim();
        if (value.length() > 255) {
            throw new BusinessException(CatalogErrorCode.ATTRIBUTE_VALUE_INVALID,
                    "Value of attribute '" + definition.getCode() + "' must be at most 255 characters");
        }
        String dataType = definition.getDataType() == null ? "" : definition.getDataType().toUpperCase(Locale.ROOT);
        switch (dataType) {
            case CategoryAttributeJpaEntity.TYPE_NUMBER -> {
                try {
                    new BigDecimal(value);
                } catch (NumberFormatException ex) {
                    throw new BusinessException(CatalogErrorCode.ATTRIBUTE_VALUE_INVALID,
                            "Value of attribute '" + definition.getCode() + "' must be a number");
                }
            }
            case CategoryAttributeJpaEntity.TYPE_SELECT -> {
                List<String> allowed = parseAllowedValues(definition.getAllowedValues());
                if (!allowed.isEmpty() && allowed.stream().noneMatch(a -> a.equalsIgnoreCase(value))) {
                    throw new BusinessException(CatalogErrorCode.ATTRIBUTE_VALUE_INVALID,
                            "Value '" + value + "' is not allowed for attribute '" + definition.getCode()
                                    + "'. Allowed values: " + allowed);
                }
            }
            default -> {
                // TEXT: any non-blank value is accepted.
            }
        }
    }

    /** Accepts either a JSON array (["A","B"]) or an object with a "values" array. */
    private List<String> parseAllowedValues(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) {
            return List.of();
        }
        try {
            JsonNode node = JSON.readTree(rawJson);
            if (node != null && node.isTextual()) {
                // Value may have been stored as a JSON string containing JSON.
                node = JSON.readTree(node.asText());
            }
            if (node != null && node.isObject() && node.has("values")) {
                node = node.get("values");
            }
            if (node == null || !node.isArray()) {
                return List.of();
            }
            List<String> values = new ArrayList<>();
            node.forEach(item -> values.add(item.isValueNode() ? item.asText() : item.toString()));
            return values;
        } catch (Exception ex) {
            log.warn("Unparseable allowed_values for category attribute: {}", rawJson);
            return List.of();
        }
    }

    /**
     * Loads attribute definitions of every category reachable from the product: its current
     * memberships, their ancestors, and the approved GLOBAL mapping (with ancestors).
     */
    private Map<UUID, CategoryAttributeJpaEntity> loadVariantAttributeDefinitions(ProductJpaEntity product) {
        if (categoryAttributeRepository == null) {
            return Map.of();
        }
        Set<UUID> roots = new LinkedHashSet<>();
        if (product.getCategoryId() != null) {
            roots.add(product.getCategoryId());
        }
        if (membershipRepository != null && product.getId() != null) {
            membershipRepository.findByIdProductId(product.getId())
                    .forEach(m -> roots.add(m.getId().getCategoryId()));
        }

        Set<UUID> categoryIds = new LinkedHashSet<>();
        for (UUID root : roots) {
            collectWithAncestors(root, categoryIds);
            if (mappingRepository != null) {
                mappingRepository.findById(root)
                        .filter(mapping -> mapping.getStatus() == StoreCategoryGlobalMappingStatus.APPROVED)
                        .ifPresent(mapping -> collectWithAncestors(mapping.getGlobalCategoryId(), categoryIds));
            }
        }
        if (categoryIds.isEmpty()) {
            return Map.of();
        }
        return categoryAttributeRepository.findByCategoryIdIn(categoryIds).stream()
                .collect(Collectors.toMap(CategoryAttributeJpaEntity::getId, a -> a, (a, b) -> a));
    }

    private void collectWithAncestors(UUID categoryId, Set<UUID> sink) {
        if (categoryRepository == null) {
            sink.add(categoryId);
            return;
        }
        UUID current = categoryId;
        int depth = 0;
        while (current != null && depth++ < CategoryHierarchyPolicy.maxDepth() && sink.add(current)) {
            UUID lookupId = current;
            current = categoryRepository.findById(lookupId)
                    .or(() -> categoryRepository.findByIdForShare(lookupId))
                    .map(CategoryJpaEntity::getParentId)
                    .orElse(null);
        }
    }

    private Set<String> existingCombinations(UUID productId, UUID excludeVariantId) {
        if (variantAttributeRepository == null) {
            return Set.of();
        }
        List<UUID> variantIds = variantRepository.findByProductIdAndDeletedAtIsNull(productId).stream()
                .map(ProductVariantJpaEntity::getId)
                .filter(id -> !id.equals(excludeVariantId))
                .toList();
        if (variantIds.isEmpty()) {
            return Set.of();
        }
        Map<UUID, List<VariantAttributeValueJpaEntity>> byVariant = variantAttributeRepository.findByVariantIdIn(variantIds)
                .stream()
                .collect(Collectors.groupingBy(VariantAttributeValueJpaEntity::getVariantId));
        Set<String> keys = new HashSet<>();
        byVariant.values().forEach(values -> {
            String key = combinationKeyOfEntities(values);
            if (!key.isEmpty()) {
                keys.add(key);
            }
        });
        return keys;
    }

    private String combinationKey(List<VariantAttributeRequest> attributes) {
        if (attributes == null || attributes.isEmpty()) {
            return "";
        }
        return attributes.stream()
                .map(a -> a.attributeId() + "=" + normalizeValue(a.value()))
                .sorted()
                .collect(Collectors.joining("|"));
    }

    private String combinationKeyOfEntities(List<VariantAttributeValueJpaEntity> attributes) {
        return attributes.stream()
                .map(a -> a.getAttributeId() + "=" + normalizeValue(a.getValue()))
                .sorted()
                .collect(Collectors.joining("|"));
    }

    private String normalizeValue(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    }

    private List<VariantAttributeValueJpaEntity> saveAttributes(UUID variantId, List<VariantAttributeRequest> attributes) {
        if (attributes == null || attributes.isEmpty() || variantAttributeRepository == null) {
            return List.of();
        }
        return variantAttributeRepository.saveAll(attributes.stream()
                .map(a -> VariantAttributeValueJpaEntity.builder()
                        .variantId(variantId)
                        .attributeId(a.attributeId())
                        .value(a.value().trim())
                        .build())
                .toList());
    }

    private ProductVariantResponse toResponse(ProductVariantJpaEntity variant,
                                              List<VariantAttributeValueJpaEntity> attributes,
                                              Integer initialStock) {
        return ProductVariantResponse.fromEntity(
                variant,
                attributes.stream().map(VariantAttributeResponse::fromEntity).toList(),
                initialStock
        );
    }
}

