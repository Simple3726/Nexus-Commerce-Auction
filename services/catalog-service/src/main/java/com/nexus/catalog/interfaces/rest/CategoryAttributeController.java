package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.policy.CategoryHierarchyPolicy;
import com.nexus.catalog.application.service.ProductVariantManager;
import com.nexus.catalog.infrastructure.persistence.*;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/categories")
@RequiredArgsConstructor
@Tag(name = "Category Attributes", description = "Category product & variant attribute definitions")
public class CategoryAttributeController {

    private static final Set<String> CORE_DEFAULT_CODES = Set.of("color", "size", "capacity", "storage");

    private final CategoryAttributeJpaRepository categoryAttributeRepository;
    private final CategoryJpaRepository categoryRepository;
    private final StoreCategoryGlobalMappingJpaRepository mappingRepository;

    public record CategoryAttributeItemResponse(
            UUID id,
            UUID categoryId,
            String code,
            String name,
            String scope,
            String dataType,
            boolean isRequired
    ) {}

    @GetMapping("/{categoryId}/attributes")
    @Operation(summary = "List attribute definitions for a category tree")
    public ApiResponse<List<CategoryAttributeItemResponse>> getCategoryAttributes(
            @PathVariable UUID categoryId,
            @RequestParam(required = false) String scope
    ) {
        Set<UUID> specificCategoryIds = new LinkedHashSet<>();
        collectWithAncestors(categoryId, specificCategoryIds);
        mappingRepository.findById(categoryId)
                .ifPresent(m -> collectWithAncestors(m.getGlobalCategoryId(), specificCategoryIds));

        List<CategoryAttributeJpaEntity> specificAttrs =
                categoryAttributeRepository.findByCategoryIdIn(specificCategoryIds);

        List<CategoryAttributeJpaEntity> fallbackAttrs =
                categoryAttributeRepository.findByCategoryIdIn(
                        List.of(ProductVariantManager.SHARED_DEFAULT_CATEGORY_ID)
                ).stream()
                .filter(a -> CORE_DEFAULT_CODES.contains(a.getCode().toLowerCase(Locale.ROOT)))
                .toList();

        Map<String, CategoryAttributeJpaEntity> byCode = new LinkedHashMap<>();
        // Default core attributes (color, size, capacity) in deterministic order
        for (String coreCode : List.of("color", "size", "capacity")) {
            fallbackAttrs.stream()
                    .filter(a -> coreCode.equalsIgnoreCase(a.getCode()))
                    .findFirst()
                    .ifPresent(a -> byCode.put(a.getCode().toLowerCase(Locale.ROOT), a));
        }
        // Category-specific attributes override or extend core defaults
        for (CategoryAttributeJpaEntity attr : specificAttrs) {
            if (!ProductVariantManager.SHARED_DEFAULT_CATEGORY_ID.equals(attr.getCategoryId())
                    && !ProductVariantManager.SHARED_GENERAL_CATEGORY_ID.equals(attr.getCategoryId())) {
                byCode.put(attr.getCode().toLowerCase(Locale.ROOT), attr);
            }
        }

        List<CategoryAttributeItemResponse> items = byCode.values().stream()
                .filter(a -> scope == null || scope.isBlank() || scope.equalsIgnoreCase(a.getScope()))
                .map(a -> new CategoryAttributeItemResponse(
                        a.getId(),
                        a.getCategoryId(),
                        a.getCode(),
                        a.getName(),
                        a.getScope(),
                        a.getDataType(),
                        a.isRequired()
                ))
                .toList();

        return ApiResponse.ok(items, MDC.get(TraceIdFilter.MDC_KEY));
    }

    private void collectWithAncestors(UUID categoryId, Set<UUID> sink) {
        UUID current = categoryId;
        int depth = 0;
        while (current != null && depth++ < CategoryHierarchyPolicy.maxDepth() && sink.add(current)) {
            UUID lookupId = current;
            current = categoryRepository.findById(lookupId)
                    .map(CategoryJpaEntity::getParentId)
                    .orElse(null);
        }
    }
}

